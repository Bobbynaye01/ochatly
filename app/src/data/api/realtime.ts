import { io, type Socket } from 'socket.io-client';
import { API_URL } from '@/core/config';
import { refreshTokens, tokens, tokensReady } from './api';
import type { Message, Receipt } from './types';

/** Temps réel désactivé à la construction : EXPO_PUBLIC_REALTIME=off. */
export const REALTIME = process.env.EXPO_PUBLIC_REALTIME !== 'off';

/** Événements envoyés par le serveur (server/src/conversations/chat.gateway.ts). */
export interface ServerEvents {
  'message:new': (m: Message) => void;
  'message:updated': (m: Message) => void;
  receipt: (r: Receipt) => void;
  typing: (e: { conversationId: string; userId: string; typing: boolean }) => void;
  'notification:new': (n: unknown) => void;
  flame: (f: { conversationId: string; days: number; milestone: number | null }) => void;
}

type Listener = { [K in keyof ServerEvents]?: ServerEvents[K] };

let socket: Socket | null = null;
const listeners = new Set<Listener>();

function connect(): Socket {
  if (socket) return socket;
  // Socket.IO est servi à la racine du serveur (/socket.io), même quand l'API est sous /api.
  const s = io(new URL(API_URL).origin, {
    transports: ['websocket'],
    autoConnect: false,
    // Relu à chaque (re)connexion : le jeton a pu être renouvelé entre-temps.
    auth: (cb) => cb({ token: tokens.access() }),
  });
  s.on('error', (e: { message?: string }) => {
    // Jeton expiré : on le renouvelle, puis on se reconnecte avec le nouveau.
    if (e?.message === 'UNAUTHORIZED') {
      void refreshTokens().then((ok) => ok && s.connect());
    }
  });
  (['message:new', 'message:updated', 'receipt', 'typing', 'notification:new', 'flame'] as const).forEach((event) => {
    s.on(event, (payload: unknown) => {
      for (const l of listeners) (l[event] as ((p: unknown) => void) | undefined)?.(payload);
    });
  });
  socket = s;
  void tokensReady().then(() => s.connect());
  return s;
}

/** S'abonne aux événements en direct. La connexion se ferme quand plus personne n'écoute. */
export function listen(listener: Listener): () => void {
  // Hébergement sans WebSocket (Vercel) : rien à écouter, les écrans relisent l'API.
  if (!REALTIME) return () => {};
  listeners.add(listener);
  connect();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && socket) {
      socket.disconnect();
      socket = null;
    }
  };
}

/** « … écrit » : envoyé par le socket, sans attendre de réponse. */
export function emitTyping(conversationId: string, typing: boolean) {
  if (socket?.connected) socket.emit('typing', { conversationId, typing });
}

export function disconnect() {
  listeners.clear();
  socket?.disconnect();
  socket = null;
}
