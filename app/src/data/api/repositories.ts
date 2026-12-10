import * as Device from 'expo-device';
import { randomUUID } from 'expo-crypto';
import { Platform } from 'react-native';
import { session } from '@/core/session';
import type {
  ChatPreview,
  Community,
  CommunityRole,
  ConversationInfo,
  Friend,
  FriendRequest,
  Message,
  MessageKind,
  MessageStatus,
  MyCommunity,
  PrivacySettings,
  PublicProfile,
  Relation,
  User,
} from '../models';
import type { Repositories } from '../repositories';
import { mediaSrc } from '@/core/config';
import { uploadMedia } from '../social';
import { api, ApiError, ApiMissing, tokens } from './api';
import { disconnect, emitTyping, listen, REALTIME } from './realtime';
import type {
  ConversationDetail,
  ConversationSummary,
  Me,
  MemberRole,
  Message as ServerMessage,
  MyMembership,
  OrgUnit,
  PublicUser,
  ServerFlame,
  TokenPair,
  Visibility,
} from './types';

/**
 * Branchement sur le serveur existant (server/src), sans le modifier.
 * Ce qui n'existe pas encore côté serveur rejette avec ApiMissing : l'écran affiche
 * « Bientôt sur le serveur ». La forme attendue de chaque route manquante est dans
 * docs/api-manquante.md.
 */

const missing = (route: string) => () => Promise.reject(new ApiMissing(route));
const meId = () => session.get().user?.id ?? '';

// ——— Messages ———

const KINDS: Record<ServerMessage['type'], MessageKind> = { TEXT: 'text', IMAGE: 'photo', VOICE: 'voice', VIDEO: 'video', SYSTEM: 'text' };

/** Réactions brutes (une par personne) → compteurs par emoji. */
function countReactions(list: ServerMessage['reactions']): Message['reactions'] {
  const map = new Map<string, { emoji: string; count: number; mine: boolean }>();
  for (const r of list ?? []) {
    const e = map.get(r.emoji) ?? { emoji: r.emoji, count: 0, mine: false };
    e.count += 1;
    e.mine ||= r.userId === meId();
    map.set(r.emoji, e);
  }
  return [...map.values()];
}

const PREVIEW: Record<MessageKind, string> = { text: '', photo: 'Photo', voice: 'Message vocal', video: 'Vidéo' };

const toFlame = (f: ServerFlame | null | undefined) =>
  f ? { days: f.days, atRisk: f.atRisk, best: f.best, waitingFor: f.waitingFor, startedAt: f.startedAt } : null;

/** Détail des conversations ouvertes : curseurs de lecture (coches) et noms des membres. */
const details = new Map<string, ConversationDetail>();
const inflight = new Map<string, Promise<ConversationDetail>>();
/** Messages déjà affichés, par conversation : citations de réponse et mise à jour des coches. */
const seen = new Map<string, Map<string, Message>>();

function loadDetail(id: string): Promise<ConversationDetail> {
  let p = inflight.get(id);
  if (!p) {
    p = api
      .get<ConversationDetail>(`/conversations/${id}`)
      .then((d) => {
        details.set(id, d);
        return d;
      })
      .finally(() => inflight.delete(id));
    inflight.set(id, p);
  }
  return p;
}

/** Coches de mes messages : « lu » quand tous les autres ont lu, « reçu » quand tous ont reçu. */
function statusOf(conversationId: string, seq: number): MessageStatus {
  const others = details.get(conversationId)?.members?.filter((m) => m.user.id !== meId());
  if (!others || others.length === 0) return 'sent';
  if (others.every((m) => m.lastReadSeq >= seq)) return 'read';
  if (others.every((m) => m.lastDeliveredSeq >= seq)) return 'delivered';
  return 'sent';
}

/** Avance les curseurs d'un membre, puis met à jour la coche de mes messages concernés. */
function moveCursor(conversationId: string, userId: string, read: number, delivered: number, onUpdate: (m: Message) => void) {
  const member = details.get(conversationId)?.members?.find((x) => x.user.id === userId);
  if (!member) return;
  member.lastReadSeq = Math.max(member.lastReadSeq, read);
  member.lastDeliveredSeq = Math.max(member.lastDeliveredSeq, delivered, member.lastReadSeq);
  const cache = seen.get(conversationId);
  for (const m of cache?.values() ?? []) {
    if (m.senderId !== meId() || m.deletedAt) continue;
    const status = statusOf(conversationId, m.seq);
    if (status === m.status) continue;
    const updated: Message = { ...m, status };
    cache!.set(m.id, updated);
    onUpdate(updated);
  }
}

