import { S, ctx, setTaskStatus } from '../state.js';
import { tasksForDate, overdueTasks, nextTask, progress } from '../tasks.js';
import { overallStatus, PARAM, evaluate } from '../water.js';
import { todayKey, nowHM, now, fmtDateLong, fmtDate, fmtDateTime, seasonOf, SEASON_NAMES, esc, fmtNum, diffDays, hmToMin } from '../util.js';
import { icon } from '../icons.js';
import { stateBadge } from '../ui.js';
import { openMeasurementForm, openApplicationForm, toggleTask, openTaskMenu, productAlerts, startupDay, refresh } from '../actions.js';
import { CATEGORY_NAMES } from '../seed.js';

const ST_ICON = { realizada: 'check', pendiente: 'circle', pospuesta: 'clock', no_necesaria: 'minus' };
const ST_LABEL = { realizada: 'Realizada', pendiente: 'Pendiente', pospuesta: 'Pospuesta', no_necesaria: 'No necesaria' };

export function taskRow(t, { showDate = false, overdue = false } = {}) {
  const late = !overdue && t.status === 'pendiente' && t.date === todayKey() && t.time && hmToMin(t.time) < hmToMin(nowHM());
  return `<li class="task st-${t.status}${overdue ? ' overdue' : ''}" data-id="${esc(t.id)}">
    <button type="button" class="task-check" role="checkbox" aria-checked="${t.status === 'realizada'}" aria-label="Marcar «${esc(t.title)}» como realizada" data-toggle>${icon(ST_ICON[t.status])}</button>
    <button type="button" class="task-body" data-menu>
      <span class="task-title">${esc(t.title)}</span>
      <span class="task-meta">${showDate ? fmtDate(t.date) + ' · ' : ''}${t.time ? t.time : 'Sin hora'} · ${esc(CATEGORY_NAMES[t.category] || 'Tarea')}
        · <strong>${overdue ? 'Vencida' : ST_LABEL[t.status]}</strong>${late ? ' · hora pasada' : ''}${t.log?.reason ? ' · ' + esc(t.log.reason) : ''}</span>
    </button>
    <button type="button" class="icon-btn" data-menu aria-label="Cambiar estado">${icon('mas')}</button>
  </li>`;
}

export function bindTasks(root, list) {
  const byId = new Map(list.map(t => [t.id, t]));
  root.querySelectorAll('.task').forEach(li => {
    const t = byId.get(li.dataset.id);
    if (!t) return;
    li.querySelector('[data-toggle]').onclick = () => toggleTask(t);
    li.querySelectorAll('[data-menu]').forEach(b => b.onclick = () => openTaskMenu(t));
  });
}

