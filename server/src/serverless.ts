import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { setupApp } from './setup-app';

/**
 * Hébergement « serverless » (Vercel) : l'API sous /api, sans serveur qui écoute.
 * La PWA est servie par le CDN de Vercel ; le temps réel (Socket.IO) n'est pas disponible.
 */
export async function createHandler() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['error', 'warn'],
  });
  app.set('trust proxy', 1);
  app.setGlobalPrefix(process.env.API_PREFIX || 'api');
  setupApp(app);
  await app.init();
  return app.getHttpAdapter().getInstance() as (
    req: unknown,
    res: unknown,
  ) => void;
}
