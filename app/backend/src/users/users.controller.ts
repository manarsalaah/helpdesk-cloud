import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Put,
  Param,
  Body,
  Req,
  UseGuards,
} from '@nestjs/common';

import { UsersService } from './users.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RoleUtilisateur } from '../database/entities-v2/enums';

import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { AssignCategoriesDto } from './dto/assign-categories.dto';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @Roles(RoleUtilisateur.ADMINISTRATEUR)
  findAll() {
    return this.usersService.findAll();
  }

  @Get('technicians')
  @Roles(RoleUtilisateur.ADMINISTRATEUR)
  findTechnicians() {
    return this.usersService.findTechnicians();
  }

  @Get(':id')
  @Roles(RoleUtilisateur.ADMINISTRATEUR)
  findById(@Param('id') id: string) {
    return this.usersService.findById(id);
  }

  @Post()
  @Roles(RoleUtilisateur.ADMINISTRATEUR)
  create(@Body() dto: CreateUserDto) {
    return this.usersService.create(dto);
  }

  @Patch(':id')
  @Roles(RoleUtilisateur.ADMINISTRATEUR)
  update(
    @Param('id') id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.usersService.update(id, dto);
  }

  @Delete(':id')
  @Roles(RoleUtilisateur.ADMINISTRATEUR)
  remove(
    @Param('id') id: string,
    @Req() req: any,
  ) {
    return this.usersService.remove(id, req.user.id);
  }

  @Put(':id/categories')
  @Roles(RoleUtilisateur.ADMINISTRATEUR)
  assignCategories(
    @Param('id') id: string,
    @Body() dto: AssignCategoriesDto,
  ) {
    return this.usersService.assignCategories(id, dto.categorieIds);
  }
}