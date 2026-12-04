import { S, saveSettings } from '../state.js';
import { icon } from '../icons.js';
import { esc, fmtDate, fmtNum, addDays, todayKey, keyOfISO, diffDays } from '../util.js';
import { convert } from '../calc.js';
import { toast } from '../ui.js';
import { startupDay, openMeasurementForm, openApplicationForm } from '../actions.js';
import { shareText } from '../share.js';

export function startupSummary() {
  const f = S.settings.pool.fillDate;
  if (!f) return null;
  const days = Array.from({ length: 7 }, (_, i) => addDays(f, i));
  const rows = days.map(k => {
    const ms = S.measurements.filter(m => keyOfISO(m.ts) === k);
    const ph = ms.map(m => m.ph).filter(x => typeof x === 'number');
    const cl = ms.map(m => m.cl).filter(x => typeof x === 'number');
    const clar = ms.map(m => m.clarity).filter(Boolean);
    const apps = S.applications.filter(a => keyOfISO(a.ts) === k);
    const chlorine = apps.filter(a => a.productType === 'cloro_liquido').reduce((s, a) => s + (convert(a.qty, a.unit, 'L') ?? 0), 0);
    const notes = ms.map(m => m.notes).filter(Boolean);
    return { k, ph, cl, clar: clar[clar.length - 1] || '', apps, chlorine, notes };
  });
  const allPh = rows.flatMap(r => r.ph), allCl = rows.flatMap(r => r.cl);
  const totalCl = rows.reduce((s, r) => s + r.chlorine, 0);
  const daysWithCl = rows.filter(r => r.chlorine > 0).length;
  const prodTotals = new Map();
  for (const r of rows) for (const a of r.apps) { const key = a.productName + '|' + a.unit; prodTotals.set(key, (prodTotals.get(key) || 0) + a.qty); }
  return { rows, allPh, allCl, totalCl, daysWithCl, prodTotals, complete: todayKey() > addDays(f, 6) };
}

const range = (a, d = 1) => a.length ? (Math.min(...a) === Math.max(...a) ? fmtNum(a[0], d) : `${fmtNum(Math.min(...a), d)} a ${fmtNum(Math.max(...a), d)}`) : '—';