function toMessage(m: ServerMessage): Message {
  const cache = seen.get(m.conversationId);
  const quoted = m.replyToId ? cache?.get(m.replyToId) : undefined;
  const kind = KINDS[m.type];
  const url = mediaSrc(m.mediaUrl);
  const meta = m.meta ?? {};
  const msg: Message = {
    id: m.id,
    conversationId: m.conversationId,
    seq: m.seq,
    senderId: m.senderId,
    senderName: m.sender?.displayName ?? '…',
    clientId: m.clientId,
    kind,
    body: m.body,
    photo: kind === 'photo' && url ? { uri: url, width: meta.width ?? 4, height: meta.height ?? 3 } : null,
    voice: kind === 'voice' ? { uri: url, durationSec: meta.durationSec ?? 0, waveform: meta.waveform ?? [] } : null,
    video: kind === 'video' && url ? { uri: url, width: meta.width ?? 16, height: meta.height ?? 9 } : null,
    expiresAt: m.expiresAt ?? null,
    expired: m.expired ?? false,
    replyTo: m.replyTo
      ? {
          id: m.replyTo.id,
          senderName: m.replyTo.senderName,
          kind: KINDS[m.replyTo.type],
          preview: m.replyTo.body ?? PREVIEW[KINDS[m.replyTo.type]],
        }
      : quoted
        ? { id: quoted.id, senderName: quoted.senderName, kind: quoted.kind, preview: quoted.body ?? '' }
        : null,
    forwarded: false,
    reactions: countReactions(m.reactions),
    status: m.senderId === meId() ? statusOf(m.conversationId, m.seq) : 'read',
    createdAt: m.createdAt,
    deletedAt: m.deletedAt,
  };
  if (!seen.has(m.conversationId)) seen.set(m.conversationId, new Map());
  seen.get(m.conversationId)!.set(m.id, msg);
  return msg;
}

function lastSeqOf(conversationId: string): number {
  let max = details.get(conversationId)?.lastSeq ?? 0;
  for (const m of seen.get(conversationId)?.values() ?? []) max = Math.max(max, m.seq);
  return max;
}

const toPreview = (c: ConversationSummary): ChatPreview => ({
  id: c.id,
  type: c.type,
  title: c.title ?? '…',
  online: false, // présence : route manquante
  closeFriend: false, // amis proches : route manquante (§8)
  pinned: false,
  muted: c.mutedUntil !== null && new Date(c.mutedUntil) > new Date(),
  unread: c.unread,
  flame: toFlame(c.flame),
  peerId: c.peer?.id ?? null,
  avatarUrl: mediaSrc(c.peer?.avatarUrl),
  username: c.peer?.username ?? null,
  typing: false,
  lastMessage: c.lastMessage
    ? {
        kind: KINDS[c.lastMessage.type],
        durationSec: c.lastMessage.meta?.durationSec,
        text: c.lastMessage.expired
          ? 'Message éphémère'
          : c.lastMessage.deletedAt
            ? 'Message supprimé'
            : c.lastMessage.body || PREVIEW[KINDS[c.lastMessage.type]],
        mine: c.lastMessage.senderId === meId(),
        // La liste ne donne pas les curseurs des autres : « envoyé » jusqu'à l'ouverture.
        status: 'sent',
        senderName: c.type === 'DIRECT' ? undefined : c.lastMessage.sender?.displayName,
      }
    : null,
  updatedAt: c.updatedAt,
});

// ——— Utilisateurs ———

/** Nom d'utilisateur, photo et statut n'existent pas encore côté serveur : gardés sur le téléphone. */
function toUser(u: PublicUser): User {
  const user = session.get().user;
  const local = user && user.id === u.id ? user : null;
  return {
    id: u.id,
    displayName: u.displayName,
    bio: u.bio,
    username: local?.username ?? '',
    avatarUrl: local?.avatarUrl ?? null,
    status: local?.status ?? null,
  };
}

