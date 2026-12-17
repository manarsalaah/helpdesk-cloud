import 'dotenv/config';
import { DataSource, DataSourceOptions } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { getDatabaseConfig } from '../src/database/database.config';
import { Utilisateur } from '../src/database/entities-v2/utilisateur.entity';
import { RoleUtilisateur } from '../src/database/entities-v2/enums';

async function createAdmin() {
  const nom = process.env.ADMIN_NAME;
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;

  if (!nom || !email || !password || password.length < 12) {
    throw new Error('Informations manquantes ou mot de passe trop court (12 caractères minimum).');
  }

  const dataSource = new DataSource(
    getDatabaseConfig() as DataSourceOptions,
  );

  try {
    await dataSource.initialize();

    const repo = dataSource.getRepository(Utilisateur);

    const existing = await repo.findOneBy({ email });

    if (existing) {
      throw new Error('Un compte existe déjà avec cette adresse email.');
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const admin = repo.create({
      nom,
      email,
      motDePasse: hashedPassword,
      role: RoleUtilisateur.ADMINISTRATEUR,
      droits: null,
    });

    await repo.save(admin);

    console.log('Compte administrateur créé avec succès.');
    console.log(`Email : ${admin.email}`);
    console.log(`Rôle : ${admin.role}`);
  } finally {
    if (dataSource.isInitialized) {
      await dataSource.destroy();
    }
  }
}

createAdmin().catch((error) => {
  console.error('Erreur :', error.message);
  process.exitCode = 1;
});
