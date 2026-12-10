import { FLAME_MILESTONES, type ConversationEvents, type ConversationInfo, type Message, type OutgoingMessage, type Reaction } from '../models';
import { announcements, communities, conversations, memberships } from './data';

/**
 * Conversations fictives « vivantes » : mes messages passent de envoyé à reçu puis lu,
 * et l'ami écrit puis répond parfois. Tout reste en mémoire.
 */
export const ME = 'u-me';
const PEERS: Record<string, { id: string; name: string }> = {
  'c-mariem': { id: 'u-mariem', name: 'Mariem' },
  'c-sidi': { id: 'u-sidi', name: 'Sidi' },
  'c-khadijetou': { id: 'u-khadijetou', name: 'Khadijetou' },
  'c-aminetou': { id: 'u-aminetou', name: 'Aminetou' },
  'c-cheikh': { id: 'u-cheikh', name: 'Cheikh' },
};
const GROUP_MEMBERS: Record<string, { id: string; name: string }[]> = {
  'c-famille': [
    { id: 'u-maman', name: 'Maman' },
    { id: 'u-brahim', name: 'Brahim' },
  ],
  'c-dev': [
    { id: 'u-yahya', name: 'Yahya' },
    { id: 'u-mariem', name: 'Mariem' },
  ],
  'c-promo': [
    { id: 'u-delegue', name: 'Délégué RSS' },
    { id: 'u-vall', name: 'Vall' },
  ],
};
const REPLIES = ['Haha oui 😄', 'D’accord, ça marche !', 'Je regarde et je te dis', 'Inchallah 🙏', 'Trop bien !'];

const min = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
const wave = (seed: number, n = 36) =>
  Array.from({ length: n }, (_, i) => 0.25 + 0.75 * Math.abs(Math.sin(seed * 1.7 + i * 0.6) * Math.cos(i * 0.23 + seed)));

let idCounter = 1000;
const nextId = () => `m-${idCounter++}`;

function make(conversationId: string, seq: number, from: { id: string; name: string }, minutesAgo: number, p: Partial<Message>): Message {
  return {
    id: nextId(),
    conversationId,
    seq,
    senderId: from.id,
    senderName: from.name,
    clientId: `seed-${conversationId}-${seq}`,
    kind: 'text',
    body: null,
    photo: null,
    voice: null,
    replyTo: null,
    forwarded: false,
    reactions: [],
    status: 'read',
    createdAt: min(minutesAgo),
    deletedAt: null,
    ...p,
  };
}

const store = new Map<string, Message[]>();
const listeners = new Map<string, Set<ConversationEvents>>();
const sentCount = new Map<string, number>();
/** Taille des groupes, tenue à jour par le module des groupes. */
export const groupSize = new Map<string, number>();

