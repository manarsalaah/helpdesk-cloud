
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Ticket } from '../database/entities-v2/ticket.entity';
import { Utilisateur } from '../database/entities-v2/utilisateur.entity';
import { Categorie } from '../database/entities-v2/categorie.entity';
import { Commentaire } from '../database/entities-v2/commentaire.entity';
import {
  EtatTicket,
  Priorite,
  RoleUtilisateur,
} from '../database/entities-v2/enums';

@Injectable()
export class StatsService {
  constructor(
    @InjectRepository(Ticket)
    private readonly ticketRepo: Repository<Ticket>,

    @InjectRepository(Utilisateur)
    private readonly utilisateurRepo: Repository<Utilisateur>,

    @InjectRepository(Categorie)
    private readonly categorieRepo: Repository<Categorie>,

    @InjectRepository(Commentaire)
    private readonly commentaireRepo: Repository<Commentaire>,
  ) {}

  async getDashboardStats() {
    const tickets = await this.ticketRepo.find({
      relations: ['categorie', 'technicienAssigne', 'createur'],
    });

    const totalTickets = tickets.length;

    const statusCounts: Record<string, number> = {
      [EtatTicket.OUVERT]: 0,
      [EtatTicket.EN_COURS]: 0,
      [EtatTicket.RESOLU]: 0,
      [EtatTicket.CLOS]: 0,
    };

    const priorityCounts: Record<string, number> = {
      [Priorite.BASSE]: 0,
      [Priorite.MOYENNE]: 0,
      [Priorite.HAUTE]: 0,
      [Priorite.URGENTE]: 0,
    };

    for (const ticket of tickets) {
      statusCounts[ticket.etat]++;
      priorityCounts[ticket.priorite]++;
    }

    const categories = await this.categorieRepo.find({
      order: { nom: 'ASC' },
    });

    const categoryDistribution = categories.map((categorie) => ({
      id: categorie.id,
      name: categorie.nom,
      count: tickets.filter(
        (ticket) => ticket.categorie?.id === categorie.id,
      ).length,
    }));

    const technicians = await this.utilisateurRepo.find({
      where: { role: RoleUtilisateur.TECHNICIEN },
      order: { nom: 'ASC' },
    });

    const technicianWorkload = technicians.map((technicien) => {
      const assignedTickets = tickets.filter(
        (ticket) => ticket.technicienAssigne?.id === technicien.id,
      );

      return {
        id: technicien.id,
        name: technicien.nom,
        email: technicien.email,
        activeTickets: assignedTickets.filter(
          (ticket) =>
            ticket.etat === EtatTicket.EN_COURS ||
            ticket.etat === EtatTicket.OUVERT,
        ).length,
        resolvedTickets: assignedTickets.filter(
          (ticket) =>
            ticket.etat === EtatTicket.RESOLU ||
            ticket.etat === EtatTicket.CLOS,
        ).length,
      };
    });

    const recentComments = await this.commentaireRepo.find({
      relations: ['auteur', 'ticket'],
      order: { dateCreation: 'DESC' },
      take: 6,
    });

    return {
      kpi: {
        totalTickets,
        openTickets: statusCounts[EtatTicket.OUVERT],
        inProgressTickets: statusCounts[EtatTicket.EN_COURS],
        resolvedTickets: statusCounts[EtatTicket.RESOLU],
        closedTickets: statusCounts[EtatTicket.CLOS],
      },
      statusDistribution: statusCounts,
      priorityDistribution: priorityCounts,
      categoryDistribution,
      technicianWorkload,
      recentActivities: recentComments.map((commentaire) => ({
        id: commentaire.id,
        type: 'COMMENTAIRE',
        content: commentaire.contenu,
        ticketId: commentaire.ticket?.id,
        ticketTitle: commentaire.ticket?.titre,
        authorName: commentaire.auteur?.nom || 'Utilisateur inconnu',
        authorRole: commentaire.auteur?.role || null,
        createdAt: commentaire.dateCreation,
      })),
    };
  }
}
