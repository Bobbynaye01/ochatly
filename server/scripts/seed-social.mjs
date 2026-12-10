/**
 * Démo, 2e partie : clubs, stories, Reels, sondages, réactions et réponses, créés PAR L'API
 * avec les comptes fictifs de `npm run db:seed-demo` (mêmes règles que pour un vrai utilisateur :
 * rôles, salons, médias, modération).
 *
 *   node scripts/seed-social.mjs http://localhost:3000            (API sans préfixe)
 *   node scripts/seed-social.mjs https://ochatly.vercel.app/api   (production)
 *
 * À lancer juste après db:seed-demo (les comptes fictifs sont recréés vides).
 * Médias : prisma/demo-media/ (affiches dessinées, et photos recadrées des maquettes d'Ochatly).
 */
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = (process.argv[2] ?? 'http://localhost:3000').replace(/\/$/, '');
const PASSWORD = process.env.DEMO_ACCOUNT_PASSWORD ?? 'ochatly-demo';
const DEMO_EMAIL = process.env.DEMO_ACCOUNT_EMAIL ?? 'demo@ochatly.app';
const MEDIA = join(dirname(fileURLToPath(import.meta.url)), '../prisma/demo-media');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const inDays = (d, h = 18) => {
  const t = new Date(Date.now() + d * 86400_000);
  t.setHours(h, 0, 0, 0);
  return t.toISOString();
};

const PEOPLE = {
  demo: DEMO_EMAIL,
  sidi: 'sidi.dev@demo.ochatly.app',
  fatou: 'fatou.design@demo.ochatly.app',
  karim: 'karim.invest@demo.ochatly.app',
  mariem: 'mariem.mkt@demo.ochatly.app',
  yacoub: 'yacoub.data@demo.ochatly.app',
  lina: 'lina.events@demo.ochatly.app',
};

async function call(token, method, path, body, attempt = 0) {
  const isForm = body instanceof FormData;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body && !isForm ? { 'content-type': 'application/json' } : {}) },
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });
  if (res.status === 429 && attempt < 6) {
    await wait(15_000);
    return call(token, method, path, body, attempt + 1);
  }
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

/** Une personne connectée : jeton, identifiant et raccourcis d'appel. */
async function login(email) {
  const { accessToken } = await call(null, 'POST', '/auth/login', { email, password: PASSWORD });
  const me = await call(accessToken, 'GET', '/users/me');
  const api = (m, p, b) => call(accessToken, m, p, b);
  return {
    id: me.id,
    api,
    async upload(file, mime) {
      const fd = new FormData();
      fd.append('file', new Blob([readFileSync(join(MEDIA, file))], { type: mime }), file);
      return (await api('POST', '/media', fd)).key;
    },
    send: (conversationId, body) => api('POST', `/conversations/${conversationId}/messages`, { clientId: randomUUID().replace(/-/g, ''), body }),
  };
}

