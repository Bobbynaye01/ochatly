import { useCallback, useEffect, useRef, useState } from 'react';
import type { Page } from '@/data/social';

interface Loaded<T> {
  token: string;
  status: 'ready' | 'error';
  items: T[];
  next: string | null;
  error: unknown;
}

/** Liste paginée : premier chargement, « tirer pour rafraîchir », page suivante en bas de liste. */
export function usePaged<T extends { id: string }>(load: (cursor: string | null) => Promise<Page<T>>, key: unknown) {
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  const [nonce, setNonce] = useState(0);
  // Rafraîchissement demandé pour ce jeton : la liste reste affichée pendant le rechargement.
  const [refreshFor, setRefreshFor] = useState<string | null>(null);
  const [data, setData] = useState<Loaded<T> | null>(null);
  const busy = useRef(false);
  // Le chargement en cours se déduit : la dernière réponse ne correspond pas à la clé actuelle.
  const token = `${String(key)}#${nonce}`;

  useEffect(() => {
    let alive = true;
    loadRef.current(null).then(
      (page) => alive && setData({ token, status: 'ready', items: page.items, next: page.next, error: null }),
      (error: unknown) => alive && setData((d) => (d && d.token === token ? d : { token, status: 'error', items: [], next: null, error })),
    );
    return () => {
      alive = false;
    };
  }, [token]);

  const current = data && data.token === token ? data : null;
  const refreshing = refreshFor === token && !current;
  const status: 'loading' | 'ready' | 'error' = current ? current.status : refreshing && data ? 'ready' : 'loading';
  const shown = current ?? (refreshing ? data : null);

  const more = useCallback(async () => {
    if (!current?.next || busy.current) return;
    busy.current = true;
    try {
      const page = await loadRef.current(current.next);
      setData((d) => {
        if (!d || d.token !== token) return d;
        const seen = new Set(d.items.map((p) => p.id));
        return { ...d, items: [...d.items, ...page.items.filter((p) => !seen.has(p.id))], next: page.next };
      });
    } catch {
      // on réessaiera au prochain défilement
    } finally {
      busy.current = false;
    }
  }, [current, token]);

  return {
    items: shown?.items ?? [],
    setItems: (fn: (items: T[]) => T[]) => setData((d) => (d ? { ...d, items: fn(d.items) } : d)),
    status,
    error: current?.error ?? null,
    refreshing,
    hasMore: !!current?.next,
    reload: () => setNonce((n) => n + 1),
    refresh: () => {
      setRefreshFor(`${String(key)}#${nonce + 1}`);
      setNonce(nonce + 1);
    },
    more: () => void more(),
  };
}
