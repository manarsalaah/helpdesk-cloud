
import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { Utilisateur } from '../database/entities-v2/utilisateur.entity';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(Utilisateur)
    private readonly userRepo: Repository<Utilisateur>,
    private readonly jwtService: JwtService,
    private readonly notifications: NotificationsService,
  ) {}

  async validateUser(email: string, password: string): Promise<Utilisateur> {
    const user = await this.userRepo
      .createQueryBuilder('user')
      .addSelect('user.motDePasse')
      .where('user.email = :email', { email })
      .getOne();

    console.log('Utilisateur trouvé :', !!user);
    console.log('Mot de passe récupéré :', !!user?.motDePasse);

    if (!user || !user.motDePasse) {
      throw new UnauthorizedException('Utilisateur ou mot de passe introuvable');
    }

    const isValid = await bcrypt.compare(password, user.motDePasse);

    if (!isValid) {
      throw new UnauthorizedException('Identifiants invalides');
    }

    return user;
  }

  async login(user: Utilisateur) {
    const payload = {
      sub: user.id,
      email: user.email,
      role: user.role,
    };

    // Abonne l'utilisateur aux notifications mail (idempotent, non bloquant).
    this.notifications.registerRecipient(user.email);

    return {
      accessToken: this.jwtService.sign(payload),
      user: this.toSafeUser(user),
    };
  }

  toSafeUser(user: Utilisateur) {
    return {
      id: user.id,
      nom: user.nom,
      email: user.email,
      role: user.role,
      droits: user.droits,
    };
  }
}
