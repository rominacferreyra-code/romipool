// Compartir: enlace de la app por WhatsApp y resumen diario en texto con la hoja nativa del celular.
import { S, ctx } from './state.js';
import { tasksForDate } from './tasks.js';
import { PARAMS, overallStatus } from './water.js';
import { todayKey, fmtDate, fmtNum, keyOfISO, hmOfISO, now } from './util.js';
import { toast } from './ui.js';

export function appURL() {
  return location.origin + location.pathname.replace(/index\.html$/, '');
}

export function inviteText() {
  return `Te comparto RomiPool, una app gratuita para organizar el mantenimiento de la pileta: tareas, mediciones, productos y recordatorios. Funciona en el celular, sin registrarse, y los datos quedan solo en tu teléfono.\n${appURL()}`;
}

export function whatsappURL(text) {
  return 'https://wa.me/?text=' + encodeURIComponent(text);
}

/** Hoja nativa de compartir; si no existe, copia al portapapeles. */
export async function shareText(text, title = 'RomiPool') {
  if (navigator.share) {
    try { await navigator.share({ title, text }); return 'shared'; }
    catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  try { await navigator.clipboard.writeText(text); toast('Texto copiado. Pegalo donde quieras compartirlo.'); return 'copied'; }
  catch { toast('No se pudo compartir automáticamente en este navegador.', { kind: 'error' }); return 'failed'; }
}

export function dailySummary(key = todayKey()) {
  const name = S.settings.pool.name || 'Mi pileta';
  const ms = S.measurements.filter(m => keyOfISO(m.ts) === key).sort((a, b) => a.ts.localeCompare(b.ts));
  const tasks = tasksForDate(key, ctx());
  const done = tasks.filter(t => t.status === 'realizada');
  const nn = tasks.filter(t => t.status === 'no_necesaria');
  const pend = tasks.filter(t => t.status === 'pendiente');
  const apps = S.applications.filter(a => keyOfISO(a.ts) === key);
  const L = [`${name} · Resumen del ${fmtDate(key)}`, ''];
  L.push('Mediciones:');
  if (!ms.length) L.push('• Sin mediciones registradas.');
  for (const m of ms) {
    const vals = PARAMS.filter(p => m[p.key] !== undefined && m[p.key] !== null && m[p.key] !== '')
      .map(p => `${p.short} ${typeof m[p.key] === 'number' ? fmtNum(m[p.key], p.dec) + (p.unit ? ' ' + p.unit : '') : m[p.key]}`);
    L.push(`• ${hmOfISO(m.ts)}: ${vals.join(', ') || 'observaciones'}${m.notes ? ' (' + m.notes + ')' : ''}`);
  }
  if (apps.length) { L.push('', 'Productos aplicados:'); for (const a of apps) L.push(`• ${hmOfISO(a.ts)}: ${a.productName}, ${fmtNum(a.qty)} ${a.unit}`); }
  L.push('', `Tareas realizadas (${done.length} de ${tasks.length}):`);
  if (!done.length) L.push('• Ninguna todavía.');
  for (const t of done) L.push(`• ${t.title}`);
  if (nn.length) L.push(`No necesarias: ${nn.length}.`);
  if (pend.length) L.push(`Pendientes: ${pend.length}.`);
  if (key === todayKey()) {
    const st = overallStatus(S.measurements, S.settings, now());
    L.push('', `Estado: ${st.title}.`);
  }
  L.push('', 'Valores orientativos registrados con RomiPool.');
  return L.join('\n');
}
