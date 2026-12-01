import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/decorators/public.decorator';
import { DataSource } from 'typeorm';

@Controller()
export class HealthController {
  constructor(private readonly dataSource: DataSource) {}
  @Public()
  @Get('health')
  health() {
    return { status: 'ok', database: this.dataSource.isInitialized ? 'connected' : 'disconnected', timestamp: new Date().toISOString() };
  }
  @Public()
  @Get('api/health')
  apiHealth() { return this.health(); }
}
