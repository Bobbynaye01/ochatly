import { api } from './api/api';
import type { UserCard } from './api/types';
import { uploadMedia, type PickedFile } from './social';

/** Story renvoyée par le serveur (server/src/stories). */
export interface StoryItem {
  id: string;
  userId: string;
  user: UserCard;
  mediaUrl: string;
  isVideo: boolean;
  caption: string | null;
  location: string | null;
  meta: { x?: number; y?: number; color?: string; background?: boolean; filter?: string } | null;
  audience: 'FRIENDS' | 'PUBLIC';
  createdAt: string;
  expiresAt: string;
  seen: boolean;
}

export interface StoryGroupItem {
  user: UserCard;
  stories: StoryItem[];
  allSeen: boolean;
  latestAt: string;
}

export interface StoryViewerItem {
  viewedAt: string;
  reaction: string | null;
  user: UserCard;
}

export const storiesApi = {
  feed: () => api.get<{ mine: StoryGroupItem | null; friends: StoryGroupItem[] }>('/stories'),
  discover: () => api.get<StoryGroupItem[]>('/stories/discover'),
  view: (id: string) => api.post<void>(`/stories/${id}/view`),
  react: (id: string, emoji: string) => api.post<void>(`/stories/${id}/reaction`, { emoji }),
  reply: (id: string, text: string) => api.post<{ conversationId: string }>(`/stories/${id}/reply`, { text }),
  viewers: (id: string) => api.get<StoryViewerItem[]>(`/stories/${id}/viewers`),
  remove: (id: string) => api.delete<void>(`/stories/${id}`),
  async publish(file: PickedFile, opts: { caption?: string; location?: string; audience?: 'FRIENDS' | 'PUBLIC'; meta?: StoryItem['meta'] }) {
    const up = await uploadMedia(file);
    return api.post<StoryItem>('/stories', {
      mediaKey: up.key,
      ...(opts.caption ? { caption: opts.caption } : {}),
      ...(opts.location ? { location: opts.location } : {}),
      ...(opts.meta ? { meta: opts.meta } : {}),
      audience: opts.audience ?? 'FRIENDS',
    });
  },
};

/** Cache des groupes ouverts dans le lecteur (la liste vient de l'écran précédent). */
let lastGroups: StoryGroupItem[] = [];
export const storyNav = {
  set: (g: StoryGroupItem[]) => {
    lastGroups = g;
  },
  get: () => lastGroups,
};
