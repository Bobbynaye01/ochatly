// Modèles du front-end. Les noms suivent le back-end quand il les a déjà (displayName, bio…) ;
// le reste est la forme attendue, décrite dans docs/api-manquante.md.

export type ContactMethod = 'phone' | 'email';

export interface User {
  id: string;
  displayName: string;
  username: string;
  bio: string | null;
  avatarUrl: string | null;
  /** Statut court (« En révision »), facultatif. */
  status?: string | null;
}

export type CommunityType = 'school' | 'company' | 'city' | 'interest' | 'other';

/**
 * Communauté générique. Filière et niveau ne sont jamais dans le profil :
 * ce sont des sous-communautés d'une école (parentId), rejointes par adhésion.
 */
export interface Community {
  id: string;
  type: CommunityType;
  name: string;
  parentId: string | null;
  verified: boolean;
  memberCount?: number;
  /** Promotion : année de sortie, pour afficher « Promo 2028 ». */
  graduationYear?: number;
}

export interface Interest {
  id: string;
  label: { fr: string; ar: string };
  icon: string;
}

export type MessageStatus = 'pending' | 'sent' | 'delivered' | 'read';

export interface ChatPreview {
  id: string;
  type: 'DIRECT' | 'GROUP' | 'COMMUNITY';
  title: string;
  online: boolean;
  closeFriend: boolean;
  pinned: boolean;
  muted: boolean;
  unread: number;
  /** Flamme entre amis (conversations privées seulement). */
  flame: Flame | null;
  /** Discussion privée : la personne (photo, @nom, pour ouvrir son profil). */
  peerId?: string | null;
  avatarUrl?: string | null;
  username?: string | null;
  typing: boolean;
  lastMessage: {
    kind: MessageKind;
    text: string;
    mine: boolean;
    status: MessageStatus;
    senderName?: string;
    durationSec?: number;
  } | null;
  updatedAt: string;
}

export interface FlameAtRisk {
  userId: string;
  name: string;
  days: number;
  conversationId: string;
}

// ——— Conversation ———

export type MessageKind = 'text' | 'photo' | 'voice' | 'video';

export interface Reaction {
  emoji: string;
  count: number;
  mine: boolean;
}

/** Message affiché. `status` ne concerne que mes messages. */
export interface Message {
  id: string;
  conversationId: string;
  seq: number;
  senderId: string;
  senderName: string;
  clientId: string;
  kind: MessageKind;
  body: string | null;
  photo: { uri: string; width: number; height: number; blurhash?: string } | null;
  voice: { uri: string | null; durationSec: number; waveform: number[] } | null;
  video?: { uri: string; width: number; height: number } | null;
  /** Éphémère : date d'effacement ; `expired` quand le contenu a disparu. */
  expiresAt?: string | null;
  expired?: boolean;
  replyTo: { id: string; senderName: string; kind: MessageKind; preview: string } | null;
  forwarded: boolean;
  reactions: Reaction[];
  status: MessageStatus | 'failed';
  createdAt: string;
  deletedAt: string | null;
}

export interface ConversationInfo {
  id: string;
  type: ChatPreview['type'];
  title: string;
  online: boolean;
  memberCount: number;
  flame: ChatPreview['flame'];
  peerId?: string | null;
  avatarUrl?: string | null;
  username?: string | null;
  canPost: boolean;
  /** Communauté : identifiant (page de la communauté) et annonce épinglée en tête. */
  communityId?: string | null;
  pinned?: { body: string; senderName: string } | null;
}

/** Ce que l'app envoie. `clientId` créé sur le téléphone : un renvoi ne crée pas de doublon. */
export interface OutgoingMessage {
  clientId: string;
  kind: MessageKind;
  body?: string;
  photo?: { uri: string; width: number; height: number };
  voice?: { uri: string | null; durationSec: number; waveform: number[] };
  video?: { uri: string; width: number; height: number };
  /** Fichier déjà choisi (web : Blob/File), envoyé avant le message. */
  file?: Blob;
  /** Éphémère : effacé après ce nombre de secondes. */
  ephemeralSec?: number;
  replyToId?: string;
  forwardedFromId?: string;
}

export interface ConversationEvents {
  onMessage(m: Message): void;
  onUpdate(m: Message): void;
  onTyping(userId: string, name: string, typing: boolean): void;
  /** La flamme a changé (sauvée, +1 jour). `milestone` : palier atteint (7, 30, 100…). */
  onFlame?(flame: Flame, milestone: number | null): void;
}

