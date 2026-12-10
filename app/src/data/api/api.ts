import { API_URL } from '@/core/config';
import { secureDelete, secureGet, secureSet } from './secure-store';
import type { TokenPair } from './types';

const ACCESS = 'ohchatly.access';
const REFRESH = 'ohchatly.refresh';

/** Erreur de l'API : `code` est stable (ex. BLOCKED) et se traduit avec t(). */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
  ) {
    super(code);
  }
}

/** Fonction pas encore proposée par le serveur : voir docs/api-manquante.md. */
export class ApiMissing extends Error {
  constructor(public readonly route: string) {
    super(`API_MISSING: ${route}`);
  }
}

let accessToken: string | null = null;
// Jeton relu une seule fois depuis le stockage sécurisé, avant la première requête.
let loaded: Promise<unknown> | null = null;
let refreshing: Promise<boolean> | null = null;
let onSignedOut: () => void = () => {};

export const tokens = {
  async load(): Promise<boolean> {
    accessToken = await secureGet(ACCESS);
    return accessToken !== null || (await secureGet(REFRESH)) !== null;
  },
  async save(t: TokenPair) {
    accessToken = t.accessToken;
    loaded = Promise.resolve();
    await Promise.all([secureSet(ACCESS, t.accessToken), secureSet(REFRESH, t.refreshToken)]);
  },
  async clear() {
    accessToken = null;
    loaded = Promise.resolve();
    await Promise.all([secureDelete(ACCESS), secureDelete(REFRESH)]);
  },
  access: () => accessToken,
  /** Appelé quand le renouvellement échoue : la session est finie. */
  onSignedOut(cb: () => void) {
    onSignedOut = cb;
  },
};

/** Un seul renouvellement à la fois, même si dix requêtes reçoivent 401 en même temps. */
export function refreshTokens(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const refreshToken = await secureGet(REFRESH);
      if (!refreshToken) {
        onSignedOut();
        return false;
      }
      const res = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (res.status === 401) {
        await tokens.clear();
        onSignedOut();
        return false;
      }
      if (!res.ok) return false; // erreur réseau ou serveur : on garde la session
      await tokens.save((await res.json()) as TokenPair);
      return true;
    } catch {
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Attend que les jetons enregistrés soient relus (première requête, connexion temps réel). */
export function tokensReady(): Promise<unknown> {
  loaded ??= tokens.load();
  return loaded;
}

async function request<T>(method: Method, path: string, body?: unknown, retry = true): Promise<T> {
  await tokensReady();
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR');
  }
  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    if (await refreshTokens()) return request<T>(method, path, body, false);
  }
  if (res.status === 204) return undefined as T;
  const data: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = (data as { message?: string | string[] } | null)?.message;
    const code = Array.isArray(msg) ? 'INVALID_INPUT' : (msg ?? 'UNKNOWN_ERROR');
    throw new ApiError(res.status, res.status === 429 ? 'TOO_MANY_REQUESTS' : code);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body ?? {}),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  delete: <T = void>(path: string) => request<T>('DELETE', path),
};
