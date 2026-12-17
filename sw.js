/* Ritmo — service worker
 * Só guarda em cache os arquivos do aplicativo (HTML, manifest e ícones).
 * Não lê, não grava e não apaga os dados do usuário: eles continuam no
 * localStorage do navegador, que um service worker não acessa.
 */
const CACHE = 'ritmo-app-v1';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  // Remove apenas versões antigas do cache do próprio Ritmo.
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('ritmo-app-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    // Página: tenta a rede primeiro (para receber atualizações). Se a conexão falhar
    // ou demorar mais de 3 s e já houver cópia em cache, abre a cópia em cache.
    const fromCache = () => caches.match(req).then(r => r || caches.match('./index.html'));
    const network = fetch(req).then(res => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then(cache => cache.put('./index.html', copy));
      }
      return res;
    });
    event.respondWith(new Promise(resolve => {
      let done = false;
      const finish = r => { if (!done && r) { done = true; resolve(r); } };
      const timer = setTimeout(() => fromCache().then(finish), 3000);
      network
        .then(res => { clearTimeout(timer); finish(res); })
        .catch(() => { clearTimeout(timer); fromCache().then(r => r ? finish(r) : network.catch(e => resolve(Response.error()))); });
    }));
    event.waitUntil(network.catch(() => {}));
    return;
  }

  // Demais arquivos (ícones, manifest): cache primeiro, atualizando em segundo plano.
  event.respondWith(
    caches.match(req).then(cached => {
      const network = fetch(req)
        .then(res => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then(cache => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
