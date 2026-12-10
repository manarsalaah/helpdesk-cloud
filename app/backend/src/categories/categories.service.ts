
import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Categorie } from '../database/entities-v2/categorie.entity';
import { Ticket } from '../database/entities-v2/ticket.entity';

@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(Categorie)
    private readonly categoryRepo: Repository<Categorie>,
  ) {}

  findAll() {
    return this.categoryRepo.find({
      order: { nom: 'ASC' },
    });
  }

  async findOne(id: string) {
    const category = await this.categoryRepo.findOne({
      where: { id },
    });

    if (!category) {
      throw new NotFoundException('Catégorie introuvable');
    }

    return category;
  }

  async create(data: { nom: string }) {
    const existing = await this.categoryRepo.findOne({
      where: { nom: data.nom },
    });

    if (existing) {
      throw new ConflictException('Cette catégorie existe déjà');
    }

    return this.categoryRepo.save(
      this.categoryRepo.create({ nom: data.nom }),
    );
  }

  async update(id: string, data: { nom?: string }) {
    const category = await this.findOne(id);

    if (data.nom && data.nom !== category.nom) {
      const existing = await this.categoryRepo.findOne({
        where: { nom: data.nom },
      });

      if (existing) {
        throw new ConflictException('Cette catégorie existe déjà');
      }
    }

    if (data.nom !== undefined) {
      category.nom = data.nom;
    }

    return this.categoryRepo.save(category);
  }

  async remove(id: string) {
    const category = await this.findOne(id);

    const ticketsCount = await this.categoryRepo.manager
      .getRepository(Ticket)
      .count({
        where: { categorie: { id } },
      });

    if (ticketsCount > 0) {
      throw new ConflictException(
        'Impossible de supprimer une catégorie utilisée par des tickets',
      );
    }

    await this.categoryRepo.remove(category);

    return { message: 'Catégorie supprimée' };
  }
}
