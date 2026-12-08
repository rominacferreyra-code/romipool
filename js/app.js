// Punto de entrada: arranque, navegación por pestañas y registro del service worker.
import { init, S } from './state.js';
import { icon } from './icons.js';
import { esc } from './util.js';

const TABS = [
  { id: 'hoy', label: 'Hoy', icon: 'hoy' },
  { id: 'agua', label: 'Agua', icon: 'agua' },
  { id: 'calendario', label: 'Calendario', icon: 'calendario' },
  { id: 'productos', label: 'Productos', icon: 'productos' },
  { id: 'mas', label: 'Más', icon: 'mas' }
];

const loaders = {
  hoy: () => import('./views/hoy.js'),
  agua: () => import('./views/agua.js'),
  calendario: () => import('./views/calendario.js'),
  productos: () => import('./views/productos.js'),
  mas: () => import('./views/mas.js'),
  control: () => import('./views/control.js'),
  cargar: () => import('./views/cargar.js')
};

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [tab, ...rest] = h.split('/').filter(Boolean);
  return { tab: loaders[tab] ? tab : 'hoy', params: rest.map(decodeURIComponent) };
}

let renderSeq = 0;
async function route() {
  const seq = ++renderSeq;
  const { tab, params } = parseHash();
  const activeTab = (tab === 'control' || tab === 'cargar') ? 'hoy' : tab;
  document.querySelectorAll('.tabbar a').forEach(a => {
    const on = a.dataset.tab === activeTab;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const main = document.getElementById('main');
  try {
    const mod = await loaders[tab]();
    if (seq !== renderSeq) return;
    const scrollKey = location.hash;
    const prevY = route.lastKey === scrollKey ? window.scrollY : 0;
    await mod.render(main, params);
    if (seq !== renderSeq) return;
    window.scrollTo(0, prevY);
    route.lastKey = scrollKey;
    const h1 = main.querySelector('h1');
    document.title = h1 ? `${h1.textContent} · RomiPool` : 'RomiPool';
  } catch (err) {
    console.error(err);
    main.innerHTML = `<section class="card"><h1>Ocurrió un error</h1><p>${esc(err.message || String(err))}</p><p class="muted small">Tus datos no se borraron. Probá recargar la aplicación.</p><button class="btn primary" onclick="location.reload()">Recargar</button></section>`;
  }
}

function applyTheme() {
  const t = S.settings?.theme || 'auto';
  document.documentElement.dataset.theme = t;
  const dark = t === 'oscuro' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name="theme-color"]').setAttribute('content', dark ? '#0b1f2e' : '#f6f2ea');
}

async function start() {
  const nav = document.querySelector('.tabbar');
  nav.innerHTML = TABS.map(t => `<a href="#/${t.id}" data-tab="${t.id}">${icon(t.icon)}<span>${t.label}</span></a>`).join('');
  try {
    await init();
  } catch (err) {
    document.getElementById('main').innerHTML = `<section class="card"><h1>No se pudo abrir RomiPool</h1><p>${esc(err.message)}</p><p class="muted small">Si estás en modo de navegación privada, abrí la aplicación en una ventana normal.</p></section>`;
    return;
  }
  applyTheme();
  const { getMeta } = await import('./db.js');
  if (!(await getMeta('onboarded', false))) {
    document.body.classList.add('onboarding', 'ready');
    const mod = await import('./views/bienvenida.js');
    await new Promise(res => mod.render(document.getElementById('main'), res));
    document.body.classList.remove('onboarding');
    window.scrollTo(0, 0);
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
  window.addEventListener('romipool:theme', applyTheme);
  window.addEventListener('hashchange', route);
  window.addEventListener('romipool:refresh', () => { route(); });
  // Al volver a la app (por ejemplo al día siguiente), se recalculan las tareas.
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') route(); });
  if (!location.hash) history.replaceState(null, '', '#/hoy');
  await route();
  document.body.classList.add('ready');
  registerSW();
}

function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  const offer = (w) => {
    const el = document.getElementById('update');
    el.hidden = false;
    el.querySelector('button').onclick = () => { w.postMessage('skipWaiting'); };
  };
  navigator.serviceWorker.register('./sw.js').then(reg => {
    // Si ya hay una versión nueva esperando (se descargó antes de esta apertura), se ofrece directamente.
    if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
      });
    });
  }).catch(err => console.warn('Service worker no registrado:', err));
  // Solo se recarga cuando una versión nueva reemplaza a otra (no en la primera instalación).
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadController || reloaded) return; reloaded = true; location.reload(); });
}

start();
