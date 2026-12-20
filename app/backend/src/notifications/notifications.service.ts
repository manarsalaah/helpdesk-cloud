import { Injectable, Logger } from '@nestjs/common';
import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';

export interface TicketMailInfo {
  id: string;
  titre: string;
  description?: string;
  priorite?: string;
  etat?: string;
  categorie?: string;
}

const ETAT_LABELS: Record<string, string> = {
  OUVERT: 'Ouvert (en attente de validation)',
  APPROUVE: 'Approuvé',
  REJETE: 'Rejeté',
  EN_COURS: 'En cours de traitement',
  RESOLU: 'Résolu',
  CLOS: 'Clôturé',
};

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly ses = new SESClient({
    region: process.env.AWS_REGION || 'us-east-1',
  });

  private get from(): string | undefined {
    return process.env.MAIL_FROM?.trim() || undefined;
  }

  private get appUrl(): string {
    return (process.env.APP_URL || '').replace(/\/$/, '');
  }

  /** Envoi "fire-and-forget" : ne bloque jamais et ne casse jamais l'API. */
  private send(to: string | undefined, subject: string, html: string, text: string): void {
    if (!to) return;
    if (!this.from) {
      this.logger.warn(`MAIL_FROM non défini : mail "${subject}" pour ${to} non envoyé.`);
      return;
    }
    this.ses
      .send(
        new SendEmailCommand({
          Source: this.from,
          Destination: { ToAddresses: [to] },
          Message: {
            Subject: { Data: subject, Charset: 'UTF-8' },
            Body: {
              Html: { Data: html, Charset: 'UTF-8' },
              Text: { Data: text, Charset: 'UTF-8' },
            },
          },
        }),
      )
      .then(() => this.logger.log(`Mail "${subject}" envoyé à ${to}`))
      .catch((err) =>
        this.logger.error(`Échec envoi mail à ${to} : ${err?.name || ''} ${err?.message || err}`),
      );
  }

  private layout(title: string, intro: string, ticket: TicketMailInfo, extra = ''): string {
    const link = this.appUrl
      ? `<p><a href="${esc(this.appUrl)}">Ouvrir l’application HelpDesk</a></p>`
      : '';
    return `<div style="font-family:Arial,sans-serif;max-width:560px">
<h2 style="color:#1f3a5f">${esc(title)}</h2>
<p>${intro}</p>
<table style="border-collapse:collapse;width:100%">
<tr><td style="padding:4px 8px;color:#666">Ticket</td><td style="padding:4px 8px"><b>${esc(ticket.titre)}</b> (#${esc(ticket.id.slice(0, 8))})</td></tr>
${ticket.categorie ? `<tr><td style="padding:4px 8px;color:#666">Catégorie</td><td style="padding:4px 8px">${esc(ticket.categorie)}</td></tr>` : ''}
${ticket.priorite ? `<tr><td style="padding:4px 8px;color:#666">Priorité</td><td style="padding:4px 8px">${esc(ticket.priorite)}</td></tr>` : ''}
${ticket.etat ? `<tr><td style="padding:4px 8px;color:#666">État</td><td style="padding:4px 8px">${esc(ETAT_LABELS[ticket.etat] || ticket.etat)}</td></tr>` : ''}
</table>
${extra}
${link}
<p style="color:#999;font-size:12px">Message automatique HelpDesk Cloud.</p>
</div>`;
  }

  /** Client : mise à jour de l'état d'avancement de son ticket. */
  notifyClientStatus(
    clientEmail: string | undefined,
    clientNom: string | undefined,
    ticket: TicketMailInfo,
    commentaire?: string,
  ): void {
    const etat = ETAT_LABELS[ticket.etat || ''] || ticket.etat || '';
    const subject = `[HelpDesk] Ticket « ${ticket.titre} » : ${etat}`;
    const intro = `Bonjour ${esc(clientNom || '')},<br>l’état de votre ticket vient de changer.`;
    const extra = commentaire
      ? `<p style="background:#f4f6f8;padding:8px"><b>Commentaire :</b> ${esc(commentaire)}</p>`
      : '';
    const text = `Bonjour ${clientNom || ''},\nL'état de votre ticket "${ticket.titre}" est maintenant : ${etat}.${commentaire ? `\nCommentaire : ${commentaire}` : ''}`;
    this.send(clientEmail, subject, this.layout('Avancement de votre ticket', intro, ticket, extra), text);
  }

  /** Technicien : un ticket vient de lui être assigné. */
  notifyTechnicianAssigned(
    techEmail: string | undefined,
    techNom: string | undefined,
    ticket: TicketMailInfo,
    clientNom?: string,
  ): void {
    const subject = `[HelpDesk] Nouveau ticket assigné : « ${ticket.titre} »`;
    const intro = `Bonjour ${esc(techNom || '')},<br>un ticket vient de vous être assigné${clientNom ? ` (demandeur : ${esc(clientNom)})` : ''}.`;
    const extra = ticket.description
      ? `<p style="background:#f4f6f8;padding:8px"><b>Description :</b><br>${esc(ticket.description).replace(/\n/g, '<br>')}</p>`
      : '';
    const text = `Bonjour ${techNom || ''},\nLe ticket "${ticket.titre}" (priorité ${ticket.priorite || '-'}) vous a été assigné.${ticket.description ? `\n\n${ticket.description}` : ''}`;
    this.send(techEmail, subject, this.layout('Ticket assigné', intro, ticket, extra), text);
  }
}
