import { S, save, remove } from '../state.js';
import { field, readForm, toast, confirmDialog, sheet, emptyState } from '../ui.js';
import { icon } from '../icons.js';
import { esc, uid, fmtDate, fmtNum, todayKey, diffDays, fmtDateTime } from '../util.js';
import { latestValues, series } from '../water.js';
import { refresh } from '../actions.js';

export const WATER_TYPES = [['recarga', 'Recarga de agua'], ['retrolavado', 'Retrolavado'], ['desagote_parcial', 'Desagote parcial'], ['renovacion', 'Renovación parcial de agua'], ['llenado', 'Llenado inicial'], ['otro', 'Otro']];
const TL = Object.fromEntries(WATER_TYPES);

export function waterStats() {
  const ev = [...S.waterEvents].sort((a, b) => a.date.localeCompare(b.date));
  const today = todayKey();
  const fill = S.settings.pool.fillDate;
  const partial = ev.filter(e => e.type === 'desagote_parcial' || e.type === 'renovacion');
  const bw = ev.filter(e => e.type === 'retrolavado');
  const bwKnown = bw.filter(e => typeof e.liters === 'number');
  const span = bw.length >= 2 ? diffDays(bw[0].date, bw[bw.length - 1].date) : null;
  return {
    daysSinceFill: fill && fill <= today ? diffDays(fill, today) : null,
    daysSincePartial: partial.length ? diffDays(partial[partial.length - 1].date, today) : null,
    backwashes: bw.length,
    backwashEvery: span && bw.length > 1 ? span / (bw.length - 1) : null,
    backwashLitersKnown: bwKnown.reduce((s, e) => s + e.liters, 0),
    backwashLitersCount: bwKnown.length,
    lastBackwash: bw.length ? bw[bw.length - 1].date : null
  };
}

