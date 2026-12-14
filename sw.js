// v0.76: la web abre al instante. Todo lo que usa la web (página, mapa, logos, fotos, letra) se guarda en el
// dispositivo la primera vez y después se sirve desde ahí, sin esperar a internet; por detrás se comprueba si hay
// algo nuevo y se guarda para la próxima vez. Los datos de mercado NO pasan por aquí: la página enseña los últimos
// guardados al momento y pide los nuevos al script.
// La página (index.html) es la excepción: se pide primero a internet para que una versión nueva se vea en cuanto
// se publica; si internet tarda más de 1,5 s o no hay conexión, sale la guardada.
const CACHE = 'nm-web-2'; // v0.80: mapa nuevo (mundo.js?v=80)
const BASICO = ['./', 'mundo.js?v=80', 'favicon.svg', 'logo.svg', 'rueda-carga.svg', 'manifest.webmanifest'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(BASICO.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('nm-web-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const guarda = (req, res) => {
  if (res && (res.ok || res.type === 'opaque')) { const c = res.clone(); caches.open(CACHE).then(k => k.put(req, c)).catch(() => {}); }
  return res;
};

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // datos de mercado: siempre a internet (la página ya guarda la última lectura)
  if (/script\.google(usercontent)?\.com$/.test(url.hostname)) return;
  const propio = url.origin === self.location.origin;
  const letra = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!propio && !letra) return;

  // la página: primero internet (máx. 1,5 s), si no, la guardada
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      const red = fetch(req).then(r => guarda('./', r));
      const guardada = await caches.match('./');
      if (!guardada) return red;
      const tope = new Promise(ok => setTimeout(() => ok(null), 1500));
      try { return (await Promise.race([red, tope])) || guardada; } catch (_) { return guardada; }
    })());
    return;
  }

  // el resto: lo guardado al momento y, por detrás, se actualiza para la próxima vez
  e.respondWith((async () => {
    const guardada = await caches.match(req);
    const red = fetch(req).then(r => guarda(req, r));
    if (guardada) { e.waitUntil(red.catch(() => {})); return guardada; }
    return red;
  })());
});
