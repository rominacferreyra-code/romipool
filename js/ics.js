// Generación de archivos de calendario (.ics, RFC 5545) para importar en el Calendario del iPhone.
import { addDays, todayKey, TZ } from './util.js';
import { freqMatches, describeFreq } from './tasks.js';

const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const SEASON_MONTHS = { verano: [12, 1, 2], otono: [3, 4, 5], invierno: [6, 7, 8], primavera: [9, 10, 11] };
export const SEASON_LABEL = { verano: 'verano', otono: 'otoño', invierno: 'invierno', primavera: 'primavera', todas: 'todo el año' };

export function escText(s) {
  return String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Pliega líneas a 75 octetos sin cortar caracteres UTF-8. */
export function fold(line) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const out = [];
  let cur = '', curBytes = 0, limit = 75;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (curBytes + b > limit) { out.push(cur); cur = ''; curBytes = 0; limit = 74; }
    cur += ch; curBytes += b;
  }
  if (cur) out.push(cur);
  return out.join('\r\n ');
}

function seasonMonths(seasons) {
  if (!seasons || seasons.includes('todas')) return null;
  const ms = [];
  for (const s of seasons) ms.push(...(SEASON_MONTHS[s] || []));
  return [...new Set(ms)].sort((a, b) => a - b);
}

export function rrule(rt) {
  const f = rt.freq;
  const parts = [];
  switch (f.type) {
    case 'daily': parts.push('FREQ=DAILY'); break;
    case 'weekly': parts.push('FREQ=WEEKLY', 'BYDAY=' + [...f.days].sort().map(d => BYDAY[d]).join(',')); break;
    case 'monthlyNth': parts.push('FREQ=MONTHLY', `BYDAY=${f.nth}${BYDAY[f.weekday]}`); break;
    case 'monthlyDay': parts.push('FREQ=MONTHLY', `BYMONTHDAY=${f.day}`); break;
    case 'yearly': parts.push('FREQ=YEARLY', `BYMONTH=${f.month}`, `BYMONTHDAY=${f.day}`); break;
    case 'everyN': parts.push('FREQ=DAILY', `INTERVAL=${f.n}`); break;
    default: return null;
  }
  const ms = (rt.scope || 'normal') === 'normal' ? seasonMonths(rt.seasons) : null;
  if (ms && f.type !== 'yearly') parts.push('BYMONTH=' + ms.join(','));
  if (rt.until) parts.push(`UNTIL=${rt.until.replace(/-/g, '')}T235959Z`);
  return parts.join(';');
}

/** Primera fecha (desde startKey) en la que la rutina ocurre, según frecuencia y estación. */
export function firstOccurrence(rt, startKey, horizon = 800) {
  const ms = (rt.scope || 'normal') === 'normal' ? seasonMonths(rt.seasons) : null;
  let k = rt.from && rt.from > startKey ? rt.from : startKey;
  for (let i = 0; i < horizon; i++, k = addDays(k, 1)) {
    if (rt.until && k > rt.until) return null;
    const m = +k.slice(5, 7);
    if (ms && !ms.includes(m)) continue;
    if (freqMatches(rt.freq, k)) return k;
  }
  return null;
}

/** Agrupa rutinas con mismo horario, frecuencia y estación en un solo evento con una sola alarma. */
export function groupRoutines(routines, settings) {
  const groups = new Map();
  for (const rt of routines) {
    if (!rt.active || !rt.reminder || !rt.time) continue;
    const scope = rt.scope || 'normal';
    if (scope === 'intensivo' && !settings.intensive) continue;
    const sig = JSON.stringify([scope, rt.time, rt.freq, [...(rt.seasons || ['todas'])].sort(), rt.from || '', rt.until || '']);
    if (!groups.has(sig)) groups.set(sig, { sig, scope, time: rt.time, freq: rt.freq, seasons: rt.seasons || ['todas'], from: rt.from, until: rt.until, items: [] });
    groups.get(sig).items.push(rt);
  }
  const list = [...groups.values()];
  for (const g of list) {
    g.ids = g.items.map(i => i.id).sort();
    g.uid = 'romipool-' + hash(g.ids.join('+') + '|' + g.time) + '@romipool';
    g.title = g.items.length === 1 ? g.items[0].title : `Rutina de las ${g.time} (${g.items.length} tareas)`;
    g.when = describeFreq(g.freq) + ' · ' + (g.scope === 'intensivo' ? 'modo intensivo' : g.scope === 'puesta' ? 'puesta en marcha' : SEASON_LABEL[g.seasons.includes('todas') ? 'todas' : g.seasons[0]] + (g.seasons.length > 1 ? ' y otras' : ''));
  }
  list.sort((a, b) => a.time.localeCompare(b.time) || a.title.localeCompare(b.title, 'es'));
  return list;
}

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(36);
}

