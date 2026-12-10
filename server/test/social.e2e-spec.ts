import request from 'supertest';
import { createApp, Ctx, signUp, TestUser } from './helpers';

let ctx: Ctx;
const http = () => ctx.app.getHttpServer();
const as = (u: TestUser) => ({ Authorization: `Bearer ${u.token}` });

let alice: TestUser;
let bob: TestUser;
let carol: TestUser;

// 1×1 PNG valide.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

beforeAll(async () => {
  ctx = await createApp();
  alice = await signUp(ctx, 'Alice Sow');
  bob = await signUp(ctx, 'Bob Diallo');
  carol = await signUp(ctx, 'Carol Ba');
});

afterAll(async () => {
  await ctx.app.close();
});

describe('Profil social', () => {
  it("donne un nom d'utilisateur à l'inscription et enregistre compétences et objectifs", async () => {
    const me = await request(http())
      .get('/users/me')
      .set(as(alice))
      .expect(200);
    expect(me.body.username).toMatch(/^alice\.sow/);
    const res = await request(http())
      .patch('/users/me')
      .set(as(alice))
      .send({
        headline: 'Développeuse',
        skills: ['React', ' react ', 'Node'],
        interests: ['startup'],
        goals: ['cofounder', 'hiring'],
      })
      .expect(200);
    expect(res.body.skills).toEqual(['react', 'node']);
    await request(http())
      .patch('/users/me')
      .set(as(alice))
      .send({ goals: ['nimporte'] })
      .expect(400);
  });

  it('refuse un nom d’utilisateur déjà pris', async () => {
    const me = await request(http())
      .get('/users/me')
      .set(as(alice))
      .expect(200);
    const res = await request(http())
      .patch('/users/me')
      .set(as(bob))
      .send({ username: me.body.username })
      .expect(409);
    expect(res.body.message).toBe('USERNAME_TAKEN');
  });
});

