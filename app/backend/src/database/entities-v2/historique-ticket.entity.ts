import {
  Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { Ticket } from './ticket.entity';
import { EtatTicket } from './enums';
import { Utilisateur } from './utilisateur.entity';

@Entity('historique_ticket')
export class HistoriqueTicket {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ name: 'date_action', type: 'timestamptz' })
  dateAction: Date;

  @Column({
    name: 'ancien_etat',
    type: 'enum',
    enum: EtatTicket,
    enumName: 'ticket_etat_enum',
  })
  ancienEtat: EtatTicket;

  @Column({
    name: 'nouvel_etat',
    type: 'enum',
    enum: EtatTicket,
    enumName: 'ticket_etat_enum',
  })
  nouvelEtat: EtatTicket;

  @Column({ type: 'text', nullable: true })
  commentaire: string | null;

  @ManyToOne(() => Utilisateur, {
    nullable: true,
    onDelete: 'SET NULL',
  })
  @JoinColumn({ name: 'acteur_id' })
  acteur: Utilisateur | null;

  @ManyToOne(() => Ticket, (ticket) => ticket.historiques, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'ticket_id' })
  ticket: Ticket;
}
