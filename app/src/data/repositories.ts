import type {
  ChatPreview,
  Community,
  ContactMethod,
  ConversationEvents,
  ConversationInfo,
  CommunityDetail,
  FlameEntry,
  Friend,
  FriendRequest,
  GroupInfo,
  GroupRole,
  MentionSuggestion,
  MyCommunity,
  NotificationSettings,
  PrivacySettings,
  ProfileOverview,
  Device,
  Message,
  NewStory,
  PublicProfile,
  OutgoingMessage,
  Story,
  StoryGroup,
  StoryViewer,
  FlameAtRisk,
  Interest,
  User,
} from './models';

export interface AuthRepository {
  /** Envoie un code à 6 chiffres par SMS ou e-mail. `target` : « +22222123456 » ou une adresse. */
  requestCode(method: ContactMethod, target: string): Promise<void>;
  /** Vérifie le code. `isNewUser` : faut-il compléter le profil ? */
  verifyCode(method: ContactMethod, target: string, code: string): Promise<{ user: User | null; isNewUser: boolean }>;
  /** Ferme la session sur ce téléphone (jetons effacés). */
  logout(): Promise<void>;
}

export interface ProfileRepository {
  isUsernameAvailable(username: string): Promise<boolean>;
  saveProfile(input: {
    displayName: string;
    username: string;
    bio: string | null;
    avatarUri: string | null;
    status?: string | null;
  }): Promise<User>;
  /** Mon profil et ses compteurs (amis, flammes, record, communautés). */
  overview(): Promise<ProfileOverview>;
  privacy(): Promise<PrivacySettings>;
  setPrivacy(patch: Partial<PrivacySettings>): Promise<PrivacySettings>;
  notifications(): Promise<NotificationSettings>;
  setNotifications(patch: Partial<NotificationSettings>): Promise<NotificationSettings>;
  devices(): Promise<Device[]>;
  revokeDevice(id: string): Promise<void>;
  deleteAccount(): Promise<void>;
}

export interface CommunityRepository {
  interests(): Promise<Interest[]>;
  /** Suggestion de ville (par position approximative ou indicatif du pays). */
  suggestedCity(): Promise<Community | null>;
  /** Recherche. Requête vide + type : les communautés principales de ce type. */
  search(query: string, type?: Community['type']): Promise<Community[]>;
  children(parentId: string): Promise<Community[]>;
  join(communityId: string, options?: { schoolEmail?: string }): Promise<void>;
  setInterests(ids: string[]): Promise<void>;
  /** Mes communautés avec mon rôle (membre, délégué, enseignant, admin). */
  mine(): Promise<MyCommunity[]>;
  detail(id: string): Promise<CommunityDetail>;
  leave(id: string): Promise<void>;
  /** Suggestions « @alias » pour le champ de message d'une conversation. */
  mentionSuggestions(conversationId: string, query: string): Promise<MentionSuggestion[]>;
}

export interface ChatRepository {
  conversations(): Promise<ChatPreview[]>;
  flamesAtRisk(): Promise<FlameAtRisk[]>;
  conversation(id: string): Promise<ConversationInfo>;
  /** Derniers messages, ou ceux avant `beforeSeq` pour remonter l'historique. */
  messages(id: string, opts?: { beforeSeq?: number; limit?: number }): Promise<Message[]>;
  send(id: string, message: OutgoingMessage): Promise<Message>;
  react(id: string, messageId: string, emoji: string | null): Promise<Message>;
  deleteMessage(id: string, messageId: string): Promise<Message>;
  markRead(id: string): Promise<void>;
  /** Ouvre (ou retrouve) la discussion privée avec un ami. Renvoie son identifiant. */
  openDirect(userId: string): Promise<string>;
  /** « … écrit » : je tape (true) ou j'ai arrêté (false). Sans réponse, rien n'est gardé. */
  typing(id: string, typing: boolean): void;
  /** Événements en direct (nouveaux messages, coches, « écrit… »). Renvoie la désinscription. */
  subscribe(id: string, events: ConversationEvents): () => void;
}

export interface StoriesRepository {
  /** Stories des amis encore visibles (24 h), non vues en premier. */
  feed(): Promise<StoryGroup[]>;
  markSeen(storyId: string): Promise<void>;
  /** Réponse privée : arrive dans la conversation avec l'auteur. */
  reply(storyId: string, text: string): Promise<void>;
  react(storyId: string, emoji: string): Promise<void>;
  mine(): Promise<Story[]>;
  viewers(storyId: string): Promise<StoryViewer[]>;
  publish(story: NewStory): Promise<Story>;
  remove(storyId: string): Promise<void>;
}

export interface FriendsRepository {
  friends(): Promise<Friend[]>;
  requests(): Promise<{ incoming: FriendRequest[]; outgoing: FriendRequest[] }>;
  /** Recherche par nom d'utilisateur (sans @), avec ma relation à chaque personne. */
  search(username: string): Promise<PublicProfile[]>;
  /** Profil depuis un QR code « ohchatly://add/<username> ». */
  fromQr(payload: string): Promise<PublicProfile>;
  sendRequest(userId: string): Promise<void>;
  accept(requestId: string): Promise<void>;
  decline(requestId: string): Promise<void>;
  cancel(requestId: string): Promise<void>;
  remove(userId: string): Promise<void>;
  setCloseFriend(userId: string, close: boolean): Promise<void>;
  block(userId: string): Promise<void>;
  unblock(userId: string): Promise<void>;
  blocked(): Promise<PublicProfile[]>;
  /** Flammes actives, triées par nombre de jours. */
  flames(): Promise<FlameEntry[]>;
}

export interface GroupsRepository {
  create(input: { title: string; photoUri: string | null; memberIds: string[] }): Promise<string>;
  info(id: string): Promise<GroupInfo>;
  rename(id: string, title: string): Promise<void>;
  setPhoto(id: string, photoUri: string | null): Promise<void>;
  addMembers(id: string, userIds: string[]): Promise<void>;
  removeMember(id: string, userId: string): Promise<void>;
  setRole(id: string, userId: string, role: GroupRole): Promise<void>;
  leave(id: string): Promise<void>;
  /** `until` : date ISO, `'always'`, ou `null` pour réactiver. */
  setMuted(id: string, until: string | 'always' | null): Promise<void>;
}

export interface Repositories {
  auth: AuthRepository;
  profile: ProfileRepository;
  communities: CommunityRepository;
  chats: ChatRepository;
  stories: StoriesRepository;
  friends: FriendsRepository;
  groups: GroupsRepository;
}
