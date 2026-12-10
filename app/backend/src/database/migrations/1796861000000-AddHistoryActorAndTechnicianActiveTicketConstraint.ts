import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddHistoryActorAndTechnicianActiveTicketConstraint1796861000000
  implements MigrationInterface {

  name = 'AddHistoryActorAndTechnicianActiveTicketConstraint1796861000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // L'acteur est nullable pour conserver les anciens historiques.
    await queryRunner.query(`
      ALTER TABLE "historique_ticket"
      ADD COLUMN IF NOT EXISTS "acteur_id" uuid
    `);

    // Ajouter la relation vers l'utilisateur ayant effectu? l'action.
    await queryRunner.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1
          FROM pg_constraint
          WHERE conname = 'FK_historique_ticket_acteur'
        ) THEN
          ALTER TABLE "historique_ticket"
          ADD CONSTRAINT "FK_historique_ticket_acteur"
          FOREIGN KEY ("acteur_id")
          REFERENCES "utilisateur"("id")
          ON DELETE SET NULL;
        END IF;
      END $$;
    `);

    // Un technicien ne peut avoir qu'un ticket APPROUVE ou EN_COURS.
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS
      "UQ_ticket_one_active_per_technicien"
      ON "ticket" ("technicien_assigne_id")
      WHERE "technicien_assigne_id" IS NOT NULL
        AND "etat" IN ('APPROUVE', 'EN_COURS')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "UQ_ticket_one_active_per_technicien"
    `);

    await queryRunner.query(`
      ALTER TABLE "historique_ticket"
      DROP CONSTRAINT IF EXISTS "FK_historique_ticket_acteur"
    `);

    await queryRunner.query(`
      ALTER TABLE "historique_ticket"
      DROP COLUMN IF EXISTS "acteur_id"
    `);
  }
}
