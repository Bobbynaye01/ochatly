import { MemberRole } from '@prisma/client';
import { io, Socket } from 'socket.io-client';
import request from 'supertest';
import {
  befriend,
  createApp,
  Ctx,
  newClientId,
  seedTree,
  signUp,
  TestUser,
} from './helpers';

let ctx: Ctx;
const http = () => ctx.app.getHttpServer();
const as = (u: TestUser) => ({ Authorization: `Bearer ${u.token}` });

beforeAll(async () => {
  ctx = await createApp();
});

afterAll(async () => {
  await ctx.app.close();
});

describe('Comptes', () => {
  it('refuse les e-mails hors @supnum.mr', async () => {
    const res = await request(http())
      .post('/auth/register')
      .send({
        email: 'a@gmail.com',
        password: 'motdepasse1',
        displayName: 'Ahmed',
      })
      .expect(400);
    expect(res.body.message).toBe('EMAIL_DOMAIN_NOT_ALLOWED');
  });

  it("bloque la connexion tant que l'e-mail n'est pas vérifié, puis compte les essais", async () => {
    const email = 'nonverifie@supnum.mr';
    await request(http())
      .post('/auth/register')
      .send({ email, password: 'motdepasse1', displayName: 'NV' })
      .expect(201);
    const login = await request(http())
      .post('/auth/login')
      .send({ email, password: 'motdepasse1' })
      .expect(403);
    expect(login.body.message).toBe('EMAIL_NOT_VERIFIED');

    const real = ctx.mail.codes.get(email)!;
    const wrong = real === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      await request(http())
        .post('/auth/verify-email')
        .send({ email, code: wrong })
        .expect(400);
    }
    // Après 5 erreurs, même le bon code est refusé : il faut en demander un nouveau.
    const locked = await request(http())
      .post('/auth/verify-email')
      .send({ email, code: real })
      .expect(400);
    expect(locked.body.message).toBe('CODE_EXPIRED');
  });

  it('renouvelle le jeton une seule fois, et la déconnexion coupe l’accès', async () => {
    const u = await signUp(ctx);
    const r1 = await request(http())
      .post('/auth/refresh')
      .send({ refreshToken: u.refreshToken })
      .expect(200);
    await request(http())
      .post('/auth/refresh')
      .send({ refreshToken: u.refreshToken })
      .expect(401);

    const token = r1.body.accessToken as string;
    await request(http())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(204);
    await request(http())
      .get('/users/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  it('ne renvoie jamais le mot de passe ni l’e-mail des autres', async () => {
    const a = await signUp(ctx, 'Aicha');
    const b = await signUp(ctx, 'Brahim');
    const res = await request(http())
      .get(`/users/${b.id}`)
      .set(as(a))
      .expect(200);
    expect(res.body.email).toBeUndefined();
    expect(res.body.passwordHash).toBeUndefined();
  });
});

describe('Amis et blocage', () => {
  it('une demande croisée devient une amitié ; un blocage efface tout', async () => {
    const a = await signUp(ctx, 'Amadou');
    const b = await signUp(ctx, 'Binta');
    await befriend(ctx, a, b);
    const friends = await request(http())
      .get('/friends')
      .set(as(a))
      .expect(200);
    expect(friends.body.map((f: { id: string }) => f.id)).toEqual([b.id]);

    await request(http()).post(`/blocks/${a.id}`).set(as(b)).expect(204);
    await request(http()).get(`/users/${b.id}`).set(as(a)).expect(404);
    const after = await request(http()).get('/friends').set(as(a)).expect(200);
    expect(after.body).toEqual([]);
    const dm = await request(http())
      .post('/conversations/direct')
      .set(as(a))
      .send({ userId: b.id })
      .expect(404);
    expect(dm.body.message).toBe('USER_NOT_FOUND');
  });

  it('le blocage empêche d’écrire dans une conversation déjà ouverte', async () => {
    const a = await signUp(ctx);
    const b = await signUp(ctx);
    const conv = await request(http())
      .post('/conversations/direct')
      .set(as(a))
      .send({ userId: b.id })
      .expect(200);
    await request(http()).post(`/blocks/${a.id}`).set(as(b)).expect(204);
    const res = await request(http())
      .post(`/conversations/${conv.body.id}/messages`)
      .set(as(a))
      .send({ clientId: newClientId(), body: 'salut' })
      .expect(403);
    expect(res.body.message).toBe('BLOCKED');
  });
});

