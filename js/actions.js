// Acciones compartidas entre pantallas: mediciones, aplicaciones de productos, estados de tareas, alertas.
import { S, save, remove, setTaskStatus, savePhoto, getPhoto, deletePhoto } from './state.js';
import { sheet, field, readForm, toast, confirmDialog, compressImage, checkbox } from './ui.js';
import { PARAMS } from './water.js';
import { seasonOf, esc, todayKey, nowHM, instantFrom, keyOfISO, hmOfISO, addDays, fmtDate, fmtNum, isValidHM, uid, hmToMin, minToHM, diffDays } from './util.js';
import { convert, sameFamily, UNIT_KEYS, UNITS } from './calc.js';
import { PRODUCT_TYPES } from './seed.js';
import { icon } from './icons.js';

export const refresh = () => window.dispatchEvent(new Event('romipool:refresh'));

// ---------- Mediciones ----------
export async function openMeasurementForm(existing = null, { only = null } = {}) {
  const m = existing || {};
  const date = m.ts ? keyOfISO(m.ts) : todayKey();
  const time = m.ts ? hmOfISO(m.ts) : nowHM();
  // Se muestran los parámetros que medís (Configuración); el resto queda plegado. Si la medición ya tiene un valor, se muestra igual.
  const mine = S.settings.measureKeys || PARAMS.map(p => p.key);
  const keys = only || mine;
  const has = (k) => m[k] !== undefined && m[k] !== null && m[k] !== '';
  const shown = PARAMS.filter(p => keys.includes(p.key) || has(p.key));
  const hidden = PARAMS.filter(p => !shown.includes(p));
  const pu = S.settings.pool.pressureUnit || 'kg/cm²';
  const renderParam = (p) => p.options
    ? field({ name: p.key, label: p.label, value: m[p.key] ?? '', options: [['', 'Sin registrar'], ...p.options] })
    : field({ name: p.key, label: p.label, value: m[p.key] ?? '', decimal: true, unit: p.key === 'pressure' ? pu : p.unit, placeholder: p.key === 'ph' ? 'Ej.: 7,4' : '' });
  const body = `
    <form id="mform" novalidate>
      <p class="muted small">Completá solo lo que mediste. Ningún campo es obligatorio salvo la fecha y la hora.</p>
      <div class="row2">${field({ name: 'date', label: 'Fecha', type: 'date', value: date, required: true })}${field({ name: 'time', label: 'Hora', type: 'time', value: time, required: true })}</div>
      ${shown.map(renderParam).join('')}
      ${hidden.length ? `<details class="more"><summary>Otros parámetros (los que no medís habitualmente)</summary>${hidden.map(renderParam).join('')}</details>` : ''}
      ${field({ name: 'notes', label: 'Observaciones', type: 'textarea', value: m.notes || '' })}
      <div class="field"><label>Fotografías (opcional)</label>
        <div class="photos" id="mphotos"></div>
        <label class="btn ghost small-btn">${icon('camera')}<span>Agregar foto</span><input type="file" accept="image/*" id="mphoto" hidden multiple></label>
        <p class="hint">Las fotos se comprimen antes de guardarse para ocupar menos espacio.</p></div>
    </form>`;
  const photoIds = [...(m.photoIds || [])];
  const added = [];
  return sheet({
    title: existing ? 'Editar medición' : 'Registrar medición', body,
    actions: `<button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn primary" data-save>Guardar medición</button>`,
    onMount: (d) => {
      const box = d.querySelector('#mphotos');
      const drawPhotos = () => renderPhotoStrip(box, photoIds, (id) => { photoIds.splice(photoIds.indexOf(id), 1); drawPhotos(); });
      drawPhotos();
      d.querySelector('#mphoto').onchange = async (e) => {
        for (const file of e.target.files) {
          try { const blob = await compressImage(file); const id = await savePhoto(blob); photoIds.push(id); added.push(id); }
          catch (err) { toast(err.message, { kind: 'error' }); }
        }
        e.target.value = ''; drawPhotos();
      };
      d.querySelector('[data-close]').addEventListener('click', () => added.forEach(deletePhoto));
      d.querySelector('[data-save]').onclick = async () => {
        const form = d.querySelector('#mform');
        const ranges = Object.fromEntries(PARAMS.filter(p => p.num).map(p => [p.key, { min: p.min, max: p.max }]));
        const { values, ok } = readForm(form, { ranges });
        if (!ok) return;
        if (!isValidHM(values.time)) { toast('La hora no es válida.', { kind: 'error' }); return; }
        const rec = { ...(existing || {}), ts: instantFrom(values.date, values.time).toISOString(), notes: values.notes, photoIds };
        let any = !!values.notes || photoIds.length > 0;
        for (const p of PARAMS) {
          const v = values[p.key];
          if (v === null || v === '' || v === undefined) delete rec[p.key];
          else { rec[p.key] = v; any = true; }
        }
        if (!any) { toast('Registrá al menos un valor, una observación o una foto.', { kind: 'error' }); return; }
        if (existing) for (const id of existing.photoIds || []) if (!photoIds.includes(id)) await deletePhoto(id);
        await save('measurements', rec);
        d.finish(rec);
        toast(existing ? 'Medición actualizada.' : 'Medición guardada.');
        refresh();
      };
    }
  });
}

