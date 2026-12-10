import request from 'supertest';
import { dayOf, flameView } from '../src/conversations/streaks.service';
import {
  befriend,
  createApp,
  Ctx,
  newClientId,
  signUp,
  TestUser,
} from './helpers';

let ctx: Ctx;
const http = () => ctx.app.getHttpServer();
const as = (u: TestUser) => ({ Authorization: `Bearer ${u.token}` });

let alice: TestUser;
let bob: TestUser;
let carol: TestUser;
let convId: string;

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
// En-tête WebM (EBML) : suffit à la vérification de signature.
const WEBM = Buffer.concat([Buffer.from('1a45dfa3', 'hex'), Buffer.alloc(64)]);

const send = (u: TestUser, body: Record<string, unknown>) =>
  request(http())
    .post(`/conversations/${convId}/messages`)
    .set(as(u))
    .send({ clientId: newClientId(), ...body });

beforeAll(async () => {
  ctx = await createApp();
  alice = await signUp(ctx, 'Alice Sow');
  bob = await signUp(ctx, 'Bob Diallo');
  carol = await signUp(ctx, 'Carol Ba');
  await befriend(ctx, alice, bob);
  await befriend(ctx, alice, carol);
  const res = await request(http())
    .post('/conversations/direct')
    .set(as(alice))
    .send({ userId: bob.id })
    .expect(200);
  convId = (res.body as { id: string }).id;
});

afterAll(async () => {
  await ctx.app.close();
});

describe('Flammes', () => {
  it("ne s'allume que quand les deux ont écrit le même jour", async () => {
    await send(alice, { body: 'Salut' }).expect(201);
    await send(alice, { body: 'Tu es là ?' }).expect(201);
    let list = await request(http())
      .get('/conversations')
      .set(as(alice))
      .expect(200);
    let row = (list.body as { id: string; flame: unknown }[]).find(
      (c) => c.id === convId,
    )!;
    expect(row.flame).toBeNull();

    await send(bob, { body: 'Oui !' }).expect(201);
    list = await request(http())
      .get('/conversations')
      .set(as(alice))
      .expect(200);
    row = (
      list.body as { id: string; flame: { days: number; atRisk: boolean } }[]
    ).find((c) => c.id === convId)!;
    expect(row).toMatchObject({ flame: { days: 1, atRisk: false } });
  });

  it('continue le lendemain, s’éteint après un jour manqué (calcul serveur)', async () => {
    const day = 86_400_000;
    const today = dayOf(new Date());
    // Journée d'hier complétée, série de 4 : la flamme est « en danger » aujourd'hui.
    await ctx.prisma.streak.update({
      where: { conversationId: convId },
      data: {
        count: 4,
        best: 4,
        lastDay: new Date(today.getTime() - day),
        pendingDay: null,
      },
    });
    const s = await ctx.prisma.streak.findUniqueOrThrow({
      where: { conversationId: convId },
    });
    expect(flameView(s, alice.id)).toMatchObject({
      days: 4,
      atRisk: true,
      waitingFor: 'both',
    });

    await send(bob, { body: 'Coucou' }).expect(201);
    const mid = await ctx.prisma.streak.findUniqueOrThrow({
      where: { conversationId: convId },
    });
    expect(flameView(mid, alice.id)).toMatchObject({
      days: 4,
      waitingFor: 'me',
    });

    await send(alice, { body: 'Hello' }).expect(201);
    const done = await ctx.prisma.streak.findUniqueOrThrow({
      where: { conversationId: convId },
    });
    expect(done).toMatchObject({ count: 5, best: 5 });

    // Dernier jour complété avant-hier : éteinte.
    expect(
      flameView(
        { ...done, lastDay: new Date(today.getTime() - 2 * day) },
        alice.id,
      ),
    ).toBeNull();
  });

  it("n'existe pas dans les groupes", async () => {
    const g = await request(http())
      .post('/conversations/group')
      .set(as(alice))
      .send({ title: 'Team', memberIds: [bob.id, carol.id] })
      .expect(201);
    const list = await request(http())
      .get('/conversations')
      .set(as(alice))
      .expect(200);
    const row = (list.body as { id: string; flame: unknown }[]).find(
      (c) => c.id === (g.body as { id: string }).id,
    )!;
    expect(row.flame).toBeNull();
  });
});

