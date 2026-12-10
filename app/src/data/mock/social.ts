import type { FlameEntry, Friend, FriendRequest, PublicProfile } from '../models';
import { conversations } from './data';

/**
 * Amis fictifs. La flamme vient de la conversation (une seule source de vérité) :
 * la liste des discussions, la carte « flammes à sauver » et « Mes flammes » restent d'accord.
 */
interface Person {
  id: string;
  displayName: string;
  username: string;
  online: boolean;
}

const people: Person[] = [
  { id: 'u-mariem', displayName: 'Mariem Mint Ahmed', username: 'mariem.ma', online: true },
  { id: 'u-sidi', displayName: 'Sidi Ould Mohamed', username: 'sidi.om', online: false },
  { id: 'u-khadijetou', displayName: 'Khadijetou Brahim', username: 'khadijetou', online: true },
  { id: 'u-aminetou', displayName: 'Aminetou Sow', username: 'aminetou.sow', online: false },
  { id: 'u-cheikh', displayName: 'Cheikh Diallo', username: 'cheikh.d', online: false },
  { id: 'u-yahya', displayName: 'Yahya Ould Ely', username: 'yahya.ely', online: true },
  { id: 'u-vall', displayName: 'Vall Ould Cheikh', username: 'vall.oc', online: false },
  { id: 'u-fatimetou', displayName: 'Fatimetou Mint Sidi', username: 'fatimetou.ms', online: true },
  { id: 'u-moussa', displayName: 'Moussa Ba', username: 'moussa.ba', online: false },
  { id: 'u-oumar', displayName: 'Oumar Sy', username: 'oumar.sy', online: false },
  { id: 'u-lalla', displayName: 'Lalla Mint Brahim', username: 'lalla.mb', online: true },
  { id: 'u-ely', displayName: 'Ely Cheikh', username: 'ely.cheikh', online: false },
  { id: 'u-aicha', displayName: 'Aïcha Kane', username: 'aicha.kane', online: false },
];

const CONV: Record<string, string> = {
  'u-mariem': 'c-mariem',
  'u-sidi': 'c-sidi',
  'u-khadijetou': 'c-khadijetou',
  'u-aminetou': 'c-aminetou',
  'u-cheikh': 'c-cheikh',
};
const BEST: Record<string, number> = { 'u-mariem': 140, 'u-sidi': 42, 'u-khadijetou': 21, 'u-aminetou': 9, 'u-cheikh': 29 };

const friendIds = new Set(['u-mariem', 'u-sidi', 'u-khadijetou', 'u-aminetou', 'u-cheikh', 'u-yahya']);
const closeIds = new Set(['u-mariem', 'u-khadijetou']);
const blockedIds = new Set<string>();
let incoming: { id: string; userId: string; createdAt: string }[] = [
  { id: 'r-vall', userId: 'u-vall', createdAt: new Date(Date.now() - 3 * 3600_000).toISOString() },
  { id: 'r-fatimetou', userId: 'u-fatimetou', createdAt: new Date(Date.now() - 26 * 3600_000).toISOString() },
];
let outgoing: { id: string; userId: string; createdAt: string }[] = [
  { id: 'r-moussa', userId: 'u-moussa', createdAt: new Date(Date.now() - 50 * 3600_000).toISOString() },
];
let reqCounter = 0;

const delay = <T>(v: T, ms = 300) => new Promise<T>((r) => setTimeout(() => r(v), ms));
const person = (id: string) => {
  const p = people.find((x) => x.id === id);
  if (!p) throw new Error('USER_NOT_FOUND');
  return p;
};

function relation(id: string): PublicProfile['relation'] {
  if (friendIds.has(id)) return 'friend';
  if (outgoing.some((r) => r.userId === id)) return 'outgoing';
  if (incoming.some((r) => r.userId === id)) return 'incoming';
  return 'none';
}

