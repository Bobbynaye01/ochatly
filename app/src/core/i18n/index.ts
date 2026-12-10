import { getLocales } from 'expo-localization';
import { useSyncExternalStore } from 'react';
import { I18nManager } from 'react-native';
import { ar } from './ar';
import { en } from './en';
import { fr, type Dict } from './fr';
import { socialAr, socialEn, socialFr, type SocialDict } from './social';

export type Lang = 'fr' | 'ar' | 'en';
export type TKey = keyof Dict | keyof SocialDict;

const dicts: Record<Lang, Record<TKey, string>> = {
  fr: { ...fr, ...socialFr },
  ar: { ...ar, ...socialAr },
  en: { ...en, ...socialEn },
};

function deviceLang(): Lang {
  const code = getLocales()[0]?.languageCode;
  return code === 'ar' ? 'ar' : code === 'en' ? 'en' : 'fr';
}

let lang: Lang = deviceLang();
const listeners = new Set<() => void>();

export const getLang = () => lang;

/** Change la langue. Le sens droite-à-gauche ne bascule qu'au redémarrage de l'app (téléphone). */
export function setLang(next: Lang): { needsRestart: boolean } {
  lang = next;
  listeners.forEach((l) => l());
  const rtl = next === 'ar';
  if (I18nManager.isRTL !== rtl) {
    I18nManager.allowRTL(rtl);
    I18nManager.forceRTL(rtl);
    return { needsRestart: true };
  }
  return { needsRestart: false };
}

export function t(key: TKey, vars?: Record<string, string | number>): string {
  let s = dicts[lang][key];
  for (const [k, v] of Object.entries(vars ?? {})) s = s.replace(`{${k}}`, String(v));
  return s;
}

/** Locale pour les dates et les nombres. */
export const locale = () => ({ fr: 'fr-FR', en: 'en-GB', ar: 'ar' })[lang];

/** À appeler dans les composants pour se re-rendre au changement de langue. */
export function useLang(): Lang {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => lang,
  );
}