describe('Abonnements et fil', () => {
  let postId: string;

  it('suit, notifie et compte les abonnés', async () => {
    const res = await request(http())
      .put(`/profiles/${alice.id}/follow`)
      .set(as(bob))
      .send({ follow: true })
      .expect(200);
    expect(res.body).toEqual({ following: true, followerCount: 1 });
    // Deuxième appel : pas de doublon, pas de deuxième notification.
    await request(http())
      .put(`/profiles/${alice.id}/follow`)
      .set(as(bob))
      .send({ follow: true })
      .expect(200);
    const n = await request(http())
      .get('/notifications')
      .set(as(alice))
      .expect(200);
    expect(
      n.body.items.filter((x: { type: string }) => x.type === 'FOLLOW'),
    ).toHaveLength(1);
    const p = await request(http())
      .get(`/profiles/${alice.id}`)
      .set(as(bob))
      .expect(200);
    expect(p.body).toMatchObject({
      following: true,
      followerCount: 1,
      isMe: false,
    });
    expect(p.body.email).toBeUndefined();
  });

  it('publie avec une image envoyée, puis la publication apparaît dans le fil des abonnés', async () => {
    const up = await request(http())
      .post('/media')
      .set(as(alice))
      .attach('file', PNG, { filename: 'a.png', contentType: 'image/png' })
      .expect(201);
    expect(up.body.type).toBe('image');
    const img = await request(http()).get(up.body.url).expect(200);
    expect(img.headers['content-type']).toBe('image/png');
    // Le média d'un autre ne peut pas être utilisé.
    await request(http())
      .post('/posts')
      .set(as(bob))
      .send({ media: [{ key: up.body.key, type: 'image' }] })
      .expect(400);
    const post = await request(http())
      .post('/posts')
      .set(as(alice))
      .send({
        body: 'Bonjour Ochatly !',
        media: [{ key: up.body.key, type: 'image' }],
      })
      .expect(201);
    postId = post.body.id;
    expect(post.body.media[0].url).toBe(up.body.url);
    const feed = await request(http())
      .get('/feed?tab=following')
      .set(as(bob))
      .expect(200);
    expect(feed.body.items.map((x: { id: string }) => x.id)).toContain(postId);
    const forYou = await request(http())
      .get('/feed')
      .set(as(carol))
      .expect(200);
    expect(forYou.body.items.map((x: { id: string }) => x.id)).toContain(
      postId,
    );
  });

  it('refuse un faux fichier image', async () => {
    const res = await request(http())
      .post('/media')
      .set(as(alice))
      .attach('file', Buffer.from('<svg onload=alert(1)>'), {
        filename: 'x.png',
        contentType: 'image/png',
      })
      .expect(400);
    expect(res.body.message).toBe('UNSUPPORTED_MEDIA');
  });

  it('aime, commente et partage avec des compteurs justes', async () => {
    await request(http())
      .put(`/posts/${postId}/like`)
      .set(as(bob))
      .send({ liked: true })
      .expect(200);
    const again = await request(http())
      .put(`/posts/${postId}/like`)
      .set(as(bob))
      .send({ liked: true })
      .expect(200);
    expect(again.body.likeCount).toBe(1);
    const c = await request(http())
      .post(`/posts/${postId}/comments`)
      .set(as(carol))
      .send({ body: 'Bravo !' })
      .expect(201);
    const share = await request(http())
      .post('/posts')
      .set(as(bob))
      .send({ repostOfId: postId })
      .expect(201);
    expect(share.body.repostOf.id).toBe(postId);
    const p = await request(http())
      .get(`/posts/${postId}`)
      .set(as(bob))
      .expect(200);
    expect(p.body).toMatchObject({
      likeCount: 1,
      commentCount: 1,
      repostCount: 1,
      liked: true,
    });
    // Bob ne peut pas supprimer le commentaire de Carol sur le post d'Alice ; Alice (auteure du post) peut.
    await request(http())
      .delete(`/comments/${c.body.id}`)
      .set(as(bob))
      .expect(403);
    await request(http())
      .delete(`/comments/${c.body.id}`)
      .set(as(alice))
      .expect(204);
    const types = (
      await request(http()).get('/notifications').set(as(alice))
    ).body.items.map((x: { type: string }) => x.type);
    expect(types).toEqual(
      expect.arrayContaining(['LIKE', 'COMMENT', 'REPOST', 'FOLLOW']),
    );
    const unread = await request(http())
      .get('/notifications/unread-count')
      .set(as(alice))
      .expect(200);
    expect(unread.body.count).toBeGreaterThanOrEqual(4);
    await request(http())
      .post('/notifications/read')
      .set(as(alice))
      .expect(204);
    expect(
      (await request(http()).get('/notifications/unread-count').set(as(alice)))
        .body.count,
    ).toBe(0);
  });

  it("un bloqué ne voit plus les publications et ne peut plus s'abonner", async () => {
    await request(http())
      .post(`/blocks/${carol.id}`)
      .set(as(alice))
      .expect(204);
    await request(http()).get(`/posts/${postId}`).set(as(carol)).expect(404);
    await request(http())
      .put(`/profiles/${alice.id}/follow`)
      .set(as(carol))
      .send({ follow: true })
      .expect(404);
    const s = await request(http())
      .get('/search?q=Bonjour')
      .set(as(carol))
      .expect(200);
    expect(s.body.posts).toHaveLength(0);
    await request(http())
      .delete(`/blocks/${carol.id}`)
      .set(as(alice))
      .expect(204);
  });

  it("seul l'auteur supprime sa publication ; un signalement est accepté", async () => {
    await request(http()).delete(`/posts/${postId}`).set(as(bob)).expect(403);
    await request(http())
      .post('/reports')
      .set(as(bob))
      .send({ targetType: 'POST', targetId: postId, reason: 'test' })
      .expect(201);
    await request(http()).get('/moderation/reports').set(as(bob)).expect(403);
  });

  it('un modérateur masque un contenu, qui disparaît pour tous', async () => {
    await ctx.prisma.user.update({
      where: { id: carol.id },
      data: { role: 'ADMIN' },
    });
    const r = await request(http())
      .get('/moderation/reports')
      .set(as(carol))
      .expect(200);
    expect(r.body.length).toBeGreaterThan(0);
    await request(http())
      .put(`/moderation/post/${postId}/hidden`)
      .set(as(carol))
      .send({ hidden: true })
      .expect(200);
    await request(http()).get(`/posts/${postId}`).set(as(bob)).expect(404);
  });
});

