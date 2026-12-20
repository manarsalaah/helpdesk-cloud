import {
  Injectable,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';

import { Utilisateur } from '../database/entities-v2/utilisateur.entity';
import { Categorie } from '../database/entities-v2/categorie.entity';
import { Ticket } from '../database/entities-v2/ticket.entity';
import { Commentaire } from '../database/entities-v2/commentaire.entity';
import { RoleUtilisateur } from '../database/entities-v2/enums';

import { NotificationsService } from '../notifications/notifications.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(Utilisateur)
    private readonly userRepo: Repository<Utilisateur>,

    @InjectRepository(Categorie)
    private readonly categoryRepo: Repository<Categorie>,

    @InjectRepository(Ticket)
    private readonly ticketRepo: Repository<Ticket>,

    @InjectRepository(Commentaire)
    private readonly commentRepo: Repository<Commentaire>,

    private readonly notifications: NotificationsService,
  ) {}

  private toSafeUser(user: Utilisateur) {
    return {
      id: user.id,
      nom: user.nom,
      email: user.email,
      role: user.role,
      droits: user.droits,
      categories: (user.categoriesAssignees || []).map((category) => ({
        id: category.id,
        nom: category.nom,
      })),
    };
  }

  private isDuplicateEmail(error: unknown): boolean {
    return (error as any)?.driverError?.code === '23505';
  }

  async findAll() {
    const users = await this.userRepo.find({
      relations: { categoriesAssignees: true },
      order: { nom: 'ASC' },
    });

    return users.map((user) => this.toSafeUser(user));
  }

  async findTechnicians() {
    const users = await this.userRepo.find({
      where: { role: RoleUtilisateur.TECHNICIEN },
      relations: { categoriesAssignees: true },
      order: { nom: 'ASC' },
    });

    return users.map((user) => this.toSafeUser(user));
  }

  async findById(id: string) {
    const user = await this.userRepo.findOne({
      where: { id },
      relations: { categoriesAssignees: true },
    });

    if (!user) {
      throw new NotFoundException('Utilisateur introuvable');
    }

    return this.toSafeUser(user);
  }

  async create(dto: CreateUserDto) {
    const email = dto.email.trim().toLowerCase();

    const existing = await this.userRepo.findOne({
      where: { email },
    });

    if (existing) {
      throw new ConflictException('Cette adresse email est deja utilisee');
    }

    const user = this.userRepo.create({
      nom: dto.nom.trim(),
      email,
      motDePasse: await bcrypt.hash(dto.motDePasse, 12),
      role: dto.role || RoleUtilisateur.UTILISATEUR,
      droits: null,
    });

    try {
      const saved = await this.userRepo.save(user);
      this.notifications.registerRecipient(saved.email);
      return this.toSafeUser(saved);
    } catch (error) {
      if (this.isDuplicateEmail(error)) {
        throw new ConflictException('Cette adresse email est deja utilisee');
      }
      throw error;
    }
  }

  async update(id: string, dto: UpdateUserDto) {
    const user = await this.userRepo.findOne({
      where: { id },
      relations: { categoriesAssignees: true },
    });

    if (!user) {
      throw new NotFoundException('Utilisateur introuvable');
    }

    if (dto.email !== undefined) {
      const email = dto.email.trim().toLowerCase();

      const existing = await this.userRepo.findOne({
        where: { email },
      });

      if (existing && existing.id !== id) {
        throw new ConflictException('Cette adresse email est deja utilisee');
      }

      user.email = email;
    }

    if (dto.nom !== undefined) {
      user.nom = dto.nom.trim();
    }

    if (dto.motDePasse !== undefined) {
      user.motDePasse = await bcrypt.hash(dto.motDePasse, 12);
    }

    if (dto.role !== undefined && dto.role !== user.role) {
      if (
        user.role === RoleUtilisateur.ADMINISTRATEUR &&
        dto.role !== RoleUtilisateur.ADMINISTRATEUR
      ) {
        const adminCount = await this.userRepo.count({
          where: { role: RoleUtilisateur.ADMINISTRATEUR },
        });

        if (adminCount <= 1) {
          throw new ConflictException(
            'Impossible de retrograder le dernier administrateur',
          );
        }
      }

      if (
        user.role === RoleUtilisateur.TECHNICIEN &&
        dto.role !== RoleUtilisateur.TECHNICIEN
      ) {
        const assignedCount = await this.ticketRepo.count({
          where: { technicienAssigne: { id } },
        });

        if (assignedCount > 0) {
          throw new ConflictException(
            'Reaffectez les tickets de ce technicien avant de changer son role',
          );
        }

        user.categoriesAssignees = [];
      }

      user.role = dto.role;
    }

    try {
      const updated = await this.userRepo.save(user);
      return this.toSafeUser(updated);
    } catch (error) {
      if (this.isDuplicateEmail(error)) {
        throw new ConflictException('Cette adresse email est deja utilisee');
      }
      throw error;
    }
  }

  async remove(id: string, currentUserId: string) {
    if (id === currentUserId) {
      throw new ForbiddenException('Vous ne pouvez pas supprimer votre propre compte');
    }

    const user = await this.userRepo.findOne({
      where: { id },
    });

    if (!user) {
      throw new NotFoundException('Utilisateur introuvable');
    }

    if (user.role === RoleUtilisateur.ADMINISTRATEUR) {
      const adminCount = await this.userRepo.count({
        where: { role: RoleUtilisateur.ADMINISTRATEUR },
      });

      if (adminCount <= 1) {
        throw new ConflictException(
          'Impossible de supprimer le dernier administrateur',
        );
      }
    }

    const [createdTickets, assignedTickets, comments] = await Promise.all([
      this.ticketRepo.count({ where: { createur: { id } } }),
      this.ticketRepo.count({ where: { technicienAssigne: { id } } }),
      this.commentRepo.count({ where: { auteur: { id } } }),
    ]);

    if (createdTickets > 0 || assignedTickets > 0 || comments > 0) {
      throw new ConflictException(
        'Suppression impossible : ce compte est lie a des tickets ou commentaires',
      );
    }

    await this.userRepo.remove(user);

    return { message: 'Utilisateur supprime avec succes' };
  }

  async assignCategories(id: string, categoryIds: string[]) {
    const user = await this.userRepo.findOne({
      where: { id },
      relations: { categoriesAssignees: true },
    });

    if (!user) {
      throw new NotFoundException('Utilisateur introuvable');
    }

    if (user.role !== RoleUtilisateur.TECHNICIEN) {
      throw new ConflictException(
        'Les categories ne peuvent etre attribuees qu aux techniciens',
      );
    }

    const uniqueIds = [...new Set(categoryIds)];
    const categories = uniqueIds.length
      ? await this.categoryRepo.find({
          where: { id: In(uniqueIds) },
        })
      : [];

    if (categories.length !== uniqueIds.length) {
      throw new NotFoundException('Une ou plusieurs categories sont introuvables');
    }

    user.categoriesAssignees = categories;

    const updated = await this.userRepo.save(user);
    return this.toSafeUser(updated);
  }
}