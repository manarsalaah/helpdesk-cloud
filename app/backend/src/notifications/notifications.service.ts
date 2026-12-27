import { Injectable, Logger } from '@nestjs/common';
import { PublishCommand, SNSClient, SubscribeCommand } from '@aws-sdk/client-sns';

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

/** Le sujet d'un mail SNS doit être en ASCII imprimable et < 100 caractères. */
function asciiSubject(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[«»“”]/g, '"')
    .replace(/[’‘]/g, "'")
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 95);
}

/**
 * Notifications par mail via un topic SNS unique.
 * Chaque utilisateur est abonné (protocole email) avec une filter policy
 * {recipient:[son-email]} : il ne reçoit que les messages qui lui sont destinés.
 * L'abonnement doit être confirmé une fois par l'utilisateur (mail d'AWS).
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly sns = new SNSClient({
    region: process.env.AWS_REGION || 'us-east-1',
  });
  private readonly subscribed = new Set<string>();

  private get topicArn(): string | undefined {
    return process.env.SNS_TOPIC_ARN?.trim() || undefined;
  }

  private get appUrl(): string {
    return (process.env.APP_URL || '').replace(/\/$/, '');
  }

  /** Abonne l'adresse au topic (idempotent, une fois par processus). Jamais bloquant. */
  registerRecipient(email?: string): void {
    const topic = this.topicArn;
    const addr = email?.trim().toLowerCase();
    if (!topic || !addr || this.subscribed.has(addr)) return;
    this.subscribed.add(addr);
    this.sns
      .send(
        new SubscribeCommand({
          TopicArn: topic,
          Protocol: 'email',
          Endpoint: addr,
          ReturnSubscriptionArn: true,
          Attributes: {
            FilterPolicy: JSON.stringify({ recipient: [addr] }),
            FilterPolicyScope: 'MessageAttributes',
          },
        }),
      )
      .then(() => this.logger.log(`Abonnement SNS demandé pour ${addr}`))
      .catch((err) => {
        this.subscribed.delete(addr);
        this.logger.error(`Échec abonnement SNS ${addr} : ${err?.name || ''} ${err?.message || err}`);
      });
  }

  /** Publication "fire-and-forget" : ne bloque jamais et ne casse jamais l'API. */
  private send(to: string | undefined, subject: string, body: string): void {
    const topic = this.topicArn;
    const addr = to?.trim().toLowerCase();
    if (!addr) return;
    if (!topic) {
      this.logger.warn(`SNS_TOPIC_ARN non défini : notification "${subject}" pour ${addr} ignorée.`);
      return;
    }
    this.registerRecipient(addr);
    this.sns
      .send(
        new PublishCommand({
          TopicArn: topic,
          Subject: asciiSubject(subject),
          Message: body,
          MessageAttributes: {
            recipient: { DataType: 'String', StringValue: addr },
          },
        }),
      )
      .then(() => this.logger.log(`Notification "${subject}" publiée pour ${addr}`))
      .catch((err) =>
        this.logger.error(`Échec publication pour ${addr} : ${err?.name || ''} ${err?.message || err}`),
      );
  }

  private details(ticket: TicketMailInfo): string {
    const lines = [
      `Ticket     : ${ticket.titre} (#${ticket.id.slice(0, 8)})`,
      ticket.categorie ? `Catégorie  : ${ticket.categorie}` : '',
      ticket.priorite ? `Priorité   : ${ticket.priorite}` : '',
      ticket.etat ? `État       : ${ETAT_LABELS[ticket.etat] || ticket.etat}` : '',
    ];
    return lines.filter(Boolean).join('\n');
  }

  private footer(): string {
    return `${this.appUrl ? `\nOuvrir l'application : ${this.appUrl}\n` : ''}\n-- HelpDesk Cloud (message automatique)`;
  }

  /** Client : mise à jour de l'état d'avancement de son ticket. */
  notifyClientStatus(
    clientEmail: string | undefined,
    clientNom: string | undefined,
    ticket: TicketMailInfo,
    commentaire?: string,
  ): void {
    const etat = ETAT_LABELS[ticket.etat || ''] || ticket.etat || '';
    const subject = `[HelpDesk] Ticket "${ticket.titre}" : ${etat}`;
    const body =
      `Bonjour ${clientNom || ''},\n\nL'état de votre ticket vient de changer.\n\n` +
      `${this.details(ticket)}\n` +
      (commentaire ? `\nCommentaire : ${commentaire}\n` : '') +
      this.footer();
    this.send(clientEmail, subject, body);
  }

  /** Technicien : un ticket vient de lui être assigné. */
  notifyTechnicianAssigned(
    techEmail: string | undefined,
    techNom: string | undefined,
    ticket: TicketMailInfo,
    clientNom?: string,
  ): void {
    const subject = `[HelpDesk] Nouveau ticket assigne : "${ticket.titre}"`;
    const body =
      `Bonjour ${techNom || ''},\n\nUn ticket vient de vous être assigné${clientNom ? ` (demandeur : ${clientNom})` : ''}.\n\n` +
      `${this.details(ticket)}\n` +
      (ticket.description ? `\nDescription :\n${ticket.description}\n` : '') +
      this.footer();
    this.send(techEmail, subject, body);
  }
      /** Administrateur : événement important concernant un ticket. */
  notifyAdministratorEvent(
    adminEmail: string | undefined,
    adminNom: string | undefined,
    ticket: TicketMailInfo,
    evenement: string,
  ): void {
    const subject = `[HelpDesk] ${evenement} : "${ticket.titre}"`;
    const body =
      `Bonjour ${adminNom || 'Administrateur'},\n\n` +
      `Un événement concernant un ticket nécessite votre attention.\n\n` +
      `Événement : ${evenement}\n` +
      `${this.details(ticket)}\n` +
      this.footer();

    this.send(adminEmail, subject, body);
  }

  /** Technicien : son ticket vient d'être clôturé par le créateur. */
  notifyTechnicianClosed(
    techEmail: string | undefined,
    techNom: string | undefined,
    ticket: TicketMailInfo,
  ): void {
    const subject = `[HelpDesk] Ticket cloture : "${ticket.titre}"`;
    const body =
      `Bonjour ${techNom || ''},\n\n` +
      `Le créateur vient de clôturer le ticket sur lequel vous êtes intervenu.\n\n` +
      `${this.details(ticket)}\n` +
      this.footer();

    this.send(techEmail, subject, body);
  }
}
