import type { GroupInfo, GroupMember, GroupRole } from '../models';
import { groupSize, ME, startEmpty } from './conversation';
import { conversations } from './data';
import { mockFriends } from './social';

interface StoredGroup {
  title: string;
  photoUrl: string | null;
  members: Omit<GroupMember, 'isMe'>[];
}

const me = (name = 'Moi'): Omit<GroupMember, 'isMe'> => ({ id: ME, displayName: name, role: 'member', online: true });

const groups = new Map<string, StoredGroup>([
  [
    'c-famille',
    {
      title: 'Famille Ahmed Salem',
      photoUrl: null,
      members: [
        { id: 'u-maman', displayName: 'Maman', role: 'admin', online: false },
        { id: 'u-brahim', displayName: 'Brahim', role: 'member', online: true },
        { id: 'u-zeinebou', displayName: 'Zeinebou', role: 'member', online: false },
        { id: 'u-papa', displayName: 'Papa', role: 'admin', online: false },
        me(),
        { id: 'u-tata', displayName: 'Tata Mariem', role: 'member', online: false },
      ],
    },
  ],
  [
    'c-dev',
    {
      title: 'Projet appli mobile',
      photoUrl: null,
      members: [
        { ...me(), role: 'admin' },
        { id: 'u-yahya', displayName: 'Yahya Ould Ely', role: 'member', online: true },
        { id: 'u-mariem', displayName: 'Mariem Mint Ahmed', role: 'admin', online: true },
        { id: 'u-sidi', displayName: 'Sidi Ould Mohamed', role: 'member', online: false },
      ],
    },
  ],
]);
for (const [id, g] of groups) groupSize.set(id, g.members.length);

let counter = 0;
const delay = <T>(v: T, ms = 300) => new Promise<T>((r) => setTimeout(() => r(v), ms));
const group = (id: string) => {
  const g = groups.get(id);
  if (!g) throw new Error('GROUP_NOT_FOUND');
  return g;
};
const conv = (id: string) => conversations.find((c) => c.id === id);
const sync = (id: string) => {
  const g = group(id);
  groupSize.set(id, g.members.length);
  const c = conv(id);
  if (c) c.title = g.title;
};

export const mockGroups = {
  async create(input: { title: string; photoUri: string | null; memberIds: string[] }) {
    const friends = await mockFriends.friends();
    const id = `c-group-${++counter}`;
    groups.set(id, {
      title: input.title,
      photoUrl: input.photoUri,
      members: [
        { ...me(), role: 'admin' },
        ...friends
          .filter((f) => input.memberIds.includes(f.id))
          .map((f) => ({ id: f.id, displayName: f.displayName, role: 'member' as const, online: f.online })),
      ],
    });
    conversations.unshift({
      id,
      type: 'GROUP',
      title: input.title,
      online: false,
      closeFriend: false,
      pinned: false,
      muted: false,
      unread: 0,
      flame: null,
      typing: false,
      lastMessage: null,
      updatedAt: new Date().toISOString(),
    });
    startEmpty(id);
    sync(id);
    return delay(id, 500);
  },
  info(id: string): Promise<GroupInfo> {
    const g = group(id);
    const c = conv(id);
    const mine = g.members.find((m) => m.id === ME);
    return delay(
      {
        id,
        title: g.title,
        photoUrl: g.photoUrl,
        // Admins d'abord, puis par nom ; moi en tête de mon rôle.
        members: g.members
          .map((m) => ({ ...m, isMe: m.id === ME }))
          .sort((a, b) => (a.role === b.role ? Number(b.isMe) - Number(a.isMe) || a.displayName.localeCompare(b.displayName) : a.role === 'admin' ? -1 : 1)),
        myRole: mine?.role ?? 'member',
        mutedUntil: c?.muted ? (c as { mutedUntil?: string }).mutedUntil ?? 'always' : null,
      },
      300,
    );
  },
  rename(id: string, title: string) {
    group(id).title = title;
    sync(id);
    return delay(undefined, 250);
  },
  setPhoto(id: string, photoUri: string | null) {
    group(id).photoUrl = photoUri;
    return delay(undefined, 250);
  },
  async addMembers(id: string, userIds: string[]) {
    const g = group(id);
    const friends = await mockFriends.friends();
    for (const f of friends) {
      if (userIds.includes(f.id) && !g.members.some((m) => m.id === f.id)) {
        g.members.push({ id: f.id, displayName: f.displayName, role: 'member', online: f.online });
      }
    }
    sync(id);
    return delay(undefined, 300);
  },
  removeMember(id: string, userId: string) {
    const g = group(id);
    g.members = g.members.filter((m) => m.id !== userId);
    sync(id);
    return delay(undefined, 250);
  },
  setRole(id: string, userId: string, role: GroupRole) {
    const m = group(id).members.find((x) => x.id === userId);
    if (m) m.role = role;
    return delay(undefined, 200);
  },
  leave(id: string) {
    groups.delete(id);
    const i = conversations.findIndex((c) => c.id === id);
    if (i >= 0) conversations.splice(i, 1);
    return delay(undefined, 300);
  },
  setMuted(id: string, until: string | 'always' | null) {
    const c = conv(id) as (ReturnType<typeof conv> & { mutedUntil?: string }) | undefined;
    if (c) {
      c.muted = until !== null;
      c.mutedUntil = until ?? undefined;
    }
    return delay(undefined, 200);
  },
};
