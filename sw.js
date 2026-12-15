// Service Worker: legt beim ersten Besuch alle App-Dateien in den Cache.
// Danach läuft StowMate komplett offline (Daten liegen ohnehin in IndexedDB).
//
// WICHTIG bei Änderungen an der App: VERSION neu setzen – sonst bekommen
// installierte Geräte die neuen Dateien nicht. VERSION ist Datum und Uhrzeit
// der Änderung (deutsche Zeit, JJJJ-MM-TT HH:MM) und steht so auch auf der
// Startseite. `node tools/bump-version.mjs` trägt die aktuelle Zeit ein,
// `node tools/check-sw.mjs` prüft das Format und ob alle Dateien in ASSETS stehen.

const VERSION = '2026-12-15 20:30';
const CACHE = `stowmate-${VERSION}`;

const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png',
  'js/app.js',
  'js/catalog.js',
  'js/db.js',
  'js/i18n/index.js',
  'js/i18n/de.js',
  'js/images.js',
  'js/levelactions.js',
  'js/model.js',
  'js/planview.js',
  'js/qr.js',
  'js/qrtransfer.js',
  'js/router.js',
  'js/samples.js',
  'js/search.js',
  'js/transfer.js',
  'js/ui.js',
  'js/util.js',
  'js/version.js',
  'js/views/home.js',
  'js/views/levels.js',
  'js/views/print.js',
  'js/views/shop.js',
  'js/views/spotsheet.js',
  'js/views/trip.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ASSETS.map((a) => new Request(a, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('stowmate-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Die App fragt hier nach ihrer Versionsnummer (Anzeige auf der Startseite).
// So steht VERSION nur an einer Stelle.
self.addEventListener('message', (event) => {
  if (event.data === 'version') event.ports[0]?.postMessage(VERSION);
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Seitenaufrufe: immer die App-Hülle aus dem Cache (Routen stehen im #hash)
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () =>
        (await caches.match(req, { ignoreSearch: true })) ||
        (await caches.match(new URL('index.html', self.registration.scope).href)) ||
        fetch(req))(),
    );
    return;
  }

  // Alles andere: Cache zuerst, sonst Netz
  event.respondWith((async () => (await caches.match(req, { ignoreSearch: true })) || fetch(req))());
});
