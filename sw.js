const CACHE_PREFIX = 'math-tong-';
const CACHE_NAME = 'math-tong-v1.10.0';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest?v=1.8.2',
  './css/app.css',
  './assets/icons/icon.svg?v=1.8.2',
  './assets/icons/icon-180.png?v=1.8.2',
  './assets/icons/icon-192.png?v=1.8.2',
  './assets/icons/icon-512.png?v=1.8.2',
  './assets/vendor/katex/katex.min.css',
  './assets/vendor/katex/katex.min.js',
  './js/app.js',
  './js/store.js',
  './js/data-loader.js',
  './js/math-render.js',
  './js/ai-coach.js',
  './js/components/icons.js',
  './js/components/sfx.js',
  './js/components/junior-drawer.js',
  './js/components/junior-labs.js',
  './js/components/highschool-labs.js',
  './js/components/g2-labs.js',
  './js/components/g3-labs.js',
  './js/components/micro-lesson-modal.js',
  './js/components/pwa-guide.js',
  './js/components/plots.js',
  './js/components/challenge-modal.js',
  './js/components/scratchpad.js',
  './js/components/variant-gen.js',
  './js/components/diagnostic-modal.js',
  './js/components/sprint-modal.js',
  './js/components/skill-tree.js',
  './js/views/today.js',
  './js/views/formulas.js',
  './js/views/problems.js',
  './js/views/profile.js',
  './data/catalog.json',
  './data/junior-bridge.json',
  './data/junior-lessons.json',
  './data/highschool-lessons.json',
  './data/gaokao-real.json',
  './data/learn-guide.json',
  './data/traps.json',
  './data/formulas/g1-b1.json',
  './data/formulas/g1-b2.json',
  './data/formulas/g2-core.json',
  './data/formulas/g3-core.json',
  './data/problems/g1-b1.json',
  './data/problems/g1-b2.json',
  './data/problems/g2-core.json',
  './data/problems/g3-core.json',
  './data/topics/g1-b1.json',
  './data/topics/g1-b2.json',
  './data/topics/g2-sb1.json',
  './data/topics/g2-sb2.json',
  './data/topics/g2-sb3.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        CORE_ASSETS.map((url) =>
          fetch(new Request(url, { cache: 'no-cache' }))
            .then((res) => (res.ok ? cache.put(url, res) : null))
            .catch(() => null)
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.includes('/assets/')) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  const netReq = new Request(event.request.url, { cache: 'no-cache' });
  event.respondWith(
    fetch(netReq)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
  );
});
