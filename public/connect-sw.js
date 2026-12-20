// Minimal, safe service worker for Aranea Den Connect iPhone/Android PWA installability.
// Never caches Firebase Auth, Firestore, RTDB, Storage, or API traffic.
const CACHE_NAME = 'ad-connect-pwa-v1';
const APP_SHELL_ASSETS = [
  '/ad-connect-icon-180.png',
  '/ad-connect-icon-192.png',
  '/ad-connect-icon-512.png',
  '/ad-connect-logo.png',
  '/connect-manifest.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_ASSETS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('ad-connect-pwa-') && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Only handle same-origin static assets; bypass Firebase, APIs, and cross-origin calls.
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (url.pathname.startsWith('/downloads/')) return;

  // Network-first for navigation so updates arrive immediately.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Cache-first for known static brand icons & manifest.
  if (APP_SHELL_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req))
    );
  }
});
