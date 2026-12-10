import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';
import { existsSync } from 'fs';
import { join, resolve } from 'path';
import { AppModule } from './app.module';
import { setupApp } from './setup-app';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // Derrière un proxy HTTPS (Caddy, Render, Railway…) : vraie IP pour les limites de débit.
  app.set('trust proxy', 1);
  // Production : l'API vit sous /api, la PWA est servie à la racine par le même serveur.
  const prefix = process.env.API_PREFIX ?? '';
  if (prefix) app.setGlobalPrefix(prefix);
  setupApp(app);

  const web = process.env.WEB_DIST ? resolve(process.env.WEB_DIST) : null;
  // Il faut un préfixe d'API, sinon la page d'accueil masquerait les routes GET de l'API.
  if (web && prefix && existsSync(join(web, 'index.html'))) {
    app.useStaticAssets(web, {
      index: false,
      setHeaders: (res: Response, path: string) => {
        // Le service worker et le manifeste doivent toujours être relus (mises à jour).
        if (/(sw\.js|manifest\.webmanifest|index\.html)$/.test(path)) {
          res.setHeader('Cache-Control', 'no-cache');
        } else if (path.includes('/_expo/static/')) {
          res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
      },
    });
    // Application monopage : toute autre adresse affiche index.html.
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (
        req.method !== 'GET' ||
        (prefix && req.path.startsWith(`/${prefix}`)) ||
        req.path.startsWith('/socket.io')
      ) {
        return next();
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(join(web, 'index.html'));
    });
  }
  await app.listen(process.env.PORT ?? 3000);
}
void bootstrap();
