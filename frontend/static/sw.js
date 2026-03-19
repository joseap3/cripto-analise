/* ═══════════════════════════════════════════════════════════════
   CRYPTO ANALYZER PRO — Service Worker
   PWA offline support, caching and background sync
═══════════════════════════════════════════════════════════════ */

const CACHE_NAME = 'crypto-analyzer-v1.2';
const STATIC_CACHE = 'crypto-static-v1.2';
const DATA_CACHE = 'crypto-data-v1.2';

// Assets to cache immediately on install
const STATIC_ASSETS = [
  '/',
  '/static/css/style.css',
  '/static/js/app.js',
  '/static/js/charts.js',
  '/static/manifest.json',
  '/static/icons/icon-192x192.png',
  '/static/icons/icon-512x512.png',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js',
  'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@300;400;500;600;700&family=Syne:wght@400;500;600;700;800&display=swap',
];

// API routes that should use network-first with cache fallback
const API_ROUTES = [
  '/api/analyze',
  '/api/ticker',
  '/api/klines',
  '/api/prices',
  '/api/deep-analyze',
];

// ── Install ──────────────────────────────────────────────────────
self.addEventListener('install', (event) => {
  console.log('[SW] Installing...');
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => {
      // Cache static assets, ignore failures for external resources
      return Promise.allSettled(
        STATIC_ASSETS.map(url =>
          cache.add(url).catch(err => console.warn('[SW] Failed to cache:', url, err))
        )
      );
    }).then(() => {
      console.log('[SW] Installed and static assets cached');
      return self.skipWaiting();
    })
  );
});

// ── Activate ─────────────────────────────────────────────────────
self.addEventListener('activate', (event) => {
  console.log('[SW] Activating...');
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames
          .filter(name => name !== STATIC_CACHE && name !== DATA_CACHE)
          .map(name => {
            console.log('[SW] Deleting old cache:', name);
            return caches.delete(name);
          })
      );
    }).then(() => {
      console.log('[SW] Activated');
      return self.clients.claim();
    })
  );
});

// ── Fetch ─────────────────────────────────────────────────────────
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Skip non-GET requests
  if (request.method !== 'GET') return;

  // Skip chrome-extension and other non-http
  if (!url.protocol.startsWith('http')) return;

  // ── API routes: Network-first, cache as fallback ──────────────
  const isApiRoute = API_ROUTES.some(route => url.pathname.startsWith(route));
  if (isApiRoute) {
    event.respondWith(networkFirstWithCache(request, DATA_CACHE, 30)); // 30s TTL
    return;
  }

  // ── /api/health, /api/settings, /api/favorites ── Always network
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request).catch(() => {
        return new Response(
          JSON.stringify({ error: 'Offline — sem conexão com o servidor' }),
          { headers: { 'Content-Type': 'application/json' } }
        );
      })
    );
    return;
  }

  // ── HTML page ── Network-first (so updates are picked up)
  if (request.destination === 'document') {
    event.respondWith(
      fetch(request)
        .then(response => {
          const clone = response.clone();
          caches.open(STATIC_CACHE).then(cache => cache.put(request, clone));
          return response;
        })
        .catch(() => caches.match('/') || caches.match(request))
    );
    return;
  }

  // ── Static assets (CSS, JS, images): Cache-first ─────────────
  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;
      return fetch(request).then(response => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(STATIC_CACHE).then(cache => cache.put(request, clone));
        }
        return response;
      }).catch(() => {
        // Return placeholder for images
        if (request.destination === 'image') {
          return new Response('', { status: 200 });
        }
        return new Response('Offline', { status: 503 });
      });
    })
  );
});

// ── Network-first helper with TTL ────────────────────────────────
async function networkFirstWithCache(request, cacheName, ttlSeconds) {
  const cache = await caches.open(cacheName);

  try {
    const networkResponse = await fetch(request, { signal: AbortSignal.timeout(8000) });
    if (networkResponse.ok) {
      // Store with timestamp header
      const clone = networkResponse.clone();
      const headers = new Headers(clone.headers);
      headers.set('sw-cached-at', Date.now().toString());
      const body = await clone.arrayBuffer();
      const cachedResponse = new Response(body, {
        status: clone.status,
        statusText: clone.statusText,
        headers,
      });
      await cache.put(request, cachedResponse);
    }
    return networkResponse;
  } catch (err) {
    // Network failed — try cache
    const cached = await cache.match(request);
    if (cached) {
      const cachedAt = parseInt(cached.headers.get('sw-cached-at') || '0');
      const age = (Date.now() - cachedAt) / 1000;
      console.log(`[SW] Serving cached API response (age: ${age.toFixed(0)}s):`, request.url);
      return cached;
    }
    // No cache — return offline error
    return new Response(
      JSON.stringify({
        error: 'Offline — dados em cache não disponíveis',
        offline: true,
        timestamp: new Date().toISOString()
      }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }
}

// ── Background sync for alerts ────────────────────────────────────
self.addEventListener('sync', (event) => {
  if (event.tag === 'check-alerts') {
    event.waitUntil(checkAlertsInBackground());
  }
});

async function checkAlertsInBackground() {
  try {
    const response = await fetch('/api/health');
    if (response.ok) {
      console.log('[SW] Background sync: server reachable');
      // Notify all clients that we're back online
      const clients = await self.clients.matchAll();
      clients.forEach(client => client.postMessage({ type: 'ONLINE' }));
    }
  } catch (e) {
    console.log('[SW] Background sync: still offline');
  }
}

// ── Push notifications ────────────────────────────────────────────
self.addEventListener('push', (event) => {
  if (!event.data) return;
  const data = event.data.json();
  event.waitUntil(
    self.registration.showNotification(data.title || 'Crypto Analyzer', {
      body: data.body || '',
      icon: '/static/icons/icon-192x192.png',
      badge: '/static/icons/icon-72x72.png',
      vibrate: [200, 100, 200],
      data: { url: data.url || '/' },
      actions: [
        { action: 'view', title: 'Ver Análise' },
        { action: 'close', title: 'Fechar' }
      ]
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'view') {
    event.waitUntil(
      self.clients.openWindow(event.notification.data.url || '/')
    );
  }
});

// ── Message handler (from main thread) ───────────────────────────
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (event.data === 'CLEAR_CACHE') {
    caches.delete(DATA_CACHE).then(() => {
      event.source?.postMessage({ type: 'CACHE_CLEARED' });
    });
  }
});
