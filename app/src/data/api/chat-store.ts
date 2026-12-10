import { API_URL } from '@/core/config';
import { randomUUID } from 'expo-crypto';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { io, type Socket } from 'socket.io-client';
import { api, ApiError, refreshTokens, tokens } from './api';
import { repo } from './repo';
import type { OutboxItem } from './repo-types';
import type { ConversationSummary, Message, Receipt } from './types';

/** Message affiché : confirmé par le serveur, ou encore dans la file d'envoi. */
export type LocalMessage = Message & {
  status: 'sent' | 'pending' | 'failed';
  error?: string;
};

interface State {
  ready: boolean;
  online: boolean;
  conversations: ConversationSummary[];
  messages: Record<string, LocalMessage[]>;
  typing: Record<string, string[]>;
  receipts: Record<string, Record<string, Receipt>>;
}

const PAGE = 100;
// Au-delà de ce retard, on ne rattrape pas tout l'historique : on repart des derniers messages.
const MAX_CATCH_UP = 300;

let state: State = {
  ready: false,
  online: false,
  conversations: [],
  messages: {},
  typing: {},
  receipts: {},
};
const listeners = new Set<() => void>();
let me: string | null = null;
let socket: Socket | null = null;
let activeConversation: string | null = null;
let flushing = false;
let retryTimer: ReturnType<typeof setInterval> | null = null;
let appStateSub: { remove(): void } | null = null;
const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

const confirmed = (m: Message): LocalMessage => ({ ...m, status: 'sent' });

/** Fusionne des messages confirmés : un message en attente est remplacé par sa version serveur. */
function mergeMessages(conversationId: string, incoming: Message[]) {
  if (incoming.length === 0) return;
  const current = state.messages[conversationId] ?? [];
  const bySeq = new Map<number, LocalMessage>();
  const pending: LocalMessage[] = [];
  const arrived = new Set(incoming.map((m) => m.clientId));
  for (const m of current) {
    if (m.status === 'sent') bySeq.set(m.seq, m);
    else if (!arrived.has(m.clientId)) pending.push(m);
  }
  for (const m of incoming) bySeq.set(m.seq, confirmed(m));
  const sorted = [...bySeq.values()].sort((a, b) => a.seq - b.seq);
  set({ messages: { ...state.messages, [conversationId]: [...sorted, ...pending] } });
}

function maxSeq(conversationId: string): number {
  const list = state.messages[conversationId] ?? [];
  for (let i = list.length - 1; i >= 0; i--) if (list[i].status === 'sent') return list[i].seq;
  return 0;
}

function patchConversation(id: string, fn: (c: ConversationSummary) => ConversationSummary) {
  const list = state.conversations.map((c) => (c.id === id ? fn(c) : c));
  list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  set({ conversations: list });
  void repo.saveConversations(list);
}

function onIncoming(m: Message) {
  const known = state.conversations.some((c) => c.id === m.conversationId);
  if (!known) {
    // Nouvelle conversation (quelqu'un nous écrit pour la première fois).
    void syncConversations();
    return;
  }
  const gap = m.seq > maxSeq(m.conversationId) + 1 && maxSeq(m.conversationId) > 0;
  mergeMessages(m.conversationId, [m]);
  void repo.upsertMessages([m]);
  const mine = m.senderId === me;
  const open = activeConversation === m.conversationId;
  patchConversation(m.conversationId, (c) => ({
    ...c,
    lastSeq: Math.max(c.lastSeq, m.seq),
    lastMessage: m,
    updatedAt: m.createdAt,
    // Conversation ouverte : markRead() avance le curseur ET prévient le serveur (coches de l'autre).
    lastReadSeq: mine ? Math.max(c.lastReadSeq, m.seq) : c.lastReadSeq,
    unread: mine || open ? 0 : c.unread + 1,
  }));
  if (gap) void catchUp(m.conversationId);
  if (open && !mine) void markRead(m.conversationId);
}

function onUpdated(m: Message) {
  const list = state.messages[m.conversationId];
  if (!list) return;
  set({
    messages: {
      ...state.messages,
      [m.conversationId]: list.map((x) => (x.id === m.id ? confirmed(m) : x)),
    },
  });
  void repo.upsertMessages([m]);
}

function onReceipt(r: Receipt) {
  set({
    receipts: {
      ...state.receipts,
      [r.conversationId]: { ...state.receipts[r.conversationId], [r.userId]: r },
    },
  });
}

