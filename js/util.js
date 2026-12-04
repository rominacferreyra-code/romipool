// Utilidades generales: fechas en zona horaria de Buenos Aires, números en formato argentino, HTML seguro.

export const TZ = 'America/Argentina/Buenos_Aires';

const partsFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
});

/** Devuelve las partes de fecha y hora de un instante en Buenos Aires. */
export function tzParts(date = new Date()) {
  const o = {};
  for (const p of partsFmt.formatToParts(date)) o[p.type] = p.value;
  return {
    y: +o.year, m: +o.month, d: +o.day,
    hh: +o.hour % 24, mm: +o.minute, ss: +o.second,
    key: `${o.year}-${o.month}-${o.day}`,
    hm: `${String(+o.hour % 24).padStart(2, '0')}:${o.minute}`
  };
}

/** Clave de fecha AAAA-MM-DD de hoy en Buenos Aires. Se puede forzar con window.__ROMIPOOL_NOW para pruebas. */
export function now() {
  if (typeof window !== 'undefined' && window.__ROMIPOOL_NOW) return new Date(window.__ROMIPOOL_NOW);
  return new Date();
}
export const todayKey = () => tzParts(now()).key;
export const nowHM = () => tzParts(now()).hm;

export function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return { y, m, d };
}
export function keyFrom(y, m, d) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toISOString().slice(0, 10);
}
export function addDays(key, n) {
  const { y, m, d } = parseKey(key);
  return keyFrom(y, m, d + n);
}
export function diffDays(a, b) {
  const pa = parseKey(a), pb = parseKey(b);
  return Math.round((Date.UTC(pb.y, pb.m - 1, pb.d) - Date.UTC(pa.y, pa.m - 1, pa.d)) / 86400000);
}
/** 0 = domingo ... 6 = sábado */
export function weekday(key) {
  const { y, m, d } = parseKey(key);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
export function daysInMonth(y, m) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Instante (Date) correspondiente a una fecha y hora de Buenos Aires (UTC-3 sin horario de verano). */
export function instantFrom(key, hm = '00:00') {
  const { y, m, d } = parseKey(key);
  const [hh, mm] = hm.split(':').map(Number);
  // Se calcula el desfase real con Intl para no depender de un valor fijo.
  const guess = new Date(Date.UTC(y, m - 1, d, hh, mm));
  const p = tzParts(guess);
  const asUTC = Date.UTC(p.y, p.m - 1, p.d, p.hh, p.mm);
  const offset = asUTC - guess.getTime();
  return new Date(guess.getTime() - offset);
}

export const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
export const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** DD/MM/AAAA */
export function fmtDate(key) {
  if (!key) return '—';
  const { y, m, d } = parseKey(key);
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}
export function fmtDateLong(key) {
  const { y, m, d } = parseKey(key);
  return `${DIAS[weekday(key)]} ${d} de ${MESES[m - 1]} de ${y}`;
}
/** Fecha y hora de un timestamp ISO: DD/MM/AAAA HH:MM */
export function fmtDateTime(iso) {
  if (!iso) return '—';
  const p = tzParts(new Date(iso));
  return `${fmtDate(p.key)} ${p.hm}`;
}
export function keyOfISO(iso) { return tzParts(new Date(iso)).key; }
export function hmOfISO(iso) { return tzParts(new Date(iso)).hm; }

/** Estación del hemisferio sur según el mes. */
export function seasonOf(key) {
  const { m } = parseKey(key);
  if (m === 12 || m <= 2) return 'verano';
  if (m <= 5) return 'otono';
  if (m <= 8) return 'invierno';
  return 'primavera';
}
export const SEASON_NAMES = { verano: 'Verano', otono: 'Otoño', invierno: 'Invierno', primavera: 'Primavera' };

// ---------- Números ----------
const nf = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
export function fmtNum(n, dec) {
  if (n === null || n === undefined || n === '' || isNaN(n)) return '—';
  if (dec !== undefined) return new Intl.NumberFormat('es-AR', { minimumFractionDigits: dec, maximumFractionDigits: dec }).format(n);
  return nf.format(n);
}
const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 2 });
export function fmtMoney(n) {
  if (n === null || n === undefined || n === '' || isNaN(n)) return '—';
  return money.format(n);
}
/** Interpreta números escritos en formato argentino (1.234,5) o con punto decimal (7.4). */
export function parseNum(v) {
  if (v === null || v === undefined) return null;
  let s = String(v).trim().replace(/\s/g, '').replace(/\$/g, '');
  if (s === '') return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return isFinite(n) ? n : NaN;
}

// ---------- Otros ----------
export function uid(prefix = 'id') {
  const r = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
  return `${prefix}_${r.replace(/-/g, '').slice(0, 16)}`;
}
export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
export function clone(o) { return JSON.parse(JSON.stringify(o)); }
export function hmToMin(hm) { const [h, m] = (hm || '00:00').split(':').map(Number); return h * 60 + m; }
export function minToHM(min) { return `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`; }
export function isValidHM(hm) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(hm || ''); }
export function isValidKey(k) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(k || '')) return false;
  const { y, m, d } = parseKey(k);
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}
/** Convierte DD/MM/AAAA a AAAA-MM-DD; devuelve null si no es válida. */
export function dmyToKey(s) {
  const m = String(s || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const k = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return isValidKey(k) ? k : null;
}
