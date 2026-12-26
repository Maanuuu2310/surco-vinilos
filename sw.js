// Permite abrir la colección sin internet. Primero la red; si falla, lo guardado.
const CACHE = 'surco-2', FOTOS = 'surco-fotos';
const BASE = ['./', 'index.html', 'styles.css', 'app.js', 'discogs.js', 'disco.js', 'etiqueta.js', 'escaner.js', 'lib/zxing-reader.js', 'lib/zxing_reader.wasm', 'manifest.webmanifest', 'iconos/180.png'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(BASE)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((ks) => Promise.all(ks.filter((k) => k.startsWith('surco-') && k !== CACHE && k !== FOTOS).map((k) => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.hostname === 'api.discogs.com') return;
  const foto = url.hostname === 'i.discogs.com' || url.hostname === 'coverartarchive.org';
  // Las fotos que se analizan (cors) no pueden salir de una copia guardada sin permiso de lectura.
  if (foto && e.request.mode === 'cors') return;
  const fija = foto || url.hostname.startsWith('fonts.');
  if (!fija && url.origin !== location.origin) return;
  const guardar = async (r) => {
    if (r.ok || r.type === 'opaque') await (await caches.open(fija ? FOTOS : CACHE)).put(e.request, r.clone()).catch(() => {});
    return r;
  };
  e.respondWith(fija
    ? caches.match(e.request).then((r) => r || fetch(e.request).then(guardar))
    : fetch(e.request).then(guardar).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