export async function render(el) {
  const st = waterStats();
  const latest = latestValues(S.measurements);
  const s = S.settings;
  const warns = [];
  if (latest.cya && latest.cya.value > s.safety.cyaMax) warns.push(`El ácido cianúrico (${fmtNum(latest.cya.value)} ppm) supera el máximo configurado de ${fmtNum(s.safety.cyaMax)} ppm. Como no se elimina con productos, podría ser necesaria una renovación parcial del agua.`);
  if (latest.ch && s.ranges.ch.max != null && latest.ch.value > s.ranges.ch.max) warns.push(`La dureza cálcica (${fmtNum(latest.ch.value)} ppm) supera el máximo configurado. Podría ser necesaria una renovación parcial del agua: consultá las especificaciones de la pileta y los equipos.`);
  if (latest.cc && s.ranges.cc.max != null && latest.cc.value > s.ranges.cc.max * 2) warns.push('El cloro combinado se mantiene alto. Si persiste después de la cloración de choque, consultá a un profesional.');
  const cya = series(S.measurements, 'cya').slice(-6), ch = series(S.measurements, 'ch').slice(-6);
  const ev = [...S.waterEvents].sort((a, b) => b.date.localeCompare(a.date));
  el.innerHTML = `<header class="page-head"><h1>Conservación del agua</h1><p class="sub">Seguimiento para cuidar el agua todo el año y evitar renovaciones innecesarias.</p></header>
  <section class="card"><div class="stats4">
    <div><span class="st-l">Días desde el llenado</span><strong>${st.daysSinceFill ?? '—'}</strong></div>
    <div><span class="st-l">Días desde el último recambio parcial</span><strong>${st.daysSincePartial ?? 'Sin recambios'}</strong></div>
    <div><span class="st-l">Retrolavados registrados</span><strong>${st.backwashes}</strong></div>
    <div><span class="st-l">Frecuencia de retrolavado</span><strong>${st.backwashEvery ? 'cada ' + fmtNum(st.backwashEvery, 0) + ' días' : '—'}</strong></div></div>
    <p class="small muted">${st.backwashLitersCount ? `Agua usada en los ${st.backwashLitersCount} retrolavados con litros registrados: ${fmtNum(st.backwashLitersKnown)} L.` : 'Para estimar el agua usada en retrolavados, registrá los litros cuando los conozcas.'} RomiPool no calcula agua ahorrada.</p></section>
  ${warns.length ? `<section class="card"><h2 class="h-ic">${icon('alert')}Atención</h2><ul class="alert-list">${warns.map(w => `<li>${icon('alert')}<span>${esc(w)}</span></li>`).join('')}</ul></section>` : ''}
  <section class="card"><h2>Estabilizante y dureza</h2>
    <p><strong>Ácido cianúrico:</strong> ${cya.length ? cya.map(p => `${fmtNum(p.value)} (${fmtDate(p.ts.slice(0, 10))})`).join(' → ') : 'sin mediciones'}</p>
    <p><strong>Dureza cálcica:</strong> ${ch.length ? ch.map(p => `${fmtNum(p.value)} (${fmtDate(p.ts.slice(0, 10))})`).join(' → ') : 'sin mediciones'}</p>
    <p class="small muted">Ambos parámetros tienden a acumularse con el tiempo y solo bajan al renovar parte del agua.</p></section>
  <button type="button" class="btn primary block" data-new>${icon('plus')}<span>Registrar movimiento de agua</span></button>
  <section class="card"><h2>Registro</h2>${ev.length ? `<ul class="simple">${ev.map(e => `<li data-id="${e.id}"><span><strong>${esc(TL[e.type] || e.type)}</strong> · ${fmtDate(e.date)}${typeof e.liters === 'number' ? ` · ${fmtNum(e.liters)} L` : ''}<br><span class="small muted">${esc(e.reason || '')}${e.coverState ? ' · Cobertor: ' + esc(e.coverState) : ''}</span></span><button type="button" class="icon-btn" data-del aria-label="Eliminar">${icon('trash')}</button></li>`).join('')}</ul>` : emptyState('Sin movimientos registrados.')}</section>
  <section class="card"><h2>Estrategias para conservar el agua</h2><ul>
    <li>Pasar el barrefondo en modo filtrado cuando sea posible.</li><li>Hacer retrolavados solo cuando la presión del filtro lo indique.</li>
    <li>Controlar el estabilizante: medirlo antes de agregar y no superar el rango objetivo.</li><li>Mantener el cloro libre y el pH dentro de rango para evitar algas.</li>
    <li>Usar cobertor cuando no se use la pileta: reduce evaporación y suciedad.</li><li>Limpiar de forma preventiva (hojas, skimmer, cepillado).</li><li>Mantener la pileta llena y con controles durante el invierno.</li></ul>
    <p class="small muted">Conservar el agua por tiempo indefinido no está garantizado: algunos parámetros acumulativos pueden requerir una renovación parcial.</p></section>`;
  el.querySelector('[data-new]').onclick = () => eventForm();
  el.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    const e = S.waterEvents.find(x => x.id === b.closest('li').dataset.id);
    if (!await confirmDialog('¿Eliminar este registro?', { ok: 'Eliminar', danger: true })) return;
    await remove('waterEvents', e.id); refresh();
    toast('Registro eliminado.', { undo: async () => { await save('waterEvents', e); refresh(); } });
  });
}

export async function eventForm(preset = {}) {
  await sheet({
    title: 'Movimiento de agua',
    body: `<form id="wf" novalidate>
      <div class="row2">${field({ name: 'type', label: 'Tipo', options: WATER_TYPES, value: preset.type || 'retrolavado' })}${field({ name: 'date', label: 'Fecha', type: 'date', value: todayKey(), required: true })}</div>
      ${field({ name: 'liters', label: 'Litros estimados (si los conocés)', decimal: true, unit: 'L' })}
      ${field({ name: 'reason', label: 'Motivo', placeholder: 'Ej.: presión del filtro alta' })}
      ${field({ name: 'coverState', label: 'Estado del cobertor (opcional)', options: ['', 'Sin cobertor', 'Bueno', 'Con desgaste', 'Dañado'] })}
      ${field({ name: 'notes', label: 'Observaciones', type: 'textarea' })}</form>`,
    actions: `<button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn primary" data-save>Guardar</button>`,
    onMount: (d) => d.querySelector('[data-save]').onclick = async () => {
      const { values, ok } = readForm(d.querySelector('#wf'), { ranges: { liters: { min: 0, max: 1e7 } } });
      if (!ok) return;
      await save('waterEvents', { id: uid('we'), ...values, typeLabel: TL[values.type] });
      d.finish(true); toast('Registro guardado.'); refresh();
    }
  });
}