export async function renderPhotoStrip(box, ids, onRemove) {
  box.innerHTML = '';
  for (const id of ids) {
    const ph = await getPhoto(id);
    if (!ph?.blob) continue;
    const url = URL.createObjectURL(ph.blob);
    const fig = document.createElement('div');
    fig.className = 'thumb';
    fig.innerHTML = `<img src="${url}" alt="Foto registrada">${onRemove ? `<button type="button" class="thumb-x" aria-label="Quitar foto">${icon('close')}</button>` : ''}`;
    if (onRemove) fig.querySelector('button').onclick = () => onRemove(id);
    box.appendChild(fig);
  }
}

export async function deleteMeasurement(m) {
  if (!await confirmDialog('¿Eliminar esta medición?', { ok: 'Eliminar', danger: true, detail: 'Podés deshacerlo durante unos segundos.' })) return;
  await remove('measurements', m.id);
  refresh();
  toast('Medición eliminada.', { undo: async () => { await save('measurements', m); refresh(); } });
}

// ---------- Inventario y aplicaciones ----------
export function productAlerts() {
  const today = todayKey();
  const out = [];
  for (const p of S.products) {
    if (p.archived) continue;
    if (typeof p.qty === 'number' && p.qty <= 0) out.push({ kind: 'agotado', p, text: `${p.name}: agotado` });
    else if (typeof p.minQty === 'number' && typeof p.qty === 'number' && p.qty <= p.minQty) out.push({ kind: 'bajo', p, text: `${p.name}: stock bajo (${fmtNum(p.qty)} ${p.unit})` });
    if (p.expiry) {
      const dd = diffDays(today, p.expiry);
      if (dd < 0) out.push({ kind: 'vencido', p, text: `${p.name}: vencido el ${fmtDate(p.expiry)}` });
      else if (dd <= 30) out.push({ kind: 'vence', p, text: `${p.name}: vence el ${fmtDate(p.expiry)}` });
    }
  }
  return out;
}

export async function adjustStock(product, deltaQty, deltaUnit, reason, refId = null) {
  const q = convert(deltaQty, deltaUnit, product.unit);
  if (q === null) throw new Error(`No se puede convertir ${deltaUnit} a ${product.unit}.`);
  product.qty = Math.round(((product.qty || 0) + q) * 1000) / 1000;
  await save('products', product);
  await save('stockMoves', { id: uid('mv'), productId: product.id, ts: new Date().toISOString(), qty: q, unit: product.unit, reason, refId });
  await maybeAddToShopping(product);
}

export async function maybeAddToShopping(product) {
  if (!product.autoShopping) return;
  if (typeof product.minQty !== 'number' || product.qty > product.minQty) return;
  const exists = S.shopping.some(s => s.productId === product.id && s.status === 'pendiente');
  if (exists) return;
  await save('shopping', { name: product.name, category: 'imprescindible', qty: 1, unit: 'unidad', priceEst: product.price ?? null, pricePaid: null, link: product.link || '', place: product.place || '', priority: 'alta', status: 'pendiente', note: 'Agregado automáticamente por stock bajo', productId: product.id, productType: product.type, createdAt: new Date().toISOString() });
  toast(`${product.name} se agregó a la lista de compras por stock bajo.`);
}

