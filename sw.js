// Only public application assets belong in this cache. Never store uploads or API results.
const cacheName = 'sonicshrink-v10-' + BUILD_VERSION;
self.addEventListener('install', event => {
    event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(SHELL.map(url=>new Request(url,{cache:'reload'})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        const old = (await caches.keys()).filter(key => /^sonicshrink-v[0-9]+-/.test(key) && key !== cacheName);
        await Promise.all(old.map(key => caches.delete(key)));
        await self.clients.claim();
    })());
});
self.addEventListener('fetch', event => {
    const {request} = event;
    const url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('range')) return;
    if (!PUBLIC_FILES.includes(url.pathname)) return;
    event.respondWith((async () => {
        const cache = await caches.open(cacheName);
        const cached = await cache.match(url.pathname);
        if (cached) return cached;
        const response = await fetch(request);
        if (response.ok && !response.redirected) await cache.put(url.pathname,response.clone());
        return response;
    })());
});