function profile(id: string): PublicProfile {
  const p = person(id);
  // « Amis en commun » stable et plausible.
  const mutual = friendIds.has(id) ? 0 : (p.username.length * 7) % 5;
  return { id, displayName: p.displayName, username: p.username, mutualFriends: mutual, relation: relation(id) };
}

function friend(id: string): Friend {
  const p = person(id);
  const conversationId = CONV[id] ?? null;
  const flame = conversations.find((c) => c.id === conversationId)?.flame ?? null;
  return { id, displayName: p.displayName, username: p.username, online: p.online, closeFriend: closeIds.has(id), flame, conversationId };
}

function request(r: { id: string; userId: string; createdAt: string }): FriendRequest {
  return { id: r.id, user: profile(r.userId), createdAt: r.createdAt };
}

export const mockFriends = {
  friends: () => delay([...friendIds].filter((id) => !blockedIds.has(id)).map(friend), 350),
  requests: () => delay({ incoming: incoming.map(request), outgoing: outgoing.map(request) }, 300),
  search(q: string) {
    const n = q.trim().replace(/^@/, '').toLowerCase();
    if (n.length < 2) return delay([] as PublicProfile[], 100);
    return delay(
      people
        .filter((p) => !blockedIds.has(p.id) && (p.username.includes(n) || p.displayName.toLowerCase().includes(n)))
        .slice(0, 15)
        .map((p) => profile(p.id)),
      300,
    );
  },
  fromQr(payload: string) {
    const m = /^ohchatly:\/\/add\/([a-z0-9._]{3,20})$/.exec(payload.trim());
    const p = m && people.find((x) => x.username === m[1]);
    return p ? delay(profile(p.id), 200) : Promise.reject(new Error('QR_NOT_RECOGNIZED'));
  },
  sendRequest(userId: string) {
    // Si l'autre m'avait déjà invité, la demande devient une amitié.
    const back = incoming.find((r) => r.userId === userId);
    if (back) return mockFriends.accept(back.id);
    if (!outgoing.some((r) => r.userId === userId)) {
      outgoing = [...outgoing, { id: `r-${++reqCounter}`, userId, createdAt: new Date().toISOString() }];
    }
    return delay(undefined, 300);
  },
  accept(requestId: string) {
    const r = incoming.find((x) => x.id === requestId);
    if (r) friendIds.add(r.userId);
    incoming = incoming.filter((x) => x.id !== requestId);
    return delay(undefined, 300);
  },
  decline(requestId: string) {
    incoming = incoming.filter((x) => x.id !== requestId);
    return delay(undefined, 250);
  },
  cancel(requestId: string) {
    outgoing = outgoing.filter((x) => x.id !== requestId);
    return delay(undefined, 250);
  },
  remove(userId: string) {
    friendIds.delete(userId);
    closeIds.delete(userId);
    return delay(undefined, 250);
  },
  setCloseFriend(userId: string, close: boolean) {
    if (close) closeIds.add(userId);
    else closeIds.delete(userId);
    const c = conversations.find((x) => x.id === CONV[userId]);
    if (c) c.closeFriend = close;
    return delay(undefined, 150);
  },
  block(userId: string) {
    blockedIds.add(userId);
    friendIds.delete(userId);
    closeIds.delete(userId);
    incoming = incoming.filter((r) => r.userId !== userId);
    outgoing = outgoing.filter((r) => r.userId !== userId);
    return delay(undefined, 250);
  },
  unblock(userId: string) {
    blockedIds.delete(userId);
    return delay(undefined, 250);
  },
  blocked: () => delay([...blockedIds].map((id) => ({ ...profile(id), relation: 'none' as const })), 200),
  flames: (): Promise<FlameEntry[]> =>
    delay(
      [...friendIds]
        .filter((id) => !blockedIds.has(id))
        .map(friend)
        .filter((f): f is Friend & { flame: NonNullable<Friend['flame']> } => !!f.flame)
        .map((f) => ({ friend: f, flame: f.flame, best: Math.max(BEST[f.id] ?? 0, f.flame.days) }))
        .sort((a, b) => b.flame.days - a.flame.days),
      350,
    ),
};
