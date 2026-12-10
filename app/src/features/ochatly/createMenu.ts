import { useSyncExternalStore } from 'react';

// Menu de création (bouton « + ») : ouvert depuis n'importe quel onglet.
let open = false;
const listeners = new Set<() => void>();
export const createMenu = {
  open() {
    open = true;
    listeners.forEach((l) => l());
  },
  close() {
    open = false;
    listeners.forEach((l) => l());
  },
};
export const useCreateMenuOpen = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open,
    () => open,
  );
