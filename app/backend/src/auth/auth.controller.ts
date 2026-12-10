
import { Controller, Post, Body, Get, UseGuards } from '@nestjs/common';import { AuthService } from './auth.service';
import { Public } from './decorators/public.decorator';
import { CurrentUser } from './decorators/current-user.decorator';
import { Utilisateur } from '../database/entities-v2/utilisateur.entity';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  async login(@Body() body: { email: string; password: string }) {
    const user = await this.authService.validateUser(
      body.email,
      body.password,
    );

    return this.authService.login(user);
  }

  @Post('logout')
  logout() {
    return { message: 'Déconnexion réussie' };
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  getMe(@CurrentUser() user: Utilisateur) {
    return this.authService.toSafeUser(user);
  }
}