describe('Messages', () => {
  let a: TestUser;
  let b: TestUser;
  let convId: string;

  beforeAll(async () => {
    a = await signUp(ctx, 'Aminetou');
    b = await signUp(ctx, 'Babacar');
    const res = await request(http())
      .post('/conversations/direct')
      .set(as(a))
      .send({ userId: b.id })
      .expect(200);
    convId = res.body.id;
  });

  it('ouvrir deux fois une conversation privée renvoie la même', async () => {
    const res = await request(http())
      .post('/conversations/direct')
      .set(as(b))
      .send({ userId: a.id })
      .expect(200);
    expect(res.body.id).toBe(convId);
  });

  it('un renvoi après coupure ne crée pas de doublon', async () => {
    const clientId = newClientId();
    const send = () =>
      request(http())
        .post(`/conversations/${convId}/messages`)
        .set(as(a))
        .send({ clientId, body: 'Bonjour' })
        .expect(201);
    const first = await send();
    const second = await send();
    expect(first.body.duplicate).toBe(false);
    expect(second.body.duplicate).toBe(true);
    expect(second.body.message.id).toBe(first.body.message.id);
  });

  it('les envois simultanés reçoivent des numéros d’ordre continus et uniques', async () => {
    const before = await request(http())
      .get('/conversations')
      .set(as(a))
      .expect(200);
    const start = before.body.find((c: { id: string }) => c.id === convId)
      .lastSeq as number;
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        request(http())
          .post(`/conversations/${convId}/messages`)
          .set(as(i % 2 ? a : b))
          .send({ clientId: newClientId(), body: `m${i}` })
          .expect(201),
      ),
    );
    const seqs = results
      .map((r) => r.body.message.seq as number)
      .sort((x, y) => x - y);
    expect(seqs).toEqual(Array.from({ length: 10 }, (_, i) => start + 1 + i));
  });

  it('la synchronisation ne renvoie que ce qui manque', async () => {
    const all = await request(http())
      .get(`/conversations/${convId}/messages`)
      .set(as(b))
      .expect(200);
    const lastSeq = all.body.at(-1).seq as number;
    const missing = await request(http())
      .get(`/conversations/${convId}/messages?afterSeq=${lastSeq - 3}`)
      .set(as(b))
      .expect(200);
    expect(missing.body.map((m: { seq: number }) => m.seq)).toEqual([
      lastSeq - 2,
      lastSeq - 1,
      lastSeq,
    ]);
  });

  it('les non-lus baissent quand on lit', async () => {
    // Envoyer vaut lecture : c'est A qui écrit en dernier pour que B ait du non-lu.
    await request(http())
      .post(`/conversations/${convId}/messages`)
      .set(as(a))
      .send({ clientId: newClientId(), body: 'tu es là ?' })
      .expect(201);
    const list = await request(http())
      .get('/conversations')
      .set(as(b))
      .expect(200);
    const conv = list.body.find((c: { id: string }) => c.id === convId);
    expect(conv.unread).toBeGreaterThan(0);
    await request(http())
      .post(`/conversations/${convId}/read`)
      .set(as(b))
      .send({ seq: conv.lastSeq })
      .expect(200);
    const after = await request(http())
      .get('/conversations')
      .set(as(b))
      .expect(200);
    expect(after.body.find((c: { id: string }) => c.id === convId).unread).toBe(
      0,
    );
  });

  it('un non-membre ne peut ni lire ni écrire, même en connaissant l’identifiant', async () => {
    const intrus = await signUp(ctx, 'Intrus');
    await request(http())
      .get(`/conversations/${convId}/messages`)
      .set(as(intrus))
      .expect(404);
    await request(http())
      .post(`/conversations/${convId}/messages`)
      .set(as(intrus))
      .send({ clientId: newClientId(), body: 'coucou' })
      .expect(404);
  });

  it('un message supprimé garde sa place mais perd son contenu', async () => {
    const sent = await request(http())
      .post(`/conversations/${convId}/messages`)
      .set(as(a))
      .send({ clientId: newClientId(), body: 'oups' })
      .expect(201);
    await request(http())
      .delete(`/messages/${sent.body.message.id}`)
      .set(as(b))
      .expect(403);
    await request(http())
      .delete(`/messages/${sent.body.message.id}`)
      .set(as(a))
      .expect(204);
    const msgs = await request(http())
      .get(
        `/conversations/${convId}/messages?afterSeq=${sent.body.message.seq - 1}`,
      )
      .set(as(b))
      .expect(200);
    expect(msgs.body[0].body).toBeNull();
    expect(msgs.body[0].deletedAt).not.toBeNull();
  });

  it('un groupe ne peut contenir que des amis du créateur', async () => {
    const c = await signUp(ctx);
    const refused = await request(http())
      .post('/conversations/group')
      .set(as(a))
      .send({ title: 'Projet', memberIds: [c.id] })
      .expect(403);
    expect(refused.body.message).toBe('GROUP_MEMBERS_MUST_BE_FRIENDS');
    await befriend(ctx, a, c);
    await request(http())
      .post('/conversations/group')
      .set(as(a))
      .send({ title: 'Projet', memberIds: [c.id] })
      .expect(201);
  });
});

