import 'dotenv/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';

import { Utilisateur } from './entities-v2/utilisateur.entity';
import { Categorie } from './entities-v2/categorie.entity';
import { Ticket } from './entities-v2/ticket.entity';
import { Commentaire } from './entities-v2/commentaire.entity';
import { PieceJointe } from './entities-v2/piece-jointe.entity';
import { HistoriqueTicket } from './entities-v2/historique-ticket.entity';

export const getDatabaseConfig = (): TypeOrmModuleOptions => ({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 5432),
  username: process.env.DB_USER || process.env.DB_USERNAME,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'helpdesk',
  ssl: process.env.DB_SSL === 'true'
    ? { rejectUnauthorized: false }
    : false,
  entities: [
    Utilisateur,
    Categorie,
    Ticket,
    Commentaire,
    PieceJointe,
    HistoriqueTicket,
  ],
  synchronize: false,
  migrationsRun: false,
  logging: process.env.NODE_ENV === 'development',
});
