import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialDatabase1733000000000 implements MigrationInterface {
  name = 'InitialDatabase1733000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "utilisateur_role_enum" AS ENUM (
        'UTILISATEUR',
        'TECHNICIEN',
        'ADMINISTRATEUR'
      )
    `);

    await queryRunner.query(`
      CREATE TYPE "ticket_etat_enum" AS ENUM (
        'OUVERT',
        'EN_COURS',
        'RESOLU',
        'CLOS'
      )
    `);

    await queryRunner.query(`
      CREATE TYPE "ticket_priorite_enum" AS ENUM (
        'BASSE',
        'MOYENNE',
        'HAUTE',
        'URGENTE'
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "utilisateur" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "nom" character varying(150) NOT NULL,
        "email" character varying(255) NOT NULL,
        "mot_de_passe" character varying NOT NULL,
        "role" "utilisateur_role_enum" NOT NULL,
        "droits" jsonb,
        CONSTRAINT "PK_utilisateur" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_utilisateur_email" UNIQUE ("email")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "categorie" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "nom" character varying(150) NOT NULL,
        CONSTRAINT "PK_categorie" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_categorie_nom" UNIQUE ("nom")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "ticket" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "titre" character varying(200) NOT NULL,
        "description" text NOT NULL,
        "date_creation" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "date_mise_a_jour" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "etat" "ticket_etat_enum" NOT NULL DEFAULT 'OUVERT',
        "priorite" "ticket_priorite_enum" NOT NULL DEFAULT 'MOYENNE',
        "createur_id" uuid NOT NULL,
        "technicien_assigne_id" uuid,
        "categorie_id" uuid NOT NULL,
        CONSTRAINT "PK_ticket" PRIMARY KEY ("id"),
        CONSTRAINT "FK_ticket_createur"
          FOREIGN KEY ("createur_id") REFERENCES "utilisateur"("id"),
        CONSTRAINT "FK_ticket_technicien"
          FOREIGN KEY ("technicien_assigne_id") REFERENCES "utilisateur"("id"),
        CONSTRAINT "FK_ticket_categorie"
          FOREIGN KEY ("categorie_id") REFERENCES "categorie"("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "commentaire" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "contenu" text NOT NULL,
        "date_creation" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "ticket_id" uuid NOT NULL,
        "auteur_id" uuid NOT NULL,
        CONSTRAINT "PK_commentaire" PRIMARY KEY ("id"),
        CONSTRAINT "FK_commentaire_ticket"
          FOREIGN KEY ("ticket_id") REFERENCES "ticket"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_commentaire_auteur"
          FOREIGN KEY ("auteur_id") REFERENCES "utilisateur"("id")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "piece_jointe" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "nom_fichier" character varying(255) NOT NULL,
        "type_mime" character varying(150) NOT NULL,
        "taille" integer NOT NULL,
        "cle_s3" character varying(1024) NOT NULL,
        "ticket_id" uuid NOT NULL,
        CONSTRAINT "PK_piece_jointe" PRIMARY KEY ("id"),
        CONSTRAINT "FK_piece_jointe_ticket"
          FOREIGN KEY ("ticket_id") REFERENCES "ticket"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "historique_ticket" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "date_action" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "ancien_etat" "ticket_etat_enum" NOT NULL,
        "nouvel_etat" "ticket_etat_enum" NOT NULL,
        "commentaire" text,
        "ticket_id" uuid NOT NULL,
        CONSTRAINT "PK_historique_ticket" PRIMARY KEY ("id"),
        CONSTRAINT "FK_historique_ticket_ticket"
          FOREIGN KEY ("ticket_id") REFERENCES "ticket"("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_ticket_createur" ON "ticket" ("createur_id")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_ticket_technicien" ON "ticket" ("technicien_assigne_id")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_ticket_categorie" ON "ticket" ("categorie_id")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_ticket_etat" ON "ticket" ("etat")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "historique_ticket"`);
    await queryRunner.query(`DROP TABLE "piece_jointe"`);
    await queryRunner.query(`DROP TABLE "commentaire"`);
    await queryRunner.query(`DROP TABLE "ticket"`);
    await queryRunner.query(`DROP TABLE "categorie"`);
    await queryRunner.query(`DROP TABLE "utilisateur"`);

    await queryRunner.query(`DROP TYPE "ticket_priorite_enum"`);
    await queryRunner.query(`DROP TYPE "ticket_etat_enum"`);
    await queryRunner.query(`DROP TYPE "utilisateur_role_enum"`);
  }
}
