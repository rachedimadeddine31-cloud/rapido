// Service worker : permet d'ouvrir l'application sans internet.
// IMPORTANT : à chaque mise à jour de l'application, augmenter VERSION
// pour que les téléphones téléchargent la nouvelle version.
const VERSION = 'rapido-v1.5.0';
const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './js/app.js',
  './js/i18n.js',
  './js/utils.js',
  './js/ui.js',
  './js/storage.js',
  './js/storage-local.js',
  './js/storage-cloud.js',
  './js/firebase.js',
  './js/firebase-config.js',
  './js/views/login.js',
  './js/store.js',
  './js/tour.js',
  './js/ocr.js',
  './js/bordereau.js',
  './js/batch-scan.js',
  './js/seed.js',
  './js/install.js',
  './js/expenses.js',
  './js/parcel-actions.js',
  './js/views/today.js',
  './js/views/companies.js',
  './js/views/report.js',
  './js/views/history.js',
  './js/views/settings.js',
  './js/views/mockups.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// La copie gardée s'affiche tout de suite (rapide même avec un mauvais réseau),
// et une copie fraîche est téléchargée en arrière-plan pour la prochaine fois.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Fichiers de l'application + fichiers de Firebase (pour marcher hors ligne)
  const firebaseLib = url.origin === 'https://www.gstatic.com' && url.pathname.startsWith('/firebasejs/');
  if (req.method !== 'GET' || (url.origin !== location.origin && !firebaseLib)) return;
  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      const fresh = (cached && url.pathname.includes('/vendor/')) ? null : fetch(req)
        .then((res) => { if (res && res.ok) cache.put(req, res.clone()); return res; })
        .catch(() => null);
      // gros fichiers du lecteur de photo : jamais retéléchargés une fois gardés
      if (cached && url.pathname.includes('/vendor/')) return cached;
      if (cached) { e.waitUntil(fresh); return cached; }
      const res = await fresh;
      return res || (await cache.match('./index.html')) || Response.error();
    })
  );
});
