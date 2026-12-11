// FinFam — service worker (PWA)
// Cache-first para os arquivos locais; a biblioteca externa do PDF
// (cdnjs pdf.js) é guardada depois do primeiro carregamento, para a
// importação de PDF também funcionar offline. Dados continuam no
// localStorage de cada aparelho — o service worker não muda isso.
const CACHE = 'finfam-v1';
const LOCAL_ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './style.css',
  './js/utils.js',
  './js/state.js',
  './js/schema.js',
  './js/modal.js',
  './js/nav.js',
  './js/dashboard.js',
  './js/routines.js',
  './js/actions.js',
  './js/agenda.js',
  './js/crud.js',
  './js/auto.js',
  './js/pdf.js',
  './js/app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];
const PDF_CDN = [
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(LOCAL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isPdfCdn = PDF_CDN.includes(req.url);
  const isLocal = url.origin === self.location.origin;

  if (!isLocal && !isPdfCdn) return; // não intercepta outros domínios

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => {
      const network = fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      // Local: usa o cache primeiro (abre offline); CDN do PDF: tenta a rede e cai para o cache.
      return isLocal ? (cached || network) : network.then((res) => res || cached).catch(() => cached);
    })
  );
});
