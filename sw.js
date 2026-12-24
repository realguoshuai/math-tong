const CACHE_PREFIX = 'math-tong-';
const CACHE_NAME = 'math-tong-v1.14.0';

/* 仅预缓存极简首屏壳（~10 文件），避免首次访问 55 并发安装风暴抢占首屏带宽；其余模块与题库访问时自动按需离线缓存 */
const CORE_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest?v=1.8.2',
  './css/app.css',
  './js/app.js',
  './js/store.js',
  './js/data-loader.js',
  './js/math-render.js',
  './js/views/today.js',
  './data/catalog.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        CORE_SHELL.map((url) =>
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

  // 1) 静态字体/图标/KaTeX：缓存优先（秒出）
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

  // 2) HTML 导航：网络优先保证发版及时，离线兜底缓存
  const isNav = event.request.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  if (isNav) {
    event.respondWith(
      fetch(new Request(event.request.url, { cache: 'no-cache' }))
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return res;
        })
        .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  // 3) JS / CSS / JSON：Stale-While-Revalidate（有缓存毫秒级秒开 + 后台静默更新）
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(event.request).then((cached) => {
        const netPromise = fetch(event.request)
          .then((res) => {
            if (res.ok) cache.put(event.request, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || netPromise;
      })
    )
  );
});
