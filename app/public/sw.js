/* Service worker d'Ochatly.
 * - Coquille de l'app (index.html, manifeste, icônes) en cache : l'app s'ouvre même hors ligne.
 * - Fichiers JS/CSS versionnés (/_expo/static) : cache d'abord (ils ne changent jamais).
 * - Lectures de l'API (GET /api/…) : réseau d'abord, dernière réponse en secours hors ligne.
 * - Médias (/api/media/…) : cache d'abord, taille limitée.
 * - Push : affiche la notification et ouvre la bonne page au toucher.
 * BUILD_ID est remplacé à chaque export (scripts/pwa-build.mjs) : c'est ce qui déclenche les mises à jour.
 */
const BUILD_ID = '__BUILD_ID__';
const SHELL = `ochatly-shell-${BUILD_ID}`;
const STATIC = 'ochatly-static-v1';
const API = 'ochatly-api-v1';
const MEDIA = 'ochatly-media-v1';
const PRECACHE = ['/', '/index.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/favicon.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((c) => c.addAll(PRECACHE)));
  // Pas de skipWaiting ici : l'app propose « Mettre à jour » et l'utilisateur choisit le moment.
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = [SHELL, STATIC, API, MEDIA];
      for (const key of await caches.keys()) if (!keep.includes(key)) await caches.delete(key);
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
  // Déconnexion : on oublie les réponses de l'API mises en cache pour ce compte.
  if (event.data?.type === 'CLEAR_USER_CACHE') event.waitUntil(caches.delete(API));
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/socket.io')) return;

  // Navigation : réseau d'abord, coquille en cache si hors ligne.
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const preload = await event.preloadResponse;
          if (preload) return preload;
          return await fetch(req);
        } catch {
          return (await caches.match('/index.html', { cacheName: SHELL })) || Response.error();
        }
      })(),
    );
    return;
  }

  if (url.pathname.startsWith('/_expo/static/') || url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.open(STATIC).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  if (url.pathname.startsWith('/api/media/')) {
    event.respondWith(
      caches.open(MEDIA).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        // Les vidéos (réponses partielles 206) ne sont pas mises en cache.
        if (res.status === 200) {
          cache.put(req, res.clone());
          trim(MEDIA, 150);
        }
        return res;
      }),
    );
    return;
  }

  if (url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/auth/')) {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          if (res.ok) {
            const cache = await caches.open(API);
            cache.put(req, res.clone());
            trim(API, 200);
          }
          return res;
        } catch {
          const hit = await caches.match(req, { cacheName: API });
          if (hit) return hit;
          throw new Error('offline');
        }
      })(),
    );
    return;
  }

  // Autres fichiers publics (icônes, écrans de lancement) : cache puis réseau.
  event.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
});

self.addEventListener('push', (event) => {
  let data = { title: 'Ochatly', body: '', url: '/' };
  try {
    data = { ...data, ...event.data.json() };
  } catch {
    if (event.data) data.body = event.data.text();
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/maskable-192.png',
      data: { url: data.url },
      tag: data.url,
      renotify: true,
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of all) {
        if ('focus' in client) {
          await client.focus();
          if ('navigate' in client) return client.navigate(target);
          return;
        }
      }
      return self.clients.openWindow(target);
    })(),
  );
});
