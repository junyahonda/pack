const version = '__PACK_BUILD__';
const prefix = 'pack-shell:';
const cacheName = prefix + version;
const home = new URL('./', self.registration.scope);
const paths = /* __PACK_SHELL__ */ [];
const shell = new Set(paths.map(path => new URL(path, home).href));
const page = new URL('index.html', home).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    try {
      await Promise.all([...shell].map(async key => {
        const url = new URL(key);
        url.searchParams.set('pack-build', version);
        const response = await fetch(url, { cache: 'reload' });
        if (!response.ok) throw new Error('Could not cache the Pack app shell');
        await cache.put(key, response);
      }));
    } catch (error) {
      await caches.delete(cacheName);
      throw error;
    }
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await Promise.all((await caches.keys())
      .filter(key => key.startsWith(prefix) && key !== cacheName)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const isHome = request.mode === 'navigate' && url.origin === home.origin &&
    (url.pathname === home.pathname || url.pathname === new URL(page).pathname);
  const key = isHome ? page : request.url;
  if (!shell.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(key) ?? fetch(request);
  })());
});
