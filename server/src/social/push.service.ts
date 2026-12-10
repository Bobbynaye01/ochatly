import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as webpush from 'web-push';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Notifications Web Push (VAPID). Désactivées tant que VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY
 * ne sont pas définis : générer la paire avec `npx web-push generate-vapid-keys`.
 */
@Injectable()
export class PushService {
  private readonly log = new Logger(PushService.name);
  readonly publicKey: string | null;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    const pub = config.get<string>('VAPID_PUBLIC_KEY');
    const priv = config.get<string>('VAPID_PRIVATE_KEY');
    this.publicKey = pub && priv ? pub : null;
    if (pub && priv) {
      webpush.setVapidDetails(
        config.get<string>('VAPID_SUBJECT', 'mailto:contact@ochatly.app'),
        pub,
        priv,
      );
    }
  }

  get enabled() {
    return this.publicKey !== null;
  }

  async subscribe(
    userId: string,
    sub: { endpoint: string; p256dh: string; auth: string },
  ) {
    await this.prisma.pushSubscription.upsert({
      where: { endpoint: sub.endpoint },
      create: { ...sub, userId },
      update: { ...sub, userId },
    });
  }

  async unsubscribe(userId: string, endpoint: string) {
    await this.prisma.pushSubscription.deleteMany({
      where: { userId, endpoint },
    });
  }

  /** Envoi en tâche de fond : une erreur de push ne fait jamais échouer la requête. */
  send(userId: string, payload: { title: string; body: string; url: string }) {
    if (!this.enabled) return;
    void (async () => {
      const subs = await this.prisma.pushSubscription.findMany({
        where: { userId },
      });
      for (const s of subs) {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify(payload),
            { TTL: 3600 },
          );
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode;
          // Abonnement expiré ou révoqué par le navigateur.
          if (status === 404 || status === 410) {
            await this.prisma.pushSubscription
              .delete({ where: { endpoint: s.endpoint } })
              .catch(() => undefined);
          } else {
            this.log.warn(`push échoué (${status ?? 'réseau'})`);
          }
        }
      }
    })();
  }
}
