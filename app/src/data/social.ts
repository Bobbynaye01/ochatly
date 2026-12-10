import { Platform } from 'react-native';
import { API_URL } from '@/core/config';
import { api, ApiError, refreshTokens, tokens, tokensReady } from './api/api';

// Formes renvoyées par le serveur (server/src/social/*).
export interface UserCard {
  id: string;
  displayName: string;
  username: string | null;
  headline: string | null;
  avatarUrl: string | null;
  isDemo: boolean;
}

export interface Me extends UserCard {
  email: string;
  bio: string | null;
  lang: 'fr' | 'ar' | 'en';
  city: string | null;
  website: string | null;
  skills: string[];
  interests: string[];
  goals: Goal[];
  role: 'USER' | 'ADMIN';
  whoCanMessage: 'EVERYONE' | 'FRIENDS' | 'NOBODY';
  whoSeesOnline: 'EVERYONE' | 'FRIENDS' | 'NOBODY';
  createdAt: string;
}

export interface Profile extends UserCard {
  bio: string | null;
  city: string | null;
  website: string | null;
  skills: string[];
  interests: string[];
  goals: Goal[];
  createdAt: string;
  followerCount: number;
  followingCount: number;
  postCount: number;
  following: boolean;
  followsMe: boolean;
  isMe: boolean;
}

export interface MediaItem {
  type: 'image' | 'video';
  url: string;
}

export interface PostCore {
  id: string;
  author: UserCard;
  body: string | null;
  media: MediaItem[];
  likeCount: number;
  commentCount: number;
  repostCount: number;
  liked: boolean;
  /** like, love, haha, wow, support, sad */
  myReaction?: Reaction | null;
  reactions?: Partial<Record<Reaction, number>>;
  saved?: boolean;
  kind?: PostKind | null;
  title?: string | null;
  linkUrl?: string | null;
  club?: { id: string; name: string; logoUrl: string | null } | null;
  poll?: { options: string[]; counts: number[]; total: number; myVote: number | null } | null;
  mine: boolean;
  isDemo: boolean;
  createdAt: string;
}

export const REACTIONS = ['like', 'love', 'haha', 'wow', 'support', 'sad'] as const;
export type Reaction = (typeof REACTIONS)[number];
export const REACTION_META: Record<Reaction, { emoji: string; label: string; color: string }> = {
  like: { emoji: '👍', label: 'J’aime', color: '#AD75FF' },
  love: { emoji: '❤️', label: 'J’adore', color: '#FF5C7A' },
  haha: { emoji: '😂', label: 'Haha', color: '#FFC24B' },
  wow: { emoji: '😮', label: 'Wow', color: '#FFC24B' },
  support: { emoji: '🤗', label: 'Soutien', color: '#FF9F43' },
  sad: { emoji: '😢', label: 'Triste', color: '#FFC24B' },
};
export type PostKind = 'poll' | 'article' | 'announcement' | 'news' | 'creation';

export interface Post extends PostCore {
  repostOf: PostCore | null;
}

export interface Comment {
  id: string;
  postId: string;
  body: string;
  parentId?: string | null;
  likeCount?: number;
  liked?: boolean;
  author: UserCard;
  mine: boolean;
  isDemo: boolean;
  createdAt: string;
}

export interface Page<T> {
  items: T[];
  next: string | null;
}

export type NotificationType = 'FOLLOW' | 'LIKE' | 'COMMENT' | 'REPOST' | 'MESSAGE' | 'SYSTEM';
export interface AppNotification {
  id: string;
  type: NotificationType;
  postId: string | null;
  ref: string | null;
  read: boolean;
  createdAt: string;
  actor: UserCard | null;
}

export const OPPORTUNITY_TYPES = ['JOB', 'INTERNSHIP', 'TRAINING', 'CONTEST', 'FUNDING', 'ENTREPRENEURSHIP'] as const;
export type OpportunityType = (typeof OPPORTUNITY_TYPES)[number];
export interface Opportunity {
  id: string;
  type: OpportunityType;
  title: string;
  organization: string;
  location: string | null;
  remote: boolean;
  description: string;
  url: string | null;
  deadline: string | null;
  tags: string[];
  isDemo: boolean;
  createdAt: string;
  author: UserCard;
  mine: boolean;
  saved: boolean;
}

