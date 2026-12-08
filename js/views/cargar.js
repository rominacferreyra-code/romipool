// Enlace personal de carga: suma productos, stock y equipos a este dispositivo sin borrar nada.
// Los datos viajan en el propio enlace (después de #), no pasan por ningún servidor ni quedan en el repositorio.
import { S, save, saveSettings } from '../state.js';
import { icon } from '../icons.js';
import { esc, fmtNum, uid, todayKey, isValidKey } from '../util.js';
import { UNITS } from '../calc.js';
import { PRODUCT_TYPES } from '../seed.js';
import { toast } from '../ui.js';

export function decodePayload(str) {
  try {
    const b64 = str.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '==='.slice((b64.length + 3) % 4));
    const json = new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
    const o = JSON.parse(json);
    if (!o || o.v !== 1) return null;
    return o;
  } catch { return null; }
}
export function encodePayload(o) {
  const bytes = new TextEncoder().encode(JSON.stringify(o));
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

const QUICK_KEYS = ['chlorine', 'phMinus', 'phPlus', 'algaecide', 'gel'];

export async function render(el, params) {
  const o = decodePayload(params.join('/'));
  if (!o) {
    el.innerHTML = `<header class="page-head"><h1>Enlace no válido</h1></header><section class="card"><p>El enlace de carga está incompleto o dañado. No se modificó nada.</p><a class="btn primary block" href="#/hoy">Ir a Hoy</a></section>`;
    return;
  }
  const products = Array.isArray(o.products) ? o.products.filter(p => p && typeof p.name === 'string' && typeof p.qty === 'number' && UNITS[p.unit]) : [];
  const equipment = Array.isArray(o.equipment) ? o.equipment.filter(e => e && typeof e.name === 'string') : [];
  const quick = o.quick && typeof o.quick === 'object' ? Object.fromEntries(Object.entries(o.quick).filter(([k, v]) => QUICK_KEYS.includes(k) && v && typeof v === 'object')) : {};
  el.innerHTML = `<header class="page-head"><h1>Cargar mis datos</h1><p class="sub">Este enlace suma datos a RomiPool en este dispositivo. No borra nada de lo que ya tenés.</p></header>
  <section class="card"><h2>Se va a cargar</h2><ul class="simple">
    ${typeof o.capacityL === 'number' ? `<li><span>Capacidad de la pileta</span><strong>${fmtNum(o.capacityL)} L</strong></li>` : ''}
    ${Object.entries(quick).map(([k, v]) => `<li><span>Mis productos: ${esc({ chlorine: 'cloro', phMinus: 'reductor de pH', phPlus: 'elevador de pH', algaecide: 'alguicida', gel: 'gel clarificador' }[k])}</span><strong>${esc(v.name || '')}</strong></li>`).join('')}
    ${products.map(p => `<li><span>Stock: ${esc(p.name)}</span><strong>${fmtNum(p.qty)} ${esc(UNITS[p.unit].label)}</strong></li>`).join('')}
    ${equipment.map(e => `<li><span>Equipo: ${esc(e.name)}</span></li>`).join('')}
  </ul>
  <p class="small muted">Si un producto con el mismo nombre ya está en el inventario, se actualiza su cantidad.</p>
  <button type="button" class="btn primary block" data-ok>${icon('check')}<span>Cargar en este dispositivo</span></button>
  <a class="btn ghost block" href="#/hoy">Cancelar</a></section>`;
  el.querySelector('[data-ok]').onclick = async () => {
    if (typeof o.capacityL === 'number' && o.capacityL > 0) S.settings.pool.capacityL = o.capacityL;
    for (const [k, v] of Object.entries(quick)) {
      S.settings.quick[k] = { ...S.settings.quick[k], ...v };
      if (k === 'gel' && v.placed && !isValidKey(v.placed)) S.settings.quick.gel.placed = '';
    }
    await saveSettings();
    const now = new Date().toISOString();
    for (const p of products) {
      const ex = S.products.find(x => !x.archived && x.name === p.name);
      const rec = { ...(ex || { id: uid('pr'), autoShopping: true }), ...p, typeLabel: PRODUCT_TYPES[p.type] || 'Otro', type: PRODUCT_TYPES[p.type] ? p.type : 'otro' };
      await save('products', rec);
      await save('stockMoves', { id: uid('mv'), productId: rec.id, ts: now, qty: ex ? p.qty - (ex.qty || 0) : p.qty, unit: p.unit, reason: 'Carga por enlace personal' });
    }
    for (const e of equipment) {
      if (S.equipment.some(x => x.name === e.name)) continue;
      await save('equipment', { id: uid('eq'), type: 'otro', status: 'instalado', brand: '', model: '', serial: '', buyDate: '', installDate: '', price: null, warranty: '', warrantyEnd: '', manual: '', links: '', notes: '', nextMaintenance: '', photoIds: [], ...e });
    }
    toast('Datos cargados.');
    history.replaceState(null, '', '#/hoy');
    location.hash = '#/hoy';
    window.dispatchEvent(new Event('romipool:refresh'));
  };
}
