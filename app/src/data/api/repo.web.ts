import type { OutboxItem, Repo } from './repo-types';
import type { ConversationSummary, Message } from './types';

// Aperçu web : stockage en mémoire (le hors-ligne complet est testé sur téléphone).
let conversations: ConversationSummary[] = [];
const messages = new Map<string, Map<number, Message>>();
const outbox = new Map<string, OutboxItem>();

export const repo: Repo = {
  init: () => Promise.resolve(),
  loadConversations: () => Promise.resolve(conversations),
  saveConversations: (list) => {
    conversations = list;
    return Promise.resolve();
  },
  loadMessages: (id, limit) => {
    const all = [...(messages.get(id)?.values() ?? [])].sort((a, b) => a.seq - b.seq);
    return Promise.resolve(all.slice(-limit));
  },
  upsertMessages: (list) => {
    for (const m of list) {
      if (!messages.has(m.conversationId)) messages.set(m.conversationId, new Map());
      messages.get(m.conversationId)!.set(m.seq, m);
    }
    return Promise.resolve();
  },
  clearMessages: (id) => {
    messages.delete(id);
    return Promise.resolve();
  },
  listOutbox: () =>
    Promise.resolve([...outbox.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt))),
  putOutbox: (item) => {
    outbox.set(item.clientId, item);
    return Promise.resolve();
  },
  removeOutbox: (id) => {
    outbox.delete(id);
    return Promise.resolve();
  },
  clearAll: () => {
    conversations = [];
    messages.clear();
    outbox.clear();
    return Promise.resolve();
  },
};