export interface Business {
  id: string;
  name: string;
  category: string;
  tagline: string;
  description: string;
  services: string[];
  city: string | null;
  website: string | null;
  contactEmail: string | null;
  logoUrl: string | null;
  isDemo: boolean;
  createdAt: string;
  owner: UserCard;
  mine: boolean;
}

export const GOALS = ['cofounder', 'mentor', 'mentee', 'hiring', 'job', 'invest', 'funding', 'clients', 'network', 'learn'] as const;
export type Goal = (typeof GOALS)[number];

export interface Suggestion {
  user: UserCard;
  score: number;
  skills: string[];
  reasons: {
    goals: { mine: Goal; theirs: Goal[] }[];
    sharedInterests: string[];
    skills: string[];
    sameCity: string | null;
  };
}

export interface SearchResults {
  users: UserCard[];
  posts: Post[];
  opportunities: Pick<Opportunity, 'id' | 'type' | 'title' | 'organization' | 'location' | 'deadline' | 'isDemo'>[];
  businesses: Pick<Business, 'id' | 'name' | 'tagline' | 'category' | 'logoUrl' | 'isDemo'>[];
}

export type AiTask = 'post' | 'improve' | 'ideas' | 'project';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

const qs = (params: Record<string, string | undefined>) => {
  const p = Object.entries(params).filter(([, v]) => v !== undefined && v !== '');
  return p.length ? `?${p.map(([k, v]) => `${k}=${encodeURIComponent(v!)}`).join('&')}` : '';
};

