import { Platform, Share } from 'react-native';
import { t } from '@/core/i18n';
import { toast } from '@/core/toast';

/** Adresse publique d'une page de l'app (pour partager un lien). */
export function appUrl(path: string): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return `${window.location.origin}${path}`;
  return `https://ochatly.app${path}`;
}

/** Partage natif (téléphone, Safari, Chrome Android) ou copie du lien. */
export async function shareLink(path: string, text?: string) {
  const url = appUrl(path);
  try {
    if (Platform.OS === 'web') {
      const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
      if (nav.share) {
        await nav.share({ title: 'Ochatly', text, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast(t('linkCopied'));
      return;
    }
    await Share.share({ message: text ? `${text}\n${url}` : url, url });
  } catch {
    // partage annulé
  }
}

export async function copyText(text: string) {
  if (Platform.OS === 'web') {
    await navigator.clipboard?.writeText(text);
  } else {
    await Share.share({ message: text });
    return;
  }
  toast(t('aiCopied'));
}
