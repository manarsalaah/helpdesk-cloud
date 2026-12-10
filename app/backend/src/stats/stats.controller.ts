
import {
  Controller,
  Get,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';

import { StatsService } from './stats.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Utilisateur } from '../database/entities-v2/utilisateur.entity';
import { RoleUtilisateur } from '../database/entities-v2/enums';

@Controller('stats')
@UseGuards(JwtAuthGuard)
export class StatsController {
  constructor(private readonly statsService: StatsService) {}

  @Get('dashboard')
  getDashboard(@CurrentUser() user: Utilisateur) {
    if (user.role !== RoleUtilisateur.ADMINISTRATEUR) {
      throw new ForbiddenException(
        'Le tableau de bord est réservé à l’administrateur',
      );
    }

    return this.statsService.getDashboardStats();
  }
}
