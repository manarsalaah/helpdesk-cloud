import 'dotenv/config';
import * as bcrypt from 'bcryptjs';
import dataSource from './data-source';
import { Utilisateur } from './entities-v2/utilisateur.entity';
import { Categorie } from './entities-v2/categorie.entity';
import { RoleUtilisateur } from './entities-v2/enums';

const BOOTSTRAP_LOCK_ID = 7249103;

const DEFAULT_CATEGORIES = [
  'Reseau & Wi-Fi',
  'Materiel & Postes',
  'Logiciels & Acces',
  'Messagerie & Collaboration',
  'Cloud & Infrastructure',
];

async function bootstrapDatabase(): Promise<void> {
  await dataSource.initialize();

  let lockAcquired = false;
  try {
    await dataSource.query('SELECT pg_advisory_lock($1)', [BOOTSTRAP_LOCK_ID]);
    lockAcquired = true;

    const applied = await dataSource.runMigrations();
    console.log(`Migrations applied: ${applied.length}`);

    const userRepo = dataSource.getRepository(Utilisateur);
    const adminCount = await userRepo.count({
      where: { role: RoleUtilisateur.ADMINISTRATEUR },
    });

    if (adminCount === 0) {
      const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
      const password = process.env.ADMIN_PASSWORD;
      const nom = process.env.ADMIN_NAME?.trim() || 'Administrateur HelpDesk';

      if (email && password && password.length >= 12) {
        const hashedPassword = await bcrypt.hash(password, 12);
        await userRepo.save(
          userRepo.create({
            nom,
            email,
            motDePasse: hashedPassword,
            role: RoleUtilisateur.ADMINISTRATEUR,
            droits: null,
          }),
        );
        console.log(`Initial administrator account created for ${email}`);
      } else {
        console.log(
          'No administrator found and ADMIN_EMAIL/ADMIN_PASSWORD not set; skipping admin seed.',
        );
      }
    }

    const categoryRepo = dataSource.getRepository(Categorie);
    const categoryCount = await categoryRepo.count();
    if (categoryCount === 0) {
      for (const nom of DEFAULT_CATEGORIES) {
        await categoryRepo.save(categoryRepo.create({ nom }));
      }
      console.log(`Seeded ${DEFAULT_CATEGORIES.length} default categories.`);
    }
  } finally {
    if (lockAcquired && dataSource.isInitialized) {
      await dataSource
        .query('SELECT pg_advisory_unlock($1)', [BOOTSTRAP_LOCK_ID])
        .catch(() => undefined);
    }
    if (dataSource.isInitialized) {
      await dataSource.destroy();
    }
  }
}

bootstrapDatabase().catch((error) => {
  console.error('Database bootstrap failed:', error);
  process.exitCode = 1;
});
