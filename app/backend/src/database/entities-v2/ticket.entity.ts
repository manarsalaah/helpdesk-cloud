import {
  Entity, PrimaryGeneratedColumn, Column, ManyToOne, OneToMany,
  JoinColumn, CreateDateColumn, UpdateDateColumn,
} from 'typeorm';
import { EtatTicket, Priorite } from './enums';
import { Utilisateur } from './utilisateur.entity';
import { Categorie } from './categorie.entity';
import { Commentaire } from './commentaire.entity';
import { PieceJointe } from './piece-jointe.entity';
import { HistoriqueTicket } from './historique-ticket.entity';

@Entity('ticket')
export class Ticket {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 200 })
  titre: string;

  @Column({ type: 'text' })
  description: string;

  @CreateDateColumn({ name: 'date_creation', type: 'timestamptz' })
  dateCreation: Date;

  @UpdateDateColumn({ name: 'date_mise_a_jour', type: 'timestamptz' })
  dateMiseAJour: Date;

  @Column({
    type: 'enum',
    enum: EtatTicket,
    default: EtatTicket.OUVERT,
  })
  etat: EtatTicket;

  @Column({
    type: 'enum',
    enum: Priorite,
    default: Priorite.MOYENNE,
  })
  priorite: Priorite;

  @ManyToOne(() => Utilisateur, (utilisateur) => utilisateur.ticketsCrees, {
    nullable: false,
  })
  @JoinColumn({ name: 'createur_id' })
  createur: Utilisateur;

  @ManyToOne(() => Utilisateur, (utilisateur) => utilisateur.ticketsAssignes, {
    nullable: true,
  })
  @JoinColumn({ name: 'technicien_assigne_id' })
  technicienAssigne: Utilisateur | null;

  @ManyToOne(() => Categorie, (categorie) => categorie.tickets, {
    nullable: false,
  })
  @JoinColumn({ name: 'categorie_id' })
  categorie: Categorie;

  @OneToMany(() => Commentaire, (commentaire) => commentaire.ticket, {
    cascade: true,
  })
  commentaires: Commentaire[];

  @OneToMany(() => PieceJointe, (pieceJointe) => pieceJointe.ticket, {
    cascade: true,
  })
  piecesJointes: PieceJointe[];

  @OneToMany(() => HistoriqueTicket, (historique) => historique.ticket, {
    cascade: true,
  })
  historiques: HistoriqueTicket[];
}
