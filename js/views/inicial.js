// Medición inicial: primera medición y productos que ya se pusieron, con día y hora.
import { S, save, saveSettings } from '../state.js';
import { field, readForm, toast, checkbox } from '../ui.js';
import { icon } from '../icons.js';
import { esc, todayKey, nowHM, instantFrom, uid, isValidHM, parseNum, fmtDate } from '../util.js';
import { UNIT_KEYS, UNITS, sameFamily } from '../calc.js';
import { PRODUCT_TYPES } from '../seed.js';
import { adjustStock } from '../actions.js';

let rows = null;

function productOptions() {
  const q = S.settings.quick;
  const names = new Map();
  const add = (name, type, unit) => { if (name && !names.has(name)) names.set(name, { type, unit }); };
  add(q.chlorine.name, 'cloro_granulado', q.chlorine.unit);
  add(q.phMinus.name, 'ph_menos', q.phMinus.unit || 'mL');
  add(q.phPlus.name, 'ph_mas', q.phPlus.unit || 'mL');
  add(q.algaecide.name, 'alguicida', q.algaecide.unit);
  add(q.gel.name, 'clarificador', 'unidad');
  for (const p of S.products) if (!p.archived && p.type !== 'reactivo') add(p.name, p.type, p.unit);
  return names;
}

