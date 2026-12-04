import { S } from '../state.js';
import { icon } from '../icons.js';
import { esc, fmtDate, fmtNum, fmtMoney, keyOfISO, hmOfISO, todayKey, addDays, fmtDateLong } from '../util.js';
import { PARAMS } from '../water.js';
import { emptyState } from '../ui.js';
import { renderPhotoStrip } from '../actions.js';

const TYPES = [['todo', 'Todo'], ['tareas', 'Tareas'], ['mediciones', 'Mediciones'], ['productos', 'Productos'], ['agua', 'Agua y equipos'], ['compras', 'Compras y gastos'], ['incidentes', 'Incidentes']];
let filter = 'todo';
let days = 30;

function items() {
  const out = [];
  const ST = { realizada: 'Realizada', no_necesaria: 'No necesaria', pospuesta: 'Pospuesta', pendiente: 'Pendiente' };
  for (const l of S.logs.values()) {
    if (l.kind === 'filtro') { out.push({ t: 'agua', date: l.date, time: l.time, icon: 'wave', text: 'Filtrado confirmado manualmente' }); continue; }
    out.push({ t: 'tareas', date: l.date, time: l.time, icon: { realizada: 'check', no_necesaria: 'minus', pospuesta: 'clock' }[l.status] || 'circle', text: `${l.title}: ${ST[l.status]}${l.reason ? ' (' + l.reason + ')' : ''}` });
  }
  for (const m of S.measurements) {
    const v = PARAMS.filter(p => m[p.key] !== undefined && m[p.key] !== null && m[p.key] !== '').map(p => `${p.short} ${typeof m[p.key] === 'number' ? fmtNum(m[p.key], p.dec) : m[p.key]}`).join(', ');
    out.push({ t: 'mediciones', date: keyOfISO(m.ts), time: hmOfISO(m.ts), icon: 'agua', text: `Medición: ${v || 'observaciones'}${m.notes ? ' · ' + m.notes : ''}`, photos: m.photoIds });
  }
  for (const a of S.applications) out.push({ t: 'productos', date: keyOfISO(a.ts), time: hmOfISO(a.ts), icon: 'productos', text: `Aplicado: ${a.productName}, ${fmtNum(a.qty)} ${a.unit}${a.reason ? ' · ' + a.reason : ''}` });
  for (const w of S.waterEvents) out.push({ t: 'agua', date: w.date, icon: 'leaf', text: `${w.typeLabel || w.type}${typeof w.liters === 'number' ? ' · ' + fmtNum(w.liters) + ' L' : ''}${w.reason ? ' · ' + w.reason : ''}` });
  const eq = Object.fromEntries(S.equipment.map(e => [e.id, e.name]));
  for (const m of S.maintenance) out.push({ t: 'agua', date: m.date, icon: 'wrench', text: `Mantenimiento de ${eq[m.equipmentId] || 'equipo'}: ${m.title}` });
  for (const e of S.expenses) out.push({ t: 'compras', date: e.date, icon: 'cart', text: `Gasto: ${e.concept} · ${fmtMoney(e.amount)}` });
  for (const i of S.incidents) out.push({ t: 'incidentes', date: i.date, icon: 'alert', text: `${i.type}: ${i.title}${i.treatment ? ' · Tratamiento: ' + i.treatment : ''}${i.notes ? ' · ' + i.notes : ''}` });
  return out;
}

export async function render(el) {
  const from = addDays(todayKey(), -days);
  const list = items().filter(i => (filter === 'todo' || i.t === filter) && i.date >= from).sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')));
  const byDate = new Map();
  for (const i of list) { if (!byDate.has(i.date)) byDate.set(i.date, []); byDate.get(i.date).push(i); }
  el.innerHTML = `<header class="page-head"><h1>Historial</h1><p class="sub">Todo lo registrado, del más reciente al más antiguo.</p></header>
    <div class="seg scroll">${TYPES.map(([k, l]) => `<button type="button" aria-selected="${k === filter}" data-f="${k}">${l}</button>`).join('')}</div>
    ${list.length ? [...byDate.entries()].map(([d, arr]) => `<section class="card"><h2 class="h-date">${fmtDateLong(d).replace(/^./, s => s.toUpperCase())}</h2>
      <ul class="timeline">${arr.map((i, n) => `<li>${icon(i.icon)}<span>${i.time ? `<strong>${i.time}</strong> · ` : ''}${esc(i.text)}${i.photos?.length ? `<span class="photos" data-ph="${esc(i.photos.join(','))}"></span>` : ''}</span></li>`).join('')}</ul></section>`).join('') : emptyState('No hay registros en este período.')}
    <p class="small muted center">Mostrando los últimos ${days} días.</p>
    <button type="button" class="btn ghost block" data-more>${icon('history')}<span>Ver ${days < 365 ? 'más días' : 'todo'}</span></button>`;
  el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { filter = b.dataset.f; render(el); });
  el.querySelector('[data-more]').onclick = () => { days = days < 90 ? 90 : days < 365 ? 365 : 36500; render(el); };
  el.querySelectorAll('[data-ph]').forEach(p => renderPhotoStrip(p, p.dataset.ph.split(',')));
}
