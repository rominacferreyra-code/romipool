import { S, ctx, save } from '../state.js';
import { tasksForDate } from '../tasks.js';
import { todayKey, parseKey, keyFrom, daysInMonth, weekday, addDays, MESES, DIAS_CORTOS, fmtDateLong, fmtDate, esc, uid, seasonOf, SEASON_NAMES } from '../util.js';
import { icon } from '../icons.js';
import { sheet, field, readForm, toast, emptyState } from '../ui.js';
import { taskRow, bindTasks } from './hoy.js';
import { refresh } from '../actions.js';

let view = 'mes';
let selected = null;
let cursor = null; // AAAA-MM-01 del mes visible

function dayTasks(k) {
  const list = tasksForDate(k, ctx());
  if (k < S.startKey) return list.filter(t => t.log); // antes de empezar a usar la app solo hay historial
  return list;
}
function dayInfo(k) {
  const today = todayKey();
  const tasks = dayTasks(k);
  const pending = tasks.filter(t => t.status === 'pendiente').length;
  const done = tasks.filter(t => t.status !== 'pendiente').length;
  const extras = extrasFor(k);
  let sym = '', label = '';
  if (k < today) {
    if (pending) { sym = '!'; label = `${pending} vencidas`; }
    else if (tasks.length) { sym = '✓'; label = 'todo resuelto'; }
  } else if (tasks.length) { sym = String(tasks.length - done || '✓'); label = `${tasks.length - done} pendientes`; }
  return { tasks, pending, done, extras, sym, label };
}
function extrasFor(k) {
  const out = [];
  for (const p of S.products) if (p.expiry === k && !p.archived) out.push({ icon: 'clock', text: `Vence: ${p.name}` });
  for (const s of S.shopping) if (s.plannedDate === k && s.status === 'pendiente') out.push({ icon: 'cart', text: `Compra prevista: ${s.name}` });
  for (const e of S.equipment) if (e.nextMaintenance === k) out.push({ icon: 'wrench', text: `Mantenimiento: ${e.name}` });
  const gq = S.settings.quick?.gel;
  if (gq?.days > 0 && gq.placed) { const chk = gq.nextCheck && gq.nextCheck > addDays(gq.placed, gq.days) ? gq.nextCheck : addDays(gq.placed, gq.days); if (chk === k) out.push({ icon: 'clock', text: `Revisar ${gq.name || 'gel clarificador'}` }); }
  for (const e of S.equipment) if (e.warrantyEnd === k) out.push({ icon: 'shield', text: `Vence la garantía: ${e.name}` });
  return out;
}

