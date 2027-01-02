// でっさまの夜の最小 Service Worker。
// ページは network-first（新しい本文を優先し、落ちている時だけキャッシュ）、
// 静的資産は cache-first。更新時に自動リロードはしない。
// 注意: precache 対象やキャッシュ対象の内容を差し替えたら CACHE の版を上げること。
const CACHE = 'dessama-v2';
const PRECACHE = [
  '/',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/icons/apple-touch-icon.png',
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // トップだけは必須。それ以外が失敗しても SW 自体は有効化する。
    await cache.add('/');
    await Promise.allSettled(PRECACHE.slice(1).map(url => cache.add(url)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirst(request, cacheKey, fallbackToTop) {
  try {
    const response = await fetch(request);
    if (response.ok && cacheKey) {
      try {
        const cache = await caches.open(CACHE);
        await cache.put(cacheKey, response.clone());
      } catch { /* キャッシュに書けなくても応答は返す */ }
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    // トップへのフォールバックはページ遷移だけ。manifest 等に HTML を返すと壊れる。
    return fallbackToTop ? cached ?? caches.match('/') : cached;
  }
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // 音声は SW を通さない（Range 応答や容量の都合で、ブラウザの HTTP キャッシュに任せる）。
  if (url.pathname.startsWith('/sounds/')) return;

  if (request.mode === 'navigate') {
    // キャッシュに書くのはトップの応答だけ。他のページの応答で '/' を上書きしない。
    event.respondWith(networkFirst(request, url.pathname === '/' ? '/' : undefined, true));
    return;
  }
  if (url.pathname === '/manifest.webmanifest') {
    event.respondWith(networkFirst(request, request, false));
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && response.status === 200) {
      try {
        const cache = await caches.open(CACHE);
        await cache.put(request, response.clone());
      } catch { /* キャッシュに書けなくても応答は返す */ }
    }
    return response;
  })());
});