async function main() {
  console.log(`Démo sociale → ${BASE}`);
  const u = {};
  for (const [k, email] of Object.entries(PEOPLE)) {
    if (!email) throw new Error(`Compte fictif introuvable : ${k} (lance d'abord db:seed-demo)`);
    u[k] = await login(email);
  }

  const already = await u.demo.api('GET', '/clubs/discover?q=Dev%20Nouakchott');
  if ((already?.items ?? already ?? []).length) {
    console.log('Déjà semé (le club « Dev Nouakchott » existe) : relance db:seed-demo pour repartir de zéro.');
    return;
  }

  // ---------- Amitiés (Stories « Amis », Pulse « Amis ») ----------
  for (const k of ['sidi', 'fatou', 'lina', 'yacoub']) {
    await u[k].api('POST', `/friends/${u.demo.id}`);
  }
  const reqs = await u.demo.api('GET', '/friends/requests');
  for (const r of reqs.incoming) await u.demo.api('POST', `/friends/requests/${r.id}/accept`);
  await u.sidi.api('POST', `/friends/${u.yacoub.id}`);
  for (const r of (await u.yacoub.api('GET', '/friends/requests')).incoming) await u.yacoub.api('POST', `/friends/requests/${r.id}/accept`);
  console.log('Amitiés : 5');

  // ---------- Clubs ----------
  const club = async (owner, name, description, key, visibility = 'PUBLIC') => {
    const logoKey = await owner.upload(`logo-${key}.png`, 'image/png');
    const bannerKey = await owner.upload(`banner-${key}.jpg`, 'image/jpeg');
    return owner.api('POST', '/clubs', { name, description, visibility, logoKey, bannerKey });
  };
  const join = async (clubId, ...who) => {
    for (const p of who) await p.api('POST', `/clubs/${clubId}/join`);
  };
  const channels = async (p, clubId) => (await p.api('GET', `/clubs/${clubId}`)).channels;
  const role = (owner, clubId, p, r) => owner.api('PATCH', `/clubs/${clubId}/members/${p.id}`, { role: r }).catch((e) => console.warn('rôle', e.message));

  const dev = await club(u.sidi, 'Dev Nouakchott', 'Développeurs web et mobile de Nouakchott : entraide, revues de code, ateliers et offres de stage.', 'code');
  await join(dev.id, u.demo, u.yacoub, u.lina, u.karim);
  await role(u.sidi, dev.id, u.yacoub, 'MODERATOR');
  {
    const ch = await channels(u.sidi, dev.id);
    const gen = ch.find((c) => c.kind === 'TEXT');
    const ann = ch.find((c) => c.kind === 'ANNOUNCEMENTS');
    await u.sidi.send(ann.conversationId, '📣 Atelier React Native samedi à 16 h, salle 2 de SupNum. Apportez vos ordinateurs !');
    for (const [p, t] of [
      [u.lina, 'Salut tout le monde 👋 quelqu’un a déjà utilisé Prisma avec Supabase ?'],
      [u.yacoub, 'Oui, pense à passer par le pooler sur le port 6543 pour l’appli, et 5432 pour les migrations.'],
      [u.lina, 'Merci, ça marche ! 🙏'],
      [u.sidi, 'Pour l’atelier de samedi on fera une appli de A à Z avec Expo. Niveau débutant bienvenu.'],
      [u.demo, 'Je viens avec deux amies de l’incubateur 😊'],
    ])
      await p.send(gen.conversationId, t);
  }
  await u.sidi.api('POST', `/clubs/${dev.id}/events`, { title: 'Atelier React Native', description: 'Construire une appli mobile complète avec Expo, en 3 heures.', location: 'SupNum, salle 2', startsAt: inDays(3, 16) });
  await u.yacoub.api('POST', `/clubs/${dev.id}/events`, { title: 'Revue de code collective', location: 'En ligne', startsAt: inDays(9, 20) });

  const design = await club(u.fatou, 'Design Club Dakar', 'Designers UI/UX, illustrateurs et graphistes : critiques bienveillantes et défis hebdomadaires.', 'design');
  await join(design.id, u.demo, u.mariem, u.lina);
  {
    const gen = (await channels(u.fatou, design.id)).find((c) => c.kind === 'TEXT');
    for (const [p, t] of [
      [u.fatou, 'Défi de la semaine 🎨 : redessiner l’écran d’accueil d’une appli de transport.'],
      [u.mariem, 'Je participe ! Date limite ?'],
      [u.fatou, 'Dimanche soir. On vote lundi dans le salon.'],
    ])
      await p.send(gen.conversationId, t);
  }
  await u.fatou.api('POST', `/clubs/${design.id}/events`, { title: 'Vote du défi design', location: 'Salon « général »', startsAt: inDays(5, 19) });

  const sahel = await club(u.mariem, 'Entrepreneurs du Sahel', 'Fondatrices et fondateurs de startups au Sahel : financement, premiers clients, recrutement.', 'entrepreneurs');
  await join(sahel.id, u.demo, u.karim, u.yacoub, u.sidi);
  await role(u.mariem, sahel.id, u.demo, 'ADMIN');
  {
    const ch = await channels(u.mariem, sahel.id);
    const ann = ch.find((c) => c.kind === 'ANNOUNCEMENTS');
    const gen = ch.find((c) => c.kind === 'TEXT');
    await u.mariem.send(ann.conversationId, '🚀 Soirée pitch le mois prochain : 5 minutes pour convaincre 3 investisseurs. Inscriptions dans l’agenda.');
    for (const [p, t] of [
      [u.karim, 'Des conseils pour trouver ses 100 premiers clients en B2B ?'],
      [u.demo, 'Chez Maraîch’Express on a commencé par 10 restaurants du quartier, en porte-à-porte.'],
      [u.mariem, 'Et des groupes WhatsApp de commerçants : très efficace ici.'],
    ])
      await p.send(gen.conversationId, t);
  }
  await u.mariem.api('POST', `/clubs/${sahel.id}/events`, { title: 'Soirée pitch', description: '5 minutes pour convaincre 3 investisseurs.', location: 'Nouakchott, Hôtel Azalaï', startsAt: inDays(12, 19) });
  await u.mariem.api('POST', '/posts', {
    clubId: sahel.id,
    kind: 'poll',
    body: 'Quel est votre plus grand défi en ce moment ?',
    pollOptions: ['Trouver des clients', 'Financer le projet', 'Recruter', 'Le produit'],
  });

  const agri = await club(u.demo, 'Agritech Mauritanie', 'Producteurs, ingénieurs et startups qui modernisent l’agriculture mauritanienne.', 'agri', 'PRIVATE');
  await u.demo.api('POST', `/clubs/${agri.id}/invites`, { userId: u.sidi.id });
  await u.sidi.api('POST', `/clubs/${agri.id}/join`);
  {
    const gen = (await channels(u.demo, agri.id)).find((c) => c.kind === 'TEXT');
    await u.demo.send(gen.conversationId, 'Bienvenue ! Ici on partage les retours terrain des maraîchers 🌱');
    await u.sidi.send(gen.conversationId, 'Merci pour l’invitation 🙏');
  }

  // Club privé de Karim : une invitation en attente pour la démo (onglet « Invitations »).
  const photo = await club(u.karim, 'Photographes de Nouakchott', 'Balades photo, retouches et expositions.', 'photo', 'PRIVATE');
  await u.karim.api('POST', `/clubs/${photo.id}/invites`, { userId: u.demo.id });
  console.log('Clubs : 5 (dont une invitation en attente pour la démo)');

  // ---------- Stories (24 h) ----------
  const story = async (p, file, caption, location, meta) =>
    p.api('POST', '/stories', { mediaKey: await p.upload(file, 'image/jpeg'), caption, location, audience: 'PUBLIC', meta });
  const stHack = await story(u.sidi, 'story-hackathon.jpg', 'Inscriptions ouvertes !', 'SupNum', { x: 0.5, y: 0.82, color: '#FFFFFF', background: true });
  const stCity = await story(u.lina, 'story-city.jpg', 'Pause bien méritée 😌', 'Nouakchott', { x: 0.5, y: 0.3, color: '#FFFFFF', background: true });
  await story(u.fatou, 'story-sarah.jpg', 'Golden hour ✨', 'Dakar', { x: 0.5, y: 0.75, color: '#FFFFFF', background: true });
  await story(u.demo, 'story-recolte.jpg', 'Livraison du matin 🚚', 'Nouakchott');
  await u.demo.api('POST', `/stories/${stHack.id}/view`).catch(() => {});
  await u.demo.api('POST', `/stories/${stCity.id}/reaction`, { emoji: '😍' }).catch(() => {});
  console.log('Stories : 4');

  // ---------- Reels ----------
  const reel = async (p, file, caption, durationSec) =>
    p.api('POST', '/reels', { mediaKey: await p.upload(file, 'video/webm'), caption, durationSec, allowRemix: true });
  const r1 = await reel(u.fatou, 'reel-sarah.webm', 'Coucher de soleil sur la ville ✨ La fin de journée parfaite ! #sunset #dakar', 8);
  const r2 = await reel(u.lina, 'reel-city.webm', 'Les lumières de la ville le soir 🌆 #nouakchott #soir', 8);
  const r3 = await reel(u.sidi, 'reel-hackathon.webm', '48 h pour lancer ton idée 🚀 Inscriptions dans le club Dev Nouakchott #hackathon #supnum', 6);
  for (const [r, likers] of [
    [r1, [u.demo, u.sidi, u.mariem, u.lina, u.karim]],
    [r2, [u.fatou, u.yacoub, u.demo]],
    [r3, [u.demo, u.yacoub, u.lina, u.mariem]],
  ])
    for (const p of likers) await p.api('PUT', `/reels/${r.id}/like`, { on: true });
  await u.demo.api('POST', `/reels/${r1.id}/comments`, { body: 'Magnifique 😍' });
  await u.sidi.api('POST', `/reels/${r1.id}/comments`, { body: 'Les couleurs 🔥' });
  await u.yacoub.api('POST', `/reels/${r3.id}/comments`, { body: 'Je m’inscris avec mon équipe !' });
  console.log('Reels : 3');

  // ---------- Publications : sondage, création, réactions, réponses ----------
  await u.yacoub.api('POST', '/posts', {
    kind: 'poll',
    body: 'Quel outil d’IA utilisez-vous le plus dans votre travail ?',
    pollOptions: ['Assistant de code', 'Rédaction', 'Images', 'Aucun pour l’instant'],
  });
  await u.fatou.api('POST', '/posts', {
    kind: 'creation',
    title: 'Nouvelle identité pour une coopérative de dattes',
    body: 'Logo, palette et packaging : trois semaines de travail avec la coopérative. Vos avis ? 🌴',
    media: [{ key: await u.fatou.upload('story-recolte.jpg', 'image/jpeg'), type: 'image' }],
  });
  const feed = await u.demo.api('GET', '/feed?tab=recent');
  const items = (feed.items ?? feed).slice(0, 8);
  const reactions = ['love', 'like', 'haha', 'wow', 'support'];
  const people = [u.demo, u.sidi, u.fatou, u.karim, u.mariem, u.yacoub, u.lina];
  let n = 0;
  for (const [i, post] of items.entries()) {
    for (const [j, p] of people.entries()) {
      if (p.id === post.author?.id || (i + j) % 3 === 0) continue;
      await p.api('PUT', `/posts/${post.id}/like`, { liked: true, reaction: reactions[(i + j) % reactions.length] }).catch(() => {});
      n++;
    }
    if (post.poll) {
      for (const [j, p] of people.entries()) if (p.id !== post.author?.id) await p.api('PUT', `/posts/${post.id}/vote`, { option: (i + j) % post.poll.options.length }).catch(() => {});
    }
  }
  const target = items.find((x) => !x.poll) ?? items[0];
  if (target) {
    const c = await u.sidi.api('POST', `/posts/${target.id}/comments`, { body: 'Super initiative 👏 vous recrutez ?' });
    await u.demo.api('POST', `/posts/${target.id}/comments`, { body: '@sidi.dev oui, envoie-moi un message !', parentId: c.id });
    await u.demo.api('PUT', `/comments/${c.id}/like`, { liked: true }).catch(() => {});
  }
  console.log(`Réactions : ${n}, sondages votés, réponses aux commentaires`);
  console.log('Terminé.');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
