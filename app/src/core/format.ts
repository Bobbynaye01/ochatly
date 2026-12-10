import { locale, t } from './i18n';

/** « à l'instant », « il y a 5 min », « il y a 3 h », « il y a 2 j », puis la date. */
export function timeAgo(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return t('justNow');
  if (s < 3600) return t('minutesAgo', { n: Math.floor(s / 60) });
  if (s < 86400) return t('hoursAgo', { n: Math.floor(s / 3600) });
  if (s < 7 * 86400) return t('daysAgo', { n: Math.floor(s / 86400) });
  return new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
}

export function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
}

/** 1 200 → « 1,2 k ». */
export function compact(n: number): string {
  return new Intl.NumberFormat(locale(), { notation: 'compact', maximumFractionDigits: 1 }).format(n);
}

/** Jours restants avant une date limite (négatif si passée). */
export function daysLeft(iso: string): number {
  const end = new Date(iso);
  end.setHours(23, 59, 59, 999);
  return Math.floor((end.getTime() - Date.now()) / 86_400_000);
}
