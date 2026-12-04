// Motor de tareas recurrentes. Las tareas se calculan a partir de las rutinas;
// solo se guarda en el historial (taskLog) el estado que se registra. Así nunca se pierde historial
// aunque se editen o eliminen rutinas.
import { seasonOf, weekday, parseKey, daysInMonth, addDays, diffDays, hmToMin } from './util.js';

export const STATUS = {
  pendiente: { label: 'Pendiente', icon: 'circle' },
  realizada: { label: 'Realizada', icon: 'check' },
  pospuesta: { label: 'Pospuesta', icon: 'clock' },
  no_necesaria: { label: 'No necesaria', icon: 'minus' }
};

export function freqMatches(freq, key) {
  if (!freq) return false;
  const { y, m, d } = parseKey(key);
  const wd = weekday(key);
  switch (freq.type) {
    case 'daily': return true;
    case 'weekly': return (freq.days || []).includes(wd);
    case 'monthlyNth': {
      if (wd !== freq.weekday) return false;
      if (freq.nth === -1) return d + 7 > daysInMonth(y, m);
      return Math.ceil(d / 7) === freq.nth;
    }
    case 'monthlyDay': return d === Math.min(freq.day, daysInMonth(y, m));
    case 'yearly': return m === freq.month && d === Math.min(freq.day, daysInMonth(y, m));
    case 'everyN': {
      if (!freq.from || !freq.n) return false;
      const diff = diffDays(freq.from, key);
      return diff >= 0 && diff % freq.n === 0;
    }
    default: return false;
  }
}

/** ¿La rutina corresponde a esta fecha? */
export function routineApplies(rt, key, settings) {
  if (!rt.active) return false;
  if (rt.from && key < rt.from) return false;
  if (rt.until && key > rt.until) return false;
  const scope = rt.scope || 'normal';
  if (scope === 'intensivo' && !settings.intensive) return false;
  if (scope === 'puesta') {
    const f = settings.pool?.fillDate;
    if (!f) return false;
    const dd = diffDays(f, key);
    if (dd < 0 || dd > 6) return false;
  }
  if (scope === 'normal') {
    if (settings.intensive && rt.hideInIntensive) return false;
    const seasons = rt.seasons || ['todas'];
    if (!seasons.includes('todas') && !seasons.includes(seasonOf(key))) return false;
  }
  return freqMatches(rt.freq, key);
}

/**
 * Tareas de un día.
 * @param ctx { routines, oneoffs, logs (Map id->log), settings }
 */
export function tasksForDate(key, ctx) {
  const out = [];
  for (const rt of ctx.routines) {
    if (!routineApplies(rt, key, ctx.settings)) continue;
    const id = `${rt.id}|${key}`;
    const log = ctx.logs.get(id);
    out.push({
      id, kind: 'routine', sourceId: rt.id, date: key,
      title: log?.title || rt.title, time: rt.time, category: rt.category, measure: rt.measure || '',
      notes: rt.notes || '', scope: rt.scope || 'normal',
      status: log?.status || 'pendiente', log
    });
  }
  for (const o of ctx.oneoffs) {
    if (o.date !== key) continue;
    const id = `${o.id}|${key}`;
    const log = ctx.logs.get(id);
    out.push({
      id, kind: 'oneoff', sourceId: o.id, date: key,
      title: o.title, time: o.time || '', category: o.category || 'otro', measure: o.measure || '',
      notes: o.notes || '', origin: o.origin || 'manual',
      status: log?.status || 'pendiente', log
    });
  }
  // También se muestran registros históricos de rutinas que ya no existen o cambiaron (para no perder historial).
  for (const log of ctx.logs.values()) {
    if (log.date !== key || log.kind === 'filtro') continue;
    if (out.some(t => t.id === log.id)) continue;
    out.push({ id: log.id, kind: log.kind, sourceId: log.sourceId, date: key, title: log.title, time: log.time || '', category: log.category || 'otro', measure: '', notes: '', status: log.status, log, orphan: true });
  }
  out.sort((a, b) => (a.time ? hmToMin(a.time) : 9999) - (b.time ? hmToMin(b.time) : 9999) || a.title.localeCompare(b.title, 'es'));
  return out;
}

export function isResolved(status) { return status === 'realizada' || status === 'no_necesaria' || status === 'pospuesta'; }

export function progress(tasks) {
  const total = tasks.length;
  const done = tasks.filter(t => isResolved(t.status)).length;
  return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
}

/** Tareas vencidas: días anteriores (desde startKey, como máximo `windowDays`) que quedaron pendientes. */
export function overdueTasks(todayKey, startKey, ctx, windowDays = 7) {
  const out = [];
  for (let i = 1; i <= windowDays; i++) {
    const k = addDays(todayKey, -i);
    if (startKey && k < startKey) break;
    for (const t of tasksForDate(k, ctx)) if (t.status === 'pendiente' && !t.orphan) out.push(t);
  }
  return out;
}

/** Próxima tarea pendiente a partir de ahora. */
export function nextTask(todayKey, nowHM, ctx, horizon = 40) {
  for (let i = 0; i <= horizon; i++) {
    const k = addDays(todayKey, i);
    const list = tasksForDate(k, ctx).filter(t => t.status === 'pendiente' && t.time);
    const cand = i === 0 ? list.filter(t => hmToMin(t.time) >= hmToMin(nowHM)) : list;
    if (cand.length) return cand[0];
  }
  return null;
}

/** Cumplimiento entre dos fechas (inclusive). */
export function compliance(fromKey, toKey, ctx) {
  let total = 0, done = 0, skipped = 0;
  for (let k = fromKey; k <= toKey; k = addDays(k, 1)) {
    for (const t of tasksForDate(k, ctx)) {
      total++;
      if (t.status === 'realizada') done++;
      else if (t.status === 'no_necesaria' || t.status === 'pospuesta') skipped++;
    }
  }
  return { total, done, skipped, pct: total ? Math.round(((done + skipped) / total) * 100) : null };
}

export function describeFreq(freq) {
  const D = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
  const M = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  if (!freq) return '';
  switch (freq.type) {
    case 'daily': return 'Todos los días';
    case 'weekly': {
      const days = [...(freq.days || [])].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(d => D[d]);
      if (!days.length) return 'Semanal (sin días elegidos)';
      return 'Los ' + (days.length === 1 ? days[0] : days.slice(0, -1).join(', ') + ' y ' + days[days.length - 1]);
    }
    case 'monthlyNth': {
      const nth = freq.nth === -1 ? 'Último' : ['', 'Primer', 'Segundo', 'Tercer', 'Cuarto'][freq.nth];
      const wd = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'][freq.weekday];
      return `${nth} ${wd} de cada mes`;
    }
    case 'monthlyDay': return `El día ${freq.day} de cada mes`;
    case 'yearly': return `Cada año el ${freq.day} de ${M[freq.month - 1]}`;
    case 'everyN': return `Cada ${freq.n} días`;
    default: return '';
  }
}