function stamp(d = new Date()) { return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''); }

/**
 * Construye el texto .ics.
 * @param groups grupos elegidos (de groupRoutines) y/o eventos extra { uid, title, description, startKey, time, rrule }
 */
export function buildICS(groups, { alarmMinutes = 0, startKey = todayKey(), settings } = {}) {
  const L = [];
  L.push('BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//RomiPool//Recordatorios de pileta//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:RomiPool', `X-WR-TIMEZONE:${TZ}`,
    'BEGIN:VTIMEZONE', `TZID:${TZ}`, `X-LIC-LOCATION:${TZ}`,
    'BEGIN:STANDARD', 'TZOFFSETFROM:-0300', 'TZOFFSETTO:-0300', 'TZNAME:-03', 'DTSTART:19700101T000000', 'END:STANDARD',
    'END:VTIMEZONE');
  const dtstamp = stamp();
  let count = 0;
  for (const g of groups) {
    const rule = g.rrule || rrule(g);
    let start = g.startKey;
    if (!start) {
      const probe = { freq: g.freq, seasons: g.seasons, scope: g.scope, from: g.from, until: g.until };
      if (g.scope === 'puesta' && settings?.pool?.fillDate) { probe.from = settings.pool.fillDate; probe.until = addDays(settings.pool.fillDate, 6); }
      start = firstOccurrence(probe, startKey);
    }
    if (!start || !rule) continue;
    let fullRule = rule;
    if (g.scope === 'puesta' && settings?.pool?.fillDate && !rule.includes('UNTIL')) fullRule += `;UNTIL=${addDays(settings.pool.fillDate, 6).replace(/-/g, '')}T235959Z`;
    const [hh, mm] = g.time.split(':');
    const endMin = (+hh * 60 + +mm + 15);
    const endHH = String(Math.min(23, Math.floor(endMin / 60))).padStart(2, '0');
    const endMM = endMin >= 24 * 60 ? '59' : String(endMin % 60).padStart(2, '0');
    const d = start.replace(/-/g, '');
    const desc = g.description || ((g.items || []).map(i => '• ' + i.title).join('\n') + '\n\nAbrí RomiPool para marcar las tareas como realizadas.');
    L.push('BEGIN:VEVENT',
      `UID:${g.uid}`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART;TZID=${TZ}:${d}T${hh}${mm}00`,
      `DTEND;TZID=${TZ}:${d}T${endHH}${endMM}00`,
      `RRULE:${fullRule}`,
      `SUMMARY:${escText('RomiPool · ' + g.title)}`,
      `DESCRIPTION:${escText(desc)}`,
      'TRANSP:TRANSPARENT',
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${escText('RomiPool · ' + g.title)}`, `TRIGGER:-PT${Math.max(0, alarmMinutes | 0)}M`, 'END:VALARM',
      'END:VEVENT');
    count++;
  }
  L.push('END:VCALENDAR');
  return { text: L.map(fold).join('\r\n') + '\r\n', count };
}

/** Evento semanal para recordar la copia de seguridad (domingos 20:00). */
export function backupReminderGroup() {
  return {
    uid: 'romipool-copia-seguridad@romipool', title: 'Hacer copia de seguridad', time: '20:00',
    freq: { type: 'weekly', days: [0] }, seasons: ['todas'], scope: 'normal',
    description: 'Abrí RomiPool > Más > Copias de seguridad > Exportar copia completa y guardala en iCloud Drive.',
    when: 'Los domingos · todo el año'
  };
}
