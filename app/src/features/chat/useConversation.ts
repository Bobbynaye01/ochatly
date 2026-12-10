import { randomUUID } from 'expo-crypto';
import { useNetworkState } from 'expo-network';
import { useCallback, useEffect, useRef, useState } from 'react';
import { showError } from '@/core/errors';
import { useSession } from '@/core/session';
import { repos } from '@/data';
import type { ConversationInfo, Message, OutgoingMessage } from '@/data/models';

type Status = 'loading' | 'ready' | 'error';

/** Un message en attente, affiché tout de suite avec une horloge. */
function pendingFrom(conversationId: string, out: OutgoingMessage, me: { id: string; name: string }, replyTo: Message | null): Message {
  return {
    id: out.clientId,
    conversationId,
    seq: Number.MAX_SAFE_INTEGER,
    senderId: me.id,
    senderName: me.name,
    clientId: out.clientId,
    kind: out.kind,
    body: out.body ?? null,
    photo: out.photo ?? null,
    voice: out.voice ?? null,
    replyTo: replyTo
      ? { id: replyTo.id, senderName: replyTo.senderName, kind: replyTo.kind, preview: replyTo.body ?? '' }
      : null,
    forwarded: !!out.forwardedFromId,
    reactions: [],
    status: 'pending',
    createdAt: new Date().toISOString(),
    deletedAt: null,
  };
}

/**
 * État d'une conversation : messages, « écrit… », file d'envoi.
 * Hors ligne, les messages restent en attente et partent dans l'ordre au retour du réseau ;
 * le `clientId` créé ici évite tout doublon si un envoi est répété.
 */
export function useConversation(id: string) {
  const user = useSession((s) => s.user);
  const me = { id: user?.id ?? 'u-me', name: user?.displayName ?? 'Moi' };
  const network = useNetworkState();
  const online = network.isConnected !== false && network.isInternetReachable !== false;

  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<unknown>(undefined);
  const [info, setInfo] = useState<ConversationInfo | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [typing, setTyping] = useState<Record<string, string>>({});
  const [hasMore, setHasMore] = useState(true);
  const [milestone, setMilestone] = useState<number | null>(null);
  const [nonce, setNonce] = useState(0);
  const outbox = useRef<OutgoingMessage[]>([]);
  const flushing = useRef(false);

  /** Ajoute ou remplace (même id ou même clientId), trié par numéro d'ordre. */
  const upsert = useCallback((m: Message) => {
    setMessages((list) => {
      const rest = list.filter((x) => x.id !== m.id && x.clientId !== m.clientId);
      return [...rest, m].sort((a, b) => a.seq - b.seq || a.createdAt.localeCompare(b.createdAt));
    });
  }, []);

  useEffect(() => {
    let alive = true;
    Promise.all([repos.chats.conversation(id), repos.chats.messages(id)]).then(
      ([i, list]) => {
        if (!alive) return;
        setInfo(i);
        setMessages((current) => [...list, ...current.filter((m) => m.status === 'pending' || m.status === 'failed')]);
        setHasMore(list.length >= 50);
        setStatus('ready');
        void repos.chats.markRead(id).catch(() => {});
      },
      (e: unknown) => {
        if (!alive) return;
        setError(e);
        setStatus('error');
      },
    );
    const unsubscribe = repos.chats.subscribe(id, {
      onMessage: (m) => {
        upsert(m);
        void repos.chats.markRead(id).catch(() => {});
      },
      onUpdate: upsert,
      onFlame: (flame, reached) => {
        setInfo((i) => (i ? { ...i, flame } : i));
        if (reached) setMilestone(reached);
      },
      onTyping: (userId, name, isTyping) =>
        setTyping((t) => {
          const next = { ...t };
          if (isTyping) next[userId] = name;
          else delete next[userId];
          return next;
        }),
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, [id, nonce, upsert]);

  const flush = useCallback(async () => {
    if (flushing.current || !online) return;
    flushing.current = true;
    try {
      while (outbox.current.length > 0) {
        const out = outbox.current[0];
        try {
          upsert(await repos.chats.send(id, out));
          outbox.current.shift();
        } catch (e) {
          // Erreur réseau : on garde la file et on réessaiera ; autre erreur : message en échec.
          if (!online) break;
          outbox.current.shift();
          // On dit pourquoi (ex. « Cette personne n'accepte que les messages de ses amis »).
          showError(e);
          setMessages((list) => list.map((m) => (m.clientId === out.clientId ? { ...m, status: 'failed' } : m)));
        }
      }
    } finally {
      flushing.current = false;
    }
  }, [id, online, upsert]);

  // Retour du réseau : on vide la file.
  useEffect(() => {
    if (online) void flush();
  }, [online, flush]);

  const send = useCallback(
    (draft: Omit<OutgoingMessage, 'clientId'>, replyTo: Message | null = null) => {
      const out: OutgoingMessage = { ...draft, clientId: randomUUID(), replyToId: replyTo?.id };
      upsert(pendingFrom(id, out, me, replyTo));
      outbox.current.push(out);
      void flush();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id, flush, upsert, me.id, me.name],
  );

  const retry = useCallback(
    (m: Message) => {
      setMessages((list) => list.map((x) => (x.clientId === m.clientId ? { ...x, status: 'pending' } : x)));
      outbox.current.push({
        clientId: m.clientId,
        kind: m.kind,
        body: m.body ?? undefined,
        photo: m.photo ?? undefined,
        voice: m.voice ?? undefined,
        replyToId: m.replyTo?.id,
      });
      void flush();
    },
    [flush],
  );

  const react = useCallback(
    async (m: Message, emoji: string | null) => {
      try {
        upsert(await repos.chats.react(id, m.id, emoji));
      } catch (e) {
        // Hors ligne : la réaction n'est pas gardée (pas de file pour les réactions en V1).
        if (online) showError(e);
      }
    },
    [id, online, upsert],
  );

  const remove = useCallback(
    async (m: Message) => {
      if (m.status === 'pending' || m.status === 'failed') {
        outbox.current = outbox.current.filter((o) => o.clientId !== m.clientId);
        setMessages((list) => list.filter((x) => x.clientId !== m.clientId));
        return;
      }
      upsert(await repos.chats.deleteMessage(id, m.id));
    },
    [id, upsert],
  );

  const loadOlder = useCallback(async () => {
    const first = messages.find((m) => m.status !== 'pending');
    if (!hasMore || !first) return;
    const older = await repos.chats.messages(id, { beforeSeq: first.seq }).catch(() => []);
    if (older.length === 0) setHasMore(false);
    setMessages((list) => [...older.filter((o) => !list.some((m) => m.id === o.id)), ...list]);
  }, [id, messages, hasMore]);

  return {
    status,
    error,
    info,
    messages,
    typing: Object.values(typing),
    online,
    me,
    send,
    retry,
    react,
    remove,
    loadOlder,
    milestone,
    dismissMilestone: () => setMilestone(null),
    reload: () => {
      setStatus('loading');
      setNonce((n) => n + 1);
    },
  };
}
