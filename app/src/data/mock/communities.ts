import type { CommunityDetail, MentionSuggestion, MyCommunity } from '../models';
import { aliases, announcements, communities, conversations, memberships } from './data';

const delay = <T>(v: T, ms = 300) => new Promise<T>((r) => setTimeout(() => r(v), ms));
const find = (id: string) => {
  const c = communities.find((x) => x.id === id);
  if (!c) throw new Error('COMMUNITY_NOT_FOUND');
  return c;
};
const membership = (id: string) => memberships.find((m) => m.communityId === id);
/** Un délégué / enseignant / admin d'une communauté peut notifier tous ses membres. */
const canMention = (id: string) => {
  const m = membership(id);
  return !!m && m.role !== 'member';
};

export const mockCommunities = {
  mine: (): Promise<MyCommunity[]> =>
    delay(
      memberships.map((m) => ({
        community: find(m.communityId),
        role: m.role,
        conversationId: m.conversationId,
        alias: aliases[m.communityId] ?? null,
        unread: conversations.find((c) => c.id === m.conversationId)?.unread ?? 0,
      })),
      350,
    ),
  detail(id: string): Promise<CommunityDetail> {
    const community = find(id);
    const m = membership(id);
    return delay(
      {
        community,
        parent: community.parentId ? find(community.parentId) : null,
        joined: !!m,
        role: m?.role ?? null,
        conversationId: m?.conversationId ?? null,
        alias: aliases[id] ?? null,
        announcements: announcements[id] ?? [],
        children: communities.filter((c) => c.parentId === id).map((c) => ({ ...c, joined: !!membership(c.id) })),
      },
      300,
    );
  },
  /** Rejoindre : une discussion de communauté est créée côté app (données fictives). */
  join(id: string) {
    const community = find(id);
    if (!membership(id)) {
      const conversationId = `c-com-${id}`;
      memberships.push({ communityId: id, role: 'member', conversationId });
      if (!conversations.some((c) => c.id === conversationId)) {
        conversations.push({
          id: conversationId,
          type: 'COMMUNITY',
          title: community.name,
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
      }
    }
    return delay(undefined, 300);
  },
  leave(id: string) {
    const i = memberships.findIndex((m) => m.communityId === id);
    if (i >= 0) {
      const [m] = memberships.splice(i, 1);
      const c = conversations.findIndex((x) => x.id === m.conversationId);
      if (c >= 0) conversations.splice(c, 1);
    }
    return delay(undefined, 300);
  },
  mentionSuggestions(_conversationId: string, query: string): Promise<MentionSuggestion[]> {
    const q = query.toLowerCase();
    return delay(
      memberships
        .filter((m) => aliases[m.communityId])
        .map((m) => ({
          alias: aliases[m.communityId],
          name: find(m.communityId).name,
          memberCount: find(m.communityId).memberCount ?? 0,
          allowed: canMention(m.communityId),
        }))
        .filter((s) => s.alias.toLowerCase().startsWith(q))
        // Celles que je peux utiliser d'abord.
        .sort((a, b) => Number(b.allowed) - Number(a.allowed)),
      120,
    );
  },
};
