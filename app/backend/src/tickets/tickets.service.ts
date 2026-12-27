```typescript
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { createReadStream, existsSync, mkdirSync, writeFileSync } from 'fs';
import { basename, extname, join } from 'path';
import { randomUUID } from 'crypto';
import { Readable } from 'stream';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { StreamableFile } from '@nestjs/common';
import { NotificationsService } from '../notifications/notifications.service';

import { Ticket } from '../database/entities-v2/ticket.entity';
import { Utilisateur } from '../database/entities-v2/utilisateur.entity';
import { Categorie } from '../database/entities-v2/categorie.entity';
import { Commentaire } from '../database/entities-v2/commentaire.entity';
import { HistoriqueTicket } from '../database/entities-v2/historique-ticket.entity';
import { PieceJointe } from '../database/entities-v2/piece-jointe.entity';
import {
  RoleUtilisateur,
  EtatTicket,
  Priorite,
} from '../database/entities-v2/enums';

@Injectable()
export class TicketsService {
  private readonly s3 = new S3Client({
    region: process.env.AWS_REGION || 'us-east-1',
  });

  constructor(
    @InjectRepository(Ticket)
    private readonly ticketRepo: Repository<Ticket>,

    @InjectRepository(Commentaire)
    private readonly commentaireRepo: Repository<Commentaire>,

    @InjectRepository(Categorie)
    private readonly categorieRepo: Repository<Categorie>,

    @InjectRepository(Utilisateur)
    private readonly utilisateurRepo: Repository<Utilisateur>,

    @InjectRepository(PieceJointe)
    private readonly pieceJointeRepo: Repository<PieceJointe>,

    @InjectRepository(HistoriqueTicket)
    private readonly historiqueRepo: Repository<HistoriqueTicket>,

    private readonly dataSource: DataSource,

    private readonly notifications: NotificationsService,
  ) {}

  private async getTicket(id: string): Promise<Ticket> {
    const ticket = await this.ticketRepo.findOne({
      where: { id },
      relations: ['categorie', 'createur', 'technicienAssigne'],
    });

    if (!ticket) {
      throw new NotFoundException('Ticket introuvable');
    }

    return ticket;
  }

  private checkAccess(ticket: Ticket, user: Utilisateur): void {
    if (user.role === RoleUtilisateur.ADMINISTRATEUR) return;

    if (
      user.role === RoleUtilisateur.UTILISATEUR &&
      ticket.createur.id !== user.id
    ) {
      throw new ForbiddenException('Accès non autorisé à ce ticket');
    }

    if (
      user.role === RoleUtilisateur.TECHNICIEN &&
      ticket.technicienAssigne?.id !== user.id
    ) {
      throw new ForbiddenException(
        'Accès réservé au technicien assigné à ce ticket',
      );
    }
  }

  private mailInfo(ticket: Ticket) {
    return {
      id: ticket.id,
      titre: ticket.titre,
      description: ticket.description,
      priorite: ticket.priorite,
      etat: ticket.etat,
      categorie: ticket.categorie?.nom,
    };
  }

  /** Notification à tous les administrateurs enregistrés. */
  private async notifyAdministrators(
    ticket: Ticket,
    evenement: string,
  ): Promise<void> {
    try {
      const admins = await this.utilisateurRepo.find({
        where: { role: RoleUtilisateur.ADMINISTRATEUR },
      });

      for (const admin of admins) {
        this.notifications.notifyAdministratorEvent(
          admin.email,
          admin.nom,
          this.mailInfo(ticket),
          evenement,
        );
      }
    } catch {
      // Une erreur de notification ne doit jamais bloquer le workflow.
    }
  }

  /** Mail au client (créateur) après un changement d'état. Jamais bloquant. */
  private notifyClient(ticket: Ticket, commentaire?: string): void {
    try {
      this.notifications.notifyClientStatus(
        ticket.createur?.email,
        ticket.createur?.nom,
        this.mailInfo(ticket),
        commentaire,
      );
    } catch {
      // Une erreur de mail ne doit jamais casser l'API.
    }
  }

  /** Mail au technicien après clôture du ticket. */
  private notifyTechnicianClosed(ticket: Ticket): void {
    try {
      this.notifications.notifyTechnicianClosed(
        ticket.technicienAssigne?.email,
        ticket.technicienAssigne?.nom,
        this.mailInfo(ticket),
      );
    } catch {
      // Une erreur de notification ne doit jamais bloquer la clôture.
    }
  }

  private async addHistory(
    manager: any,
    ticket: Ticket,
    oldState: EtatTicket,
    newState: EtatTicket,
    commentaire?: string,
  ): Promise<void> {
    const historyRepo = manager.getRepository(HistoriqueTicket);

    await historyRepo.save(
      historyRepo.create({
        ticket,
        ancienEtat: oldState,
        nouvelEtat: newState,
        commentaire: commentaire || null,
        dateAction: new Date(),
      }),
    );
  }

  async findAll(
    user: Utilisateur,
    filters: {
      etat?: EtatTicket;
      priorite?: Priorite;
      categorieId?: string;
      search?: string;
    } = {},
  ) {
    const qb = this.ticketRepo
      .createQueryBuilder('ticket')
      .leftJoinAndSelect('ticket.categorie', 'categorie')
      .leftJoinAndSelect('ticket.createur', 'createur')
      .leftJoinAndSelect('ticket.technicienAssigne', 'technicien')
      .orderBy('ticket.dateCreation', 'DESC');

    if (user.role === RoleUtilisateur.UTILISATEUR) {
      qb.andWhere('createur.id = :userId', { userId: user.id });
    } else if (user.role === RoleUtilisateur.TECHNICIEN) {
      qb.andWhere('technicien.id = :userId', { userId: user.id });
    }

    if (filters.etat) {
      qb.andWhere('ticket.etat = :etat', { etat: filters.etat });
    }

    if (filters.priorite) {
      qb.andWhere('ticket.priorite = :priorite', {
        priorite: filters.priorite,
      });
    }

    if (filters.categorieId) {
      qb.andWhere('categorie.id = :categorieId', {
        categorieId: filters.categorieId,
      });
    }

    if (filters.search) {
      qb.andWhere(
        '(LOWER(ticket.titre) LIKE LOWER(:search) OR LOWER(ticket.description) LIKE LOWER(:search))',
        { search: `%${filters.search}%` },
      );
    }

    return qb.getMany();
  }

  async findMine(user: Utilisateur) {
    const qb = this.ticketRepo
      .createQueryBuilder('ticket')
      .leftJoinAndSelect('ticket.categorie', 'categorie')
      .leftJoinAndSelect('ticket.createur', 'createur')
      .leftJoinAndSelect('ticket.technicienAssigne', 'technicien')
      .orderBy('ticket.dateCreation', 'DESC');

    if (user.role === RoleUtilisateur.TECHNICIEN) {
      qb.where('technicien.id = :userId', { userId: user.id });
    } else if (user.role === RoleUtilisateur.UTILISATEUR) {
      qb.where('createur.id = :userId', { userId: user.id });
    }

    return qb.getMany();
  }

  async addAttachment(
    id: string,
    user: Utilisateur,
    file: Express.Multer.File,
  ) {
    const ticket = await this.getTicket(id);
    this.checkAccess(ticket, user);
    if (!file?.buffer) throw new BadRequestException('Aucun fichier reçu');

    const bucket = process.env.S3_BUCKET;
    const objectKey = `tickets/${ticket.id}/${randomUUID()}${extname(file.originalname).toLowerCase()}`;
    let storedKey: string;

    if (bucket) {
      try {
        await this.s3.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: objectKey,
            Body: file.buffer,
            ContentType: file.mimetype,
            ServerSideEncryption: 'AES256',
          }),
        );
        storedKey = objectKey;
      } catch {
        throw new ServiceUnavailableException(
          'Impossible d’enregistrer la pièce jointe dans S3. Vérifiez les permissions IAM.',
        );
      }
    } else {
      const directory = join(process.cwd(), 'uploads', 'tickets');
      mkdirSync(directory, { recursive: true });
      const filename = `${randomUUID()}${extname(file.originalname).toLowerCase()}`;
      writeFileSync(join(directory, filename), file.buffer);
      storedKey = `local:${filename}`;
    }

    try {
      const attachment = this.pieceJointeRepo.create({
        nomFichier: file.originalname,
        typeMime: file.mimetype,
        taille: file.size,
        cleS3: storedKey,
        ticket,
      });
      await this.pieceJointeRepo.save(attachment);
    } catch (error) {
      if (bucket) {
        await this.s3
          .send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }))
          .catch(() => undefined);
      }
      throw error;
    }

    return this.findOne(id, user);
  }

  async downloadAttachment(id: string, pieceId: string, user: Utilisateur) {
    const ticket = await this.getTicket(id);
    this.checkAccess(ticket, user);

    const attachment = await this.pieceJointeRepo.findOne({
      where: { id: pieceId, ticket: { id } },
    });

    if (!attachment) {
      throw new NotFoundException('Pièce jointe introuvable');
    }

    if (attachment.cleS3.startsWith('local:')) {
      const safeName = basename(attachment.cleS3.slice('local:'.length));
      const filePath = join(process.cwd(), 'uploads', 'tickets', safeName);

      if (!existsSync(filePath)) {
        throw new NotFoundException('Fichier introuvable sur le serveur');
      }

      return {
        file: new StreamableFile(createReadStream(filePath)),
        name: attachment.nomFichier,
        mime: attachment.typeMime,
      };
    }

    const bucket = process.env.S3_BUCKET;
    if (!bucket) {
      throw new ServiceUnavailableException('Le bucket S3 n’est pas configuré.');
    }

    try {
      const result = await this.s3.send(
        new GetObjectCommand({
          Bucket: bucket,
          Key: attachment.cleS3,
        }),
      );

      if (!result.Body) {
        throw new NotFoundException('Fichier introuvable dans S3');
      }

      return {
        file: new StreamableFile(result.Body as Readable),
        name: attachment.nomFichier,
        mime: attachment.typeMime,
      };
    } catch (error) {
      if (error instanceof NotFoundException) throw error;

      throw new ServiceUnavailableException(
        'Impossible de télécharger la pièce jointe depuis S3.',
      );
    }
  }

  async findOne(id: string, user: Utilisateur) {
    const ticket = await this.getTicket(id);
    this.checkAccess(ticket, user);

    const [commentaires, piecesJointes, historique] = await Promise.all([
      this.commentaireRepo.find({
        where: { ticket: { id: ticket.id } },
        relations: ['auteur'],
        order: { dateCreation: 'ASC' },
      }),
      this.pieceJointeRepo.find({
        where: { ticket: { id: ticket.id } },
      }),
      this.historiqueRepo.find({
        where: { ticket: { id: ticket.id } },
        order: { dateAction: 'ASC' },
      }),
    ]);

    return {
      ...ticket,
      commentaires,
      piecesJointes,
      historique,
    };
  }

  async create(
    user: Utilisateur,
    data: {
      titre: string;
      description: string;
      categorieId: string;
      priorite?: Priorite;
    },
  ) {
    if (!data.titre?.trim() || !data.description?.trim()) {
      throw new BadRequestException(
        'Le titre et la description sont obligatoires',
      );
    }

    if (!data.categorieId) {
      throw new BadRequestException('Une catégorie est obligatoire');
    }

    const categorie = await this.categorieRepo.findOne({
      where: { id: data.categorieId },
    });

    if (!categorie) {
      throw new NotFoundException('Catégorie introuvable');
    }

    const ticket = this.ticketRepo.create({
      titre: data.titre.trim(),
      description: data.description.trim(),
      priorite: data.priorite || Priorite.MOYENNE,
      etat: EtatTicket.OUVERT,
      createur: user,
      categorie,
    });

    const savedTicket = await this.ticketRepo.save(ticket);

    this.notifyClient(savedTicket);
    void this.notifyAdministrators(savedTicket, 'Nouveau ticket créé');

    return this.findOne(savedTicket.id, user);
  }

  async approuver(id: string, user: Utilisateur) {
    if (user.role !== RoleUtilisateur.ADMINISTRATEUR) {
      throw new ForbiddenException(
        'Seul un administrateur peut approuver un ticket',
      );
    }

    const ticket = await this.getTicket(id);

    if (ticket.etat !== EtatTicket.OUVERT) {
      throw new ConflictException('Seul un ticket ouvert peut être approuvé');
    }

    const oldState = ticket.etat;

    await this.dataSource.transaction(async (manager) => {
      ticket.etat = EtatTicket.APPROUVE;
      await manager.save(Ticket, ticket);

      await this.addHistory(
        manager,
        ticket,
        oldState,
        EtatTicket.APPROUVE,
        'Ticket approuvé par l’administrateur',
      );
    });

    this.notifyClient(ticket);

    return this.findOne(id, user);
  }

  async prendreEnCharge(id: string, user: Utilisateur) {
    if (user.role !== RoleUtilisateur.TECHNICIEN) {
      throw new ForbiddenException(
        'Seul un technicien peut démarrer le traitement',
      );
    }

    const ticket = await this.getTicket(id);

    if (ticket.technicienAssigne?.id !== user.id) {
      throw new ForbiddenException(
        'Vous ne pouvez démarrer que les tickets qui vous sont assignés',
      );
    }

    if (
      ticket.etat !== EtatTicket.OUVERT &&
      ticket.etat !== EtatTicket.APPROUVE
    ) {
      throw new ConflictException(
        'Ce ticket ne peut pas être pris en charge dans son état actuel',
      );
    }

    const oldState = ticket.etat;

    await this.dataSource.transaction(async (manager) => {
      ticket.etat = EtatTicket.EN_COURS;
      await manager.save(Ticket, ticket);

      await this.addHistory(
        manager,
        ticket,
        oldState,
        EtatTicket.EN_COURS,
        'Traitement démarré par le technicien assigné',
      );
    });

    this.notifyClient(ticket);
    void this.notifyAdministrators(ticket, 'Ticket pris en charge');

    return this.findOne(id, user);
  }

  async assigner(id: string, user: Utilisateur, technicienId: string) {
    if (user.role !== RoleUtilisateur.ADMINISTRATEUR) {
      throw new ForbiddenException('Action réservée à l’administrateur');
    }

    const ticket = await this.getTicket(id);

    const technicien = await this.utilisateurRepo.findOne({
      where: {
        id: technicienId,
        role: RoleUtilisateur.TECHNICIEN,
      },
    });

    if (!technicien) {
      throw new NotFoundException('Technicien introuvable');
    }

    ticket.technicienAssigne = technicien;
    await this.ticketRepo.save(ticket);

    try {
      this.notifications.notifyTechnicianAssigned(
        technicien.email,
        technicien.nom,
        this.mailInfo(ticket),
        ticket.createur?.nom,
      );
    } catch {
      // Non bloquant.
    }

    return this.findOne(id, user);
  }

  async updatePriorite(
    id: string,
    user: Utilisateur,
    priorite: Priorite,
  ) {
    const ticket = await this.getTicket(id);
    this.checkAccess(ticket, user);

    if (
      user.role !== RoleUtilisateur.ADMINISTRATEUR &&
      !(
        user.role === RoleUtilisateur.TECHNICIEN &&
        ticket.technicienAssigne?.id === user.id
      )
    ) {
      throw new ForbiddenException('Modification non autorisée');
    }

    ticket.priorite = priorite;
    await this.ticketRepo.save(ticket);

    return this.findOne(id, user);
  }

  async ajouterCommentaire(
    id: string,
    user: Utilisateur,
    contenu: string,
  ) {
    const ticket = await this.getTicket(id);
    this.checkAccess(ticket, user);

    if (!contenu?.trim()) {
      throw new BadRequestException('Le commentaire ne peut pas être vide');
    }

    const commentaire = this.commentaireRepo.create({
      contenu: contenu.trim(),
      ticket,
      auteur: user,
    });

    await this.commentaireRepo.save(commentaire);

    return this.findOne(id, user);
  }

  async cloturer(id: string, user: Utilisateur) {
    const ticket = await this.getTicket(id);

    if (ticket.createur.id !== user.id) {
      throw new ForbiddenException(
        'Seul le créateur du ticket peut le clôturer',
      );
    }

    if (ticket.etat !== EtatTicket.RESOLU) {
      throw new ConflictException('Seul un ticket résolu peut être clôturé');
    }

    await this.dataSource.transaction(async (manager) => {
      ticket.etat = EtatTicket.CLOS;
      await manager.save(Ticket, ticket);

      await this.addHistory(
        manager,
        ticket,
        EtatTicket.RESOLU,
        EtatTicket.CLOS,
        'Ticket clôturé par son créateur',
      );
    });

    void this.notifyAdministrators(ticket, 'Ticket clôturé');
    this.notifyTechnicianClosed(ticket);

    return this.findOne(id, user);
  }

  async rouvrir(id: string, user: Utilisateur) {
    const ticket = await this.getTicket(id);

    if (ticket.createur.id !== user.id) {
      throw new ForbiddenException(
        'Seul le créateur du ticket peut le rouvrir',
      );
    }

    if (
      ticket.etat !== EtatTicket.RESOLU &&
      ticket.etat !== EtatTicket.CLOS
    ) {
      throw new ConflictException('Ce ticket ne peut pas être rouvert');
    }

    const oldState = ticket.etat;

    await this.dataSource.transaction(async (manager) => {
      ticket.etat = EtatTicket.OUVERT;
      ticket.technicienAssigne = null as any;

      await manager.save(Ticket, ticket);

      await this.addHistory(
        manager,
        ticket,
        oldState,
        EtatTicket.OUVERT,
        'Ticket rouvert par son créateur',
      );
    });

    return this.findOne(id, user);
  }

  async resoudre(
    id: string,
    user: Utilisateur,
    commentaire?: string,
  ) {
    const ticket = await this.getTicket(id);

    if (
      user.role !== RoleUtilisateur.TECHNICIEN ||
      ticket.technicienAssigne?.id !== user.id
    ) {
      throw new ForbiddenException(
        'Seul le technicien assigné peut résoudre ce ticket',
      );
    }

    if (ticket.etat !== EtatTicket.EN_COURS) {
      throw new ConflictException('Seul un ticket en cours peut être résolu');
    }

    await this.dataSource.transaction(async (manager) => {
      ticket.etat = EtatTicket.RESOLU;
      await manager.save(Ticket, ticket);

      await this.addHistory(
        manager,
        ticket,
        EtatTicket.EN_COURS,
        EtatTicket.RESOLU,
        commentaire || 'Ticket résolu',
      );
    });

    this.notifyClient(ticket, commentaire);
    void this.notifyAdministrators(ticket, 'Ticket résolu');

    return this.findOne(id, user);
  }

  async historique(id: string, user: Utilisateur) {
    const ticket = await this.getTicket(id);
    this.checkAccess(ticket, user);

    return this.historiqueRepo.find({
      where: { ticket: { id: ticket.id } },
      order: { dateAction: 'ASC' },
    });
  }

  async findFile() {
    return this.ticketRepo.find({
      where: { etat: EtatTicket.OUVERT },
      relations: ['categorie', 'createur', 'technicienAssigne'],
      order: { dateCreation: 'ASC' },
    });
  }
}
```