describe('Communautés', () => {
  let tree: Awaited<ReturnType<typeof seedTree>>;
  let etu: TestUser;
  let admin: TestUser;
  let delegue: TestUser;
  const convOf = async (unitId: string) =>
    (await ctx.prisma.conversation.findUniqueOrThrow({ where: { unitId } })).id;

  beforeAll(async () => {
    tree = await seedTree(ctx.prisma);
    etu = await signUp(ctx, 'Étudiant RSS');
    delegue = await signUp(ctx, 'Délégué');
    admin = await signUp(ctx, 'Admin SupNum');
    // Le premier admin est nommé directement en base (script d'administration).
    await ctx.prisma.membership.create({
      data: { userId: admin.id, unitId: tree.root.id, role: MemberRole.ADMIN },
    });
  });

  it('rejoindre sa promo donne accès à la promo, la filière et l’établissement', async () => {
    await request(http())
      .post('/communities/join')
      .set(as(etu))
      .send({ unitId: tree.promo.id })
      .expect(201);
    const list = await request(http())
      .get('/conversations')
      .set(as(etu))
      .expect(200);
    const paths = list.body
      .map((c: { unitPath: string | null }) => c.unitPath)
      .sort();
    expect(paths).toEqual(['supnum', 'supnum.rss', 'supnum.rss.promo2028']);
    await request(http())
      .post('/communities/join')
      .set(as(etu))
      .send({ unitId: tree.promo.id })
      .expect(409);
  });

  it('on ne peut rejoindre qu’une promotion, pas une filière', async () => {
    const res = await request(http())
      .post('/communities/join')
      .set(as(delegue))
      .send({ unitId: tree.rss.id })
      .expect(400);
    expect(res.body.message).toBe('NOT_A_PROMOTION');
  });

  it('l’alias @RSS-L2 pointe vers la promotion stable', async () => {
    const res = await request(http())
      .get('/communities/alias/@RSS-L2')
      .set(as(etu))
      .expect(200);
    expect(res.body.id).toBe(tree.promo.id);
  });

  it('discussion libre dans la promo, annonces réservées dans la filière', async () => {
    await request(http())
      .post(`/conversations/${await convOf(tree.promo.id)}/messages`)
      .set(as(etu))
      .send({ clientId: newClientId(), body: 'Qui a le cours de réseaux ?' })
      .expect(201);
    const res = await request(http())
      .post(`/conversations/${await convOf(tree.rss.id)}/messages`)
      .set(as(etu))
      .send({ clientId: newClientId(), body: 'test' })
      .expect(403);
    expect(res.body.message).toBe('ANNOUNCEMENTS_ONLY');
    // L'app le sait d'avance et masque la zone de saisie.
    const detail = await request(http())
      .get(`/conversations/${await convOf(tree.rss.id)}`)
      .set(as(etu))
      .expect(200);
    expect(detail.body).toMatchObject({ canPost: false, canModerate: false });
    const msgs = await request(http())
      .get(`/conversations/${await convOf(tree.promo.id)}/messages`)
      .set(as(etu))
      .expect(200);
    expect(msgs.body[0].sender).toEqual({
      id: etu.id,
      displayName: 'Étudiant RSS',
    });
  });

  it('seul un admin nomme un délégué ; le délégué épingle les annonces', async () => {
    await request(http())
      .post('/communities/join')
      .set(as(delegue))
      .send({ unitId: tree.promo.id })
      .expect(201);
    await request(http())
      .put(`/communities/${tree.promo.id}/members/${delegue.id}/role`)
      .set(as(etu))
      .send({ role: 'DELEGATE' })
      .expect(403);
    await request(http())
      .put(`/communities/${tree.promo.id}/members/${delegue.id}/role`)
      .set(as(admin))
      .send({ role: 'DELEGATE' })
      .expect(200);

    const promoConv = await convOf(tree.promo.id);
    const annonce = await request(http())
      .post(`/conversations/${promoConv}/messages`)
      .set(as(delegue))
      .send({ clientId: newClientId(), body: 'Examen lundi 8h, salle 3' })
      .expect(201);
    await request(http())
      .post(`/messages/${annonce.body.message.id}/pin`)
      .set(as(etu))
      .expect(403);
    await request(http())
      .post(`/messages/${annonce.body.message.id}/pin`)
      .set(as(delegue))
      .expect(200);
    const detail = await request(http())
      .get(`/conversations/${promoConv}`)
      .set(as(etu))
      .expect(200);
    expect(detail.body.pinned[0].body).toBe('Examen lundi 8h, salle 3');
  });

  it('un admin d’établissement voit les signalements, pas un étudiant', async () => {
    await request(http())
      .post('/reports')
      .set(as(etu))
      .send({ targetType: 'USER', targetId: delegue.id, reason: 'test' })
      .expect(201);
    await request(http()).get('/reports').set(as(etu)).expect(403);
    const res = await request(http())
      .get('/reports')
      .set(as(admin))
      .expect(200);
    expect(res.body).toHaveLength(1);
  });
});