const toProfile = (u: PublicUser, relation: Relation): PublicProfile => ({
  id: u.id,
  displayName: u.displayName,
  username: '', // §8 : noms d'utilisateur
  mutualFriends: 0, // §8 : amis en commun
  relation,
});

const toFriend = (u: PublicUser & { username?: string | null }): Friend => ({
  id: u.id,
  displayName: u.displayName,
  username: u.username ?? '',
  online: false,
  closeFriend: false,
  flame: null,
  conversationId: null,
});

/** Demande d'ami → personne concernée (refuser ou annuler = DELETE /friends/:userId). */
const requestUser = new Map<string, string>();

type Requests = { incoming: { id: string; user: PublicUser }[]; outgoing: { id: string; user: PublicUser }[] };

async function loadRequests(): Promise<Requests> {
  const r = await api.get<Requests>('/friends/requests');
  for (const x of [...r.incoming, ...r.outgoing]) requestUser.set(x.id, x.user.id);
  return r;
}

async function userOfRequest(requestId: string): Promise<string> {
  if (!requestUser.has(requestId)) await loadRequests();
  const id = requestUser.get(requestId);
  if (!id) throw new ApiError(404, 'REQUEST_NOT_FOUND');
  return id;
}

const lower = (v: Visibility) => v.toLowerCase() as 'everyone' | 'friends' | 'nobody';
const upper = (v: string) => v.toUpperCase() as Visibility;

const toPrivacy = (me: Me): PrivacySettings => ({
  whoCanMessage: lower(me.whoCanMessage),
  whoSeesOnline: lower(me.whoSeesOnline),
  // Pas encore réglables sur le serveur (§11) : valeurs par défaut de l'app.
  whoSeesStories: 'friends',
  whoSeesFlames: 'friends',
  readReceipts: true, // le serveur envoie toujours les accusés de lecture
});

/** Session courante : son identifiant est dans le jeton d'accès (champ « sid »). */
function currentSessionId(): string | null {
  const token = tokens.access();
  if (!token) return null;
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return (JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, '='))) as { sid?: string }).sid ?? null;
  } catch {
    return null;
  }
}

const deviceName = () =>
  Platform.OS === 'web' ? 'Navigateur web' : [Device.manufacturer, Device.modelName].filter(Boolean).join(' ') || 'Téléphone';

// ——— Communautés (arbre école → filière → promotion) ———

const ROLES: Record<MemberRole, CommunityRole> = { MEMBER: 'member', DELEGATE: 'delegate', TEACHER: 'teacher', ADMIN: 'admin' };
const RANK: MemberRole[] = ['MEMBER', 'DELEGATE', 'TEACHER', 'ADMIN'];

let treeCache: { at: number; units: OrgUnit[] } | null = null;
async function tree(): Promise<OrgUnit[]> {
  if (treeCache && Date.now() - treeCache.at < 60_000) return treeCache.units;
  const units = await api.get<OrgUnit[]>('/communities');
  treeCache = { at: Date.now(), units };
  return units;
}

const toCommunity = (u: OrgUnit): Community => ({
  id: u.id,
  // Le serveur ne connaît encore que les écoles (§4 : communautés génériques).
  type: 'school',
  name: u.name,
  parentId: u.parentId,
  verified: true,
  graduationYear: u.graduationYear ?? undefined,
});

/** Rôle sur une unité : le plus élevé parmi mes adhésions à cette unité ou à ses parents. */
function roleOn(path: string, memberships: MyMembership[]): CommunityRole {
  let best = 0;
  for (const m of memberships) {
    if (path === m.unit.path || path.startsWith(`${m.unit.path}.`)) best = Math.max(best, RANK.indexOf(m.role));
  }
  return ROLES[RANK[best]];
}

async function communityState() {
  const [units, memberships, conversations] = await Promise.all([
    tree(),
    api.get<MyMembership[]>('/communities/mine'),
    api.get<ConversationSummary[]>('/conversations'),
  ]);
  const convByPath = new Map(conversations.filter((c) => c.type === 'COMMUNITY' && c.unitPath).map((c) => [c.unitPath!, c]));
  const isMember = (u: OrgUnit) => convByPath.has(u.path) || memberships.some((m) => m.unit.id === u.id);
  return { units, memberships, convByPath, isMember };
}

const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// ——— Dépôts ———

