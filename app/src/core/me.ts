import { useSyncExternalStore } from 'react';
import type { User } from '@/data/models';
import { mediaSrc } from './config';
import { social, type Me } from '@/data/social';
import { session } from './session';

/** Mon profil social (réseau Ochatly), rechargé après connexion et après chaque modification. */
let me: Me | null = null;
let unread = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

const toUser = (m: Me): User => ({
  id: m.id,
  displayName: m.displayName,
  username: m.username ?? '',
  bio: m.bio,
  avatarUrl: mediaSrc(m.avatarUrl),
});

export const meStore = {
  get: () => me,
  set(next: Me) {
    me = next;
    emit();
    session.profileSaved(toUser(next));
  },
  async load(): Promise<Me> {
    const m = await social.me();
    meStore.set(m);
    return m;
  },
  /** Après inscription, connexion ou démo : le profil chargé ouvre l'app (ou l'étape « profil »). */
  async signedIn(isNew: boolean) {
    const m = await social.me();
    me = m;
    emit();
    session.verified(toUser(m), isNew);
  },
  clear() {
    me = null;
    unread = 0;
    emit();
  },
  unread: () => unread,
  setUnread(n: number) {
    unread = Math.max(0, n);
    emit();
  },
  async refreshUnread() {
    try {
      meStore.setUnread((await social.unreadCount()).count);
    } catch {
      // hors ligne : on garde le dernier compte
    }
  },
};

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useMe(): Me | null {
  return useSyncExternalStore(subscribe, () => me);
}

export function useUnread(): number {
  return useSyncExternalStore(subscribe, () => unread);
}