function onTyping(e: { conversationId: string; userId: string; typing: boolean }) {
  const key = `${e.conversationId}:${e.userId}`;
  clearTimeout(typingTimers.get(key));
  const current = new Set(state.typing[e.conversationId] ?? []);
  if (e.typing) {
    current.add(e.userId);
    // Sécurité : l'indicateur s'efface seul si l'arrêt n'arrive jamais.
    typingTimers.set(
      key,
      setTimeout(() => onTyping({ ...e, typing: false }), 6000),
    );
  } else current.delete(e.userId);
  set({ typing: { ...state.typing, [e.conversationId]: [...current] } });
}

function connectSocket() {
  socket = io(API_URL, {
    transports: ['websocket'],
    // Fonction : le jeton le plus récent est relu à chaque reconnexion.
    auth: (cb) => cb({ token: tokens.access() }),
    reconnectionDelayMax: 15_000,
  });
  socket.on('ready', () => {
    set({ online: true });
    void sync();
  });
  socket.on('disconnect', (reason) => {
    set({ online: false });
    // Le serveur a refusé le jeton (expiré) : on le renouvelle puis on se reconnecte.
    if (reason === 'io server disconnect') {
      void refreshTokens().then((ok) => ok && socket?.connect());
    }
  });
  socket.on('message:new', onIncoming);
  socket.on('message:updated', onUpdated);
  socket.on('receipt', onReceipt);
  socket.on('typing', onTyping);
}

async function syncConversations() {
  const list = await api.get<ConversationSummary[]>('/conversations');
  // Le compteur local reste à zéro pour la conversation ouverte.
  const adjusted = list.map((c) =>
    c.id === activeConversation ? { ...c, unread: 0 } : c,
  );
  set({ conversations: adjusted });
  await repo.saveConversations(adjusted);
  return adjusted;
}

/** Ne télécharge que ce qui manque depuis le dernier message connu. */
async function catchUp(conversationId: string) {
  const conv = state.conversations.find((c) => c.id === conversationId);
  if (!conv) return;
  let after = maxSeq(conversationId);
  if (conv.lastSeq - after > MAX_CATCH_UP) {
    await repo.clearMessages(conversationId);
    set({ messages: { ...state.messages, [conversationId]: [] } });
    const latest = await api.get<Message[]>(
      `/conversations/${conversationId}/messages?beforeSeq=${conv.lastSeq + 1}&limit=${PAGE}`,
    );
    mergeMessages(conversationId, latest);
    await repo.upsertMessages(latest);
    return;
  }
  while (after < conv.lastSeq) {
    const page = await api.get<Message[]>(
      `/conversations/${conversationId}/messages?afterSeq=${after}&limit=${PAGE}`,
    );
    if (page.length === 0) break;
    mergeMessages(conversationId, page);
    await repo.upsertMessages(page);
    after = page[page.length - 1].seq;
  }
}

async function sync() {
  try {
    const list = await syncConversations();
    for (const c of list) {
      if (c.lastSeq > maxSeq(c.id)) {
        await catchUp(c.id);
        // Coche « reçu » pour l'expéditeur.
        void api.post(`/conversations/${c.id}/delivered`, { seq: c.lastSeq }).catch(() => {});
      }
    }
  } catch {
    // Hors ligne : on garde l'état local, on réessaiera à la reconnexion.
  }
  await flushOutbox();
}

/** Vide la file d'envoi. Un message renvoyé n'est jamais dupliqué (clientId). */
async function flushOutbox() {
  if (flushing) return;
  flushing = true;
  try {
    for (const item of await repo.listOutbox()) {
      try {
        const { message } = await api.post<{ message: Message }>(
          `/conversations/${item.conversationId}/messages`,
          { clientId: item.clientId, body: item.body, replyToId: item.replyToId ?? undefined },
        );
        await repo.removeOutbox(item.clientId);
        onIncoming(message);
      } catch (e) {
        if (e instanceof ApiError && e.status === 0) break; // toujours hors ligne
        if (e instanceof ApiError && e.status >= 500) break;
        // Refus définitif (bloqué, plus membre…) : on l'affiche en échec.
        await repo.removeOutbox(item.clientId);
        markFailed(item, e instanceof Error ? e.message : 'UNKNOWN_ERROR');
      }
    }
  } finally {
    flushing = false;
  }
}

