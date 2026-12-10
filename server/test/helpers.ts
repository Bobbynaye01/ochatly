import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { ConversationType, OrgUnitKind } from '@prisma/client';
import { randomUUID } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { MailService } from '../src/auth/mail.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { setupApp } from '../src/setup-app';

/** Remplace l'envoi d'e-mails : les tests lisent le dernier code reçu. */
export class FakeMail {
  codes = new Map<string, string>();
  sendVerificationCode(email: string, code: string) {
    this.codes.set(email, code);
    return Promise.resolve();
  }
}

export interface Ctx {
  app: INestApplication;
  prisma: PrismaService;
  mail: FakeMail;
  url: string;
}

export async function createApp(): Promise<Ctx> {
  const mail = new FakeMail();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(MailService)
    .useValue(mail)
    // Pas de limite de débit pendant les tests.
    .overrideProvider(ThrottlerStorage)
    .useValue({
      increment: () =>
        Promise.resolve({
          totalHits: 1,
          timeToExpire: 60,
          isBlocked: false,
          timeToBlockExpire: 0,
        }),
    })
    .compile();
  const app = moduleRef.createNestApplication();
  setupApp(app);
  await app.listen(0, '127.0.0.1');
  const prisma = app.get(PrismaService);
  await resetDb(prisma);
  return { app, prisma, mail, url: await app.getUrl() };
}

export async function resetDb(prisma: PrismaService) {
  // Garde-fou : ne jamais vider une base qui n'est pas une base de test.
  const [{ db }] = await prisma.$queryRaw<
    { db: string }[]
  >`SELECT current_database() AS db`;
  if (!db.endsWith('_test')) {
    throw new Error(
      `Refus de vider la base « ${db} » : les tests exigent une base *_test.`,
    );
  }
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  const list = tables.map((t) => `"${t.tablename}"`).join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE ${list} CASCADE`);
}

export interface TestUser {
  id: string;
  email: string;
  token: string;
  refreshToken: string;
}

let counter = 0;

export async function signUp(ctx: Ctx, name = 'Étudiant'): Promise<TestUser> {
  const email = `etu${Date.now()}${counter++}@supnum.mr`;
  const http = ctx.app.getHttpServer();
  await request(http)
    .post('/auth/register')
    .send({ email, password: 'motdepasse1', displayName: name })
    .expect(201);
  const res = await request(http)
    .post('/auth/verify-email')
    .send({ email, code: ctx.mail.codes.get(email), deviceName: 'test' })
    .expect(201);
  const body = res.body as { accessToken: string; refreshToken: string };
  const me = await request(http)
    .get('/users/me')
    .set('Authorization', `Bearer ${body.accessToken}`)
    .expect(200);
  return {
    id: (me.body as { id: string }).id,
    email,
    token: body.accessToken,
    refreshToken: body.refreshToken,
  };
}

export async function befriend(ctx: Ctx, a: TestUser, b: TestUser) {
  const http = ctx.app.getHttpServer();
  await request(http)
    .post(`/friends/${b.id}`)
    .set('Authorization', `Bearer ${a.token}`)
    .expect(201);
  await request(http)
    .post(`/friends/${a.id}`)
    .set('Authorization', `Bearer ${b.token}`)
    .expect(201);
}

/** Petit arbre : supnum > rss > promo2028, chacun avec sa conversation de communauté. */
export async function seedTree(prisma: PrismaService) {
  const mk = async (
    kind: OrgUnitKind,
    path: string,
    parentId: string | null,
  ) => {
    const u = await prisma.orgUnit.create({
      data: { kind, slug: path.split('.').pop()!, name: path, path, parentId },
    });
    await prisma.conversation.create({
      data: { type: ConversationType.COMMUNITY, unitId: u.id, title: path },
    });
    return u;
  };
  const root = await mk(OrgUnitKind.INSTITUTION, 'supnum', null);
  const rss = await mk(OrgUnitKind.PROGRAM, 'supnum.rss', root.id);
  const promo = await mk(OrgUnitKind.PROMOTION, 'supnum.rss.promo2028', rss.id);
  await prisma.orgAlias.create({ data: { alias: 'RSS-L2', unitId: promo.id } });
  return { root, rss, promo };
}

export const newClientId = () => randomUUID();
