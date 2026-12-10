import request from 'supertest';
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

let owner: TestUser;
let mod: TestUser;
let member: TestUser;
let outsider: TestUser;

const WEBM = Buffer.concat([Buffer.from('1a45dfa3', 'hex'), Buffer.alloc(64)]);

async function uploadVideo(u: TestUser) {
  const r = await request(http())
    .post('/media')
    .set(as(u))
    .attach('file', WEBM, { filename: 'r.webm', contentType: 'video/webm' })
    .expect(201);
  return (r.body as { key: string }).key;
}

beforeAll(async () => {
  ctx = await createApp();
  owner = await signUp(ctx, 'Awa Club');
  mod = await signUp(ctx, 'Moussa Mod');
  member = await signUp(ctx, 'Mariem Membre');
  outsider = await signUp(ctx, 'Oumar Externe');
  await befriend(ctx, owner, member);
});

afterAll(async () => {
  await ctx.app.close();
});

type Club = {
  id: string;
  myRole: string | null;
  memberCount: number;
  channels: { id: string; kind: string; conversationId: string | null }[];
};

describe('Clubs', () => {
  let pub: Club;
  let priv: Club;

  it('crée un club public avec salons par défaut et le propriétaire comme membre', async () => {
    const r = await request(http())
      .post('/clubs')
      .set(as(owner))
      .send({ name: 'Club Photo Nouakchott', description: 'Photo de rue' })
      .expect(201);
    expect(r.body).toMatchObject({
      myRole: 'OWNER',
      memberCount: 1,
      visibility: 'PUBLIC',
    });
    pub = (
      await request(http())
        .get(`/clubs/${(r.body as Club).id}`)
        .set(as(owner))
        .expect(200)
    ).body as Club;
    expect(pub.channels.map((c) => c.kind)).toEqual([
      'ANNOUNCEMENTS',
      'TEXT',
      'VOICE',
    ]);
    // Les salons de club n'apparaissent pas dans les discussions.
    const convs = await request(http())
      .get('/conversations')
      .set(as(owner))
      .expect(200);
    expect(
      (convs.body as { id: string }[]).some((c) =>
        pub.channels.some((ch) => ch.conversationId === c.id),
      ),
    ).toBe(false);
  });

  it('rejoindre un club public : membre ajouté aux salons ; annonces réservées aux modérateurs', async () => {
    await request(http())
      .post(`/clubs/${pub.id}/join`)
      .set(as(member))
      .expect(201);
    await request(http())
      .post(`/clubs/${pub.id}/join`)
      .set(as(mod))
      .expect(201);
    const general = pub.channels.find(
      (c) => c.kind === 'TEXT',
    )!.conversationId!;
    const announce = pub.channels.find(
      (c) => c.kind === 'ANNOUNCEMENTS',
    )!.conversationId!;
    await request(http())
      .post(`/conversations/${general}/messages`)
      .set(as(member))
      .send({ clientId: newClientId(), body: 'Salut le club' })
      .expect(201);
    const mine = await request(http())
      .get('/clubs/mine')
      .set(as(owner))
      .expect(200);
    expect(
      (mine.body as { id: string }[]).find((c) => c.id === pub.id),
    ).toMatchObject({
      unread: 1,
      lastMessage: { senderName: 'Mariem Membre', text: 'Salut le club' },
    });
    await request(http())
      .post(`/conversations/${announce}/messages`)
      .set(as(member))
      .send({ clientId: newClientId(), body: 'Annonce pirate' })
      .expect(403);
    await request(http())
      .post(`/conversations/${general}/messages`)
      .set(as(outsider))
      .send({ clientId: newClientId(), body: 'Intrus' })
      .expect(404);
  });

  it('rôles : un admin nomme un modérateur, qui peut publier des annonces mais pas changer les rôles', async () => {
    await request(http())
      .patch(`/clubs/${pub.id}/members/${mod.id}`)
      .set(as(owner))
      .send({ role: 'MODERATOR' })
      .expect(204);
    const announce = pub.channels.find(
      (c) => c.kind === 'ANNOUNCEMENTS',
    )!.conversationId!;
    await request(http())
      .post(`/conversations/${announce}/messages`)
      .set(as(mod))
      .send({ clientId: newClientId(), body: 'Sortie samedi !' })
      .expect(201);
    await request(http())
      .patch(`/clubs/${pub.id}/members/${member.id}`)
      .set(as(mod))
      .send({ role: 'ADMIN' })
      .expect(403);
    await request(http())
      .patch(`/clubs/${pub.id}/members/${owner.id}`)
      .set(as(owner))
      .send({ role: 'MEMBER' })
      .expect(403);
    const ev = await request(http())
      .post(`/clubs/${pub.id}/events`)
      .set(as(mod))
      .send({
        title: 'Balade photo',
        startsAt: new Date(Date.now() + 86400_000).toISOString(),
        location: 'Port',
      })
      .expect(201);
    expect(ev.body).toMatchObject({ title: 'Balade photo' });
    await request(http())
      .post(`/clubs/${pub.id}/events`)
      .set(as(member))
      .send({ title: 'Pas le droit', startsAt: new Date().toISOString() })
      .expect(403);
  });

  it('club privé : invisible sans invitation, rejoint sur invitation, refus possible', async () => {
    const r = await request(http())
      .post('/clubs')
      .set(as(owner))
      .send({ name: 'Cercle privé', visibility: 'PRIVATE' })
      .expect(201);
    priv = r.body as Club;
    await request(http())
      .get(`/clubs/${priv.id}`)
      .set(as(outsider))
      .expect(404);
    await request(http())
      .post(`/clubs/${priv.id}/join`)
      .set(as(outsider))
      .expect(404);
    const disc = await request(http())
      .get('/clubs/discover')
      .set(as(outsider))
      .expect(200);
    expect((disc.body as { id: string }[]).map((c) => c.id)).toContain(pub.id);
    expect((disc.body as { id: string }[]).map((c) => c.id)).not.toContain(
      priv.id,
    );

    await request(http())
      .post(`/clubs/${priv.id}/invites`)
      .set(as(member))
      .send({ userId: outsider.id })
      .expect(403);
    await request(http())
      .post(`/clubs/${priv.id}/invites`)
      .set(as(owner))
      .send({ userId: outsider.id })
      .expect(204);
    const inv = await request(http())
      .get('/clubs/invitations')
      .set(as(outsider))
      .expect(200);
    expect(inv.body).toHaveLength(1);
    await request(http())
      .get(`/clubs/${priv.id}`)
      .set(as(outsider))
      .expect(200);
    await request(http())
      .post(`/clubs/${priv.id}/join`)
      .set(as(outsider))
      .expect(201);
    const mine = await request(http())
      .get('/clubs/mine')
      .set(as(outsider))
      .expect(200);
    expect((mine.body as { id: string }[]).map((c) => c.id)).toContain(priv.id);
  });

  it('publications de club privé : visibles des seuls membres', async () => {
    const p = await request(http())
      .post('/posts')
      .set(as(owner))
      .send({ body: 'Réservé au cercle', clubId: priv.id })
      .expect(201);
    const id = (p.body as { id: string }).id;
    await request(http()).get(`/posts/${id}`).set(as(outsider)).expect(200);
    await request(http()).get(`/posts/${id}`).set(as(mod)).expect(404);
    await request(http())
      .post('/posts')
      .set(as(mod))
      .send({ body: 'x', clubId: priv.id })
      .expect(403);
  });

  it('exclusion et départ ; le propriétaire ne peut pas partir', async () => {
    await request(http())
      .delete(`/clubs/${pub.id}/members/${owner.id}`)
      .set(as(mod))
      .expect(403);
    await request(http())
      .delete(`/clubs/${pub.id}/members/${member.id}`)
      .set(as(mod))
      .expect(204);
    await request(http())
      .post(`/clubs/${pub.id}/leave`)
      .set(as(owner))
      .expect(400);
    const d = await request(http())
      .get(`/clubs/${pub.id}`)
      .set(as(owner))
      .expect(200);
    expect((d.body as Club).memberCount).toBe(2);
  });
});

