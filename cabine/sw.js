/* Cabine — service worker: guarda só a "casca" da app (mesmo domínio) para abrir sem rede.
   Rede primeiro; nunca interceta pedidos a outros domínios (rádios, podcasts, TV, APIs). */
const CACHE = 'cabine-v2-1';
const SHELL = ['./', 'index.html', 'css/app.css', 'icon.svg', 'manifest.webmanifest',
  'js/core.js', 'js/logic.js', 'js/data.js', 'js/data2.js', 'js/ui.js', 'js/radio.js', 'js/podcasts.js', 'js/video.js',
  'js/weather.js', 'js/wiki.js', 'js/games.js', 'js/games2.js', 'js/tools.js', 'js/settings.js', 'js/app.js', 'vendor/hls.min.js'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.indexOf('cabine') === 0 && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;           // streams e APIs: sem intervenção
  if (req.headers.has('range')) return;                      // pedidos parciais (áudio/vídeo): direto à rede
  if (!url.pathname.startsWith(new URL('./', self.location).pathname)) return;
  e.respondWith(fetch(req).then(res => {
    if (res && res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
