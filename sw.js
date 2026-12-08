// Service worker de RomiPool: guarda la aplicación para funcionar sin conexión.
// Solo maneja archivos de la app. Los datos (IndexedDB) nunca se tocan al actualizar.
const VERSION = '1.1.1';
const CACHE = 'romipool-' + VERSION;
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
  './js/app.js',
  './js/actions.js',
  './js/backup.js',
  './js/calc.js',
  './js/chart.js',
  './js/db.js',
  './js/diagnose.js',
  './js/icons.js',
  './js/ics.js',
  './js/seed.js',
  './js/share.js',
  './js/state.js',
  './js/tasks.js',
  './js/ui.js',
  './js/util.js',
  './js/version.js',
  './js/water.js',
  './js/quick.js',
  './js/views/agua.js',
  './js/views/bienvenida.js',
  './js/views/calendario.js',
  './js/views/cargar.js',
  './js/views/config.js',
  './js/views/control.js',
  './js/views/conservacion.js',
  './js/views/copias.js',
  './js/views/diagnostico.js',
  './js/views/equipo.js',
  './js/views/estadisticas.js',
  './js/views/extra.js',
  './js/views/historial.js',
  './js/views/hoy.js',
  './js/views/info.js',
  './js/views/inicial.js',
  './js/views/mas.js',
  './js/views/misproductos.js',
  './js/views/productos.js',
  './js/views/puesta.js',
  './js/views/recordatorios.js',
  './js/views/rutinas.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(a => new Request(a, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('romipool-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // enlaces externos (fuentes, WhatsApp) van directo a la red
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('./index.html').then(r => r || fetch(req)).catch(() => caches.match('./index.html')));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(res => {
    if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  })));
});
