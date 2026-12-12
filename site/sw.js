// Network first, so the list is always fresh. The cache is only a fallback when offline.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin || req.url.endsWith('/cache.json')) return;
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open('sl-v1').then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req).then(hit => hit ?? Response.error())));
});
