import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';

async function bootstrap() {
  const logger = new Logger('HelpDeskBootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.enableCors({ origin: true, credentials: true });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }),
  );
  app.setGlobalPrefix('api', { exclude: ['health'] });

  // Les pièces jointes sont servies uniquement par une route authentifiée.
  // Ne pas exposer directement le dossier uploads comme contenu statique.
  const port = process.env.PORT || 3001;
  await app.listen(port);
  logger.log(`HelpDesk Cloud Backend running on http://localhost:${port}/api`);
  logger.log(`Health check available on http://localhost:${port}/health`);
}
bootstrap();
