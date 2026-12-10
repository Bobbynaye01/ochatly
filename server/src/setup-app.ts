import { INestApplication, ValidationPipe } from '@nestjs/common';

/** Réglages communs à l'app réelle et aux tests. */
export function setupApp(app: INestApplication) {
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  // L'app mobile n'a pas besoin de CORS ; seul l'aperçu web (Expo) en a besoin.
  app.enableCors({
    origin: (process.env.CORS_ORIGINS ?? 'http://localhost:8081')
      .split(',')
      .map((o) => o.trim()),
  });
  // En-têtes de sécurité de base (l'API ne renvoie que du JSON et des médias).
  app.use(
    (
      _req: unknown,
      res: { setHeader(k: string, v: string): void },
      next: () => void,
    ) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader(
        'Permissions-Policy',
        'camera=(self), microphone=(self), geolocation=()',
      );
      next();
    },
  );
  app.enableShutdownHooks();
}