/** Registrar la aplicación de un producto. preset: { productType, qty, unit, reason, calcNote } */
export async function openApplicationForm(preset = {}) {
  const prods = S.products.filter(p => !p.archived);
  const matching = preset.productType ? prods.filter(p => p.type === preset.productType) : prods;
  const opts = [['', 'Sin vincular al inventario'], ...prods.map(p => [p.id, `${p.name}${p.brand ? ' · ' + p.brand : ''} (${fmtNum(p.qty)} ${p.unit})`])];
  const sel = preset.productId || matching[0]?.id || '';
  const body = `<form id="aform" novalidate>
    ${preset.calcNote ? `<div class="note info">${icon('calc')}<p>${esc(preset.calcNote)}</p></div>` : ''}
    <div class="row2">${field({ name: 'date', label: 'Fecha', type: 'date', value: todayKey(), required: true })}${field({ name: 'time', label: 'Hora', type: 'time', value: nowHM(), required: true })}</div>
    ${field({ name: 'productId', label: 'Producto del inventario', options: opts, value: sel, hint: prods.length ? '' : 'Todavía no cargaste productos en el inventario. Igual podés registrar la aplicación.' })}
    ${field({ name: 'productName', label: 'Nombre del producto (si no está en el inventario)', value: preset.productName || (preset.productType ? PRODUCT_TYPES[preset.productType] : '') })}
    <div class="row2">${field({ name: 'qty', label: 'Cantidad aplicada', decimal: true, required: true, value: preset.qty != null ? Math.round(preset.qty * 100) / 100 : '' })}${field({ name: 'unit', label: 'Unidad', options: UNIT_KEYS.map(u => [u, UNITS[u].label]), value: preset.unit || 'L' })}</div>
    ${field({ name: 'reason', label: 'Motivo', value: preset.reason || '', placeholder: 'Ej.: subir cloro libre' })}
    ${checkbox({ name: 'deduct', label: 'Descontar la cantidad del inventario', checked: true })}
    ${field({ name: 'notes', label: 'Observaciones', type: 'textarea', value: '' })}
    <div class="note warn">${icon('alert')}<p>Aplicá cada producto por separado, con el filtrado funcionando y siguiendo la etiqueta. Volvé a medir después del tiempo de espera indicado.</p></div>
  </form>`;
  return sheet({
    title: 'Registrar aplicación de producto', body,
    actions: `<button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn primary" data-save>Guardar aplicación</button>`,
    onMount: (d) => {
      d.querySelector('[data-save]').onclick = async () => {
        const { values, ok } = readForm(d.querySelector('#aform'), { ranges: { qty: { min: 0.0001, max: 100000 } } });
        if (!ok) return;
        const product = S.products.find(p => p.id === values.productId);
        if (!product && !values.productName) { toast('Elegí un producto o escribí su nombre.', { kind: 'error' }); return; }
        if (product && values.deduct && !sameFamily(values.unit, product.unit)) { toast(`La unidad elegida (${values.unit}) no es compatible con la del inventario (${product.unit}).`, { kind: 'error' }); return; }
        const app = {
          id: uid('ap'), ts: instantFrom(values.date, values.time).toISOString(), productId: product && values.deduct ? product.id : null,
          linkedProductId: product?.id || null, productName: product ? product.name : values.productName, productType: product?.type || preset.productType || 'otro',
          qty: values.qty, unit: values.unit, reason: values.reason, notes: values.notes
        };
        await save('applications', app);
        if (product && values.deduct) await adjustStock(product, -values.qty, values.unit, 'Aplicación', app.id);
        d.finish(app);
        toast('Aplicación registrada. Recordá volver a medir.');
        refresh();
      };
    }
  });
}

export async function deleteApplication(a) {
  if (!await confirmDialog('¿Eliminar esta aplicación?', { ok: 'Eliminar', danger: true, detail: a.productId ? 'La cantidad se devolverá al inventario.' : '' })) return;
  await remove('applications', a.id);
  const p = a.productId && S.products.find(x => x.id === a.productId);
  if (p) await adjustStock(p, a.qty, a.unit, 'Aplicación eliminada', a.id);
  refresh();
  toast('Aplicación eliminada.');
}

// ---------- Tareas ----------
export async function toggleTask(task) {
  const next = task.status === 'realizada' ? 'pendiente' : 'realizada';
  await setTaskStatus(task, next);
  refresh();
}

