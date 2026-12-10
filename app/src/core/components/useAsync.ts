import { useCallback, useEffect, useRef, useState } from 'react';

type AsyncState<T> = { status: 'loading' | 'ready' | 'error'; data?: T; error?: unknown };

/**
 * Charge une donnée et expose les trois états d'écran + `reload` pour « Réessayer ».
 * `key` : recharge quand cette valeur change (ex. l'identifiant parent).
 */
export function useAsync<T>(load: () => Promise<T>, key: unknown = null) {
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<AsyncState<T>>({ status: 'loading' });

  useEffect(() => {
    let alive = true;
    loadRef.current().then(
      (data) => alive && setState({ status: 'ready', data }),
      (error: unknown) => alive && setState({ status: 'error', error }),
    );
    return () => {
      alive = false;
    };
  }, [key, nonce]);

  const reload = () => {
    setState((s) => ({ ...s, status: 'loading' }));
    setNonce((n) => n + 1);
  };
  /** Recharge en gardant l'écran affiché (pas d'état de chargement). */
  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  return { ...state, reload, refresh };
}
