/* Hält nur die App selbst vor (startet ohne Netz). Daten von GitHub werden nie zwischengespeichert. */
const STAND = '3dmoll-app-11';
const DATEIEN = ['./', 'index.html', 'app.css', 'logik.js', 'zeichen.js', 'app.js', 'manifest.webmanifest', 'logo.png', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-randlos-192.png', 'icon-randlos-512.png',
  'schrift/chakra-petch-400.woff2', 'schrift/chakra-petch-500.woff2', 'schrift/chakra-petch-600.woff2', 'schrift/chakra-petch-700.woff2'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(STAND).then((c) => c.addAll(DATEIEN))); self.skipWaiting(); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n !== STAND).map((n) => caches.delete(n)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin || e.request.method !== 'GET') return;
  // Netz zuerst und am Browser-Zwischenspeicher vorbei: GitHub Pages erlaubt 10 Minuten Zwischenspeichern,
  // so lange lief nach einer neuen Fassung noch die alte (2026-11-08, Rückgängig fehlte). Ohne Netz die gespeicherte.
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => {
    const kopie = r.clone(); caches.open(STAND).then((c) => c.put(e.request, kopie)); return r;
  }).catch(() => caches.match(e.request)));
});