describe('Messages enrichis', () => {
  it('envoie une photo avec dimensions et refuse un fichier d’un autre', async () => {
    const up = await request(http())
      .post('/media')
      .set(as(alice))
      .attach('file', PNG, { filename: 'a.png', contentType: 'image/png' })
      .expect(201);
    const key = (up.body as { key: string }).key;
    const res = await send(alice, {
      type: 'IMAGE',
      mediaKey: key,
      meta: { width: 1, height: 1 },
    }).expect(201);
    expect(res.body).toMatchObject({
      message: {
        type: 'IMAGE',
        mediaUrl: `/media/${key}`,
        meta: { width: 1, height: 1 },
      },
    });
    await send(bob, { type: 'IMAGE', mediaKey: key }).expect(400);
    await send(alice, { type: 'VIDEO', mediaKey: key }).expect(400);
  });

  it('envoie un vocal (audio/webm;codecs=opus) avec sa forme d’onde', async () => {
    const up = await request(http())
      .post('/media')
      .set(as(bob))
      .attach('file', WEBM, {
        filename: 'v.weba',
        contentType: 'audio/webm;codecs=opus',
      })
      .expect(201);
    expect(up.body).toMatchObject({ type: 'audio' });
    const res = await send(bob, {
      type: 'VOICE',
      mediaKey: (up.body as { key: string }).key,
      meta: { durationSec: 3.4, waveform: [0.1, 0.8, 0.5] },
    }).expect(201);
    expect(res.body).toMatchObject({
      message: { type: 'VOICE', meta: { durationSec: 3.4 } },
    });
  });

  it('réagit (une réaction par personne), cite, et masque un message éphémère expiré', async () => {
    const first = await send(alice, { body: 'On se voit à 20 h' }).expect(201);
    const id = (first.body as { message: { id: string } }).message.id;
    await request(http())
      .post(`/messages/${id}/reaction`)
      .set(as(bob))
      .send({ emoji: '🔥' })
      .expect(200);
    const r = await request(http())
      .post(`/messages/${id}/reaction`)
      .set(as(bob))
      .send({ emoji: '😂' })
      .expect(200);
    expect((r.body as { reactions: unknown[] }).reactions).toEqual([
      { emoji: '😂', userId: bob.id },
    ]);
    await request(http())
      .post(`/messages/${id}/reaction`)
      .set(as(carol))
      .send({ emoji: '❤️' })
      .expect(404);

    const reply = await send(bob, { body: 'Ok !', replyToId: id }).expect(201);
    expect(reply.body).toMatchObject({
      message: {
        replyTo: { id, senderName: 'Alice Sow', body: 'On se voit à 20 h' },
      },
    });

    const eph = await send(alice, { body: 'secret', ephemeralSec: 10 }).expect(
      201,
    );
    const ephId = (eph.body as { message: { id: string } }).message.id;
    await ctx.prisma.message.update({
      where: { id: ephId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const msgs = await request(http())
      .get(`/conversations/${convId}/messages`)
      .set(as(bob))
      .expect(200);
    const gone = (
      msgs.body as { id: string; body: string | null; expired: boolean }[]
    ).find((m) => m.id === ephId)!;
    expect(gone).toMatchObject({ body: null, expired: true });
  });

  it('refuse un message texte vide', async () => {
    await send(alice, { body: '   ' }).expect(400);
  });
});

describe('Stories', () => {
  let storyId: string;

  it('publie une story visible par les amis seulement, pendant 24 h', async () => {
    const up = await request(http())
      .post('/media')
      .set(as(alice))
      .attach('file', PNG, { filename: 's.png', contentType: 'image/png' })
      .expect(201);
    const res = await request(http())
      .post('/stories')
      .set(as(alice))
      .send({
        mediaKey: (up.body as { key: string }).key,
        caption: 'Pause bien méritée',
        location: 'Alger',
      })
      .expect(201);
    storyId = (res.body as { id: string }).id;
    expect(
      new Date((res.body as { expiresAt: string }).expiresAt).getTime() -
        Date.now(),
    ).toBeGreaterThan(23.9 * 3600e3);

    const feed = await request(http()).get('/stories').set(as(bob)).expect(200);
    expect(feed.body).toMatchObject({
      friends: [{ user: { id: alice.id }, allSeen: false }],
    });

    const dave = await signUp(ctx, 'Dave');
    const other = await request(http())
      .get('/stories')
      .set(as(dave))
      .expect(200);
    expect((other.body as { friends: unknown[] }).friends).toHaveLength(0);
    await request(http())
      .post(`/stories/${storyId}/view`)
      .set(as(dave))
      .expect(404);
  });

  it('enregistre vues et réactions, visibles seulement par l’auteur', async () => {
    await request(http())
      .post(`/stories/${storyId}/view`)
      .set(as(bob))
      .expect(204);
    await request(http())
      .post(`/stories/${storyId}/reaction`)
      .set(as(bob))
      .send({ emoji: '😍' })
      .expect(204);
    const feed = await request(http()).get('/stories').set(as(bob)).expect(200);
    expect(feed.body).toMatchObject({ friends: [{ allSeen: true }] });

    const viewers = await request(http())
      .get(`/stories/${storyId}/viewers`)
      .set(as(alice))
      .expect(200);
    expect(viewers.body).toMatchObject([
      { user: { id: bob.id }, reaction: '😍' },
    ]);
    await request(http())
      .get(`/stories/${storyId}/viewers`)
      .set(as(bob))
      .expect(403);
  });

  it('la réponse arrive dans la discussion privée', async () => {
    const res = await request(http())
      .post(`/stories/${storyId}/reply`)
      .set(as(bob))
      .send({ text: 'Trop beau !' })
      .expect(201);
    expect(res.body).toMatchObject({
      conversationId: convId,
      message: { body: '↩︎ Story : Trop beau !' },
    });
  });

  it('expire après 24 h et seul l’auteur supprime', async () => {
    await request(http())
      .delete(`/stories/${storyId}`)
      .set(as(bob))
      .expect(403);
    await ctx.prisma.story.update({
      where: { id: storyId },
      data: { expiresAt: new Date(Date.now() - 1) },
    });
    const feed = await request(http()).get('/stories').set(as(bob)).expect(200);
    expect((feed.body as { friends: unknown[] }).friends).toHaveLength(0);
    await request(http())
      .delete(`/stories/${storyId}`)
      .set(as(alice))
      .expect(204);
  });
});