export async function render(el) {
  const st = S.settings.startup;
  const p = S.settings.pool;
  const day = startupDay();
  const sum = startupSummary();
  const done = st.items.filter(i => i.done).length;
  const missing = [];
  if (!p.capacityL || p.capacityEstimated) missing.push('capacidad real');
  if (!p.pumpFlow) missing.push('caudal de la bomba');
  if (!p.filterType) missing.push('tipo de filtro');
  el.innerHTML = `<header class="page-head"><h1>Puesta en marcha</h1>
    <p class="sub">${!p.fillDate ? 'Cargá la fecha de llenado en Configuración.' : day ? `Día ${day} de 7 desde el llenado (${fmtDate(p.fillDate)}).` : todayKey() < p.fillDate ? `Comienza el ${fmtDate(p.fillDate)}.` : `Finalizó el ${fmtDate(addDays(p.fillDate, 6))}.`}</p></header>
  ${missing.length ? `<section class="card note warn">${icon('alert')}<p>Faltan datos esenciales (${missing.join(', ')}). Hasta completarlos, la calculadora marca sus resultados como provisionales o no los calcula.</p></section>` : ''}
  <section class="card"><div class="row-between"><h2>Lista de verificación inicial</h2><span class="count">${done} de ${st.items.length}</span></div>
    <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${st.items.length}" aria-valuenow="${done}" aria-label="Avance de la lista"><span style="width:${(done / st.items.length) * 100}%"></span></div>
    <ul class="checklist">${st.items.map(i => `<li data-id="${i.id}"><label class="check"><input type="checkbox" ${i.done ? 'checked' : ''} data-chk><span>${esc(i.text)}${i.done ? ' · <strong>Hecho</strong>' : ''}</span></label>
      <input class="note-in" data-note value="${esc(i.note)}" placeholder="Nota (opcional)" aria-label="Nota para: ${esc(i.text)}"></li>`).join('')}</ul>
    <p class="small muted">Datos como capacidad, bomba y filtro se cargan en Más > Configuración y Más > Equipamiento.</p></section>
  <section class="card"><h2>Registro diario</h2><p class="small">Durante estos 7 días registrá mediciones, productos agregados y observaciones. Las tareas aparecen en Hoy.</p>
    <div class="btn-row"><button type="button" class="btn primary" data-m>${icon('agua')}<span>Medición</span></button><button type="button" class="btn ghost" data-a>${icon('productos')}<span>Producto</span></button></div></section>
  ${sum ? `<section class="card"><h2>${sum.complete ? 'Resumen de la puesta en marcha' : 'Resumen parcial'}</h2>
    <div class="table-wrap"><table><thead><tr><th>Día</th><th>pH</th><th>Cloro libre</th><th>Transparencia</th><th>Cloro líquido</th></tr></thead><tbody>
    ${sum.rows.map((r, i) => `<tr><td>${i + 1} · ${fmtDate(r.k).slice(0, 5)}</td><td>${range(r.ph)}</td><td>${range(r.cl)}</td><td>${esc(r.clar) || '—'}</td><td>${r.chlorine ? fmtNum(r.chlorine) + ' L' : '—'}</td></tr>`).join('')}</tbody></table></div>
    <ul>
      <li>pH registrado: ${range(sum.allPh, 2)} (${sum.allPh.length} mediciones).</li>
      <li>Cloro libre registrado: ${range(sum.allCl)} ppm (${sum.allCl.length} mediciones).</li>
      <li>Cloro líquido aplicado: ${sum.totalCl ? fmtNum(sum.totalCl) + ' L en ' + sum.daysWithCl + ' días' : 'sin registros'}${sum.daysWithCl ? `, promedio ${fmtNum(sum.totalCl / 7)} L por día del período` : ''}.</li>
      ${[...sum.prodTotals.entries()].map(([k, q]) => { const [n, u] = k.split('|'); return `<li>${esc(n)}: ${fmtNum(q)} ${esc(u)} en total.</li>`; }).join('')}
    </ul>
    ${sum.rows.some(r => r.notes.length) ? `<h3>Observaciones</h3><ul class="small">${sum.rows.flatMap((r, i) => r.notes.map(n => `<li>Día ${i + 1}: ${esc(n)}</li>`)).join('')}</ul>` : ''}
    <p class="small muted">El resumen describe solo lo que registraste. Sirve para conocer el consumo habitual de tu pileta.</p>
    <button type="button" class="btn ghost block" data-share>${icon('share')}<span>Compartir resumen</span></button></section>` : ''}`;
  el.querySelectorAll('[data-chk]').forEach(c => c.onchange = async () => { st.items.find(i => i.id === c.closest('li').dataset.id).done = c.checked; await saveSettings(); render(el); });
  el.querySelectorAll('[data-note]').forEach(n => n.onchange = async () => { st.items.find(i => i.id === n.closest('li').dataset.id).note = n.value; await saveSettings(); toast('Nota guardada.'); });
  el.querySelector('[data-m]').onclick = () => openMeasurementForm();
  el.querySelector('[data-a]').onclick = () => openApplicationForm();
  el.querySelector('[data-share]')?.addEventListener('click', () => {
    const t = [`${p.name} · Puesta en marcha (${fmtDate(p.fillDate)} al ${fmtDate(addDays(p.fillDate, 6))})`, ...sum.rows.map((r, i) => `Día ${i + 1}: pH ${range(r.ph)}, cloro ${range(r.cl)} ppm${r.chlorine ? ', cloro líquido ' + fmtNum(r.chlorine) + ' L' : ''}${r.clar ? ', ' + r.clar.toLowerCase() : ''}`), `Total cloro líquido: ${fmtNum(sum.totalCl)} L`].join('\n');
    shareText(t, 'Puesta en marcha');
  });
}
