import { S } from '../state.js';
import { overallStatus, PARAMS, PARAM, evaluate, series, bigChanges, CHANGE_THRESHOLDS, clRange, usesStabilizer } from '../water.js';
import { now, todayKey, addDays, fmtDateTime, fmtNum, esc, instantFrom, isValidKey, fmtDate } from '../util.js';
import { icon } from '../icons.js';
import { stateBadge, emptyState } from '../ui.js';
import { lineChart } from '../chart.js';
import { openMeasurementForm, deleteMeasurement, renderPhotoStrip } from '../actions.js';

let chartParam = 'ph';
let period = '7';
let custom = { from: '', to: '' };

export async function render(el) {
  const status = overallStatus(S.measurements, S.settings, now());
  const sorted = [...S.measurements].sort((a, b) => b.ts.localeCompare(a.ts));
  const mine = S.settings.measureKeys || PARAMS.map(p => p.key);
  const visible = PARAMS.filter(p => mine.includes(p.key) || status.latest[p.key]);
  const numParams = visible.filter(p => p.num);
  if (!numParams.some(p => p.key === chartParam)) chartParam = numParams[0]?.key || 'ph';
  const pu = S.settings.pool.pressureUnit || 'kg/cm²';

  el.innerHTML = `
  <header class="page-head"><p class="eyebrow">Estado y mediciones</p><h1>Agua</h1></header>
  <section class="card status st-${status.state}">
    <div class="status-head">${icon({ ok: 'check', sin: 'question', atencion: 'alert', noapto: 'stop' }[status.state])}
      <div><h2>${esc(status.title)}</h2><p class="small">${esc(status.detail)}</p></div></div>
    <button type="button" class="btn primary block" data-new>${icon('plus')}<span>Registrar medición</span></button>
  </section>

  <section class="card">
    <h2>Últimos valores</h2>
    <p class="small muted">Valores medidos. Los rangos objetivo son orientativos y se editan en Más > Configuración.</p>
    <ul class="param-list">
      ${visible.map(p => {
        const l = status.latest[p.key];
        const e = status.evals[p.key];
        const rg = p.key === 'cl' ? clRange(S.settings, usesStabilizer(S.settings, status.latest) || !!S.settings.quick?.chlorine?.stabilized) : S.settings.ranges[p.key];
        const u = p.unit ? ' ' + p.unit : '';
        const rgTxt = !rg || (rg.min == null && rg.max == null) ? '' : rg.min != null && rg.max != null ? `Objetivo: ${fmtNum(rg.min)} a ${fmtNum(rg.max)}${u}` : rg.max != null ? `Objetivo: hasta ${fmtNum(rg.max)}${u}` : `Objetivo: desde ${fmtNum(rg.min)}${u}`;
        const unit = p.key === 'pressure' ? pu : p.unit;
        return `<li><div><span class="pl-name">${p.label}</span>${rgTxt ? `<span class="pl-range">${rgTxt}</span>` : ''}</div>
          <div class="pl-val">${l ? `<strong>${typeof l.value === 'number' ? fmtNum(l.value, p.dec) + (unit ? ' ' + unit : '') : esc(l.value)}</strong><span class="kv-t">${fmtDateTime(l.ts)}</span>` : '<strong>—</strong>'}
          ${l ? ((p.key === 'ph' || p.key === 'cl') && !e.recent ? stateBadge('sin', 'Medición antigua') : stateBadge(e.state)) : stateBadge('sin')}</div></li>`;
      }).join('')}
    </ul>
  </section>

  <section class="card">
    <h2>Gráficos históricos</h2>
    <div class="seg scroll" role="tablist" aria-label="Parámetro">
      ${numParams.map(p => `<button type="button" role="tab" aria-selected="${p.key === chartParam}" data-param="${p.key}">${p.short}</button>`).join('')}
    </div>
    <div class="seg" role="tablist" aria-label="Período">
      ${[['7', '7 días'], ['30', 'Mes'], ['90', '3 meses'], ['365', 'Año'], ['custom', 'Otro']].map(([v, l]) => `<button type="button" role="tab" aria-selected="${v === period}" data-period="${v}">${l}</button>`).join('')}
    </div>
    <form class="row2 ${period === 'custom' ? '' : 'hidden'}" id="custom">
      <div class="field"><label for="cf">Desde</label><input id="cf" type="date" name="from" value="${custom.from || addDays(todayKey(), -30)}"></div>
      <div class="field"><label for="ct">Hasta</label><input id="ct" type="date" name="to" value="${custom.to || todayKey()}"></div>
    </form>
    <div id="chart"></div>
    <div id="changes"></div>
  </section>

  <section class="card">
    <div class="row-between"><h2>Registro de mediciones</h2><span class="count">${sorted.length}</span></div>
    ${sorted.length ? `<ul class="mlist">${sorted.slice(0, 60).map(m => mItem(m)).join('')}</ul>${sorted.length > 60 ? '<p class="small muted">Se muestran las 60 más recientes. El historial completo se exporta en CSV desde Más > Copias de seguridad.</p>' : ''}` : emptyState('Todavía no registraste mediciones.')}
  </section>
  <a class="card banner" href="#/mas/conservacion">${icon('leaf')}<div><strong>Conservación del agua</strong><p class="small">Recargas, retrolavados, desagotes parciales y estabilizante.</p></div>${icon('chev')}</a>`;

  el.querySelector('[data-new]').onclick = () => openMeasurementForm();
  el.querySelectorAll('[data-param]').forEach(b => b.onclick = () => { chartParam = b.dataset.param; el.querySelectorAll('[data-param]').forEach(x => x.setAttribute('aria-selected', x === b)); drawChart(el); });
  el.querySelectorAll('[data-period]').forEach(b => b.onclick = () => { period = b.dataset.period; el.querySelectorAll('[data-period]').forEach(x => x.setAttribute('aria-selected', x === b)); el.querySelector('#custom').classList.toggle('hidden', period !== 'custom'); drawChart(el); });
  el.querySelector('#custom').onchange = (e) => { custom[e.target.name] = e.target.value; drawChart(el); };
  el.querySelectorAll('.mitem').forEach(li => {
    const m = S.measurements.find(x => x.id === li.dataset.id);
    li.querySelector('[data-edit]').onclick = () => openMeasurementForm(m);
    li.querySelector('[data-del]').onclick = () => deleteMeasurement(m);
    const ph = li.querySelector('.photos');
    if (ph && m.photoIds?.length) renderPhotoStrip(ph, m.photoIds);
  });
  drawChart(el);
}