export const social = {
  // Comptes
  async register(input: { email: string; password: string; displayName: string; lang: string }) {
    const res = await api.post<{ email: string; verificationRequired: boolean } & Partial<TokenPair>>('/auth/register', {
      ...input,
      deviceName: deviceName(),
    });
    if (res.accessToken && res.refreshToken) {
      await tokens.save({ accessToken: res.accessToken, refreshToken: res.refreshToken, expiresIn: res.expiresIn ?? 900 });
    }
    return res;
  },
  async verifyEmail(email: string, code: string) {
    await tokens.save(await api.post<TokenPair>('/auth/verify-email', { email, code, deviceName: deviceName() }));
  },
  /** `identifier` : e-mail ou nom d'utilisateur. */
  async login(identifier: string, password: string) {
    await tokens.save(await api.post<TokenPair>('/auth/login', { identifier, password, deviceName: deviceName() }));
  },
  async demo() {
    await tokens.save(await api.post<TokenPair>('/auth/demo'));
  },
  me: () => api.get<Me>('/users/me'),
  updateMe: (patch: Partial<Omit<Me, 'id' | 'email' | 'avatarUrl' | 'role' | 'isDemo' | 'createdAt'>> & { avatarKey?: string }) =>
    api.patch<Me>('/users/me', patch),
  deleteAccount: () => api.delete('/users/me'),

  // Fil et publications
  feed: (tab: 'foryou' | 'following' | 'friends' | 'recent', cursor?: string | null) =>
    api.get<Page<Post>>(`/feed${qs({ tab, cursor: cursor ?? undefined })}`),
  post: (id: string) => api.get<Post>(`/posts/${id}`),
  createPost: (input: {
    body?: string;
    media?: { key: string; type: 'image' | 'video' }[];
    repostOfId?: string;
    kind?: PostKind;
    title?: string;
    pollOptions?: string[];
    linkUrl?: string;
    clubId?: string;
  }) =>
    api.post<Post>('/posts', input),
  deletePost: (id: string) => api.delete(`/posts/${id}`),
  like: (id: string, liked: boolean, reaction?: Reaction) =>
    api.put<Post>(`/posts/${id}/like`, reaction && liked ? { liked, reaction } : { liked }),
  vote: (id: string, option: number) => api.put<Post>(`/posts/${id}/vote`, { option }),
  save: (id: string, saved: boolean) => api.put<{ saved: boolean }>(`/posts/${id}/save`, { saved }),
  savedPosts: () => api.get<Post[]>('/saved/posts'),
  clubPosts: (clubId: string, before?: string | null) =>
    api.get<Page<Post>>(`/clubs/${clubId}/posts${qs({ before: before ?? undefined })}`),
  likeComment: (id: string, liked: boolean) => api.put<{ liked: boolean }>(`/comments/${id}/like`, { liked }),
  comments: (id: string) => api.get<Comment[]>(`/posts/${id}/comments`),
  comment: (id: string, body: string, parentId?: string) =>
    api.post<Comment>(`/posts/${id}/comments`, parentId ? { body, parentId } : { body }),
  deleteComment: (id: string) => api.delete(`/comments/${id}`),
  authorPosts: (userId: string, before?: string | null) =>
    api.get<Page<Post>>(`/profiles/${userId}/posts${qs({ before: before ?? undefined })}`),

  // Profils
  profile: (ref: string) => api.get<Profile>(`/profiles/${encodeURIComponent(ref)}`),
  follow: (id: string, follow: boolean) => api.put<{ following: boolean; followerCount: number }>(`/profiles/${id}/follow`, { follow }),
  followers: (id: string) => api.get<UserCard[]>(`/profiles/${id}/followers`),
  following: (id: string) => api.get<UserCard[]>(`/profiles/${id}/following`),
  block: (id: string) => api.post(`/blocks/${id}`),
  report: (targetType: 'POST' | 'COMMENT' | 'USER' | 'OPPORTUNITY' | 'BUSINESS' | 'STORY' | 'REEL' | 'CLUB', targetId: string, reason = 'inappropriate') =>
    api.post('/reports', { targetType, targetId, reason }),
  openDirect: async (userId: string) => (await api.post<{ id: string }>('/conversations/direct', { userId })).id,

  // Notifications
  notifications: (before?: string | null) => api.get<Page<AppNotification>>(`/notifications${qs({ before: before ?? undefined })}`),
  unreadCount: () => api.get<{ count: number }>('/notifications/unread-count'),
  markAllRead: () => api.post('/notifications/read'),
  pushKey: () => api.get<{ publicKey: string | null }>('/notifications/push/key'),
  pushSubscribe: (sub: { endpoint: string; p256dh: string; auth: string }) => api.post('/notifications/push/subscribe', sub),

  // Découvrir
  opportunities: (f: { type?: OpportunityType; saved?: boolean; q?: string; before?: string | null }) =>
    api.get<Page<Opportunity>>(
      `/opportunities${qs({ type: f.type, saved: f.saved ? 'true' : undefined, q: f.q, before: f.before ?? undefined })}`,
    ),
  opportunity: (id: string) => api.get<Opportunity>(`/opportunities/${id}`),
  createOpportunity: (input: {
    type: OpportunityType;
    title: string;
    organization: string;
    location?: string;
    remote?: boolean;
    description: string;
    url?: string;
    deadline?: string;
    tags?: string[];
  }) => api.post<Opportunity>('/opportunities', input),
  deleteOpportunity: (id: string) => api.delete(`/opportunities/${id}`),
  saveOpportunity: (id: string, saved: boolean) => api.put<{ saved: boolean }>(`/opportunities/${id}/save`, { saved }),
  businesses: (f: { q?: string; owner?: string } = {}) => api.get<Business[]>(`/businesses${qs(f)}`),
  business: (id: string) => api.get<Business>(`/businesses/${id}`),
  createBusiness: (input: Omit<Business, 'id' | 'isDemo' | 'createdAt' | 'owner' | 'mine' | 'logoUrl'> & { logoKey?: string }) =>
    api.post<Business>('/businesses', input),
  deleteBusiness: (id: string) => api.delete(`/businesses/${id}`),
  suggestions: () => api.get<{ profileComplete: boolean; items: Suggestion[] }>('/connect/suggestions'),
  search: (q: string) => api.get<SearchResults>(`/search${qs({ q })}`),

  // IA
  aiStatus: () => api.get<{ available: boolean; remainingToday: number }>('/ai/status'),
  assist: (task: AiTask, input: string, lang: string) => api.post<{ text: string }>('/ai/assist', { task, input, lang }),

  // Modération
  reports: () =>
    api.get<{ id: string; targetType: string; targetId: string; reason: string; createdAt: string; reporter: { displayName: string } }[]>(
      '/moderation/reports',
    ),
  resolveReport: (id: string, status: 'RESOLVED' | 'DISMISSED') => api.patch(`/reports/${id}`, { status }),
  hide: (kind: 'post' | 'comment' | 'opportunity' | 'business', id: string) => api.put(`/moderation/${kind}/${id}/hidden`, { hidden: true }),
};

