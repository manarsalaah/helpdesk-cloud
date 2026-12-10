import {
  Entity, PrimaryGeneratedColumn, Column, ManyToOne,
  JoinColumn, CreateDateColumn,
} from 'typeorm';
import { Ticket } from './ticket.entity';
import { Utilisateur } from './utilisateur.entity';

@Entity('commentaire')
export class Commentaire {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  contenu: string;

  @CreateDateColumn({ name: 'date_creation', type: 'timestamptz' })
  dateCreation: Date;

  @ManyToOne(() => Ticket, (ticket) => ticket.commentaires, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'ticket_id' })
  ticket: Ticket;

  @ManyToOne(() => Utilisateur, (utilisateur) => utilisateur.commentaires, {
    nullable: false,
  })
  @JoinColumn({ name: 'auteur_id' })
  auteur: Utilisateur;
}
