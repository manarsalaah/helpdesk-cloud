
import {
  Entity, PrimaryGeneratedColumn, Column, OneToMany, ManyToMany,
} from 'typeorm';
import { Ticket } from './ticket.entity';
import { Utilisateur } from './utilisateur.entity';

@Entity('categorie')
export class Categorie {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true, length: 150 })
  nom: string;

  @OneToMany(() => Ticket, (ticket) => ticket.categorie)
  tickets: Ticket[];

  @ManyToMany(() => Utilisateur, (utilisateur) => utilisateur.categoriesAssignees)
  techniciens: Utilisateur[];
}
