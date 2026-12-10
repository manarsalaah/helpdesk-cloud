import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddTechnicienCategoriesAndTicketApproval1734000000000
  implements MigrationInterface {

  name = 'AddTechnicienCategoriesAndTicketApproval1734000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Ajouter les états nécessaires au workflow de validation.
    await queryRunner.query(`
      ALTER TYPE "ticket_etat_enum" ADD VALUE IF NOT EXISTS 'APPROUVE'
    `);

    await queryRunner.query(`
      ALTER TYPE "ticket_etat_enum" ADD VALUE IF NOT EXISTS 'REJETE'
    `);

    // Créer la relation entre techniciens et catégories.
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "technicien_categorie" (
        "technicien_id" uuid NOT NULL,
        "categorie_id" uuid NOT NULL,
        CONSTRAINT "PK_technicien_categorie"
          PRIMARY KEY ("technicien_id", "categorie_id"),
        CONSTRAINT "FK_technicien_categorie_technicien"
          FOREIGN KEY ("technicien_id")
          REFERENCES "utilisateur"("id")
          ON DELETE CASCADE,
        CONSTRAINT "FK_technicien_categorie_categorie"
          FOREIGN KEY ("categorie_id")
          REFERENCES "categorie"("id")
          ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_technicien_categorie_categorie"
      ON "technicien_categorie" ("categorie_id")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Supprimer la relation, sans supprimer les utilisateurs ni catégories.
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_technicien_categorie_categorie"
    `);

    await queryRunner.query(`
      DROP TABLE IF EXISTS "technicien_categorie"
    `);

    // Les valeurs d'un enum PostgreSQL ne sont pas supprimées ici :
    // cette opération nécessiterait de reconstruire le type.
  }
}
