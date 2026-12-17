// Mis productos: dosis de etiqueta que usa el control de hoy para decir cuánto poner.
import { S, saveSettings, save } from '../state.js';
import { PRESETS, gelStatus } from '../quick.js';
import { field, readForm, checkbox, toast } from '../ui.js';
import { icon } from '../icons.js';
import { esc, todayKey, fmtDate } from '../util.js';

const UNITS = [['g', 'g'], ['kg', 'kg'], ['mL', 'mL'], ['L', 'L']];
const PER = [['1000', '1.000 L (1 m³)'], ['10000', '10.000 L'], ['20000', '20.000 L'], ['40000', '40.000 L'], ['50000', '50.000 L'], ['100000', '100.000 L (100 m³)']];

function presetSelect(kind) {
  const list = PRESETS[kind] || [];
  if (!list.length) return '';
  return `<div class="preset"><label class="small" for="pre_${kind}">Precargar desde una etiqueta conocida</label>
    <select id="pre_${kind}" data-preset="${kind}"><option value="">Elegir…</option>${list.map(p => `<option value="${p.id}">${esc(p.label)}</option>`).join('')}</select></div>`;
}

function phBlock(kind, title, p, verb) {
  const rows = [...(p.table || []), {}, {}, {}].slice(0, 3);
  return `<section class="card" data-kind="${kind}"><h2>${title}</h2>${presetSelect(kind)}
    ${field({ name: `${kind}_name`, label: 'Nombre del producto', value: p.name })}
    ${field({ name: `${kind}_mode`, label: 'Cómo indica la dosis la etiqueta', options: [['tabla', 'Con una tabla por rango de pH (mL por m³)'], ['efecto', `Una cantidad que ${verb} el pH tantas décimas`]], value: p.mode || 'efecto' })}
    <div data-mode="tabla">
      <p class="hint">Copiá cada fila de la tabla. Dejá vacío «Desde» o «Hasta» si la fila dice «debajo de» o «arriba de».</p>
      ${rows.map((r, i) => `<div class="row3">${field({ name: `${kind}_t${i}_min`, label: 'Desde pH', decimal: true, value: r.min })}${field({ name: `${kind}_t${i}_max`, label: 'Hasta pH', decimal: true, value: r.max })}${field({ name: `${kind}_t${i}_dose`, label: 'mL por m³', decimal: true, value: r.dose })}</div>`).join('')}
    </div>
    <div data-mode="efecto">
      <div class="row2">${field({ name: `${kind}_qty`, label: 'Cantidad', decimal: true, value: p.qty })}${field({ name: `${kind}_unit`, label: 'Unidad', options: UNITS, value: p.unit })}</div>
      ${field({ name: `${kind}_perL`, label: 'Cada', options: [['', 'Elegir…'], ...PER], value: p.perL != null ? String(p.perL) : '' })}
      ${field({ name: `${kind}_effect`, label: `Con esa dosis el pH ${verb === 'baja' ? 'baja' : 'sube'}`, decimal: true, value: p.effect, placeholder: 'Ej.: 0,1 o 0,2' })}
    </div>
    ${kind === 'phMinus' ? field({ name: 'phMinus_alkDose', label: 'Dosis para «Alcalinidad arriba de 120 ppm» (mL por m³), si la etiqueta la indica', decimal: true, value: p.alkDose }) : ''}
    ${field({ name: `${kind}_wait`, label: 'Cómo aplicarlo y cuánto esperar (según la etiqueta)', type: 'textarea', rows: 2, value: p.wait })}
    <p class="small muted" data-note></p></section>`;
}

