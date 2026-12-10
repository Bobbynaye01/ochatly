import { NetworkStateType, useNetworkState } from 'expo-network';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { secureGet, secureSet } from '@/data/api/secure-store';
import { getLang, setLang, type Lang } from './i18n';
import { setThemeChoice } from './theme';

/** Réglages de l'appareil (pas de compte) : appliqués dès le démarrage. */
export interface DeviceSettings {
  theme: 'dark' | 'light' | 'system';
  lang: Lang;
  dataSaver: boolean;
  autoDownload: 'always' | 'wifi' | 'never';
}

const KEY = 'ohchatly.settings';
let state: DeviceSettings = { theme: 'dark', lang: getLang(), dataSaver: false, autoDownload: 'always' };
const listeners = new Set<() => void>();

/** Sens de lecture sur le web (le téléphone l'applique au redémarrage). */
function applyWebDirection(lang: Lang) {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }
}

function apply() {
  setThemeChoice(state.theme);
  setLang(state.lang);
  applyWebDirection(state.lang);
}

export const settings = {
  async load() {
    try {
      const raw = await secureGet(KEY);
      if (raw) state = { ...state, ...(JSON.parse(raw) as Partial<DeviceSettings>) };
    } catch {
      // réglages par défaut
    }
    apply();
    listeners.forEach((l) => l());
  },
  get: () => state,
  /** Renvoie `needsRestart` quand le sens d'écriture change (arabe ↔ français) sur téléphone. */
  update(patch: Partial<DeviceSettings>): { needsRestart: boolean } {
    state = { ...state, ...patch };
    let needsRestart = false;
    if (patch.theme) setThemeChoice(patch.theme);
    if (patch.lang) {
      needsRestart = setLang(patch.lang).needsRestart && Platform.OS !== 'web';
      applyWebDirection(patch.lang);
    }
    listeners.forEach((l) => l());
    void secureSet(KEY, JSON.stringify(state)).catch(() => {});
    return { needsRestart };
  },
};

export function useSettings(): DeviceSettings {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
  );
}

/**
 * Faut-il charger automatiquement une photo ? Selon le réglage et le réseau :
 * en données mobiles avec « Wi-Fi seulement » ou le mode économie, on attend un toucher.
 */
export function useAutoLoadMedia(): boolean {
  const s = useSettings();
  const net = useNetworkState();
  const cellular = net.type === NetworkStateType.CELLULAR;
  if (s.autoDownload === 'never') return false;
  if (cellular && (s.autoDownload === 'wifi' || s.dataSaver)) return false;
  return true;
}
