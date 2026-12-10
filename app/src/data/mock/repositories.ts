import type { Repositories } from '../repositories';
import { mockCommunities } from './communities';
import { mockConversation, startEmpty } from './conversation';
import * as db from './data';
import { mockGroups } from './groups';
import { mockProfile } from './profile';
import { mockFriends } from './social';
import { mockStories } from './stories';

// Latence simulée : les états de chargement se voient comme en vrai.
const delay = <T>(value: T, ms = 450) => new Promise<T>((r) => setTimeout(() => r(value), ms));
const normalize = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export const mockRepositories: Repositories = {
  auth: {
    requestCode: () => delay(undefined, 700),
    async verifyCode(method, target, code) {
      await delay(null, 600);
      if (code === '000000') throw new Error('WRONG_CODE');
      return { user: null, isNewUser: true };
    },
    logout: () => Promise.resolve(),
  },
  profile: mockProfile,

  communities: {
    interests: () => delay(db.interests, 250),
    suggestedCity: () => delay(db.communities.find((c) => c.id === 'city-nkc') ?? null, 250),
    search(query, type) {
      const q = normalize(query.trim());
      return delay(
        db.communities
          .filter((c) => c.parentId === null && (!type || c.type === type))
          .filter((c) => (q.length > 0 ? normalize(c.name).includes(q) : !!type)) // vide + type : les principales
          .slice(0, 12),
        300,
      );
    },
    children: (parentId) => delay(db.communities.filter((c) => c.parentId === parentId), 250),
    join: mockCommunities.join,
    setInterests: () => delay(undefined, 200),
    mine: mockCommunities.mine,
    detail: mockCommunities.detail,
    leave: mockCommunities.leave,
    mentionSuggestions: mockCommunities.mentionSuggestions,
  },
  chats: {
    // Copie : l'écran voit les non-lus remis à zéro après lecture.
    conversations: () => delay(db.conversations.map((c) => ({ ...c })), 650),
    // Dérivé des conversations : une flamme sauvée disparaît de la carte « à sauver ».
    flamesAtRisk: () =>
      delay(
        db.conversations
          .filter((c) => c.flame?.atRisk)
          .map((c) => ({ userId: c.id, name: c.title.split(' ')[0], days: c.flame!.days, conversationId: c.id })),
        400,
      ),
    conversation: mockConversation.info,
    messages: mockConversation.messages,
    send: mockConversation.send,
    react: mockConversation.react,
    deleteMessage: mockConversation.deleteMessage,
    markRead: mockConversation.markRead,
    subscribe: mockConversation.subscribe,
    typing: () => {},
    async openDirect(userId) {
      const friends = await mockFriends.friends();
      const f = friends.find((x) => x.id === userId);
      if (!f) throw new Error('USER_NOT_FOUND');
      if (f.conversationId) return f.conversationId;
      // Première discussion avec cet ami : on la crée (vide).
      const id = `c-dm-${userId}`;
      if (!db.conversations.some((c) => c.id === id)) {
        db.conversations.unshift({
          id,
          type: 'DIRECT',
          title: f.displayName,
          online: f.online,
          closeFriend: f.closeFriend,
          pinned: false,
          muted: false,
          unread: 0,
          flame: null,
          typing: false,
          lastMessage: null,
          updatedAt: new Date().toISOString(),
        });
        startEmpty(id);
      }
      return delay(id, 250);
    },
  },
  stories: mockStories,
  friends: mockFriends,
  groups: mockGroups,
};
