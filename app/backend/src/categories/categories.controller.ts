
import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
} from '@nestjs/common';
import { CategoriesService } from './categories.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RoleUtilisateur } from '../database/entities-v2/enums';

@Controller('categories')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  findAll() {
    return this.categoriesService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.categoriesService.findOne(id);
  }

  @Post()
  @Roles(RoleUtilisateur.ADMINISTRATEUR)
  create(@Body() body: { nom: string }) {
    return this.categoriesService.create(body);
  }

  @Patch(':id')
  @Roles(RoleUtilisateur.ADMINISTRATEUR)
  update(
    @Param('id') id: string,
    @Body() body: { nom?: string },
  ) {
    return this.categoriesService.update(id, body);
  }

  @Delete(':id')
  @Roles(RoleUtilisateur.ADMINISTRATEUR)
  remove(@Param('id') id: string) {
    return this.categoriesService.remove(id);
  }
}