export async function render(el) {
  const today = todayKey();
  const c = ctx();
  const tasks = tasksForDate(today, c);
  const overdue = overdueTasks(today, S.startKey, c);
  const prog = progress(tasks);
  const next = nextTask(today, nowHM(), c);
  const status = overallStatus(S.measurements, S.settings, now());
  const alerts = productAlerts();
  const season = seasonOf(today);
  const sd = startupDay(today);
  const filt = S.settings.intensive ? S.settings.filtration.intensivo : S.settings.filtration[season];
  const filtLog = S.logs.get(`filtro|${today}`);
  const backupDays = S.lastBackup ? diffDays(S.lastBackup.slice(0, 10), today) : null;
  const hasData = S.measurements.length + S.applications.length + S.logs.size > 0;
  const needBackup = hasData && (backupDays === null || backupDays >= (S.settings.backupReminderDays || 7));
  const cap = S.settings.pool;

  const unsafe = Object.entries(status.evals).filter(([k, e]) => e.state === 'noapto');
  const keyVals = ['ph', 'cl', 'clarity'].map(k => {
    const l = status.latest[k];
    const p = PARAM[k];
    if (!l) return `<div class="kv"><span class="kv-l">${p.short}</span><span class="kv-v">—</span>${stateBadge('sin', null, true)}</div>`;
    const e = status.evals[k];
    const recent = e.recent !== false;
    const val = typeof l.value === 'number' ? fmtNum(l.value, p.dec) + (p.unit ? ' ' + p.unit : '') : esc(l.value);
    return `<div class="kv"><span class="kv-l">${p.short}</span><span class="kv-v">${val}</span>${(k === 'ph' || k === 'cl') && !recent ? stateBadge('sin', 'Antigua') : stateBadge(e.state, null, true)}<span class="kv-t">${fmtDateTime(l.ts)}</span></div>`;
  }).join('');

  el.innerHTML = `
  <header class="page-head">
    <p class="eyebrow">${esc(cap.name || 'RomiPool')}</p>
    <h1>Hoy</h1>
    <p class="sub">${fmtDateLong(today).replace(/^./, s => s.toUpperCase())}</p>
    <div class="chips">
      <span class="chip">${icon('sun')}${SEASON_NAMES[season]}</span>
      ${S.settings.intensive ? `<span class="chip strong">${icon('flame')}Modo intensivo</span>` : ''}
      ${sd ? `<a class="chip strong" href="#/mas/puesta">${icon('play')}Puesta en marcha: día ${sd} de 7</a>` : ''}
      ${cap.capacityEstimated ? `<a class="chip" href="#/mas/config">${icon('info')}Capacidad estimada</a>` : ''}
    </div>
  </header>

  <section class="card status st-${status.state}" aria-labelledby="st-title">
    <div class="status-head">${icon({ ok: 'check', sin: 'question', atencion: 'alert', noapto: 'stop' }[status.state])}
      <div><h2 id="st-title">${esc(status.title)}</h2><p class="small">${esc(status.detail)}</p></div></div>
    <div class="kvs">${keyVals}</div>
    ${unsafe.length ? `<ul class="alert-list">${unsafe.map(([k, e]) => `<li>${icon('stop')}<span><strong>${PARAM[k].label}:</strong> ${esc(e.note || 'fuera del límite configurado')}</span></li>`).join('')}</ul>` : ''}
    <div class="btn-row">
      <button type="button" class="btn primary" data-act="measure">${icon('agua')}<span>Registrar medición</span></button>
      <button type="button" class="btn ghost" data-act="apply">${icon('productos')}<span>Registrar producto</span></button>
    </div>
  </section>

  ${needBackup ? `<a class="card banner warn" href="#/mas/copias">${icon('shield')}<div><strong>${backupDays === null ? 'Todavía no hiciste ninguna copia de seguridad' : `Última copia de seguridad hace ${backupDays} días`}</strong><p class="small">Guardá una copia en iCloud Drive para no perder tus registros.</p></div>${icon('chev')}</a>` : ''}

  ${alerts.length ? `<section class="card"><h2 class="h-ic">${icon('box')}Productos</h2><ul class="alert-list">${alerts.map(a => `<li>${icon(a.kind === 'vence' ? 'clock' : 'alert')}<span>${esc(a.text)}</span></li>`).join('')}</ul><a class="link" href="#/productos/inventario">Ver inventario ${icon('chev')}</a></section>` : ''}

  <section class="card">
    <div class="row-between"><h2 class="h-ic">${icon('list')}Tareas de hoy</h2><span class="count">${prog.done} de ${prog.total}</span></div>
    <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${prog.pct}" aria-label="Progreso del día"><span style="width:${prog.pct}%"></span></div>
    <p class="small muted">${prog.total ? `${prog.pct} % resuelto. Completar tareas no significa que el agua esté en condiciones: eso lo indican las mediciones.` : 'No hay tareas programadas para hoy.'}</p>
    ${next ? `<p class="next">${icon('clock')}<span>Próxima: <strong>${esc(next.title)}</strong> · ${next.date === today ? 'hoy' : fmtDate(next.date)} a las ${next.time}</span></p>` : ''}
    <ul class="tasks" id="today-tasks">${tasks.map(t => taskRow(t)).join('')}</ul>
  </section>

  ${overdue.length ? `<section class="card"><h2 class="h-ic">${icon('alert')}Tareas vencidas (${overdue.length})</h2>
    <p class="small muted">Tareas de días anteriores que quedaron pendientes. Marcalas como realizadas, no necesarias o posponelas.</p>
    <ul class="tasks" id="overdue-tasks">${overdue.slice(0, 15).map(t => taskRow(t, { showDate: true, overdue: true })).join('')}</ul>
    ${overdue.length > 15 ? `<p class="small muted">Y ${overdue.length - 15} más en el Calendario.</p>` : ''}
    <button type="button" class="btn ghost block" data-act="overdue-nn">${icon('minus')}<span>Marcar todas las vencidas como no necesarias</span></button></section>` : ''}

  <section class="card">
    <h2 class="h-ic">${icon('wave')}Filtrado</h2>
    <p><strong>Programado (orientativo):</strong> ${filt?.length ? filt.map(f => `${f.from} a ${f.to}`).join(' y ') : 'sin horario configurado'}</p>
    <p class="small">${filtLog ? `${icon('check', 'inline')} Confirmado manualmente hoy a las ${filtLog.time}.` : `${icon('question', 'inline')} Sin confirmar hoy.`}</p>
    <p class="small muted">RomiPool no está conectada a la bomba ni al filtro: muestra el horario programado y lo que confirmes a mano, no el estado real del equipo.</p>
    <button type="button" class="btn ghost" data-act="filter">${icon(filtLog ? 'close' : 'check')}<span>${filtLog ? 'Quitar confirmación' : 'Confirmar que el filtrado funcionó'}</span></button>
  </section>

  <section class="quick">
    <a class="quick-btn" href="#/mas/diagnostico">${icon('steth')}<span>Diagnóstico</span></a>
    <a class="quick-btn" href="#/productos/calculadora">${icon('calc')}<span>Calculadora</span></a>
    <a class="quick-btn" href="#/mas/extra">${icon('rain')}<span>Rutina extraordinaria</span></a>
    <button type="button" class="quick-btn" data-act="share">${icon('share')}<span>Compartir resumen del día</span></button>
  </section>`;

  bindTasks(el.querySelector('#today-tasks'), tasks);
  const od = el.querySelector('#overdue-tasks');
  if (od) bindTasks(od, overdue);
  el.querySelector('[data-act="share"]').onclick = async () => { const { dailySummary, shareText } = await import('../share.js'); shareText(dailySummary(today), 'Resumen del día'); };
  el.querySelector('[data-act="measure"]').onclick = () => openMeasurementForm();
  el.querySelector('[data-act="apply"]').onclick = () => openApplicationForm();
  el.querySelector('[data-act="overdue-nn"]')?.addEventListener('click', async () => {
    for (const t of overdue) await setTaskStatus(t, 'no_necesaria', { reason: 'Marcada en bloque como no necesaria' });
    refresh();
  });
  el.querySelector('[data-act="filter"]').onclick = async () => {
    const t = { id: `filtro|${today}`, date: today, kind: 'filtro', sourceId: 'filtro', title: 'Filtrado confirmado manualmente', time: nowHM(), category: 'filtrado' };
    if (filtLog) { const { del } = await import('../db.js'); await del('taskLog', t.id); S.logs.delete(t.id); }
    else await setTaskStatus(t, 'realizada');
    refresh();
  };
}