function deviceName(): string {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return `Ochatly ${Platform.OS}`;
  const ua = navigator.userAgent;
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Web';
  const standalone = typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches;
  return `Ochatly ${standalone ? 'app' : 'web'} · ${os}`;
}

/** Fichier choisi : `File` sur le web, adresse locale sur téléphone. */
export interface PickedFile {
  uri: string;
  mimeType: string;
  file?: Blob;
  name?: string;
}

type Uploaded = { key: string; type: 'image' | 'video'; url: string };

/**
 * Au-delà de ~4 Mo (web) : envoi direct vers Vercel Blob, car les fonctions Vercel refusent
 * les requêtes de plus de 4,5 Mo. Le serveur donne un jeton limité à ce fichier puis le vérifie.
 * Renvoie null si le serveur n'utilise pas Vercel Blob (serveur classique : POST /media suffit).
 */
async function uploadDirect(blob: Blob, mime: string, onProgress?: (pct: number) => void): Promise<Uploaded | null> {
  const start = await api.post<{ direct: false } | { direct: true; key: string; pathname: string; token: string; ticket: string }>('/media/direct', {
    mime,
    size: blob.size,
  });
  if (!start.direct) return null;
  const { put } = await import('@vercel/blob/client');
  try {
    await put(start.pathname, blob, {
      access: 'public',
      token: start.token,
      contentType: mime,
      multipart: blob.size > 8 * 1024 * 1024,
      onUploadProgress: (e) => onProgress?.(Math.round(e.percentage)),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR');
  }
  return api.post<Uploaded>('/media/direct/complete', { key: start.key, mime, ticket: start.ticket });
}

/** Envoie une photo ou une vidéo (POST /media, multipart ; envoi direct si le fichier est lourd). */
export async function uploadMedia(f: PickedFile, retry = true, onProgress?: (pct: number) => void): Promise<Uploaded> {
  await tokensReady();
  const form = new FormData();
  if (Platform.OS === 'web') {
    const blob = f.file ?? (await (await fetch(f.uri)).blob());
    const mime = (f.mimeType || blob.type).split(';')[0].trim().toLowerCase();
    if (blob.size > 4 * 1024 * 1024) {
      const direct = await uploadDirect(blob, mime, onProgress);
      if (direct) return direct;
    }
    form.append('file', blob, f.name ?? 'media');
  } else {
    // React Native : objet { uri, name, type } accepté par FormData.
    form.append('file', { uri: f.uri, name: f.name ?? 'media', type: f.mimeType } as unknown as Blob);
  }
  let res: Response;
  try {
    res = await fetch(`${API_URL}/media`, {
      method: 'POST',
      headers: tokens.access() ? { Authorization: `Bearer ${tokens.access()}` } : {},
      body: form,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR');
  }
  if (res.status === 401 && retry && (await refreshTokens())) return uploadMedia(f, false, onProgress);
  const data = (await res.json().catch(() => null)) as ({ message?: string } & Uploaded) | null;
  if (!res.ok) throw new ApiError(res.status, res.status === 413 ? 'FILE_TOO_LARGE' : (data?.message ?? 'UNKNOWN_ERROR'));
  return data!;
}
