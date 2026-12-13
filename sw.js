// Releases: change the version in js/version.js only. That file is checked for changes too, so phones notice the update.
importScripts('js/version.js');
const C = 'pocket-ledger-' + self.APP_VER,
  F = 'pl-fonts';
const A = [
  './',
  'index.html',
  'privacy.html',
  'css/app.css',
  'css/studio.css',
  'js/dashboard.js',
  'js/backup.js',
  'css/bg.svg',
  'js/version.js',
  'js/boot.js',
  'js/storage.js',
  'js/app.js',
  'js/money.js',
  'js/extras.js',
  'js/ui.js',
  'js/planning.js',
  'js/safe.js',
  'manifest.json',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
];
A.push(
  ...[
    'arctic',
    'aurora',
    'ivory',
    'midnight-glass',
    'vintage',
    'breeze',
    'midnight-pro',
    'nature',
    'sunset-glow',
  ].map((theme) => 'assets/themes/' + theme + '.jpg'),
);

const assets = new Set(A.map((path) => new URL(path, self.location.href).pathname));
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(C)
      .then((cache) => cache.addAll(A.map((path) => new Request(path, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== C && (/^pocket-ledger-\d+\./.test(key) || key === F))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (event) => {
  const request = event.request,
    url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || !assets.has(url.pathname)) return;
  event.respondWith(
    caches
      .open(C)
      .then((cache) => cache.match(request, { ignoreSearch: true }))
      .then((response) => response || fetch(request)),
  );
});
