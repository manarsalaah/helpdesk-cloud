
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Ticket } from '../database/entities-v2/ticket.entity';
import { Utilisateur } from '../database/entities-v2/utilisateur.entity';
import { Categorie } from '../database/entities-v2/categorie.entity';
import { Commentaire } from '../database/entities-v2/commentaire.entity';
import { HistoriqueTicket } from '../database/entities-v2/historique-ticket.entity';
import { StatsService } from './stats.service';
import { StatsController } from './stats.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Ticket,
      Utilisateur,
      Categorie,
      Commentaire,
      HistoriqueTicket,
    ]),
  ],
  controllers: [StatsController],
  providers: [StatsService],
  exports: [StatsService],
})
export class StatsModule {}
