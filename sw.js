// SoraScan Service Worker
const CACHE_NAME = 'sorascan-cache-v9';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './css/style.css',
  './css/tokens.css',
  './css/views.css',
  './css/modals.css',
  './js/app.js',
  './js/utils/dom.js',
  './js/ui/list-view.js',
  './js/ui/confirm-modal.js',
  './js/ui/campaigns-modal.js',
  './js/ui/scanner-view.js',
  './js/ui/batch-import-modal.js',
  './js/ui/auto-apply-modal.js',
  './js/ui/settings-guide-sim.js',
  './js/storage.js',
  './js/storage/serial-utils.js',
  './js/scanner.js',
  './js/ocr/serial-parser.js',
  './js/ocr/image-processor.js',
  './js/ocr/gemini-client.js',
  './js/bookmarklet.js',
  './js/simulator.js',
  './icons/icon.svg',
  './manifest.webmanifest'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE);
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  // Try network first, then cache
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