export async function openTaskMenu(task) {
  const body = `
    <p class="lead">${esc(task.title)}</p>
    <p class="muted small">${fmtDate(task.date)}${task.time ? ' · ' + task.time : ''}${task.notes ? ' · ' + esc(task.notes) : ''}</p>
    <div class="choice-list">
      <button type="button" class="choice" data-st="realizada">${icon('check')}<span>Realizada</span></button>
      <button type="button" class="choice" data-st="pendiente">${icon('circle')}<span>Pendiente</span></button>
      <button type="button" class="choice" data-st="pospuesta">${icon('clock')}<span>Pospuesta</span></button>
      <button type="button" class="choice" data-st="no_necesaria">${icon('minus')}<span>No necesaria</span></button>
    </div>
    <div id="extra"></div>
    ${task.measure ? `<button type="button" class="btn ghost block" data-measure>${icon('agua')}<span>Registrar medición</span></button>` : ''}`;
  return sheet({
    title: 'Estado de la tarea', body,
    onMount: (d) => {
      const extra = d.querySelector('#extra');
      d.querySelector('[data-measure]')?.addEventListener('click', async () => { d.finish(null); const m = await openMeasurementForm(null, { only: task.measure.split(',') }); if (m) { await setTaskStatus(task, 'realizada'); refresh(); } });
      d.querySelectorAll('[data-st]').forEach(b => b.onclick = async () => {
        const st = b.dataset.st;
        if (st === 'no_necesaria') {
          extra.innerHTML = `<form id="xf">${field({ name: 'reason', label: 'Motivo (opcional)', value: task.log?.reason || '', placeholder: 'Ej.: llovió y ya medí a la mañana' })}</form><button type="button" class="btn primary block" data-ok>Guardar como no necesaria</button>`;
          extra.querySelector('[data-ok]').onclick = async () => { const { values } = readForm(extra.querySelector('#xf')); await setTaskStatus(task, 'no_necesaria', { reason: values.reason }); d.finish(true); refresh(); };
          return;
        }
        if (st === 'pospuesta') {
          extra.innerHTML = `<form id="xf"><div class="row2">${field({ name: 'date', label: 'Nueva fecha', type: 'date', value: addDays(task.date, 1), required: true })}${field({ name: 'time', label: 'Hora', type: 'time', value: task.time || '09:00' })}</div></form><button type="button" class="btn primary block" data-ok>Posponer</button>`;
          extra.querySelector('[data-ok]').onclick = async () => {
            const { values, ok } = readForm(extra.querySelector('#xf'));
            if (!ok) return;
            const o = await save('oneoffs', { id: uid('oo'), date: values.date, time: values.time, title: task.title, category: task.category, measure: task.measure, notes: `Pospuesta desde el ${fmtDate(task.date)}`, origin: 'pospuesta' });
            await setTaskStatus(task, 'pospuesta', { postponedTo: o.date, reason: `Pospuesta al ${fmtDate(o.date)}` });
            d.finish(true); refresh(); toast(`Tarea pospuesta al ${fmtDate(o.date)}.`);
          };
          return;
        }
        await setTaskStatus(task, st);
        d.finish(true); refresh();
      });
    }
  });
}

/** Crea tareas puntuales a partir de pasos { offset, time, title }. */
export async function createOneoffs(steps, origin, suffix = '') {
  const base = todayKey();
  const now = nowHM();
  let n = 0;
  for (const s of steps) {
    let date = addDays(base, s.offset || 0);
    let time = s.time;
    if (time === 'atardecer') time = { verano: '20:00', otono: '19:00', invierno: '18:00', primavera: '19:30' }[seasonOf(date)];
    else if (time === 'ahora') time = now;
    else if (/^ahora\+\d+$/.test(time || '')) {
      const t = hmToMin(now) + 60 * +time.split('+')[1];
      if (t >= 24 * 60) { date = addDays(date, 1); time = minToHM(t - 24 * 60); } else time = minToHM(t);
    }
    await save('oneoffs', { id: uid('oo'), date, time: isValidHM(time) ? time : '', title: s.title + suffix, category: origin === 'diagnostico' ? 'seguimiento' : 'extra', origin });
    n++;
  }
  refresh();
  return n;
}

/** Conversión de días restantes de puesta en marcha. */
export function startupDay(key = todayKey()) {
  const f = S.settings.pool.fillDate;
  if (!f) return null;
  const d = diffDays(f, key);
  return d >= 0 && d <= 6 ? d + 1 : null;
}