function seed(id: string): Message[] {
  const me = { id: ME, name: 'Moi' };
  const peer = PEERS[id];
  const group = GROUP_MEMBERS[id];
  const a = peer ?? group?.[0] ?? { id: 'u-x', name: 'Ami' };
  const b = group?.[1] ?? a;
  let seq = 0;
  const list: Message[] = [];
  const add = (from: typeof a, ago: number, p: Partial<Message>) => {
    const m = make(id, ++seq, from, ago, p);
    list.push(m);
    return m;
  };
  // Communauté (hors promo déjà scénarisée) : ses annonces, de la plus ancienne à la plus récente.
  const membership = memberships.find((x) => x.conversationId === id);
  if (membership && !group) {
    const list2 = [...(announcements[membership.communityId] ?? [])].reverse();
    for (const an of list2) {
      const minutes = (Date.now() - new Date(an.createdAt).getTime()) / 60_000;
      add({ id: `u-${an.id}`, name: an.authorName }, minutes, { body: an.body });
    }
    return list;
  }
  if (id === 'c-mariem') {
    add(a, 60 * 26, { body: 'Salam ! Tu as fini le TP de réseaux ?' });
    add(me, 60 * 25.8, { body: 'Presque, il me reste la partie VLAN' });
    const photo = add(a, 60 * 25.5, {
      kind: 'photo',
      photo: { uri: 'https://picsum.photos/seed/ohchatly-tableau/720/960', width: 720, height: 960, blurhash: 'LKN]Rv%2Tw=w]~RBVZRi};RPxuwH' },
      body: 'Le schéma du prof au tableau',
    });
    add(me, 60 * 25.4, {
      body: 'Merci, tu me sauves !',
      replyTo: { id: photo.id, senderName: a.name, kind: 'photo', preview: 'Le schéma du prof au tableau' },
      reactions: [{ emoji: '❤️', count: 1, mine: false }],
    });
    add(a, 40, { kind: 'voice', voice: { uri: null, durationSec: 23, waveform: wave(3) } });
    add(me, 12, { body: 'Ok je t’appelle après la prière' });
    add(a, 3, { body: 'On se retrouve à 18 h ?', status: 'delivered' });
  } else if (group) {
    add(a, 120, { body: 'Bonjour à tous 👋' });
    add(b, 90, { body: 'Salam, ça va ?', reactions: [{ emoji: '👍', count: 2, mine: true }] });
    add(me, 80, { body: 'Hamdoulillah, et vous ?' });
    add(a, 45, { kind: 'photo', photo: { uri: 'https://picsum.photos/seed/ohchatly-groupe/800/600', width: 800, height: 600, blurhash: 'L6PZfSi_.AyE_3t7t7R**0o#DgR4' } });
    add(b, 30, { body: id === 'c-promo' ? 'Examen de réseaux lundi 8 h, salle 3' : 'Super photo !' });
  } else {
    const preview = conversations.find((c) => c.id === id)?.lastMessage;
    add(a, 200, { body: 'Salam, comment tu vas ?' });
    add(me, 190, { body: 'Bien hamdoulillah, et toi ?' });
    if (preview?.kind === 'voice') add(me, 60 * 20, { kind: 'voice', voice: { uri: null, durationSec: preview.durationSec ?? 30, waveform: wave(7) } });
    else if (preview) add(preview.mine ? me : a, 90, { body: preview.text });
  }
  return list;
}

/**
 * Communauté : discussion libre dans les promos, villes et passions ; annonces réservées
 * aux délégués / enseignants / admins dans les écoles et filières. Première annonce épinglée.
 */
function communityInfo(id: string) {
  const m = memberships.find((x) => x.conversationId === id);
  if (!m) return { canPost: true, communityId: null, pinned: null };
  const com = communities.find((x) => x.id === m.communityId);
  const open = !com || com.type !== 'school' || com.graduationYear !== undefined;
  const first = announcements[m.communityId]?.[0];
  return {
    canPost: open || m.role !== 'member',
    communityId: m.communityId,
    pinned: first ? { body: first.body, senderName: first.authorName } : null,
  };
}

/** Nouvelle discussion (groupe créé, premier message privé) : pas d'historique. */
export function startEmpty(id: string) {
  if (!store.has(id)) store.set(id, []);
}

const get = (id: string) => {
  if (!store.has(id)) store.set(id, seed(id));
  return store.get(id)!;
};
const emit = (id: string, fn: (l: ConversationEvents) => void) => listeners.get(id)?.forEach(fn);
const delay = <T>(v: T, ms = 300) => new Promise<T>((r) => setTimeout(() => r(v), ms));

function update(id: string, messageId: string, patch: (m: Message) => Message): Message {
  const list = get(id);
  const i = list.findIndex((m) => m.id === messageId);
  if (i < 0) throw new Error('MESSAGE_NOT_FOUND');
  list[i] = patch(list[i]);
  return list[i];
}

function preview(m: Message): string {
  if (m.kind === 'photo') return m.body ?? 'Photo';
  if (m.kind === 'voice') return 'Message vocal';
  return m.body ?? '';
}

/** Met à jour l'aperçu de la liste des discussions (dernier message, heure, « écrit… »). */
function touchPreview(id: string, m: Message) {
  const c = conversations.find((x) => x.id === id);
  if (!c) return;
  c.typing = false;
  c.updatedAt = m.createdAt;
  c.lastMessage = {
    kind: m.kind,
    text: m.body ?? '',
    mine: m.senderId === ME,
    status: m.status === 'failed' ? 'sent' : m.status,
    senderName: m.senderId === ME ? undefined : m.senderName,
    durationSec: m.voice?.durationSec,
  };
}

