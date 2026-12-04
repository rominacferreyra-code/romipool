import { S, ctx, save, remove } from '../state.js';
import { icon } from '../icons.js';
import { esc, fmtDate, fmtNum, fmtMoney, keyOfISO, todayKey, addDays, MESES, uid } from '../util.js';
import { compliance } from '../tasks.js';
import { convert } from '../calc.js';
import { barChart } from '../chart.js';
import { field, readForm, sheet, toast, confirmDialog, emptyState } from '../ui.js';
import { waterStats } from './conservacion.js';
import { refresh } from '../actions.js';

function lastMonths(n) {
  const t = todayKey();
  let y = +t.slice(0, 4), m = +t.slice(5, 7);
  const out = [];
  for (let i = 0; i < n; i++) { out.unshift({ ym: `${y}-${String(m).padStart(2, '0')}`, label: `${MESES[m - 1].slice(0, 3)} ${String(y).slice(2)}` }); m--; if (!m) { m = 12; y--; } }
  return out;
}

export async function render(el) {
  const months = lastMonths(6);
  const ym = (iso) => keyOfISO(iso).slice(0, 7);
  const chlorineL = months.map(mo => ({ label: mo.label, value: S.applications.filter(a => a.productType === 'cloro_liquido' && ym(a.ts) === mo.ym).reduce((s, a) => s + (convert(a.qty, a.unit, 'L') ?? 0), 0) }));
  const otherMap = new Map();
  const curYM = todayKey().slice(0, 7);
  for (const a of S.applications) {
    if (a.productType === 'cloro_liquido' || ym(a.ts) !== curYM) continue;
    const k = a.productName + '|' + a.unit;
    otherMap.set(k, (otherMap.get(k) || 0) + a.qty);
  }
  const m12 = lastMonths(12);
  const spend = m12.map(mo => ({ label: mo.label, value: S.expenses.filter(e => e.date.slice(0, 7) === mo.ym).reduce((s, e) => s + (e.amount || 0), 0) }));
  const year = todayKey().slice(0, 4);
  const yearTotal = S.expenses.filter(e => e.date.startsWith(year)).reduce((s, e) => s + (e.amount || 0), 0);
  const t = todayKey();
  const from7 = addDays(t, -7) < S.startKey ? S.startKey : addDays(t, -7);
  const from30 = addDays(t, -30) < S.startKey ? S.startKey : addDays(t, -30);
  const yest = addDays(t, -1);
  const c7 = yest >= from7 ? compliance(from7, yest, ctx()) : null;
  const c30 = yest >= from30 ? compliance(from30, yest, ctx()) : null;
  const avgMonth = (key) => months.map(mo => { const v = S.measurements.filter(m => typeof m[key] === 'number' && ym(m.ts) === mo.ym).map(m => m[key]); return { label: mo.label, value: v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0, n: v.length }; });
  const ws = waterStats();
  const exps = [...S.expenses].sort((a, b) => b.date.localeCompare(a.date));

  el.innerHTML = `<header class="page-head"><h1>Estadísticas y gastos</h1></header>
  <section class="card"><div class="stats4">
    <div><span class="st-l">Cumplimiento últimos 7 días</span><strong>${c7?.pct != null ? c7.pct + ' %' : '—'}</strong></div>
    <div><span class="st-l">Cumplimiento últimos 30 días</span><strong>${c30?.pct != null ? c30.pct + ' %' : '—'}</strong></div>
    <div><span class="st-l">Días desde el llenado</span><strong>${ws.daysSinceFill ?? '—'}</strong></div>
    <div><span class="st-l">Retrolavados</span><strong>${ws.backwashes}${ws.backwashEvery ? ' · cada ' + fmtNum(ws.backwashEvery, 0) + ' d' : ''}</strong></div></div>
    <p class="small muted">El cumplimiento cuenta tareas realizadas, no necesarias o pospuestas sobre el total programado, desde que empezaste a usar RomiPool (sin incluir hoy).</p></section>
  <section class="card"><h2>Consumo mensual de cloro líquido</h2><div id="chl"></div></section>
  <section class="card"><h2>Otros productos este mes</h2>${otherMap.size ? `<ul class="simple">${[...otherMap.entries()].map(([k, q]) => { const [n, u] = k.split('|'); return `<li><span>${esc(n)}</span><strong>${fmtNum(q)} ${esc(u)}</strong></li>`; }).join('')}</ul>` : '<p class="small muted">Sin aplicaciones de otros productos este mes.</p>'}</section>
  <section class="card"><h2>Promedio mensual de pH</h2><div id="ph"></div></section>
  <section class="card"><h2>Promedio mensual de cloro libre</h2><div id="cl"></div><p class="small muted">Los gráficos detallados de cada parámetro están en la pestaña Agua.</p></section>
  <section class="card"><h2>Gastos</h2>
    <div class="stats4"><div><span class="st-l">Este mes</span><strong>${fmtMoney(spend[spend.length - 1].value)}</strong></div><div><span class="st-l">Año ${year}</span><strong>${fmtMoney(yearTotal)}</strong></div></div>
    <div id="sp"></div>
    <button type="button" class="btn primary block" data-exp>${icon('plus')}<span>Registrar gasto</span></button>
    ${exps.length ? `<ul class="simple">${exps.slice(0, 40).map(e => `<li data-id="${e.id}"><span>${fmtDate(e.date)} · ${esc(e.concept)}<br><span class="small muted">${esc(e.category || '')}</span></span><strong>${fmtMoney(e.amount)}</strong>${e.shoppingId ? '' : `<button type="button" class="icon-btn" data-del aria-label="Eliminar gasto">${icon('trash')}</button>`}</li>`).join('')}</ul>` : emptyState('Sin gastos registrados. Los productos marcados como comprados con precio se suman solos.')}
  </section>`;
  barChart(el.querySelector('#chl'), { bars: chlorineL, unit: 'L' });
  barChart(el.querySelector('#ph'), { bars: avgMonth('ph'), fmt: v => v ? fmtNum(v, 2) : '—' });
  barChart(el.querySelector('#cl'), { bars: avgMonth('cl'), fmt: v => v ? fmtNum(v, 1) + ' ppm' : '—' });
  barChart(el.querySelector('#sp'), { bars: spend, fmt: fmtMoney });
  el.querySelector('[data-exp]').onclick = () => expenseForm();
  el.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    const e = S.expenses.find(x => x.id === b.closest('li').dataset.id);
    if (!await confirmDialog(`¿Eliminar el gasto «${e.concept}»?`, { ok: 'Eliminar', danger: true })) return;
    await remove('expenses', e.id); refresh();
    toast('Gasto eliminado.', { undo: async () => { await save('expenses', e); refresh(); } });
  });
}

async function expenseForm() {
  await sheet({
    title: 'Registrar gasto',
    body: `<form id="xf" novalidate>${field({ name: 'concept', label: 'Concepto', required: true })}
      <div class="row2">${field({ name: 'amount', label: 'Importe', decimal: true, unit: '$', required: true })}${field({ name: 'date', label: 'Fecha', type: 'date', value: todayKey(), required: true })}</div>
      ${field({ name: 'category', label: 'Categoría', options: ['Productos químicos', 'Equipos', 'Accesorios', 'Servicio técnico', 'Agua', 'Electricidad', 'Otros'] })}
      ${field({ name: 'notes', label: 'Observaciones', type: 'textarea' })}</form>`,
    actions: `<button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn primary" data-save>Guardar</button>`,
    onMount: (d) => d.querySelector('[data-save]').onclick = async () => {
      const { values, ok } = readForm(d.querySelector('#xf'), { ranges: { amount: { min: 0, max: 1e10 } } });
      if (!ok) return;
      await save('expenses', { id: uid('ex'), ...values });
      d.finish(true); toast('Gasto registrado.'); refresh();
    }
  });
}
