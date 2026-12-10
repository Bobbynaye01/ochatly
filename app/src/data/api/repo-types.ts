import type { ConversationSummary, Message } from './types';

export interface OutboxItem {
  clientId: string;
  conversationId: string;
  body: string;
  replyToId: string | null;
  createdAt: string;
}

/** Stockage local : l'historique se lit sans réseau, la file d'envoi survit à un redémarrage. */
export interface Repo {
  init(): Promise<void>;
  loadConversations(): Promise<ConversationSummary[]>;
  saveConversations(list: ConversationSummary[]): Promise<void>;
  loadMessages(conversationId: string, limit: number): Promise<Message[]>;
  upsertMessages(messages: Message[]): Promise<void>;
  /** Supprime l'historique local d'une conversation (rattrapage trop long). */
  clearMessages(conversationId: string): Promise<void>;
  listOutbox(): Promise<OutboxItem[]>;
  putOutbox(item: OutboxItem): Promise<void>;
  removeOutbox(clientId: string): Promise<void>;
  clearAll(): Promise<void>;
}