describe('Temps réel', () => {
  const sockets: Socket[] = [];
  const connect = (token?: string) =>
    new Promise<Socket>((resolve, reject) => {
      const s = io(ctx.url, {
        auth: token ? { token } : {},
        transports: ['websocket'],
        reconnection: false,
      });
      sockets.push(s);
      s.once('ready', () => resolve(s));
      s.once('disconnect', () => reject(new Error('disconnected')));
    });

  afterAll(() => sockets.forEach((s) => s.disconnect()));

  it('refuse une connexion sans jeton valide', async () => {
    await expect(connect('pas-un-jeton')).rejects.toThrow('disconnected');
  });

  it('un message envoyé par le socket arrive en direct chez l’autre', async () => {
    const a = await signUp(ctx, 'Sidi');
    const b = await signUp(ctx, 'Mariem');
    const conv = await request(http())
      .post('/conversations/direct')
      .set(as(a))
      .send({ userId: b.id })
      .expect(200);
    const sa = await connect(a.token);
    const sb = await connect(b.token);

    const received = new Promise<{ body: string; seq: number }>((resolve) =>
      sb.once('message:new', resolve),
    );
    const ack = (await sa.emitWithAck('message:send', {
      conversationId: conv.body.id,
      clientId: newClientId(),
      body: 'Salam',
    })) as { ok: boolean; message: { seq: number } };
    expect(ack.ok).toBe(true);
    const msg = await received;
    expect(msg.body).toBe('Salam');
    expect(msg.seq).toBe(ack.message.seq);

    const typing = new Promise((resolve) => sa.once('typing', resolve));
    await sb.emitWithAck('typing', {
      conversationId: conv.body.id,
      typing: true,
    });
    await expect(typing).resolves.toMatchObject({ userId: b.id, typing: true });
  });

  it('le socket refuse d’écrire dans une conversation dont on n’est pas membre', async () => {
    const a = await signUp(ctx);
    const b = await signUp(ctx);
    const intrus = await signUp(ctx);
    const conv = await request(http())
      .post('/conversations/direct')
      .set(as(a))
      .send({ userId: b.id })
      .expect(200);
    const s = await connect(intrus.token);
    const ack = (await s.emitWithAck('message:send', {
      conversationId: conv.body.id,
      clientId: newClientId(),
      body: 'je ne devrais pas',
    })) as { ok: boolean; error: string };
    expect(ack).toEqual({ ok: false, error: 'CONVERSATION_NOT_FOUND' });
  });
});
