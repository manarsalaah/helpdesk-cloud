
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToMany,
  ManyToMany,
  JoinTable,
} from 'typeorm';

import { RoleUtilisateur } from './enums';
import { Ticket } from './ticket.entity';
import { Commentaire } from './commentaire.entity';
import { Categorie } from './categorie.entity';

@Entity('utilisateur')
export class Utilisateur {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 150 })
  nom: string;

  @Column({ unique: true, length: 255 })
  email: string;

  @Column({ name: 'mot_de_passe', select: false })
  motDePasse: string;

  @Column({ type: 'enum', enum: RoleUtilisateur })
  role: RoleUtilisateur;

  @Column({ type: 'jsonb', nullable: true })
  droits: string[] | null;

  @OneToMany(() => Ticket, (ticket) => ticket.createur)
  ticketsCrees: Ticket[];

  @OneToMany(() => Ticket, (ticket) => ticket.technicienAssigne)
  ticketsAssignes: Ticket[];

  @OneToMany(() => Commentaire, (commentaire) => commentaire.auteur)
  commentaires: Commentaire[];

  @ManyToMany(() => Categorie, (categorie) => categorie.techniciens)
  @JoinTable({
    name: 'technicien_categorie',
    joinColumn: {
      name: 'technicien_id',
      referencedColumnName: 'id',
    },
    inverseJoinColumn: {
      name: 'categorie_id',
      referencedColumnName: 'id',
    },
  })
  categoriesAssignees: Categorie[];
}
