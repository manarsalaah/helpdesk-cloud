import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { UsersController } from './users.controller';
import { UsersService } from './users.service';

import { Utilisateur } from '../database/entities-v2/utilisateur.entity';
import { Categorie } from '../database/entities-v2/categorie.entity';
import { Ticket } from '../database/entities-v2/ticket.entity';
import { Commentaire } from '../database/entities-v2/commentaire.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Utilisateur,
      Categorie,
      Ticket,
      Commentaire,
    ]),
  ],
  controllers: [UsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}