// ——— Stories ———

export type StoryAudience = 'everyone' | 'close';

/** Texte posé sur l'image ; position relative (0–1) pour s'adapter à tout écran. */
export interface StoryText {
  value: string;
  x: number;
  y: number;
  color: string;
  background: boolean;
}

export interface Story {
  id: string;
  userId: string;
  media: { uri: string; width: number; height: number; blurhash?: string };
  text: StoryText | null;
  audience: StoryAudience;
  createdAt: string;
  expiresAt: string;
  seen: boolean;
}

/** Stories d'une personne, dans l'ordre de publication. */
export interface StoryGroup {
  userId: string;
  name: string;
  closeFriend: boolean;
  stories: Story[];
}

export interface StoryViewer {
  userId: string;
  name: string;
  viewedAt: string;
  reaction: string | null;
}

export interface NewStory {
  media: { uri: string; width: number; height: number };
  text: StoryText | null;
  audience: StoryAudience;
}

// ——— Amis et flammes ———

export interface Flame {
  days: number;
  /** Personne n'a écrit aujourd'hui (heure de Nouakchott) : elle s'éteint à minuit. */
  atRisk: boolean;
  best?: number;
  /** Qui doit encore écrire aujourd'hui pour garder la flamme. */
  waitingFor?: 'me' | 'peer' | 'both' | null;
  startedAt?: string | null;
}

export interface Friend {
  id: string;
  displayName: string;
  username: string;
  online: boolean;
  closeFriend: boolean;
  flame: Flame | null;
  conversationId: string | null;
}

export type Relation = 'none' | 'friend' | 'outgoing' | 'incoming' | 'self';

export interface PublicProfile {
  id: string;
  displayName: string;
  username: string;
  mutualFriends: number;
  relation: Relation;
}

export interface FriendRequest {
  id: string;
  user: PublicProfile;
  createdAt: string;
}

export interface FlameEntry {
  friend: Friend;
  flame: Flame;
  best: number;
}

/** Paliers fêtés par une petite animation. */
export const FLAME_MILESTONES = [3, 7, 30, 100, 200, 365];

// ——— Groupes ———

export type GroupRole = 'admin' | 'member';

export interface GroupMember {
  id: string;
  displayName: string;
  role: GroupRole;
  online: boolean;
  isMe: boolean;
}

export interface GroupInfo {
  id: string;
  title: string;
  photoUrl: string | null;
  members: GroupMember[];
  myRole: GroupRole;
  mutedUntil: string | null;
}

// ——— Communautés (suite) ———

export type CommunityRole = 'member' | 'delegate' | 'teacher' | 'admin';

export interface MyCommunity {
  community: Community;
  role: CommunityRole;
  conversationId: string | null;
  alias: string | null;
  unread: number;
}

export interface Announcement {
  id: string;
  body: string;
  authorName: string;
  createdAt: string;
}

export interface CommunityDetail {
  community: Community;
  parent: Community | null;
  joined: boolean;
  role: CommunityRole | null;
  conversationId: string | null;
  alias: string | null;
  announcements: Announcement[];
  children: (Community & { joined: boolean })[];
}

/** Suggestion quand on tape « @ » : `allowed` = j'ai le droit de notifier toute la communauté. */
export interface MentionSuggestion {
  alias: string;
  name: string;
  memberCount: number;
  allowed: boolean;
}

// ——— Profil et réglages du compte ———

export interface ProfileOverview {
  user: User;
  friends: number;
  flames: number;
  bestFlame: number;
  communities: number;
}

export type Audience = 'everyone' | 'friends' | 'close' | 'nobody';

export interface PrivacySettings {
  whoCanMessage: 'everyone' | 'friends' | 'nobody';
  whoSeesStories: 'friends' | 'close';
  whoSeesOnline: 'everyone' | 'friends' | 'nobody';
  whoSeesFlames: 'everyone' | 'friends' | 'nobody';
  readReceipts: boolean;
}

export interface NotificationSettings {
  messages: boolean;
  groups: boolean;
  mentions: boolean;
  streaks: boolean;
  closeStories: boolean;
  preview: boolean;
  /** Communautés dont je coupe les mentions. */
  mutedMentionCommunities: string[];
}

export interface Device {
  id: string;
  name: string;
  lastActiveAt: string;
  current: boolean;
}
