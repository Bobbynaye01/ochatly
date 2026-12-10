import { t } from '@/core/i18n';

/** « à l'instant », « il y a 12 min », « il y a 5 h », « il y a 6 j » (au-delà de 48 h). */
export function timeAgo(iso: string) {
  const min = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 1) return t('justNow');
  if (min < 60) return t('minutesAgo', { n: min });
  if (min < 48 * 60) return t('hoursAgo', { n: Math.floor(min / 60) });
  return t('daysAgo', { n: Math.floor(min / 1440) });
}
