import { S, ctx, setTaskStatus } from '../state.js';
import { tasksForDate, overdueTasks, nextTask, progress } from '../tasks.js';
import { overallStatus, PARAM, evaluate } from '../water.js';
import { todayKey, nowHM, now, fmtDateLong, fmtDate, fmtDateTime, seasonOf, SEASON_NAMES, esc, fmtNum, diffDays, hmToMin } from '../util.js';
import { icon } from '../icons.js';
import { stateBadge } from '../ui.js';
import { openMeasurementForm, openApplicationForm, toggleTask, openTaskMenu, productAlerts, startupDay, refresh } from '../actions.js';
import { CATEGORY_NAMES } from '../seed.js';
import { gelStatus } from '../quick.js';
import { keyOfISO, hmOfISO } from '../util.js';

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
  const q = S.settings.quick;
  const lastControl = [...S.measurements].filter(m => keyOfISO(m.ts) === today && typeof m.ph === 'number' && typeof m.cl === 'number').sort((a, b) => b.ts.localeCompare(a.ts))[0];
  const hasPh = (x) => x.mode === 'tabla' ? (x.table || []).some(r => r.dose > 0) : x.qty > 0;
  const missingList = [!(q.chlorine.qty > 0 || q.chlorine.pct > 0) && 'cloro', !hasPh(q.phMinus) && 'reductor de pH', !hasPh(q.phPlus) && 'elevador de pH', !(q.algaecide.qty > 0) && 'alguicida'].filter(Boolean);
  const quickMissing = missingList.length > 0;
  const g = gelStatus(q.gel, today);
  const gelCard = g.configured ? `<a class="card banner${g.left <= 1 ? ' warn' : ''}" href="#/mas/misproductos">${icon('clock')}<div><strong>Gel clarificador</strong><p class="small">${g.left > 1 ? `Revisarlo el ${fmtDate(g.check)} (faltan ${g.left} días).` : g.left === 1 ? `Revisarlo mañana (${fmtDate(g.check)}).` : 'Toca revisarlo: el control de hoy te pregunta cómo está.'}</p></div>${icon('chev')}</a>` : '';
  const weeklyTodo = tasks.filter(t => t.status === 'pendiente' && t.kind === 'routine' && (S.routines.find(r => r.id === t.sourceId)?.freq.type || 'daily') !== 'daily');
  const weeklyCard = weeklyTodo.length ? `<a class="card banner" href="#/control/nuevo">${icon('list')}<div><strong>Mantenimiento semanal: ${weeklyTodo.length} ${weeklyTodo.length === 1 ? 'tarea' : 'tareas'}</strong><p class="small">Te las pregunta el control de hoy.</p></div>${icon('chev')}</a>` : '';
  // Aviso por temperatura: las algas siguen el agua, no el calendario.
  const tL = status.latest.temp;
  const tRecent = tL && (now() - new Date(tL.ts)) < 7 * 86400000 ? tL.value : null;
  const tempNote = tRecent === null ? '' : (season !== 'verano' && !S.settings.intensive && tRecent >= 21)
    ? `El agua está a ${fmtNum(tRecent, 1)} °C: con el agua tibia las algas siguen activas. Conviene seguir con controles de verano (Más > Configuración > Modo intensivo).`
    : (tRecent < 15 && season !== 'invierno') ? `El agua está a ${fmtNum(tRecent, 1)} °C: por debajo de 15 °C podés pasar a la rutina de invierno (Más > Rutinas extraordinarias > Cierre de otoño).` : '';
  const openTasks = (() => { try { return sessionStorage.getItem('romipool-tasks-open') === '1'; } catch { return false; } })();

  const keyVals = ['ph', 'cl', 'alk', 'cya'].map(k => {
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

  ${S.measurements.length === 0 ? `<a class="card banner" href="#/mas/inicial">${icon('agua')}<div><strong>Medición inicial</strong><p class="small">Registrá la primera medición y los productos que ya pusiste, con día y hora.</p></div>${icon('chev')}</a>` : ''}
  <section class="card control-card">
    ${lastControl ? `<p class="small">${icon('check', 'inline')} Control hecho hoy a las ${hmOfISO(lastControl.ts)}: pH ${fmtNum(lastControl.ph, 1)} · cloro ${fmtNum(lastControl.cl, 1)} ppm.</p>` : '<p class="lead">Medí con la cinta pH, cloro, alcalinidad y estabilizante, sacá una foto del agua y RomiPool te dice qué poner.</p>'}
    <a class="btn primary block big-btn" href="#/control/nuevo">${icon('agua')}<span>${lastControl ? 'Hacer otro control' : 'Hacer el control de hoy'}</span></a>
    ${quickMissing ? `<a class="link" href="#/mas/misproductos">${icon('info')} Falta la dosis de: ${missingList.join(', ')}. Cargala en Mis productos ${icon('chev')}</a>` : ''}
  </section>

  <section class="card status st-${status.state}" aria-labelledby="st-title">
    <div class="status-head">${icon({ ok: 'check', sin: 'question', atencion: 'alert', noapto: 'stop' }[status.state])}
      <div><h2 id="st-title">${esc(status.title)}</h2><p class="small">${esc(status.detail)}</p></div></div>
    <div class="kvs kvs4">${keyVals}</div>
    ${status.latest.clarity ? `<p class="small">${icon(status.evals.clarity.state === 'ok' ? 'check' : 'alert', 'inline')} Transparencia: ${esc(status.latest.clarity.value)} (${fmtDateTime(status.latest.clarity.ts)})</p>` : ''}
    ${status.issues.length ? `<ul class="alert-list">${status.issues.map(i => `<li>${icon(i.state === 'noapto' ? 'stop' : i.state === 'bajo' ? 'down' : i.state === 'alto' ? 'up' : 'alert')}<span><strong>${esc(i.label)}: ${typeof i.value === 'number' ? fmtNum(i.value, i.dec) + (i.unit ? ' ' + i.unit : '') : esc(i.value)}</strong> · ${{ bajo: 'bajo', alto: 'elevado', atencion: 'revisar', noapto: 'no apto' }[i.state]} · medido el ${fmtDateTime(i.ts)}${i.note ? '. ' + esc(i.note) : ''}</span></li>`).join('')}</ul>` : ''}
  </section>
  ${tempNote ? `<section class="card note info">${icon('thermo')}<p>${esc(tempNote)}</p></section>` : ''}
  ${gelCard}${weeklyCard}

  ${needBackup ? `<a class="card banner warn" href="#/mas/copias">${icon('shield')}<div><strong>${backupDays === null ? 'Todavía no hiciste ninguna copia de seguridad' : `Última copia de seguridad hace ${backupDays} días`}</strong><p class="small">Guardá una copia en iCloud Drive para no perder tus registros.</p></div>${icon('chev')}</a>` : ''}

  ${alerts.length ? `<section class="card"><h2 class="h-ic">${icon('box')}Productos</h2><ul class="alert-list">${alerts.map(a => `<li>${icon(a.kind === 'vence' ? 'clock' : 'alert')}<span>${esc(a.text)}</span></li>`).join('')}</ul><a class="link" href="#/productos/inventario">Ver inventario ${icon('chev')}</a></section>` : ''}

  <details class="card fold" ${openTasks ? 'open' : ''} id="tasks-fold">
    <summary><span class="h-ic">${icon('list')}Todas las tareas de hoy</span><span class="count">${prog.done} de ${prog.total}</span></summary>
    <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${prog.pct}" aria-label="Progreso del día"><span style="width:${prog.pct}%"></span></div>
    <p class="small muted">${prog.total ? `${prog.pct} % resuelto. Completar tareas no significa que el agua esté en condiciones: eso lo indican las mediciones.` : 'No hay tareas programadas para hoy.'}</p>
    ${next ? `<p class="next">${icon('clock')}<span>Próxima: <strong>${esc(next.title)}</strong> · ${next.date === today ? 'hoy' : fmtDate(next.date)} a las ${next.time}</span></p>` : ''}
    <ul class="tasks" id="today-tasks">${tasks.map(t => taskRow(t)).join('')}</ul>
  </details>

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
    <button type="button" class="quick-btn" data-act="measure">${icon('agua')}<span>Medición completa</span></button>
    <button type="button" class="quick-btn" data-act="apply">${icon('productos')}<span>Registrar un producto</span></button>
    <a class="quick-btn" href="#/mas/diagnostico">${icon('steth')}<span>Diagnóstico</span></a>
    <a class="quick-btn" href="#/productos/calculadora">${icon('calc')}<span>Calculadora</span></a>
    <a class="quick-btn" href="#/mas/extra">${icon('rain')}<span>Rutina extraordinaria</span></a>
    <button type="button" class="quick-btn" data-act="share">${icon('share')}<span>Compartir resumen del día</span></button>
  </section>`;

  bindTasks(el.querySelector('#today-tasks'), tasks);
  const od = el.querySelector('#overdue-tasks');
  if (od) bindTasks(od, overdue);
  el.querySelector('[data-act="share"]').onclick = async () => { const { dailySummary, shareText } = await import('../share.js'); shareText(dailySummary(today), 'Resumen del día'); };
  el.querySelector('#tasks-fold').addEventListener('toggle', (e) => { try { sessionStorage.setItem('romipool-tasks-open', e.target.open ? '1' : '0'); } catch { /* sin almacenamiento */ } });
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
