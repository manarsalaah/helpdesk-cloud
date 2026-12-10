import 'dotenv/config';
import { Client } from 'pg';

async function main() {
  const c = new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    ssl: process.env.DB_SSL === 'true'
      ? { rejectUnauthorized: false }
      : false
  });

  try {
    await c.connect();

    console.log('\n--- NOUVEAUX ETATS ---');
    const enums = await c.query(`
      SELECT enumlabel
      FROM pg_enum
      WHERE enumtypid = 'ticket_etat_enum'::regtype
      ORDER BY enumsortorder
    `);
    console.table(enums.rows);

    console.log('\n--- TABLE TECHNICIEN_CATEGORIE ---');
    const table = await c.query(`
      SELECT column_name, data_type
      FROM information_schema.columns
      WHERE table_name = 'technicien_categorie'
      ORDER BY ordinal_position
    `);
    console.table(table.rows);

    console.log('\n--- DONNEES EXISTANTES ---');
    const counts = await c.query(`
      SELECT 'utilisateur' AS table_name, COUNT(*) AS total FROM utilisateur
      UNION ALL
      SELECT 'categorie', COUNT(*) FROM categorie
      UNION ALL
      SELECT 'ticket', COUNT(*) FROM ticket
      UNION ALL
      SELECT 'commentaire', COUNT(*) FROM commentaire
    `);
    console.table(counts.rows);

  } catch (e) {
    console.error('ERREUR :', e);
  } finally {
    await c.end();
  }
}

main();
