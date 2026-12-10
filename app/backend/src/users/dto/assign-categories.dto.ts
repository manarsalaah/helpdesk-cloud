import { IsArray, ArrayUnique, IsUUID } from 'class-validator';

export class AssignCategoriesDto {
  @IsArray()
  @ArrayUnique()
  @IsUUID('4', { each: true })
  categorieIds: string[];
}