export async function render(el) {
  const q = S.settings.quick;
  const g = gelStatus(q.gel, todayKey());
  const block = (kind, title, p, extra = '') => `<section class="card" data-kind="${kind}"><h2>${title}</h2>${presetSelect(kind)}
    ${field({ name: `${kind}_name`, label: 'Nombre del producto', value: p.name })}
    <p class="hint">Dosis de la etiqueta:</p>
    <div class="row2">${field({ name: `${kind}_qty`, label: 'Cantidad', decimal: true, value: p.qty })}${field({ name: `${kind}_unit`, label: 'Unidad', options: UNITS, value: p.unit })}</div>
    ${field({ name: `${kind}_perL`, label: 'Cada', options: [['', 'Elegir…'], ...PER], value: p.perL != null ? String(p.perL) : '' })}
    ${extra}
    ${field({ name: `${kind}_wait`, label: 'Cómo aplicarlo y cuánto esperar (según la etiqueta)', type: 'textarea', rows: 2, value: p.wait })}
    <p class="small muted" data-note></p></section>`;
  el.innerHTML = `<header class="page-head"><h1>Mis productos</h1><p class="sub">Con la dosis que dice cada etiqueta, el control de hoy calcula cuánto poner para tu pileta.</p></header>
  <section class="card note warn">${icon('alert')}<p>Algunos datos precargados salen de publicaciones de venta. Compará siempre con tu envase: si no coincide, corregilos.</p></section>
  <form id="mp" novalidate>
  ${block('chlorine', 'Cloro', q.chlorine, `
    ${field({ name: 'chlorine_freq', label: 'La etiqueta indica esa dosis', options: [['diaria', 'Todos los días'], ['semanal', 'Una vez por semana']], value: q.chlorine.freq })}
    ${field({ name: 'chlorine_pct', label: '% de cloro disponible (opcional, si figura en el envase)', decimal: true, value: q.chlorine.pct, unit: '%', hint: 'Si lo cargás, la cantidad se calcula exacta para llevar el cloro al objetivo. Si no, se usa la dosis de la etiqueta.' })}
    ${checkbox({ name: 'chlorine_stabilized', label: 'Es cloro estabilizado (aporta ácido cianúrico)', checked: !!q.chlorine.stabilized })}`)}
  ${phBlock('phMinus', 'Reductor de pH', q.phMinus, 'baja')}
  ${phBlock('phPlus', 'Elevador de pH', q.phPlus, 'sube')}
  ${block('algaecide', 'Alguicida', q.algaecide, field({ name: 'algaecide_strongQty', label: 'Cantidad para fuerte presencia de algas, solo si la etiqueta la indica (misma unidad y volumen)', decimal: true, value: q.algaecide.strongQty }))}
  <section class="card" data-kind="gel"><h2>Gel clarificador</h2>${presetSelect('gel')}
    ${field({ name: 'gel_name', label: 'Nombre', value: q.gel.name })}
    ${field({ name: 'gel_days', label: 'Cada cuántos días revisarlo', decimal: true, value: q.gel.days, unit: 'días' })}
    ${field({ name: 'gel_placed', label: 'Fecha en que pusiste el último', type: 'date', value: q.gel.placed })}
    <p class="small">${g.configured ? `${icon('clock', 'inline')} Te pregunta por el gel el ${fmtDate(g.check)}${g.left > 0 ? ` (faltan ${g.left} días)` : ' (ya corresponde)'}.` : 'Cargá los días y la fecha para que el control te pregunte cuándo revisarlo.'}</p>
    <p class="small muted" data-note></p>
  </section>
  <section class="card"><h2>Día del mantenimiento semanal</h2>
    ${field({ name: 'weeklyDay', label: 'Día', options: [['1', 'Lunes'], ['2', 'Martes'], ['3', 'Miércoles'], ['4', 'Jueves'], ['5', 'Viernes'], ['6', 'Sábado'], ['0', 'Domingo']], value: String(q.weeklyDay) })}
    <p class="hint">Cambia el día de todas las tareas semanales de las rutinas. El control de ese día te las pregunta.</p></section>
  <button type="submit" class="btn primary block sticky-save">${icon('check')}<span>Guardar</span></button>
  </form>`;
  const form = el.querySelector('#mp');
  const syncModes = () => el.querySelectorAll('[data-kind="phMinus"],[data-kind="phPlus"]').forEach(sec => {
    const m = sec.querySelector('select[name$="_mode"]').value;
    sec.querySelectorAll('[data-mode]').forEach(d => d.classList.toggle('hidden', d.dataset.mode !== m));
  });
  form.querySelectorAll('select[name$="_mode"]').forEach(s => s.onchange = syncModes);
  syncModes();
  el.querySelectorAll('[data-preset]').forEach(sel => sel.onchange = () => {
    const kind = sel.dataset.preset;
    const p = PRESETS[kind].find(x => x.id === sel.value);
    if (!p) return;
    const set = (n, v) => { const i = form.elements[`${kind}_${n}`]; if (!i) return; if (i.type === 'checkbox') i.checked = !!v; else i.value = v == null ? '' : String(v).replace('.', ','); };
    for (const k of ['name', 'qty', 'unit', 'perL', 'effect', 'strongQty', 'freq', 'wait', 'mode', 'days']) if (k in p) set(k, p[k]);
    if ('stabilized' in p) set('stabilized', p.stabilized);
    if (p.table) for (let i = 0; i < 3; i++) { const r = p.table[i] || {}; set(`t${i}_min`, r.min); set(`t${i}_max`, r.max); set(`t${i}_dose`, r.dose); }
    syncModes();
    sel.closest('[data-kind]').querySelector('[data-note]').textContent = p.note + ' Verificalo con tu envase.';
  });
  form.onsubmit = async (e) => {
    e.preventDefault();
    const { values, ok } = readForm(form, { ranges: { chlorine_pct: { min: 1, max: 100 }, gel_days: { min: 1, max: 365 } } });
    if (!ok) return;
    const num = (k) => values[k] === '' || values[k] === undefined ? null : values[k];
    const per = (k) => values[k] ? +values[k] : null;
    q.chlorine = { name: values.chlorine_name, qty: num('chlorine_qty'), unit: values.chlorine_unit, perL: per('chlorine_perL'), pct: num('chlorine_pct'), freq: values.chlorine_freq, stabilized: values.chlorine_stabilized, wait: values.chlorine_wait };
    for (const k of ['phMinus', 'phPlus']) {
      const table = [0, 1, 2].map(i => ({ min: num(`${k}_t${i}_min`), max: num(`${k}_t${i}_max`), dose: num(`${k}_t${i}_dose`) })).filter(r => r.min != null || r.max != null);
      q[k] = { name: values[`${k}_name`], mode: values[`${k}_mode`], qty: num(`${k}_qty`), unit: values[`${k}_mode`] === 'tabla' ? 'mL' : values[`${k}_unit`], perL: per(`${k}_perL`), effect: num(`${k}_effect`), table, alkDose: k === 'phMinus' ? num('phMinus_alkDose') : null, wait: values[`${k}_wait`] };
    }
    q.algaecide = { name: values.algaecide_name, qty: num('algaecide_qty'), unit: values.algaecide_unit, perL: per('algaecide_perL'), strongQty: num('algaecide_strongQty'), wait: values.algaecide_wait };
    const placedChanged = values.gel_placed !== q.gel.placed;
    q.gel = { name: values.gel_name || 'Gel clarificador', days: values.gel_days ? Math.round(values.gel_days) : null, placed: values.gel_placed || '', nextCheck: placedChanged ? '' : (q.gel.nextCheck || '') };
    const wd = +values.weeklyDay;
    if (wd !== q.weeklyDay) await moveWeekly(q.weeklyDay, wd);
    q.weeklyDay = wd;
    await saveSettings();
    toast('Mis productos guardados.');
    render(el);
  };
}

/** Pasa las tareas semanales (y las del primer día de cada mes) del día anterior al nuevo. */
async function moveWeekly(from, to) {
  for (const r of S.routines) {
    let changed = false;
    if (r.freq.type === 'weekly' && r.freq.days.length === 1 && r.freq.days[0] === from) { r.freq = { ...r.freq, days: [to] }; changed = true; }
    if (r.freq.type === 'monthlyNth' && r.freq.weekday === from) { r.freq = { ...r.freq, weekday: to }; changed = true; }
    if (changed) await save('routines', r);
  }
}