describe('Publications : réactions, sondages, réponses, enregistrements, fils', () => {
  let postId: string;

  it('réactions : une par personne, modifiable, comptée par type', async () => {
    const p = await request(http())
      .post('/posts')
      .set(as(owner))
      .send({ body: 'Nouvelle expo' })
      .expect(201);
    postId = (p.body as { id: string }).id;
    await request(http())
      .put(`/posts/${postId}/like`)
      .set(as(member))
      .send({ liked: true, reaction: 'love' })
      .expect(200);
    const r = await request(http())
      .put(`/posts/${postId}/like`)
      .set(as(member))
      .send({ liked: true, reaction: 'haha' })
      .expect(200);
    expect(r.body).toMatchObject({
      likeCount: 1,
      myReaction: 'haha',
      reactions: { haha: 1 },
    });
    await request(http())
      .put(`/posts/${postId}/like`)
      .set(as(member))
      .send({ liked: true, reaction: 'colère' })
      .expect(400);
    const off = await request(http())
      .put(`/posts/${postId}/like`)
      .set(as(member))
      .send({ liked: false })
      .expect(200);
    expect(off.body).toMatchObject({ likeCount: 0, myReaction: null });
  });

  it('sondage : 2 à 6 choix, un vote modifiable', async () => {
    await request(http())
      .post('/posts')
      .set(as(owner))
      .send({ body: 'Q ?', kind: 'poll', pollOptions: ['Oui'] })
      .expect(400);
    const p = await request(http())
      .post('/posts')
      .set(as(owner))
      .send({
        body: 'Plage ou désert ?',
        kind: 'poll',
        pollOptions: ['Plage', 'Désert'],
      })
      .expect(201);
    const id = (p.body as { id: string }).id;
    await request(http())
      .put(`/posts/${id}/vote`)
      .set(as(member))
      .send({ option: 0 })
      .expect(200);
    await request(http())
      .put(`/posts/${id}/vote`)
      .set(as(mod))
      .send({ option: 1 })
      .expect(200);
    const v = await request(http())
      .put(`/posts/${id}/vote`)
      .set(as(member))
      .send({ option: 1 })
      .expect(200);
    expect(v.body).toMatchObject({
      poll: { counts: [0, 2], total: 2, myVote: 1 },
    });
    await request(http())
      .put(`/posts/${id}/vote`)
      .set(as(member))
      .send({ option: 4 })
      .expect(400);
  });

  it('réponses aux commentaires (un niveau) et « j’aime » sur un commentaire', async () => {
    const c = await request(http())
      .post(`/posts/${postId}/comments`)
      .set(as(member))
      .send({ body: 'Bravo' })
      .expect(201);
    const cid = (c.body as { id: string }).id;
    const r1 = await request(http())
      .post(`/posts/${postId}/comments`)
      .set(as(owner))
      .send({ body: 'Merci', parentId: cid })
      .expect(201);
    const r2 = await request(http())
      .post(`/posts/${postId}/comments`)
      .set(as(mod))
      .send({ body: 'Moi aussi', parentId: (r1.body as { id: string }).id })
      .expect(201);
    expect(r2.body).toMatchObject({ parentId: cid });
    await request(http())
      .put(`/comments/${cid}/like`)
      .set(as(owner))
      .send({ liked: true })
      .expect(200);
    const list = await request(http())
      .get(`/posts/${postId}/comments`)
      .set(as(owner))
      .expect(200);
    expect(
      (list.body as { id: string; likeCount: number; liked: boolean }[]).find(
        (x) => x.id === cid,
      ),
    ).toMatchObject({ likeCount: 1, liked: true });
  });

  it('enregistrer, fils « Amis » et « Récent »', async () => {
    await request(http())
      .put(`/posts/${postId}/save`)
      .set(as(member))
      .send({ saved: true })
      .expect(200);
    const saved = await request(http())
      .get('/saved/posts')
      .set(as(member))
      .expect(200);
    expect((saved.body as { id: string }[]).map((p) => p.id)).toContain(postId);
    const friends = await request(http())
      .get('/feed?tab=friends')
      .set(as(member))
      .expect(200);
    expect(
      (friends.body as { items: { id: string }[] }).items.map((p) => p.id),
    ).toContain(postId);
    const fOut = await request(http())
      .get('/feed?tab=friends')
      .set(as(mod))
      .expect(200);
    expect(
      (fOut.body as { items: { id: string }[] }).items.map((p) => p.id),
    ).not.toContain(postId);
    const recent = await request(http())
      .get('/feed?tab=recent')
      .set(as(mod))
      .expect(200);
    expect(
      (recent.body as { items: { id: string }[] }).items.map((p) => p.id),
    ).toContain(postId);
  });
});

