// Service worker: offline play. The app never talks to anyone but itself,
// so this only ever caches the app's own same-origin assets — nothing else.
//
// Strategy: precache the shell (index.html, the manifest, the icons and the
// hashed bundles index.html points at) on install, then cache-first for every
// same-origin GET. Offline, the cache answers everything; an offline reload
// that is not cached falls back to the cached index.html.

// Raise the number with every release: an installed phone keeps playing its
// cached copy until this file changes.
const CACHE = 'christmas-pop-v2';

const PRECACHE = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(PRECACHE);
      // The bundle names are hashed, so read them out of the built
      // index.html and precache those too. That makes even the very first
      // visit fully playable offline.
      try {
        const res = await fetch('/index.html');
        const html = await res.text();
        const urls = [...html.matchAll(/(?:src|href)="(\/[^"]+)"/g)].map((m) => m[1]);
        await cache.addAll(urls.filter((u) => !PRECACHE.includes(u)));
      } catch {
        // If the shell fetch fails the precache above still stands; the
        // runtime cache below picks up whatever loads online.
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // never touch other origins
  // Match by URL string, not by the Request object: Chromium's Cache API
  // fails to match the fetch event's Request for module-script requests
  // (crossorigin + destination "script") even when the entry is cached.
  event.respondWith(
    caches
      .match(req.url, { ignoreSearch: true })
      .then((hit) => {
        if (hit) return hit;
        return fetch(req).then((res) => {
          if (res.ok && res.type === 'basic') {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return res;
        });
      })
      .catch(() =>
        // Offline and not cached: only a page reload can fall back to the
        // cached app shell. Anything else (a script, an image) must fail
        // loudly instead of being handed HTML it cannot parse.
        req.mode === 'navigate'
          ? caches.match('/index.html').then((hit) => hit || Response.error())
          : Response.error(),
      ),
  );
});