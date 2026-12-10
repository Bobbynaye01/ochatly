import { api } from './api/api';
import type { UserCard } from './api/types';
import { uploadMedia, type PickedFile } from './social';

export interface Reel {
  id: string;
  user: UserCard;
  videoUrl: string;
  caption: string | null;
  soundName: string;
  hashtags: string[];
  allowRemix: boolean;
  durationSec: number | null;
  likeCount: number;
  commentCount: number;
  shareCount: number;
  saveCount: number;
  viewCount: number;
  liked: boolean;
  saved: boolean;
  following: boolean;
  mine: boolean;
  remixOf: { id: string; author: string } | null;
  createdAt: string;
}

export interface ReelComment {
  id: string;
  body: string;
  createdAt: string;
  mine: boolean;
  author: UserCard;
}

export type ReelTab = 'foryou' | 'following' | 'friends';

export const reelsApi = {
  feed: (tab: ReelTab, cursor?: string | null) =>
    api.get<{ items: Reel[]; nextCursor: string | null }>(`/reels?tab=${tab}${cursor ? `&cursor=${cursor}` : ''}`),
  get: (id: string) => api.get<Reel>(`/reels/${id}`),
  search: (q: string) => api.get<Reel[]>(`/reels/search?q=${encodeURIComponent(q)}`),
  saved: () => api.get<Reel[]>('/reels/saved'),
  byUser: (userId: string) => api.get<Reel[]>(`/reels/user/${userId}`),
  like: (id: string, on: boolean) => api.put<{ likeCount: number }>(`/reels/${id}/like`, { on }),
  save: (id: string, on: boolean) => api.put<{ saveCount: number }>(`/reels/${id}/save`, { on }),
  view: (id: string) => api.post<void>(`/reels/${id}/view`),
  share: (id: string) => api.post<void>(`/reels/${id}/share`),
  comments: (id: string) => api.get<ReelComment[]>(`/reels/${id}/comments`),
  comment: (id: string, body: string) => api.post<ReelComment>(`/reels/${id}/comments`, { body }),
  removeComment: (commentId: string) => api.delete<void>(`/reels/comments/${commentId}`),
  remove: (id: string) => api.delete<void>(`/reels/${id}`),
  async publish(
    file: PickedFile,
    opts: { caption?: string; soundName?: string; remixOfId?: string; allowRemix?: boolean; durationSec?: number },
    onProgress?: (pct: number) => void,
  ) {
    const up = await uploadMedia(file, true, onProgress);
    if (up.type !== 'video') throw new Error('Un Reel doit être une vidéo.');
    return api.post<Reel>('/reels', { mediaKey: up.key, ...opts });
  },
};