function simulatePeer(id: string, sent: Message) {
  const peer = PEERS[id] ?? GROUP_MEMBERS[id]?.[0];
  if (!peer) return;
  setTimeout(() => emit(id, (l) => l.onUpdate(update(id, sent.id, (m) => ({ ...m, status: 'delivered' })))), 700);
  setTimeout(() => emit(id, (l) => l.onUpdate(update(id, sent.id, (m) => ({ ...m, status: 'read' })))), 1600);
  // L'ami répond à mon 1er message, puis un sur deux.
  const n = (sentCount.get(id) ?? 0) + 1;
  sentCount.set(id, n);
  if (n % 2 === 0) return;
  setTimeout(() => emit(id, (l) => l.onTyping(peer.id, peer.name, true)), 2000);
  setTimeout(() => {
    emit(id, (l) => l.onTyping(peer.id, peer.name, false));
    const list = get(id);
    const reply = make(id, list.length + 1, peer, 0, { body: REPLIES[sent.seq % REPLIES.length], status: 'delivered' });
    list.push(reply);
    touchPreview(id, reply);
    emit(id, (l) => l.onMessage(reply));
  }, 4200);
}

export const mockConversation = {
  async info(id: string): Promise<ConversationInfo> {
    const c = conversations.find((x) => x.id === id);
    if (!c) throw new Error('CONVERSATION_NOT_FOUND');
    return delay(
      {
        id,
        type: c.type,
        title: c.title,
        online: c.online,
        memberCount:
          c.type === 'DIRECT'
            ? 2
            : c.type === 'COMMUNITY'
              ? (communities.find((x) => x.id === memberships.find((m) => m.conversationId === id)?.communityId)?.memberCount ?? 0)
              : (groupSize.get(id) ?? 6),
        flame: c.flame,
        ...communityInfo(id),
      },
      250,
    );
  },
  async messages(id: string, opts?: { beforeSeq?: number; limit?: number }) {
    const list = get(id).filter((m) => opts?.beforeSeq === undefined || m.seq < opts.beforeSeq);
    return delay(list.slice(-(opts?.limit ?? 50)).map((m) => ({ ...m })), 450);
  },
  async send(id: string, out: OutgoingMessage): Promise<Message> {
    const list = get(id);
    const dup = list.find((m) => m.clientId === out.clientId);
    if (dup) return delay(dup, 200);
    const replied = out.replyToId ? list.find((m) => m.id === out.replyToId) : undefined;
    const m = make(id, list.length + 1, { id: ME, name: 'Moi' }, 0, {
      clientId: out.clientId,
      kind: out.kind,
      body: out.body ?? null,
      photo: out.photo ?? null,
      voice: out.voice ?? null,
      forwarded: !!out.forwardedFromId,
      replyTo: replied ? { id: replied.id, senderName: replied.senderName, kind: replied.kind, preview: preview(replied) } : null,
      status: 'sent',
    });
    list.push(m);
    touchPreview(id, m);
    await delay(null, 350);
    // Flamme en danger : l'autre a déjà écrit aujourd'hui, mon message la sauve (+1 jour).
    const conv = conversations.find((x) => x.id === id);
    if (conv?.flame?.atRisk) {
      conv.flame = { days: conv.flame.days + 1, atRisk: false };
      const flame = conv.flame;
      const milestone = FLAME_MILESTONES.includes(flame.days) ? flame.days : null;
      setTimeout(() => emit(id, (l) => l.onFlame?.(flame, milestone)), 400);
    }
    simulatePeer(id, m);
    return { ...m };
  },
  async react(id: string, messageId: string, emoji: string | null) {
    const m = update(id, messageId, (msg) => {
      const others = msg.reactions
        .map((r): Reaction => (r.mine ? { ...r, count: r.count - 1, mine: false } : r))
        .filter((r) => r.count > 0);
      if (!emoji) return { ...msg, reactions: others };
      const existing = others.find((r) => r.emoji === emoji);
      return {
        ...msg,
        reactions: existing
          ? others.map((r) => (r.emoji === emoji ? { ...r, count: r.count + 1, mine: true } : r))
          : [...others, { emoji, count: 1, mine: true }],
      };
    });
    return delay({ ...m }, 150);
  },
  async deleteMessage(id: string, messageId: string) {
    const m = update(id, messageId, (msg) => ({ ...msg, deletedAt: new Date().toISOString(), body: null, photo: null, voice: null }));
    return delay({ ...m }, 200);
  },
  markRead: (id: string) => {
    const c = conversations.find((x) => x.id === id);
    if (c) c.unread = 0;
    return delay(undefined, 100);
  },
  subscribe(id: string, events: ConversationEvents) {
    if (!listeners.has(id)) listeners.set(id, new Set());
    listeners.get(id)!.add(events);
    return () => listeners.get(id)?.delete(events);
  },
};
