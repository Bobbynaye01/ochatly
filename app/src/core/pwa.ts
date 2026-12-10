import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { social } from '@/data/social';

/**
 * Progressive Web App : service worker (cache + mises à jour), installation sur l'écran
 * d'accueil, état du réseau et notifications push. Ne fait rien hors du navigateur.
 */
const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaState {
  updateReady: boolean;
  canInstall: boolean;
  installed: boolean;
  online: boolean;
}

let state: PwaState = { updateReady: false, canInstall: false, installed: false, online: true };
let deferredPrompt: InstallPromptEvent | null = null;
let waiting: ServiceWorker | null = null;
const listeners = new Set<() => void>();
const set = (patch: Partial<PwaState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

export function usePwa(): PwaState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => state,
  );
}

export type DevicePlatform = 'ios' | 'android' | 'desktop';
export function devicePlatform(): DevicePlatform {
  if (!isWeb) return Platform.OS === 'ios' ? 'ios' : 'android';
  const ua = navigator.userAgent;
  // iPadOS se présente comme un Mac avec écran tactile.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}

export function isStandalone(): boolean {
  if (!isWeb) return true;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

let started = false;
/** À appeler une fois au démarrage de l'app. */
export function startPwa() {
  if (!isWeb || started) return;
  started = true;
  set({ installed: isStandalone(), online: navigator.onLine });
  window.addEventListener('online', () => set({ online: true }));
  window.addEventListener('offline', () => set({ online: false }));
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e as InstallPromptEvent;
    set({ canInstall: true });
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    set({ canInstall: false, installed: true });
  });
  // En développement, Metro sert des fichiers qui changent sans cesse : pas de service worker.
  if (!('serviceWorker' in navigator) || (__DEV__ && process.env.EXPO_PUBLIC_PWA_DEV !== '1')) return;
  void navigator.serviceWorker.register('/sw.js', { scope: '/' }).then((reg) => {
    const track = (sw: ServiceWorker | null) => {
      if (!sw) return;
      const check = () => {
        // Nouvelle version installée alors qu'une ancienne contrôle déjà la page.
        if (sw.state === 'installed' && navigator.serviceWorker.controller) {
          waiting = sw;
          set({ updateReady: true });
        }
      };
      sw.addEventListener('statechange', check);
      check();
    };
    track(reg.waiting);
    reg.addEventListener('updatefound', () => track(reg.installing));
    // Vérifie les mises à jour toutes les 30 minutes et au retour sur l'app.
    setInterval(() => void reg.update().catch(() => {}), 30 * 60_000);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void reg.update().catch(() => {});
    });
  });
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading) return;
    reloading = true;
    window.location.reload();
  });
}

/** Active la nouvelle version : le service worker prend la main, puis la page se recharge. */
export function applyUpdate() {
  waiting?.postMessage({ type: 'SKIP_WAITING' });
}

/** Ouvre la fenêtre d'installation du navigateur (Android, ordinateur). */
export async function promptInstall(): Promise<boolean> {
  if (!deferredPrompt) return false;
  await deferredPrompt.prompt();
  const { outcome } = await deferredPrompt.userChoice;
  deferredPrompt = null;
  set({ canInstall: false });
  return outcome === 'accepted';
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export type PushResult = 'enabled' | 'denied' | 'unsupported' | 'ios-install' | 'not-configured';

export function pushPermission(): NotificationPermission | 'unsupported' {
  if (!isWeb || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

/** Demande l'autorisation et enregistre l'abonnement Web Push sur le serveur. */
export async function enablePush(): Promise<PushResult> {
  if (!isWeb) return 'unsupported';
  const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (!supported) return devicePlatform() === 'ios' && !isStandalone() ? 'ios-install' : 'unsupported';
  const { publicKey } = await social.pushKey();
  if (!publicKey) return 'not-configured';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'denied';
  const reg = await navigator.serviceWorker.ready;
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(publicKey) }));
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  await social.pushSubscribe({ endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth });
  return 'enabled';
}
