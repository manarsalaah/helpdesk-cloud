
import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  BadRequestException,
  Res,
  StreamableFile,
  UseInterceptors,
  UploadedFile,
  NotFoundException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { mkdirSync } from 'fs';
import { extname, join } from 'path';
import { randomUUID } from 'crypto';
import { Response } from 'express';

import { TicketsService } from './tickets.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Utilisateur } from '../database/entities-v2/utilisateur.entity';
import {
  EtatTicket,
  Priorite,
} from '../database/entities-v2/enums';

const uploadDirectory = join(process.cwd(), 'uploads', 'tickets');
mkdirSync(uploadDirectory, { recursive: true });
const attachmentInterceptor = FileInterceptor('file', {
  storage: diskStorage({
    destination: uploadDirectory,
    filename: (_req, file, callback) => callback(null, `${randomUUID()}${extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const allowed = new Set([
      'application/pdf', 'image/jpeg', 'image/png', 'image/webp',
      'text/plain', 'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ]);
    if (!allowed.has(file.mimetype)) return callback(new BadRequestException('Type de fichier non autorisé'), false);
    callback(null, true);
  },
});

@Controller('tickets')
@UseGuards(JwtAuthGuard)
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Get()
  findAll(
    @CurrentUser() user: Utilisateur,
    @Query('etat') etat?: EtatTicket,
    @Query('priorite') priorite?: Priorite,
    @Query('categorieId') categorieId?: string,
    @Query('search') search?: string,
  ) {
    return this.ticketsService.findAll(user, {
      etat,
      priorite,
      categorieId,
      search,
    });
  }

  @Get('mine')
  findMine(@CurrentUser() user: Utilisateur) {
    return this.ticketsService.findMine(user);
  }

  @Get('file')
  findFile(@CurrentUser() user: Utilisateur) {
    if (user.role !== 'ADMINISTRATEUR') {
      throw new BadRequestException('La file globale est réservée à l’administrateur');
    }

    return this.ticketsService.findFile();
  }

  @Get(':id/historique')
  historique(
    @Param('id') id: string,
    @CurrentUser() user: Utilisateur,
  ) {
    return this.ticketsService.historique(id, user);
  }

  @Get(':id')
  findOne(
    @Param('id') id: string,
    @CurrentUser() user: Utilisateur,
  ) {
    return this.ticketsService.findOne(id, user);
  }

  @Post()
  create(
    @CurrentUser() user: Utilisateur,
    @Body()
    body: {
      titre: string;
      description: string;
      categorieId: string;
      priorite?: Priorite;
    },
  ) {
    return this.ticketsService.create(user, body);
  }

  @Post(':id/pieces-jointes')
  @UseInterceptors(attachmentInterceptor)
  ajouterPieceJointe(
    @Param('id') id: string,
    @CurrentUser() user: Utilisateur,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.ticketsService.addAttachment(id, user, file);
  }

  @Get(':id/pieces-jointes/:pieceId')
  async telechargerPieceJointe(
    @Param('id') id: string,
    @Param('pieceId') pieceId: string,
    @CurrentUser() user: Utilisateur,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.ticketsService.downloadAttachment(id, pieceId, user);
    response.set({
      'Content-Type': result.mime,
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(result.name)}`,
      'X-Content-Type-Options': 'nosniff',
    });
    return result.file;
  }

  @Post(':id/commentaires')
  ajouterCommentaire(
    @Param('id') id: string,
    @CurrentUser() user: Utilisateur,
    @Body('contenu') contenu: string,
  ) {
    return this.ticketsService.ajouterCommentaire(id, user, contenu);
  }

  @Patch(':id/approuver')
  approuver(
    @Param('id') id: string,
    @CurrentUser() user: Utilisateur,
  ) {
    return this.ticketsService.approuver(id, user);
  }

  @Patch(':id/prendre-en-charge')
  prendreEnCharge(
    @Param('id') id: string,
    @CurrentUser() user: Utilisateur,
  ) {
    return this.ticketsService.prendreEnCharge(id, user);
  }

  @Patch(':id/assigner')
  assigner(
    @Param('id') id: string,
    @CurrentUser() user: Utilisateur,
    @Body('technicienId') technicienId: string,
  ) {
    if (!technicienId) {
      throw new BadRequestException('Identifiant du technicien obligatoire');
    }

    return this.ticketsService.assigner(id, user, technicienId);
  }

  @Patch(':id/priorite')
  updatePriorite(
    @Param('id') id: string,
    @CurrentUser() user: Utilisateur,
    @Body('priorite') priorite: Priorite,
  ) {
    if (!Object.values(Priorite).includes(priorite)) {
      throw new BadRequestException('Priorité invalide');
    }

    return this.ticketsService.updatePriorite(id, user, priorite);
  }

  @Patch(':id/resoudre')
  resoudre(
    @Param('id') id: string,
    @CurrentUser() user: Utilisateur,
    @Body('commentaire') commentaire?: string,
  ) {
    return this.ticketsService.resoudre(id, user, commentaire);
  }

  @Patch(':id/cloturer')
  cloturer(
    @Param('id') id: string,
    @CurrentUser() user: Utilisateur,
  ) {
    return this.ticketsService.cloturer(id, user);
  }

  @Patch(':id/rouvrir')
  rouvrir(
    @Param('id') id: string,
    @CurrentUser() user: Utilisateur,
  ) {
    return this.ticketsService.rouvrir(id, user);
  }
}
