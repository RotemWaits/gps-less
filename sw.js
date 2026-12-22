// Lets the page, the traffic lights and the map library load without internet.
// Map tiles, search and routing are not cached: they need a connection.
const CACHE = 'gpsless-v4';
const LIBS = [
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/5.6.0/maplibre-gl.css',
  'https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/5.6.0/maplibre-gl.js',
  'https://unpkg.com/@mapbox/mapbox-gl-rtl-text@0.3.0/dist/mapbox-gl-rtl-text.js'
];
const OWN = ['./', 'signals.js', 'cameras.js', 'speeds.js'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(OWN.concat(LIBS))).then(() => self.skipWaiting())));

self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));

// Our own files: the network first, so a new version always arrives; the saved copy only if the
// network fails or takes more than 5 seconds.
const ownFile = async req => {
  const cache = await caches.open(CACHE);
  // only the app's own address is kept as './'; another page (the voice test) must not replace it
  const home = req.mode === 'navigate' && /\/(index\.html)?$/.test(new URL(req.url).pathname);
  const key = home ? './' : req;
  // no-cache: always ask the server if the file changed (GitHub Pages lets browsers keep a copy for 10 minutes)
  const network = fetch(req.mode === 'navigate' ? req.url : req, { cache: 'no-cache' }).then(res => {
    if (res.ok && !res.redirected) cache.put(key, res.clone());
    return res;
  });
  const slow = new Promise((_, reject) => setTimeout(reject, 5000));
  try {
    const res = await Promise.race([network, slow]);
    if (res.status < 500) return res;
  } catch (e) { /* offline or too slow */ }
  return (await cache.match(key, { ignoreSearch: true })) || network;
};

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).pathname.includes('/api/')) return; // live answers are never cached
  if (LIBS.includes(req.url)) {
    e.respondWith(caches.match(req.url).then(hit => hit || fetch(req)));
  } else if (new URL(req.url).origin === self.location.origin) {
    e.respondWith(ownFile(req));
  }
});