describe('Opportunités, Business, Connect', () => {
  it('publie, filtre et enregistre une opportunité', async () => {
    const o = await request(http())
      .post('/opportunities')
      .set(as(alice))
      .send({
        type: 'INTERNSHIP',
        title: 'Stage développeur web',
        organization: 'Ochatly',
        description: 'Six mois pour construire la PWA avec nous.',
        tags: ['Web'],
      })
      .expect(201);
    expect(o.body.tags).toEqual(['web']);
    const list = await request(http())
      .get('/opportunities?type=INTERNSHIP')
      .set(as(bob))
      .expect(200);
    expect(list.body.items).toHaveLength(1);
    await request(http())
      .put(`/opportunities/${o.body.id}/save`)
      .set(as(bob))
      .send({ saved: true })
      .expect(200);
    const saved = await request(http())
      .get('/opportunities?saved=true')
      .set(as(bob))
      .expect(200);
    expect(saved.body.items[0].saved).toBe(true);
    await request(http())
      .delete(`/opportunities/${o.body.id}`)
      .set(as(bob))
      .expect(403);
  });

  it('crée une page business modifiable seulement par son propriétaire', async () => {
    const b = await request(http())
      .post('/businesses')
      .set(as(bob))
      .send({
        name: 'Diallo Design',
        category: 'design',
        tagline: 'Identités visuelles',
        description: 'Studio de design pour jeunes marques africaines.',
        services: ['Logo', 'Site web'],
      })
      .expect(201);
    await request(http())
      .patch(`/businesses/${b.body.id}`)
      .set(as(alice))
      .send({ name: 'Volé' })
      .expect(403);
    const list = await request(http())
      .get('/businesses')
      .set(as(alice))
      .expect(200);
    expect(list.body[0]).toMatchObject({ name: 'Diallo Design', mine: false });
  });

  it('propose des personnes complémentaires avec les raisons', async () => {
    await request(http())
      .patch('/users/me')
      .set(as(carol))
      .send({
        goals: ['cofounder'],
        skills: ['marketing'],
        interests: ['startup'],
      })
      .expect(200);
    await request(http())
      .patch('/users/me')
      .set(as(alice))
      .send({ interests: ['startup', 'marketing'] })
      .expect(200);
    const s = await request(http())
      .get('/connect/suggestions')
      .set(as(alice))
      .expect(200);
    const top = s.body.items[0];
    expect(top.user.id).toBe(carol.id);
    expect(top.reasons.goals[0]).toEqual({
      mine: 'cofounder',
      theirs: ['cofounder'],
    });
    expect(top.reasons.skills).toContain('marketing');
  });

  it("l'assistant IA se déclare indisponible sans clé serveur", async () => {
    const st = await request(http())
      .get('/ai/status')
      .set(as(alice))
      .expect(200);
    if (st.body.available) return; // clé présente sur cette machine : pas d'appel facturé dans les tests
    const res = await request(http())
      .post('/ai/assist')
      .set(as(alice))
      .send({ task: 'post', input: 'Mon lancement', lang: 'fr' })
      .expect(503);
    expect(res.body.message).toBe('AI_NOT_CONFIGURED');
  });
});

describe('Compte', () => {
  it('supprime le compte et ses données', async () => {
    const d = await signUp(ctx, 'Départ');
    await request(http())
      .post('/posts')
      .set(as(d))
      .send({ body: 'au revoir' })
      .expect(201);
    await request(http()).delete('/users/me').set(as(d)).expect(204);
    expect(await ctx.prisma.post.count({ where: { authorId: d.id } })).toBe(0);
    await request(http()).get('/users/me').set(as(d)).expect(401);
  });
});