describe('Reels', () => {
  let reelId: string;

  it('publie un Reel vidéo ; refuse une image ou le média d’un autre', async () => {
    const key = await uploadVideo(owner);
    await request(http())
      .post('/reels')
      .set(as(member))
      .send({ mediaKey: key })
      .expect(400);
    const r = await request(http())
      .post('/reels')
      .set(as(owner))
      .send({
        mediaKey: key,
        caption: 'Coucher de soleil #Nouakchott #plage',
        durationSec: 12,
      })
      .expect(201);
    reelId = (r.body as { id: string }).id;
    expect(r.body).toMatchObject({
      hashtags: ['nouakchott', 'plage'],
      soundName: 'Son original · Awa Club',
      mine: true,
    });
  });

  it('like, enregistrement, vues, partages, commentaires', async () => {
    const l = await request(http())
      .put(`/reels/${reelId}/like`)
      .set(as(member))
      .send({ on: true })
      .expect(200);
    expect(l.body).toEqual({ likeCount: 1 });
    await request(http())
      .put(`/reels/${reelId}/like`)
      .set(as(member))
      .send({ on: true })
      .expect(200);
    await request(http())
      .put(`/reels/${reelId}/save`)
      .set(as(member))
      .send({ on: true })
      .expect(200);
    await request(http())
      .post(`/reels/${reelId}/view`)
      .set(as(mod))
      .expect(204);
    await request(http())
      .post(`/reels/${reelId}/share`)
      .set(as(mod))
      .expect(204);
    await request(http())
      .post(`/reels/${reelId}/comments`)
      .set(as(mod))
      .send({ body: 'Magnifique' })
      .expect(201);
    const g = await request(http())
      .get(`/reels/${reelId}`)
      .set(as(member))
      .expect(200);
    expect(g.body).toMatchObject({
      likeCount: 1,
      saveCount: 1,
      viewCount: 1,
      shareCount: 1,
      commentCount: 1,
      liked: true,
      saved: true,
    });
  });

  it('fils Pour toi / Amis / Abonnements, recherche par mot-dièse', async () => {
    const fy = await request(http())
      .get('/reels')
      .set(as(outsider))
      .expect(200);
    expect(
      (fy.body as { items: { id: string }[] }).items.map((r) => r.id),
    ).toContain(reelId);
    const fr = await request(http())
      .get('/reels?tab=friends')
      .set(as(member))
      .expect(200);
    expect(
      (fr.body as { items: { id: string }[] }).items.map((r) => r.id),
    ).toContain(reelId);
    const fo = await request(http())
      .get('/reels?tab=following')
      .set(as(mod))
      .expect(200);
    expect((fo.body as { items: unknown[] }).items).toHaveLength(0);
    const s = await request(http())
      .get('/reels/search?q=%23plage')
      .set(as(mod))
      .expect(200);
    expect((s.body as { id: string }[]).map((r) => r.id)).toContain(reelId);
  });

  it('remix autorisé ou non ; suppression par l’auteur seulement ; signalement', async () => {
    const k2 = await uploadVideo(owner);
    const noRemix = await request(http())
      .post('/reels')
      .set(as(owner))
      .send({ mediaKey: k2, allowRemix: false })
      .expect(201);
    const k3 = await uploadVideo(member);
    await request(http())
      .post('/reels')
      .set(as(member))
      .send({ mediaKey: k3, remixOfId: (noRemix.body as { id: string }).id })
      .expect(403);
    const remix = await request(http())
      .post('/reels')
      .set(as(member))
      .send({ mediaKey: k3, remixOfId: reelId })
      .expect(201);
    expect(remix.body).toMatchObject({
      remixOf: { id: reelId, author: 'Awa Club' },
    });
    await request(http())
      .post('/reports')
      .set(as(mod))
      .send({ targetType: 'REEL', targetId: reelId, reason: 'spam' })
      .expect(201);
    await request(http())
      .delete(`/reels/${reelId}`)
      .set(as(member))
      .expect(403);
    await request(http()).delete(`/reels/${reelId}`).set(as(owner)).expect(204);
    await request(http()).get(`/reels/${reelId}`).set(as(member)).expect(404);
  });
});