function mItem(m) {
  const vals = PARAMS.filter(p => m[p.key] !== undefined && m[p.key] !== null && m[p.key] !== '').map(p => {
    const e = evaluate(p.key, m[p.key], S.settings, {});
    const v = typeof m[p.key] === 'number' ? fmtNum(m[p.key], p.dec) : m[p.key];
    const mark = { bajo: '↓', alto: '↑', noapto: '⛔', atencion: '!' }[e.state] || '';
    return `<span class="mv mv-${e.state}">${p.short}: <strong>${esc(v)}</strong>${mark ? ' ' + mark : ''}</span>`;
  }).join('');
  return `<li class="mitem" data-id="${m.id}"><div class="row-between"><strong>${fmtDateTime(m.ts)}</strong>
    <span><button type="button" class="icon-btn" data-edit aria-label="Editar medición">${icon('edit')}</button><button type="button" class="icon-btn" data-del aria-label="Eliminar medición">${icon('trash')}</button></span></div>
    <div class="mvals">${vals || '<span class="muted small">Solo observaciones o fotos</span>'}</div>
    ${m.notes ? `<p class="small">${esc(m.notes)}</p>` : ''}${m.photoIds?.length ? '<div class="photos"></div>' : ''}</li>`;
}

function drawChart(el) {
  const p = PARAM[chartParam];
  let from, to;
  if (period === 'custom') {
    const f = custom.from || addDays(todayKey(), -30), t = custom.to || todayKey();
    if (!isValidKey(f) || !isValidKey(t) || f > t) { el.querySelector('#chart').innerHTML = '<p class="err">Elegí un período válido: la fecha inicial debe ser anterior a la final.</p>'; return; }
    from = instantFrom(f, '00:00').toISOString(); to = instantFrom(t, '23:59').toISOString();
  } else {
    from = instantFrom(addDays(todayKey(), -(+period - 1)), '00:00').toISOString();
  }
  const pts = series(S.measurements, chartParam, from, to);
  const rg = chartParam === 'cl' ? clRange(S.settings, !!S.settings.quick?.chlorine?.stabilized || S.measurements.some(m => m.cya > 0)) : S.settings.ranges[chartParam];
  lineChart(el.querySelector('#chart'), { points: pts, label: p.label, unit: chartParam === 'pressure' ? (S.settings.pool.pressureUnit || 'kg/cm²') : p.unit, range: rg && (rg.min != null || rg.max != null) ? rg : null, dec: p.dec });
  const ch = bigChanges(pts, CHANGE_THRESHOLDS[chartParam] || Infinity);
  let trend = '';
  if (pts.length >= 3) {
    const half = Math.floor(pts.length / 2);
    const a = avg(pts.slice(0, half)), b = avg(pts.slice(half));
    const d = b - a;
    const th = (CHANGE_THRESHOLDS[chartParam] || 1) / 2;
    trend = Math.abs(d) < th ? 'Tendencia: estable en el período.' : d > 0 ? `Tendencia: en aumento (promedio de ${fmtNum(a, p.dec)} a ${fmtNum(b, p.dec)}).` : `Tendencia: en descenso (promedio de ${fmtNum(a, p.dec)} a ${fmtNum(b, p.dec)}).`;
  }
  el.querySelector('#changes').innerHTML = `${trend ? `<p class="small">${icon('chart', 'inline')} ${trend}</p>` : ''}
    ${ch.length ? `<p class="small"><strong>Cambios importantes:</strong></p><ul class="small changes">${ch.slice(-5).reverse().map(c => `<li>${fmtDateTime(c.ts)}: de ${fmtNum(c.from, p.dec)} a ${fmtNum(c.to, p.dec)} (${c.delta > 0 ? 'subió' : 'bajó'} ${fmtNum(Math.abs(c.delta), p.dec)})</li>`).join('')}</ul>` : ''}`;
}
const avg = (a) => a.reduce((s, x) => s + x.value, 0) / a.length;
