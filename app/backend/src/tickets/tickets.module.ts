
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Ticket } from '../database/entities-v2/ticket.entity';
import { Commentaire } from '../database/entities-v2/commentaire.entity';
import { Categorie } from '../database/entities-v2/categorie.entity';
import { Utilisateur } from '../database/entities-v2/utilisateur.entity';
import { PieceJointe } from '../database/entities-v2/piece-jointe.entity';
import { HistoriqueTicket } from '../database/entities-v2/historique-ticket.entity';
import { NotificationsModule } from '../notifications/notifications.module';
import { TicketsService } from './tickets.service';
import { TicketsController } from './tickets.controller';

@Module({
  imports: [
    NotificationsModule,
    TypeOrmModule.forFeature([
      Ticket,
      Commentaire,
      Categorie,
      Utilisateur,
      PieceJointe,
      HistoriqueTicket,
    ]),
  ],
  controllers: [TicketsController],
  providers: [TicketsService],
  exports: [TicketsService],
})
export class TicketsModule {}
