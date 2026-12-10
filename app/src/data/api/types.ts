// Formes renvoyées par le serveur (server/src).
export type Lang = 'fr' | 'ar' | 'en';
export type Visibility = 'EVERYONE' | 'FRIENDS' | 'NOBODY';
export type ConversationType = 'DIRECT' | 'GROUP' | 'COMMUNITY';
export type MemberRole = 'MEMBER' | 'DELEGATE' | 'TEACHER' | 'ADMIN';

export interface PublicUser {
  id: string;
  displayName: string;
  bio: string | null;
}

export interface Me extends PublicUser {
  email: string;
  lang: Lang;
  whoCanMessage: Visibility;
  whoSeesOnline: Visibility;
  createdAt: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

/** Carte publique d'un utilisateur (jamais l'e-mail). */
export interface UserCard {
  id: string;
  displayName: string;
  username: string | null;
  avatarUrl: string | null;
  headline?: string | null;
  isDemo?: boolean;
}

/** Flamme calculée par le serveur (discussions privées). */
export interface ServerFlame {
  days: number;
  best: number;
  atRisk: boolean;
  waitingFor: 'me' | 'peer' | 'both' | null;
  startedAt: string | null;
}

export interface Message {
  id: string;
  conversationId: string;
  seq: number;
  senderId: string;
  clientId: string;
  type: 'TEXT' | 'IMAGE' | 'VOICE' | 'VIDEO' | 'SYSTEM';
  body: string | null;
  mediaUrl?: string | null;
  meta?: { width?: number; height?: number; durationSec?: number; waveform?: number[] } | null;
  expiresAt?: string | null;
  expired?: boolean;
  replyToId: string | null;
  replyTo?: { id: string; type: Message['type']; senderName: string; body: string | null } | null;
  reactions?: { emoji: string; userId: string }[];
  pinnedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  sender?: { id: string; displayName: string };
}

export interface ConversationSummary {
  id: string;
  type: ConversationType;
  title: string | null;
  peer: UserCard | null;
  flame?: ServerFlame | null;
  unitPath: string | null;
  lastSeq: number;
  lastReadSeq: number;
  unread: number;
  mutedUntil: string | null;
  role: 'MEMBER' | 'ADMIN';
  lastMessage: Message | null;
  updatedAt: string;
}

export interface ConversationDetail {
  id: string;
  type: ConversationType;
  title: string | null;
  lastSeq: number;
  unit: { id: string; name: string; path: string; kind: string } | null;
  memberCount: number;
  members:
    | {
        role: 'MEMBER' | 'ADMIN';
        lastReadSeq: number;
        lastDeliveredSeq: number;
        user: PublicUser;
      }[]
    | null;
  pinned: Message[];
  peer?: UserCard | null;
  flame?: ServerFlame | null;
  canPost: boolean;
  canModerate: boolean;
}

export interface OrgUnit {
  id: string;
  kind: 'INSTITUTION' | 'DEPARTMENT' | 'PROGRAM' | 'PROMOTION';
  name: string;
  path: string;
  parentId: string | null;
  graduationYear: number | null;
  aliases: { alias: string }[];
}

export interface MyMembership {
  role: MemberRole;
  unit: { id: string; kind: OrgUnit['kind']; name: string; path: string };
}

export interface Receipt {
  conversationId: string;
  userId: string;
  lastReadSeq: number;
  lastDeliveredSeq: number;
}
