import { useSyncExternalStore } from 'react';
import type { ContactMethod, User } from '@/data/models';
import { secureDelete, secureGet, secureSet } from '@/data/api/secure-store';

/**
 * Où en est l'utilisateur :
 * - guest : accueil, création de compte, code
 * - profile : code vérifié, profil puis communautés à remplir
 * - ready : l'app
 */
export type SessionStatus = 'loading' | 'guest' | 'profile' | 'ready';

interface Draft {
  method: ContactMethod;
  countryCode: string;
  dial: string;
  phone: string;
  email: string;
  isLogin: boolean;
}

interface SessionState {
  status: SessionStatus;
  user: User | null;
  draft: Draft;
  joined: string[];
}

const KEY = 'ohchatly.session';
let state: SessionState = {
  status: 'loading',
  user: null,
  draft: { method: 'phone', countryCode: 'MR', dial: '+222', phone: '', email: '', isLogin: false },
  joined: [],
};
const listeners = new Set<() => void>();
// Fin de session côté serveur (mode API) : branché par src/data/index.ts.
let logoutHandler: (() => Promise<void>) | null = null;

function set(patch: Partial<SessionState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
  if (patch.status || patch.user) {
    void secureSet(KEY, JSON.stringify({ status: state.status, user: state.user })).catch(() => {});
  }
}

export const session = {
  async restore() {
    try {
      const raw = await secureGet(KEY);
      const saved = raw ? (JSON.parse(raw) as Pick<SessionState, 'status' | 'user'>) : null;
      set({ status: saved?.status ?? 'guest', user: saved?.user ?? null });
    } catch {
      set({ status: 'guest' });
    }
  },
  get: () => state,
  setDraft: (patch: Partial<Draft>) => set({ draft: { ...state.draft, ...patch } }),
  /** Code vérifié : compte existant → l'app ; nouveau → profil. */
  verified: (user: User | null, isNewUser: boolean) => set({ status: isNewUser ? 'profile' : 'ready', user }),
  profileSaved: (user: User) => set({ user }),
  joinedCommunity: (id: string) => set({ joined: state.joined.includes(id) ? state.joined : [...state.joined, id] }),
  finishOnboarding: () => set({ status: 'ready' }),
  setLogoutHandler(fn: () => Promise<void>) {
    logoutHandler = fn;
  },
  async logout() {
    await logoutHandler?.().catch(() => {});
    await secureDelete(KEY).catch(() => {});
    set({ status: 'guest', user: null, joined: [] });
  },
  /** Cible lisible : « +222 22 12 34 56 » ou l'adresse e-mail. */
  target(): string {
    const d = state.draft;
    if (d.method === 'email') return d.email.trim();
    return `${d.dial} ${d.phone.replace(/(\d{2})(?=\d)/g, '$1 ')}`.trim();
  },
};

export function useSession<T>(selector: (s: SessionState) => T): T {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => selector(state),
  );
}
