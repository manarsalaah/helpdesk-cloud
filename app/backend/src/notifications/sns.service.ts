import { Injectable, Logger } from '@nestjs/common';
import { PublishCommand, SNSClient } from '@aws-sdk/client-sns';

export interface TicketEventPayload {
  event: string;
  ticketId: string;
  titre: string;
  etat: string;
  priorite?: string;
  actorEmail?: string;
  details?: string;
}

@Injectable()
export class SnsService {
  private readonly logger = new Logger(SnsService.name);
  private readonly topicArn = process.env.SNS_TOPIC_ARN?.trim() || '';
  private readonly snsClient: SNSClient | null;

  constructor() {
    this.snsClient = this.topicArn
      ? new SNSClient({ region: process.env.AWS_REGION || 'us-east-1' })
      : null;
  }

  async publishTicketEvent(payload: TicketEventPayload): Promise<void> {
    if (!this.snsClient || !this.topicArn) {
      return;
    }

    const subject = `[HelpDesk] ${payload.event}: ${payload.titre}`.slice(0, 100);
    const message = JSON.stringify(
      {
        ...payload,
        timestamp: new Date().toISOString(),
      },
      null,
      2,
    );

    try {
      await this.snsClient.send(
        new PublishCommand({
          TopicArn: this.topicArn,
          Subject: subject,
          Message: message,
        }),
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to publish SNS notification: ${msg}`);
    }
  }
}
