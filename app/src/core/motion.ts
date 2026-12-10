import { useSyncExternalStore } from 'react';
import { AccessibilityInfo } from 'react-native';

// Préférence « réduire les animations » du système (iOS, Android, navigateur).
let reduced = false;
const listeners = new Set<() => void>();
void AccessibilityInfo.isReduceMotionEnabled()
  .then((v) => {
    reduced = v;
    listeners.forEach((l) => l());
  })
  .catch(() => {});
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => {
  reduced = v;
  listeners.forEach((l) => l());
});

export const prefersReducedMotion = () => reduced;

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => reduced,
    () => reduced,
  );
}