function markFailed(item: OutboxItem, error: string) {
  const list = state.messages[item.conversationId] ?? [];
  set({
    messages: {
      ...state.messages,
      [item.conversationId]: list.map((m) =>
        m.clientId === item.clientId ? { ...m, status: 'failed', error } : m,
      ),
    },
  });
}

function pendingFrom(item: OutboxItem): LocalMessage {
  return {
    id: item.clientId,
    clientId: item.clientId,
    conversationId: item.conversationId,
    seq: 0,
    senderId: me ?? '',
    type: 'TEXT',
    body: item.body,
    replyToId: item.replyToId,
    pinnedAt: null,
    deletedAt: null,
    createdAt: item.createdAt,
    status: 'pending',
  };
}

export async function markRead(conversationId: string) {
  const conv = state.conversations.find((c) => c.id === conversationId);
  if (!conv) return;
  if (conv.unread > 0 || conv.lastReadSeq < conv.lastSeq) {
    patchConversation(conversationId, (c) => ({ ...c, unread: 0, lastReadSeq: c.lastSeq }));
    await api.post(`/conversations/${conversationId}/read`, { seq: conv.lastSeq }).catch(() => {});
  }
}

export const chat = {
  async start(userId: string) {
    me = userId;
    await repo.init();
    const [conversations, outbox] = await Promise.all([repo.loadConversations(), repo.listOutbox()]);
    const messages: Record<string, LocalMessage[]> = {};
    for (const c of conversations) {
      messages[c.id] = (await repo.loadMessages(c.id, PAGE)).map(confirmed);
    }
    for (const item of outbox) {
      (messages[item.conversationId] ??= []).push(pendingFrom(item));
    }
    set({ ready: true, conversations, messages });
    connectSocket();
    void sync();
    retryTimer = setInterval(() => void flushOutbox(), 15_000);
    appStateSub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void sync();
    });
  },

  async stop(clearLocal: boolean) {
    socket?.removeAllListeners();
    socket?.disconnect();
    socket = null;
    if (retryTimer) clearInterval(retryTimer);
    appStateSub?.remove();
    me = null;
    if (clearLocal) await repo.clearAll().catch(() => {});
    set({ ready: false, online: false, conversations: [], messages: {}, typing: {}, receipts: {} });
  },

  refresh: () => sync(),

  async send(conversationId: string, body: string, replyToId: string | null = null) {
    const item: OutboxItem = {
      clientId: randomUUID(),
      conversationId,
      body,
      replyToId,
      createdAt: new Date().toISOString(),
    };
    await repo.putOutbox(item);
    const list = state.messages[conversationId] ?? [];
    set({ messages: { ...state.messages, [conversationId]: [...list, pendingFrom(item)] } });
    void flushOutbox();
  },

  /** Réessaie un message en échec (après correction, ex. débloqué). */
  async retry(message: LocalMessage) {
    const list = (state.messages[message.conversationId] ?? []).filter(
      (m) => m.clientId !== message.clientId,
    );
    set({ messages: { ...state.messages, [message.conversationId]: list } });
    await chat.send(message.conversationId, message.body ?? '', message.replyToId);
  },

  async open(conversationId: string) {
    activeConversation = conversationId;
    await catchUp(conversationId).catch(() => {});
    await markRead(conversationId);
  },

  close(conversationId: string) {
    if (activeConversation === conversationId) activeConversation = null;
  },

  /** Remonter l'historique. Renvoie false quand il n'y a plus rien. */
  async loadOlder(conversationId: string): Promise<boolean> {
    const first = (state.messages[conversationId] ?? []).find((m) => m.status === 'sent');
    if (!first || first.seq <= 1) return false;
    const older = await api.get<Message[]>(
      `/conversations/${conversationId}/messages?beforeSeq=${first.seq}&limit=50`,
    );
    mergeMessages(conversationId, older);
    await repo.upsertMessages(older);
    return older.length > 0;
  },

  setTyping(conversationId: string, typing: boolean) {
    socket?.emit('typing', { conversationId, typing });
  },

  /** Après ouverture d'une conversation créée par l'utilisateur. */
  syncConversations: () => syncConversations().catch(() => state.conversations),
};

export function useChat<T>(selector: (s: State) => T): T {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => selector(state),
  );
}

export const myId = () => me;
