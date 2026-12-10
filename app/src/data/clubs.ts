import { api } from './api/api';
import type { UserCard } from './api/types';
import { uploadMedia, type PickedFile } from './social';

export type ClubRole = 'OWNER' | 'ADMIN' | 'MODERATOR' | 'MEMBER';
export type ChannelKind = 'TEXT' | 'VOICE' | 'ANNOUNCEMENTS';

export interface Club {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  visibility: 'PUBLIC' | 'PRIVATE';
  isOfficial: boolean;
  memberCount: number;
  createdAt: string;
  myRole: ClubRole | null;
}

export interface MyClub extends Club {
  unread: number;
  lastMessage: { senderName: string; text: string; at: string } | null;
}

export interface ClubEvent {
  id: string;
  title: string;
  description: string | null;
  location: string | null;
  startsAt: string;
}

export interface ClubDetail extends Club {
  owner: UserCard;
  channels: { id: string; name: string; kind: ChannelKind; conversationId: string | null }[];
  events: ClubEvent[];
  staff: { role: ClubRole; user: UserCard }[];
  invited: boolean;
}

export interface ClubInvite {
  id: string;
  createdAt: string;
  inviter: UserCard;
  club: Club;
}

/** Rang : plus petit = plus de droits (identique au serveur). */
export const ROLE_RANK: Record<ClubRole, number> = { OWNER: 0, ADMIN: 1, MODERATOR: 2, MEMBER: 3 };
export const ROLE_LABEL: Record<ClubRole, string> = {
  OWNER: 'Propriétaire',
  ADMIN: 'Admin',
  MODERATOR: 'Modérateur',
  MEMBER: 'Membre',
};
export const can = (role: ClubRole | null, max: number) => role !== null && ROLE_RANK[role] <= max;

async function imageKey(f?: PickedFile | null) {
  return f ? (await uploadMedia(f)).key : undefined;
}

export const clubsApi = {
  mine: () => api.get<MyClub[]>('/clubs/mine'),
  discover: (q?: string) => api.get<Club[]>(`/clubs/discover${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  invitations: () => api.get<ClubInvite[]>('/clubs/invitations'),
  decline: (inviteId: string) => api.delete<void>(`/clubs/invitations/${inviteId}`),
  detail: (id: string) => api.get<ClubDetail>(`/clubs/${id}`),
  async create(input: { name: string; description?: string; visibility: 'PUBLIC' | 'PRIVATE'; logo?: PickedFile | null; banner?: PickedFile | null }) {
    const [logoKey, bannerKey] = await Promise.all([imageKey(input.logo), imageKey(input.banner)]);
    return api.post<Club>('/clubs', {
      name: input.name,
      ...(input.description ? { description: input.description } : {}),
      visibility: input.visibility,
      ...(logoKey ? { logoKey } : {}),
      ...(bannerKey ? { bannerKey } : {}),
    });
  },
  async update(id: string, input: { name?: string; description?: string; visibility?: 'PUBLIC' | 'PRIVATE'; logo?: PickedFile | null; banner?: PickedFile | null }) {
    const [logoKey, bannerKey] = await Promise.all([imageKey(input.logo), imageKey(input.banner)]);
    return api.patch<Club>(`/clubs/${id}`, {
      name: input.name,
      description: input.description,
      visibility: input.visibility,
      ...(logoKey ? { logoKey } : {}),
      ...(bannerKey ? { bannerKey } : {}),
    });
  },
  remove: (id: string) => api.delete<void>(`/clubs/${id}`),
  join: (id: string) => api.post<ClubDetail>(`/clubs/${id}/join`),
  leave: (id: string) => api.post<void>(`/clubs/${id}/leave`),
  invite: (id: string, userId: string) => api.post<void>(`/clubs/${id}/invites`, { userId }),
  members: (id: string) => api.get<{ role: ClubRole; joinedAt: string; user: UserCard }[]>(`/clubs/${id}/members`),
  setRole: (id: string, userId: string, role: ClubRole) => api.patch<void>(`/clubs/${id}/members/${userId}`, { role }),
  kick: (id: string, userId: string) => api.delete<void>(`/clubs/${id}/members/${userId}`),
  addChannel: (id: string, name: string, kind: ChannelKind) => api.post<void>(`/clubs/${id}/channels`, { name, kind }),
  removeChannel: (id: string, channelId: string) => api.delete<void>(`/clubs/${id}/channels/${channelId}`),
  addEvent: (id: string, e: { title: string; description?: string; location?: string; startsAt: string }) =>
    api.post<ClubEvent>(`/clubs/${id}/events`, e),
  removeEvent: (id: string, eventId: string) => api.delete<void>(`/clubs/${id}/events/${eventId}`),
};
