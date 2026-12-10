
import { SetMetadata } from '@nestjs/common';
import { RoleUtilisateur } from '../../database/entities-v2/enums';

export const ROLES_KEY = 'roles';

export const Roles = (...roles: RoleUtilisateur[]) =>
  SetMetadata(ROLES_KEY, roles);