export async function render(el) {
  const opts = productOptions();
  const fill = S.settings.pool.fillDate || todayKey();
  if (!rows) rows = [{ name: '', qty: '', unit: 'g', date: fill, time: '' }];
  el.innerHTML = `<header class="page-head"><h1>Medición inicial</h1><p class="sub">Registrá la primera medición de la pileta y los productos que ya pusiste, con el día y la hora.</p></header>
  <form id="ini" novalidate>
  <section class="card"><h2>Medición inicial</h2>
    <div class="row2">${field({ name: 'date', label: 'Fecha', type: 'date', value: fill, required: true })}${field({ name: 'time', label: 'Hora', type: 'time', value: nowHM(), required: true })}</div>
    <div class="row2">${field({ name: 'ph', label: 'pH', decimal: true })}${field({ name: 'cl', label: 'Cloro libre', decimal: true, unit: 'ppm' })}</div>
    <div class="row2">${field({ name: 'alk', label: 'Alcalinidad', decimal: true, unit: 'ppm' })}${field({ name: 'cya', label: 'Estabilizante', decimal: true, unit: 'ppm' })}</div>
    <div class="row2">${field({ name: 'temp', label: 'Temperatura', decimal: true })}${field({ name: 'tu', label: 'Unidad', options: [['C', '°C'], ['F', '°F']], value: 'C' })}</div>
    <div class="row2">${field({ name: 'tds', label: 'TDS', decimal: true, unit: 'ppm' })}${field({ name: 'ec', label: 'EC', decimal: true, unit: 'µS/cm' })}</div>
    <p class="hint">TDS y EC son del medidor blanco (sólidos disueltos y conductividad). Su «ppm» no es cloro.</p>
    ${field({ name: 'clarity', label: 'Transparencia', options: [['', 'Sin registrar'], 'Cristalina', 'Levemente turbia', 'Turbia', 'No se ve el fondo'] })}
    ${field({ name: 'notes', label: 'Observaciones', type: 'textarea', value: 'Medición inicial' })}
  </section>
  <section class="card"><h2>Productos que ya pusiste</h2>
    <p class="small muted">Una fila por cada vez que pusiste un producto.</p>
    <datalist id="prodnames">${[...opts.keys()].map(n => `<option value="${esc(n)}">`).join('')}</datalist>
    <div id="rows"></div>
    <button type="button" class="btn ghost small-btn" data-add>${icon('plus')}<span>Agregar otro producto</span></button>
    ${checkbox({ name: 'deduct', label: 'Descontar estas cantidades del stock', checked: false, hint: 'Dejalo sin marcar si el stock que cargaste ya es lo que te queda hoy.' })}
  </section>
  <button type="submit" class="btn primary block sticky-save">${icon('check')}<span>Guardar medición inicial</span></button>
  </form>`;
  const form = el.querySelector('#ini');
  const readRows = () => rows = [...el.querySelectorAll('.ini-row')].map(d => ({
    name: d.querySelector('[data-f=name]').value.trim(), qty: d.querySelector('[data-f=qty]').value.trim(), unit: d.querySelector('[data-f=unit]').value,
    date: d.querySelector('[data-f=date]').value, time: d.querySelector('[data-f=time]').value
  }));
  const box = el.querySelector('#rows');
  const drawRows = () => {
    box.innerHTML = rows.map((r, i) => rowHTML(r, i)).join('');
    box.querySelectorAll('[data-f=name]').forEach(inp => inp.onchange = () => {
      const o = opts.get(inp.value.trim());
      if (o && UNITS[o.unit]) inp.closest('.ini-row').querySelector('[data-f=unit]').value = o.unit;
    });
    box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { readRows(); rows.splice(+b.dataset.rm, 1); if (!rows.length) rows.push({ name: '', qty: '', unit: 'g', date: fill, time: '' }); drawRows(); });
  };
  drawRows();
  el.querySelector('[data-add]').onclick = () => { readRows(); rows.push({ name: '', qty: '', unit: 'g', date: rows[rows.length - 1]?.date || fill, time: '' }); drawRows(); };
  form.onsubmit = async (e) => {
    e.preventDefault();
    readRows();
    const { values, ok } = readForm(form, { ranges: { ph: { min: 0, max: 14 }, cl: { min: 0, max: 50 }, alk: { min: 0, max: 500 }, cya: { min: 0, max: 300 }, tds: { min: 0, max: 20000 }, ec: { min: 0, max: 40000 } } });
    if (!ok) return;
    if (!isValidHM(values.time)) { toast('La hora de la medición no es válida.', { kind: 'error' }); return; }
    const apps = [];
    for (const [i, r] of rows.entries()) {
      if (!r.name && !r.qty) continue;
      const q = parseNum(r.qty);
      if (!r.name || q === null || isNaN(q) || q <= 0) { toast(`Revisá la fila ${i + 1}: falta el producto o la cantidad.`, { kind: 'error' }); return; }
      if (!r.date) { toast(`Revisá la fila ${i + 1}: falta la fecha.`, { kind: 'error' }); return; }
      if (r.time && !isValidHM(r.time)) { toast(`Revisá la fila ${i + 1}: la hora no es válida.`, { kind: 'error' }); return; }
      apps.push({ ...r, qtyN: q });
    }
    const m = { id: uid('me'), ts: instantFrom(values.date, values.time).toISOString(), notes: values.notes || 'Medición inicial', initial: true };
    for (const k of ['ph', 'cl', 'alk', 'cya', 'tds', 'ec']) if (values[k] != null) m[k] = values[k];
    if (values.temp != null) m.temp = Math.round((values.tu === 'F' ? (values.temp - 32) * 5 / 9 : values.temp) * 10) / 10;
    if (values.clarity) m.clarity = values.clarity;
    await save('measurements', m);
    for (const a of apps) {
      const o = opts.get(a.name);
      const prod = S.products.find(p => !p.archived && p.name === a.name);
      const rec = { id: uid('ap'), ts: instantFrom(a.date, a.time || '12:00').toISOString(), productId: null, linkedProductId: prod?.id || null, productName: a.name, productType: o?.type || prod?.type || 'otro', qty: a.qtyN, unit: a.unit, reason: 'Registro inicial', notes: a.time ? '' : 'Hora no registrada' };
      if (values.deduct && prod && sameFamily(a.unit, prod.unit)) { await adjustStock(prod, -a.qtyN, a.unit, 'Registro inicial', rec.id); rec.productId = prod.id; }
      await save('applications', rec);
      if ((o?.type || prod?.type) === 'clarificador' && /gel/i.test(a.name) && (!S.settings.quick.gel.placed || a.date > S.settings.quick.gel.placed)) {
        S.settings.quick.gel.placed = a.date; S.settings.quick.gel.nextCheck = ''; await saveSettings();
      }
    }
    rows = null;
    toast(`Medición inicial guardada${apps.length ? ` con ${apps.length} ${apps.length === 1 ? 'producto' : 'productos'}` : ''}.`);
    location.hash = '#/hoy';
  };
}

function rowHTML(r, i) {
  return `<div class="ini-row">
    <div class="row-between"><strong class="small">Producto ${i + 1}</strong><button type="button" class="icon-btn" data-rm="${i}" aria-label="Quitar producto ${i + 1}">${icon('close')}</button></div>
    <div class="field"><label>Producto</label><div class="input-wrap"><input data-f="name" list="prodnames" value="${esc(r.name)}" placeholder="Ej.: Cloro granulado"></div></div>
    <div class="row2"><div class="field"><label>Cantidad</label><div class="input-wrap"><input data-f="qty" inputmode="decimal" value="${esc(r.qty)}"></div></div>
      <div class="field"><label>Unidad</label><div class="input-wrap"><select data-f="unit">${UNIT_KEYS.map(u => `<option value="${u}" ${u === r.unit ? 'selected' : ''}>${UNITS[u].label}</option>`).join('')}</select></div></div></div>
    <div class="row2"><div class="field"><label>Día</label><div class="input-wrap"><input data-f="date" type="date" value="${esc(r.date)}"></div></div>
      <div class="field"><label>Hora</label><div class="input-wrap"><input data-f="time" type="time" value="${esc(r.time)}"></div></div></div>
  </div>`;
}
