// Gráfico de línea en SVG, sin dependencias. Una serie por gráfico, banda del rango objetivo,
// marcadores con forma según estado (no depende solo del color) y tooltip al tocar.
import { fmtDateTime, fmtNum, esc, keyOfISO, fmtDate } from './util.js';

export function lineChart(container, { points, label, unit = '', range = null, dec = 1 }) {
  container.innerHTML = '';
  if (!points.length) {
    container.innerHTML = `<p class="muted small">Todavía no hay mediciones de ${esc(label.toLowerCase())} en este período.</p>`;
    return;
  }
  const W = 340, H = 180, pl = 38, pr = 12, pt = 14, pb = 26;
  const xs = points.map(p => new Date(p.ts).getTime());
  let x0 = Math.min(...xs), x1 = Math.max(...xs);
  if (x0 === x1) { x0 -= 43200000; x1 += 43200000; }
  const vals = points.map(p => p.value);
  let y0 = Math.min(...vals, range?.min ?? Infinity), y1 = Math.max(...vals, range?.max ?? -Infinity);
  if (!isFinite(y0)) y0 = Math.min(...vals);
  if (!isFinite(y1)) y1 = Math.max(...vals);
  const pad = (y1 - y0) * 0.15 || Math.abs(y1) * 0.1 || 1;
  y0 -= pad; y1 += pad;
  const X = t => pl + ((t - x0) / (x1 - x0)) * (W - pl - pr);
  const Y = v => pt + (1 - (v - y0) / (y1 - y0)) * (H - pt - pb);
  const ticks = niceTicks(y0, y1, 4);
  const state = v => (range && range.min != null && v < range.min) ? 'bajo' : (range && range.max != null && v > range.max) ? 'alto' : 'ok';
  const marker = (p) => {
    const cx = X(new Date(p.ts).getTime()), cy = Y(p.value), s = state(p.value);
    if (s === 'alto') return `<path d="M${cx},${cy - 6} L${cx + 5.5},${cy + 4} L${cx - 5.5},${cy + 4}Z" class="mk mk-out"/>`;
    if (s === 'bajo') return `<path d="M${cx},${cy + 6} L${cx + 5.5},${cy - 4} L${cx - 5.5},${cy - 4}Z" class="mk mk-out"/>`;
    return `<circle cx="${cx}" cy="${cy}" r="4.5" class="mk"/>`;
  };
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${X(new Date(p.ts).getTime()).toFixed(1)},${Y(p.value).toFixed(1)}`).join(' ');
  const band = range && (range.min != null || range.max != null)
    ? `<rect x="${pl}" width="${W - pl - pr}" y="${Y(Math.min(range.max ?? y1, y1))}" height="${Math.max(0, Y(Math.max(range.min ?? y0, y0)) - Y(Math.min(range.max ?? y1, y1)))}" class="band"/>`
    : '';
  const firstK = keyOfISO(points[0].ts), lastK = keyOfISO(points[points.length - 1].ts);
  container.innerHTML = `
  <figure class="chart">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de ${esc(label)} desde ${fmtDate(firstK)} hasta ${fmtDate(lastK)}">
      ${band}
      ${ticks.map(t => `<line x1="${pl}" x2="${W - pr}" y1="${Y(t)}" y2="${Y(t)}" class="grid"/><text x="${pl - 6}" y="${Y(t) + 3.5}" class="ax" text-anchor="end">${fmtNum(t)}</text>`).join('')}
      <text x="${pl}" y="${H - 6}" class="ax">${fmtDate(firstK).slice(0, 5)}</text>
      <text x="${W - pr}" y="${H - 6}" class="ax" text-anchor="end">${fmtDate(lastK).slice(0, 5)}</text>
      <path d="${path}" class="ln"/>
      ${points.map(marker).join('')}
      <line class="xh" y1="${pt}" y2="${H - pb}" x1="-10" x2="-10"/>
      <rect class="hit" x="${pl}" y="0" width="${W - pl - pr}" height="${H}"/>
    </svg>
    <div class="tip" hidden></div>
    <figcaption class="small muted">${range ? `Banda sombreada: rango objetivo${range.min != null ? ' desde ' + fmtNum(range.min) : ''}${range.max != null ? ' hasta ' + fmtNum(range.max) : ''}${unit ? ' ' + unit : ''}. ` : ''}Círculo: dentro del rango. Triángulo hacia arriba: elevado. Triángulo hacia abajo: bajo.</figcaption>
    <details class="tbl"><summary>Ver como tabla</summary>
      <table><thead><tr><th>Fecha y hora</th><th>${esc(label)}</th><th>Estado</th></tr></thead><tbody>
      ${points.slice().reverse().map(p => `<tr><td>${fmtDateTime(p.ts)}</td><td>${fmtNum(p.value, dec)} ${unit}</td><td>${{ ok: range ? 'En rango' : '—', alto: 'Elevado', bajo: 'Bajo' }[state(p.value)]}</td></tr>`).join('')}
      </tbody></table>
    </details>
  </figure>`;
  const svg = container.querySelector('svg'), tip = container.querySelector('.tip'), xh = container.querySelector('.xh');
  const show = (ev) => {
    const rect = svg.getBoundingClientRect();
    const sx = ((ev.clientX - rect.left) / rect.width) * W;
    let best = 0, bd = Infinity;
    points.forEach((p, i) => { const d = Math.abs(X(new Date(p.ts).getTime()) - sx); if (d < bd) { bd = d; best = i; } });
    const p = points[best];
    const px = X(new Date(p.ts).getTime());
    xh.setAttribute('x1', px); xh.setAttribute('x2', px);
    tip.hidden = false;
    tip.innerHTML = `<strong>${fmtNum(p.value, dec)} ${unit}</strong><br>${fmtDateTime(p.ts)}`;
    const left = (px / W) * rect.width;
    tip.style.left = Math.min(Math.max(left - 60, 0), rect.width - 130) + 'px';
  };
  const hit = container.querySelector('.hit');
  hit.addEventListener('pointermove', show);
  hit.addEventListener('pointerdown', show);
  hit.addEventListener('pointerleave', () => { tip.hidden = true; xh.setAttribute('x1', -10); xh.setAttribute('x2', -10); });
}

export function niceTicks(a, b, n) {
  const span = b - a;
  const step0 = span / n;
  const mag = Math.pow(10, Math.floor(Math.log10(step0)));
  const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= step0) || step0;
  const out = [];
  for (let t = Math.ceil(a / step) * step; t <= b + 1e-9; t += step) out.push(+t.toFixed(6));
  return out;
}

/** Gráfico de barras simple (por ejemplo, gasto o consumo mensual). */
export function barChart(container, { bars, unit = '', money = false, fmt }) {
  if (!bars.length || bars.every(b => !b.value)) { container.innerHTML = '<p class="muted small">Todavía no hay datos para este gráfico.</p>'; return; }
  const max = Math.max(...bars.map(b => b.value), 0) || 1;
  container.innerHTML = `<div class="bars" role="list">${bars.map(b => `
    <div class="bar-row" role="listitem"><span class="bar-lbl">${esc(b.label)}</span>
    <span class="bar-track"><span class="bar-fill" style="width:${(b.value / max) * 100}%"></span></span>
    <span class="bar-val">${fmt ? fmt(b.value) : fmtNum(b.value) + (unit ? ' ' + unit : '')}</span></div>`).join('')}</div>`;
}
