import {
  Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn,
} from 'typeorm';
import { Ticket } from './ticket.entity';

@Entity('piece_jointe')
export class PieceJointe {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'nom_fichier', length: 255 })
  nomFichier: string;

  @Column({ name: 'type_mime', length: 150 })
  typeMime: string;

  @Column({ type: 'integer' })
  taille: number;

  @Column({ name: 'cle_s3', length: 1024 })
  cleS3: string;

  @ManyToOne(() => Ticket, (ticket) => ticket.piecesJointes, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'ticket_id' })
  ticket: Ticket;
}
