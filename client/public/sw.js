const CACHE_NAME = 'pocketnook-cache-v63';
const STATIC_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './favicon.svg',
  './icon.svg',
  './icon-qa.svg',
  './icon-192.png',
  './icon-512.png',
  './firebase-config.js'
];

// Resiliency helper: never let a single missing asset abort SW installation
async function safeCacheAdd(cache, url) {
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (res && res.ok) {
      await cache.put(url, res);
    }
  } catch (err) {
    console.warn('[SW] Failed to precache:', url, err);
  }
}

// Discover hashed Vite JS/CSS bundles from index.html so offline works on first visit
async function precacheAppShellAndBundles(cache) {
  await Promise.allSettled(STATIC_ASSETS.map((u) => safeCacheAdd(cache, u)));
  try {
    const res = await fetch('./index.html', { cache: 'no-cache' });
    if (!res || !res.ok) return;
    const html = await res.text();
    const assetMatches = [...html.matchAll(/(?:src|href)=["'](\.?\/?assets\/[^"']+)["']/gi)];
    const bundleUrls = [...new Set(assetMatches.map((m) => {
      const raw = m[1];
      return raw.startsWith('./') ? raw : `./${raw.replace(/^\/+/, '')}`;
    }))];
    if (bundleUrls.length > 0) {
      await Promise.allSettled(bundleUrls.map((u) => safeCacheAdd(cache, u)));
    }
  } catch (err) {
    console.warn('[SW] Bundle precache skipped:', err);
  }
}

// Install: precache app shell + hashed JS/CSS bundles
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => precacheAppShellAndBundles(cache))
  );
  self.skipWaiting();
});

// Activate: clean up older cache versions
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Fetch event listener: Offline-First App Shell & Assets
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  if (event.request.method !== 'GET') return;

  // Never intercept Firebase / Google Auth endpoints
  if (
    url.origin.includes('accounts.google.com') ||
    url.origin.includes('googleapis.com') ||
    url.origin.includes('identitytoolkit') ||
    url.origin.includes('securetoken')
  ) {
    return;
  }

  // Navigation Requests: Network-first with offline App Shell fallback
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', clone));
          }
          return networkResponse;
        })
        .catch(async () => {
          const cachedShell = await caches.match('./index.html') ||
            await caches.match('./') ||
            await caches.match('index.html');
          return cachedShell || new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
        })
    );
    return;
  }

  // API Requests: Network first with cache fallback
  if (url.pathname.startsWith('/api') || url.origin.includes('script.google.com')) {
    event.respondWith(
      fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(event.request);
          return cached || new Response(JSON.stringify({ offline: true }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' }
          });
        })
    );
    return;
  }

  // Static Assets (.js, .css, images, fonts): Cache-first with background refresh
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse || new Response('', { status: 503, statusText: 'Offline' }));

      return cachedResponse || fetchPromise;
    })
  );
});

// Background Sync Event Listener
self.addEventListener('sync', (event) => {
  if (event.tag === 'sync-expenses') {
    event.waitUntil(
      self.clients.matchAll().then((clients) => {
        clients.forEach((client) => {
          client.postMessage({ type: 'TRIGGER_SYNC' });
        });
      })
    );
  }
});
