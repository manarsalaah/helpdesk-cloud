import 'dotenv/config';
import { Client } from 'pg';
import * as bcrypt from 'bcryptjs';
import dataSource from '../src/database/data-source';
import { Utilisateur } from '../src/database/entities-v2/utilisateur.entity';
import { Categorie } from '../src/database/entities-v2/categorie.entity';
import { RoleUtilisateur } from '../src/database/entities-v2/enums';

const LOCK_ID = '724190326';
const DEFAULT_CATEGORIES = [
  'Réseau', 'Matériel', 'Logiciel', 'Messagerie', 'Accès et comptes',
];

async function bootstrap(): Promise<void> {
  const lockClient = new Client({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 5432),
    user: process.env.DB_USER || process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'helpdesk',
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
  });
  let initialized = false;
  let locked = false;
  try {
    await lockClient.connect();
    await lockClient.query(`SELECT pg_advisory_lock(${LOCK_ID}::bigint)`);
    locked = true;

    await dataSource.initialize();
    initialized = true;
    const migrations = await dataSource.runMigrations({ transaction: 'each' });
    console.log(`Migrations appliquées: ${migrations.length}`);

    const categoryRepo = dataSource.getRepository(Categorie);
    for (const nom of DEFAULT_CATEGORIES) {
      const exists = await categoryRepo.findOne({ where: { nom } });
      if (!exists) await categoryRepo.save(categoryRepo.create({ nom }));
    }

    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;
    const nom = process.env.ADMIN_NAME?.trim() || 'Administrateur HelpDesk';
    if (!email || !password || password.length < 12) {
      throw new Error('Secret administrateur absent ou mot de passe inférieur à 12 caractères.');
    }
    const userRepo = dataSource.getRepository(Utilisateur);
    const existing = await userRepo.findOne({ where: { email } });
    if (!existing) {
      const motDePasse = await bcrypt.hash(password, 12);
      await userRepo.save(userRepo.create({
        nom,
        email,
        motDePasse,
        role: RoleUtilisateur.ADMINISTRATEUR,
        droits: null,
      }));
      console.log(`Compte administrateur initialisé: ${email}`);
    } else {
      console.log(`Compte administrateur déjà présent: ${email}`);
    }
    console.log(`Catégories disponibles: ${DEFAULT_CATEGORIES.length}`);
  } finally {
    if (initialized) await dataSource.destroy();
    if (locked) await lockClient.query(`SELECT pg_advisory_unlock(${LOCK_ID}::bigint)`);
    await lockClient.end();
  }
}

bootstrap().catch((error) => {
  console.error('Échec du bootstrap DB:', error?.message || error);
  process.exit(1);
});