export const apiRepositories: Repositories = {
  auth: {
    /**
     * Pont temporaire : le serveur demande encore un mot de passe. L'app crée le compte
     * avec un mot de passe aléatoire jamais montré ; le serveur envoie le code par e-mail
     * (en développement, il l'écrit dans ses logs). Connexion par code : §1.
     */
    async requestCode(method, target) {
      if (method === 'phone') throw new ApiError(400, 'PHONE_NOT_SUPPORTED');
      await api.post('/auth/register', {
        email: target,
        password: `${randomUUID()}${randomUUID()}`,
        displayName: target.split('@')[0].slice(0, 60).padEnd(2, '_'),
      });
    },
    async verifyCode(method, target, code) {
      if (method === 'phone') throw new ApiError(400, 'PHONE_NOT_SUPPORTED');
      await tokens.save(await api.post<TokenPair>('/auth/verify-email', { email: target, code, deviceName: deviceName() }));
      const me = await api.get<Me>('/users/me');
      return { user: toUser(me), isNewUser: true };
    },
    async logout() {
      await api.post('/auth/logout').catch(() => {});
      await tokens.clear();
      disconnect();
      details.clear();
      seen.clear();
      requestUser.clear();
      treeCache = null;
    },
  },

  profile: {
    // Pas de noms d'utilisateur sur le serveur : aucun conflit possible (§2).
    isUsernameAvailable: () => Promise.resolve(true),
    async saveProfile({ displayName, username, bio, avatarUri, status }) {
      const me = await api.patch<Me>('/users/me', { displayName, bio: bio ?? '' });
      const local = session.get().user;
      // Nom d'utilisateur, photo et statut restent sur le téléphone (§2, §11).
      return {
        ...toUser(me),
        bio: me.bio || null,
        username,
        avatarUrl: avatarUri,
        status: status === undefined ? (local?.status ?? null) : status,
      };
    },
    async overview() {
      const [me, friends, conversations] = await Promise.all([
        api.get<Me>('/users/me'),
        api.get<PublicUser[]>('/friends'),
        api.get<ConversationSummary[]>('/conversations'),
      ]);
      return {
        user: toUser(me),
        friends: friends.length,
        flames: 0, // flammes : §8
        bestFlame: 0,
        // Comme l'onglet Communautés : école, filière et promotion comptent chacune.
        communities: conversations.filter((c) => c.type === 'COMMUNITY').length,
      };
    },
    privacy: async () => toPrivacy(await api.get<Me>('/users/me')),
    async setPrivacy(patch) {
      const { whoCanMessage, whoSeesOnline, ...rest } = patch;
      if (Object.keys(rest).length > 0) throw new ApiMissing('PATCH /users/me/privacy (whoSeesStories, whoSeesFlames, readReceipts)');
      return toPrivacy(
        await api.patch<Me>('/users/me', {
          ...(whoCanMessage ? { whoCanMessage: upper(whoCanMessage) } : {}),
          ...(whoSeesOnline ? { whoSeesOnline: upper(whoSeesOnline) } : {}),
        }),
      );
    },
    notifications: missing('GET /users/me/notification-settings'),
    setNotifications: missing('PATCH /users/me/notification-settings'),
    async devices() {
      const current = currentSessionId();
      const list = await api.get<{ id: string; deviceName: string | null; lastUsedAt: string }[]>('/auth/sessions');
      return list.map((s) => ({
        id: s.id,
        name: s.deviceName ?? 'Appareil',
        lastActiveAt: s.lastUsedAt,
        current: s.id === current,
      }));
    },
    revokeDevice: (id) => api.delete(`/auth/sessions/${id}`),
    deleteAccount: async () => {
      await api.delete('/users/me');
    },
  },

  communities: {
    interests: missing('GET /interests'),
    suggestedCity: missing('GET /communities/suggested-city'),
    async search(query, type) {
      if (type && type !== 'school') return [];
      const q = normalize(query.trim());
      if (!q && !type) return [];
      return (await tree())
        .filter((u) => u.parentId === null)
        .filter((u) => !q || normalize(u.name).includes(q) || u.aliases.some((a) => normalize(a.alias).includes(q)))
        .slice(0, 12)
        .map(toCommunity);
    },
    children: async (parentId) => (await tree()).filter((u) => u.parentId === parentId).map(toCommunity),
    // Le serveur ne rejoint qu'une promotion (le reste de l'école suit) : §4.
    async join(communityId) {
      await api.post('/communities/join', { unitId: communityId });
    },
    setInterests: missing('PUT /users/me/interests'),
    async mine() {
      const { units, memberships, convByPath, isMember } = await communityState();
      return units.filter(isMember).map(
        (u): MyCommunity => ({
          community: toCommunity(u),
          role: roleOn(u.path, memberships),
          conversationId: convByPath.get(u.path)?.id ?? null,
          alias: u.aliases[0]?.alias ?? null,
          unread: convByPath.get(u.path)?.unread ?? 0,
        }),
      );
    },
    async detail(id) {
      const { units, memberships, convByPath, isMember } = await communityState();
      const unit = units.find((u) => u.id === id);
      if (!unit) throw new ApiError(404, 'UNIT_NOT_FOUND');
      const parent = units.find((u) => u.id === unit.parentId) ?? null;
      const conversationId = convByPath.get(unit.path)?.id ?? null;
      const joined = isMember(unit);
      const pinned = conversationId ? (await loadDetail(conversationId)).pinned : [];
      return {
        community: toCommunity(unit),
        parent: parent ? toCommunity(parent) : null,
        joined,
        role: joined ? roleOn(unit.path, memberships) : null,
        conversationId,
        alias: unit.aliases[0]?.alias ?? null,
        announcements: pinned.map((m) => ({
          id: m.id,
          body: m.body ?? '',
          authorName: m.sender?.displayName ?? '…',
          createdAt: m.createdAt,
        })),
        children: units.filter((u) => u.parentId === id).map((u) => ({ ...toCommunity(u), joined: isMember(u) })),
      };
    },
    leave: missing('DELETE /communities/:id/membership'),
    mentionSuggestions: missing('GET /conversations/:id/mention-suggestions?q='),
  },

  chats: {
    conversations: async () => (await api.get<ConversationSummary[]>('/conversations')).map(toPreview),
    async flamesAtRisk() {
      const list = await api.get<ConversationSummary[]>('/conversations');
      return list
        .filter((c) => c.flame?.atRisk && c.peer)
        .map((c) => ({ userId: c.peer!.id, name: c.peer!.displayName, days: c.flame!.days, conversationId: c.id }));
    },
    async conversation(id) {
      inflight.delete(id); // à l'ouverture, toujours la version fraîche
      const d = await loadDetail(id);
      const peer = d.members?.find((m) => m.user.id !== meId())?.user;
      const title = d.type === 'DIRECT' ? (peer?.displayName ?? '…') : d.type === 'COMMUNITY' ? (d.unit?.name ?? d.title ?? '…') : (d.title ?? '…');
      const pin = d.pinned[0];
      const info: ConversationInfo = {
        id: d.id,
        type: d.type,
        title,
        online: false,
        memberCount: d.memberCount,
        flame: toFlame(d.flame),
        peerId: d.peer?.id ?? null,
        avatarUrl: mediaSrc(d.peer?.avatarUrl),
        username: d.peer?.username ?? null,
        canPost: d.canPost,
        communityId: d.unit?.id ?? null,
        pinned: pin ? { body: pin.body ?? '', senderName: pin.sender?.displayName ?? '…' } : null,
      };
      return info;
    },
    async messages(id, opts) {
      // Sans « beforeSeq », le serveur renvoie les plus anciens : on part de la fin.
      const beforeSeq = opts?.beforeSeq ?? (await loadDetail(id)).lastSeq + 1;
      const list = await api.get<ServerMessage[]>(`/conversations/${id}/messages?beforeSeq=${beforeSeq}&limit=${opts?.limit ?? 50}`);
      return list.map(toMessage);
    },
    async send(id, out) {
      let mediaKey: string | undefined;
      let meta: Record<string, unknown> | undefined;
      if (out.kind !== 'text') {
        // Le fichier part d'abord (POST /media), le message ne porte que sa clé.
        const uri = out.photo?.uri ?? out.video?.uri ?? out.voice?.uri;
        if (!uri && !out.file) throw new ApiError(400, 'FILE_REQUIRED');
        const mimeType =
          out.file?.type.split(';')[0] ||
          (out.kind === 'photo' ? 'image/jpeg' : out.kind === 'video' ? 'video/mp4' : 'audio/webm');
        const up = await uploadMedia({ uri: uri ?? '', mimeType, file: out.file, name: `${out.kind}` });
        mediaKey = up.key;
        meta =
          out.kind === 'voice'
            ? { durationSec: Math.round((out.voice?.durationSec ?? 0) * 10) / 10, waveform: (out.voice?.waveform ?? []).slice(0, 64) }
            : (() => {
                const d = out.photo ?? out.video;
                return d && d.width > 0 ? { width: Math.round(d.width), height: Math.round(d.height) } : undefined;
              })();
      }
      const type = { text: 'TEXT', photo: 'IMAGE', voice: 'VOICE', video: 'VIDEO' }[out.kind];
      const { message } = await api.post<{ message: ServerMessage }>(`/conversations/${id}/messages`, {
        clientId: out.clientId,
        type,
        ...(out.body ? { body: out.body } : {}),
        ...(mediaKey ? { mediaKey } : {}),
        ...(meta ? { meta } : {}),
        ...(out.ephemeralSec ? { ephemeralSec: out.ephemeralSec } : {}),
        ...(out.replyToId ? { replyToId: out.replyToId } : {}),
      });
      return toMessage(message);
    },
    async react(_id, messageId, emoji) {
      return toMessage(await api.post<ServerMessage>(`/messages/${messageId}/reaction`, { emoji }));
    },
    async deleteMessage(id, messageId) {
      await api.delete(`/messages/${messageId}`);
      const m = seen.get(id)?.get(messageId);
      if (!m) throw new ApiError(404, 'MESSAGE_NOT_FOUND');
      const deleted: Message = { ...m, body: null, deletedAt: new Date().toISOString() };
      seen.get(id)!.set(messageId, deleted);
      return deleted;
    },
    async markRead(id) {
      const seq = lastSeqOf(id);
      if (seq > 0) await api.post(`/conversations/${id}/read`, { seq });
    },
    async openDirect(userId) {
      return (await api.post<{ id: string }>('/conversations/direct', { userId })).id;
    },
    typing: emitTyping,
    subscribe(id, events) {
      // « … écrit » s'efface tout seul si l'arrêt n'arrive jamais (réseau coupé).
      const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();
      const stopListening = listen({
        'message:new': (m) => {
          if (m.conversationId !== id) return;
          // Le serveur considère que l'auteur a lu tout ce qui précède son message.
          if (m.senderId !== meId()) moveCursor(id, m.senderId, m.seq, m.seq, events.onUpdate);
          events.onMessage(toMessage(m));
        },
        'message:updated': (m) => {
          if (m.conversationId === id) events.onUpdate(toMessage(m));
        },
        flame: (f) => {
          if (f.conversationId === id) {
            events.onFlame?.({ days: f.days, atRisk: false, waitingFor: null }, f.milestone);
          }
        },
        receipt: (r) => {
          if (r.conversationId === id && r.userId !== meId()) moveCursor(id, r.userId, r.lastReadSeq, r.lastDeliveredSeq, events.onUpdate);
        },
        typing: (e) => {
          if (e.conversationId !== id) return;
          const name = details.get(id)?.members?.find((m) => m.user.id === e.userId)?.user.displayName ?? '…';
          clearTimeout(typingTimers.get(e.userId));
          if (e.typing) typingTimers.set(e.userId, setTimeout(() => events.onTyping(e.userId, name, false), 6000));
          events.onTyping(e.userId, name, e.typing);
        },
      });
      // Sans temps réel : nouveaux messages relus toutes les 4 secondes.
      let after = lastSeqOf(id);
      const poll = REALTIME
        ? null
        : setInterval(() => {
            void api
              .get<ServerMessage[]>(`/conversations/${id}/messages?afterSeq=${after}&limit=50`)
              .then((list) => {
                for (const m of list) {
                  after = Math.max(after, m.seq);
                  if (m.senderId !== meId()) events.onMessage(toMessage(m));
                }
                // Sans temps réel, la flamme et les réactions sont relues avec le détail.
                if (list.length > 0) {
                  inflight.delete(id);
                  void loadDetail(id).then((d) => {
                    const f = toFlame(d.flame);
                    if (f) events.onFlame?.(f, null);
                  });
                }
              })
              .catch(() => {});
          }, 4000);
      return () => {
        if (poll) clearInterval(poll);
        typingTimers.forEach(clearTimeout);
        stopListening();
      };
    },
  },

  stories: {
    feed: missing('GET /stories/feed'),
    markSeen: missing('POST /stories/:id/view'),
    reply: missing('POST /stories/:id/reply'),
    react: missing('POST /stories/:id/reaction'),
    mine: missing('GET /stories/mine'),
    viewers: missing('GET /stories/:id/viewers'),
    publish: missing('POST /stories'),
    remove: missing('DELETE /stories/:id'),
  },

  friends: {
    friends: async () => (await api.get<PublicUser[]>('/friends')).map(toFriend),
    async requests() {
      const r = await loadRequests();
      // Le serveur ne donne pas encore la date de la demande (§8).
      const now = new Date().toISOString();
      return {
        incoming: r.incoming.map((x): FriendRequest => ({ id: x.id, user: toProfile(x.user, 'incoming'), createdAt: now })),
        outgoing: r.outgoing.map((x): FriendRequest => ({ id: x.id, user: toProfile(x.user, 'outgoing'), createdAt: now })),
      };
    },
    // Recherche par nom (le serveur n'a pas encore de noms d'utilisateur, §8).
    async search(query) {
      const q = query.trim().replace(/^@/, '');
      if (q.length < 2) return [];
      const [users, friends, requests] = await Promise.all([
        api.get<PublicUser[]>(`/users?q=${encodeURIComponent(q)}`),
        api.get<PublicUser[]>('/friends'),
        loadRequests(),
      ]);
      const relation = (id: string): Relation =>
        friends.some((f) => f.id === id)
          ? 'friend'
          : requests.incoming.some((r) => r.user.id === id)
            ? 'incoming'
            : requests.outgoing.some((r) => r.user.id === id)
              ? 'outgoing'
              : 'none';
      return users.map((u) => toProfile(u, relation(u.id)));
    },
    fromQr: missing('GET /users/by-username/:username'),
    async sendRequest(userId) {
      await api.post(`/friends/${userId}`);
    },
    async accept(requestId) {
      await api.post(`/friends/requests/${requestId}/accept`);
    },
    async decline(requestId) {
      await api.delete(`/friends/${await userOfRequest(requestId)}`);
    },
    async cancel(requestId) {
      await api.delete(`/friends/${await userOfRequest(requestId)}`);
    },
    remove: (userId) => api.delete(`/friends/${userId}`),
    setCloseFriend: missing('PUT /friends/:userId/close'),
    block: (userId) => api.post(`/blocks/${userId}`),
    unblock: (userId) => api.delete(`/blocks/${userId}`),
    blocked: async () => (await api.get<PublicUser[]>('/blocks')).map((u) => toProfile(u, 'none')),
    flames: missing('GET /streaks'),
  },

  groups: {
    // Photo du groupe : §9 (le serveur ne garde que le nom et les membres).
    create: async ({ title, memberIds }) => (await api.post<{ id: string }>('/conversations/group', { title, memberIds })).id,
    async info(id) {
      inflight.delete(id);
      const [d, list] = await Promise.all([loadDetail(id), api.get<ConversationSummary[]>('/conversations')]);
      const mine = list.find((c) => c.id === id);
      return {
        id: d.id,
        title: d.title ?? '…',
        photoUrl: null,
        members: (d.members ?? []).map((m) => ({
          id: m.user.id,
          displayName: m.user.displayName,
          role: m.role === 'ADMIN' ? ('admin' as const) : ('member' as const),
          online: false,
          isMe: m.user.id === meId(),
        })),
        myRole: mine?.role === 'ADMIN' ? 'admin' : 'member',
        mutedUntil: mine?.mutedUntil ?? null,
      };
    },
    rename: missing('PATCH /groups/:id'),
    setPhoto: missing('PATCH /groups/:id (photoKey)'),
    addMembers: missing('POST /groups/:id/members'),
    removeMember: missing('DELETE /groups/:id/members/:userId'),
    setRole: missing('PUT /groups/:id/members/:userId/role'),
    leave: missing('DELETE /groups/:id/members/me'),
    setMuted: missing('PUT /conversations/:id/mute'),
  },
};