export async function render(el, params) {
  const today = todayKey();
  if (!selected) selected = today;
  if (!cursor) cursor = today.slice(0, 8) + '01';
  const { y, m } = parseKey(cursor);

  let gridHTML = '';
  if (view === 'mes') {
    const first = keyFrom(y, m, 1);
    const lead = (weekday(first) + 6) % 7; // semana empieza el lunes
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push('<div class="cal-cell empty" aria-hidden="true"></div>');
    for (let d = 1; d <= daysInMonth(y, m); d++) {
      const k = keyFrom(y, m, d);
      cells.push(cell(k, today));
    }
    gridHTML = `<div class="cal-grid" role="grid" aria-label="${MESES[m - 1]} ${y}">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(d => `<div class="cal-dow" aria-hidden="true">${d}</div>`).join('')}${cells.join('')}</div>`;
  } else {
    const start = addDays(selected, -((weekday(selected) + 6) % 7));
    gridHTML = `<div class="cal-week">${Array.from({ length: 7 }, (_, i) => addDays(start, i)).map(k => {
      const info = dayInfo(k);
      return `<button type="button" class="week-row${k === selected ? ' sel' : ''}${k === today ? ' today' : ''}" data-day="${k}">
        <span class="wr-d"><strong>${DIAS_CORTOS[weekday(k)]}</strong> ${fmtDate(k).slice(0, 5)}</span>
        <span class="wr-i">${info.tasks.length} tareas${info.pending && k < today ? ` · <strong>${info.pending} vencidas</strong>` : info.pending ? ` · ${info.pending} pendientes` : info.tasks.length ? ' · todo resuelto' : ''}${info.extras.length ? ` · ${info.extras.length} avisos` : ''}</span>${icon('chev')}</button>`;
    }).join('')}</div>`;
  }

  const info = dayInfo(selected);
  el.innerHTML = `
  <header class="page-head"><p class="eyebrow">Mantenimiento</p><h1>Calendario</h1></header>
  <section class="card">
    <div class="seg" role="tablist" aria-label="Vista"><button type="button" role="tab" aria-selected="${view === 'mes'}" data-view="mes">Mensual</button><button type="button" role="tab" aria-selected="${view === 'semana'}" data-view="semana">Semanal</button></div>
    <div class="cal-nav">
      <button type="button" class="icon-btn" data-nav="-1" aria-label="${view === 'mes' ? 'Mes anterior' : 'Semana anterior'}">${icon('back')}</button>
      <strong>${view === 'mes' ? `${MESES[m - 1].replace(/^./, s => s.toUpperCase())} ${y}` : `Semana del ${fmtDate(addDays(selected, -((weekday(selected) + 6) % 7)))}`}</strong>
      <button type="button" class="icon-btn" data-nav="1" aria-label="${view === 'mes' ? 'Mes siguiente' : 'Semana siguiente'}">${icon('chev')}</button>
    </div>
    ${gridHTML}
    <p class="legend small muted">Número: tareas pendientes · ✓: todo resuelto · !: tareas vencidas · ◆: avisos (vencimientos, compras, equipos)</p>
    <button type="button" class="btn ghost small-btn" data-today>Ir a hoy</button>
  </section>
  <section class="card">
    <h2>${fmtDateLong(selected).replace(/^./, s => s.toUpperCase())}</h2>
    <p class="small muted">${SEASON_NAMES[seasonOf(selected)]}${selected < today ? ' · día anterior (historial)' : selected > today ? ' · día futuro' : ' · hoy'}</p>
    ${info.extras.length ? `<ul class="alert-list">${info.extras.map(x => `<li>${icon(x.icon)}<span>${esc(x.text)}</span></li>`).join('')}</ul>` : ''}
    ${info.tasks.length ? `<ul class="tasks" id="day-tasks">${info.tasks.map(t => taskRow(t, { overdue: selected < today && t.status === 'pendiente' })).join('')}</ul>` : emptyState(selected < S.startKey ? 'No hay registros de este día.' : 'No hay tareas para este día.')}
    <button type="button" class="btn ghost block" data-add>${icon('plus')}<span>Agregar recordatorio para este día</span></button>
    <a class="link" href="#/mas/rutinas">Agregar o editar tareas recurrentes ${icon('chev')}</a>
  </section>`;

  const dt = el.querySelector('#day-tasks');
  if (dt) bindTasks(dt, info.tasks);
  el.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { view = b.dataset.view; render(el); });
  el.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { selected = b.dataset.day; render(el); });
  el.querySelector('[data-today]').onclick = () => { selected = today; cursor = today.slice(0, 8) + '01'; render(el); };
  el.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => {
    const dir = +b.dataset.nav;
    if (view === 'mes') { const nm = m + dir; cursor = keyFrom(nm > 12 ? y + 1 : nm < 1 ? y - 1 : y, ((nm + 11) % 12) + 1, 1); }
    else { selected = addDays(selected, 7 * dir); cursor = selected.slice(0, 8) + '01'; }
    render(el);
  });
  el.querySelector('[data-add]').onclick = () => addReminder(selected);
}

function cell(k, today) {
  const info = dayInfo(k);
  const d = +k.slice(8);
  const cls = ['cal-cell', k === today ? 'today' : '', k === selected ? 'sel' : '', k < today ? 'past' : '', info.sym === '!' ? 'has-overdue' : ''].join(' ');
  const aria = `${d} de ${MESES[+k.slice(5, 7) - 1]}${info.label ? ', ' + info.label : ''}${info.extras.length ? `, ${info.extras.length} avisos` : ''}${k === today ? ', hoy' : ''}`;
  return `<button type="button" class="${cls}" data-day="${k}" aria-label="${aria}" ${k === selected ? 'aria-pressed="true"' : ''}>
    <span class="cd">${d}</span><span class="cs">${info.sym}${info.extras.length ? '◆' : ''}</span></button>`;
}

async function addReminder(k) {
  await sheet({
    title: 'Nuevo recordatorio',
    body: `<form id="rf" novalidate>${field({ name: 'title', label: 'Qué hay que hacer', required: true })}
      <div class="row2">${field({ name: 'date', label: 'Fecha', type: 'date', value: k, required: true })}${field({ name: 'time', label: 'Hora', type: 'time', value: '10:00' })}</div>
      ${field({ name: 'notes', label: 'Detalle', type: 'textarea' })}
      <p class="hint">Es un recordatorio de un solo día. Para que se repita, creá una tarea en Más > Rutinas.</p></form>`,
    actions: `<button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn primary" data-save>Guardar</button>`,
    onMount: (d) => d.querySelector('[data-save]').onclick = async () => {
      const { values, ok } = readForm(d.querySelector('#rf'));
      if (!ok) return;
      await save('oneoffs', { id: uid('oo'), date: values.date, time: values.time, title: values.title, notes: values.notes, category: 'otro', origin: 'manual' });
      d.finish(true); toast('Recordatorio agregado.'); refresh();
    }
  });
}
