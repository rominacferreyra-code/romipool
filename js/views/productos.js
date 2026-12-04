import { S, save, remove, capacityL, savePhoto, deletePhoto } from '../state.js';
import { todayKey, fmtDate, fmtDateTime, fmtNum, fmtMoney, esc, uid, diffDays } from '../util.js';
import { icon } from '../icons.js';
import { sheet, field, readForm, toast, confirmDialog, emptyState, checkbox, compressImage } from '../ui.js';
import { PRODUCT_TYPES } from '../seed.js';
import { UNIT_KEYS, UNITS, chlorineLiquid, chlorineGranular, chlorineIncrease, manufacturerDose, bicarbonate, stabilizer, prettyQty } from '../calc.js';
import { latestValues } from '../water.js';
import { openApplicationForm, deleteApplication, adjustStock, productAlerts, refresh, renderPhotoStrip } from '../actions.js';

const TABS = [['inventario', 'Inventario', 'box'], ['compras', 'Compras', 'cart'], ['calculadora', 'Calculadora', 'calc'], ['aplicaciones', 'Aplicados', 'history']];

export async function render(el, params) {
  const tab = TABS.some(t => t[0] === params[0]) ? params[0] : 'inventario';
  el.innerHTML = `<header class="page-head"><p class="eyebrow">Inventario, compras y dosis</p><h1>Productos</h1></header>
    <nav class="seg scroll" aria-label="Secciones de productos">${TABS.map(([id, l, ic]) => `<a href="#/productos/${id}" role="tab" aria-selected="${id === tab}">${icon(ic)}<span>${l}</span></a>`).join('')}</nav>
    <div id="sub"></div>`;
  const sub = el.querySelector('#sub');
  if (tab === 'inventario') renderInventory(sub);
  if (tab === 'compras') renderShopping(sub);
  if (tab === 'calculadora') renderCalculator(sub);
  if (tab === 'aplicaciones') renderApplications(sub);
}

// ================= INVENTARIO =================
function renderInventory(el) {
  const alerts = productAlerts();
  const prods = S.products.filter(p => !p.archived).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  el.innerHTML = `
    <button type="button" class="btn primary block" data-new>${icon('plus')}<span>Agregar producto</span></button>
    ${alerts.length ? `<section class="card"><h2 class="h-ic">${icon('alert')}Alertas</h2><ul class="alert-list">${alerts.map(a => `<li>${icon(a.kind === 'vence' ? 'clock' : 'alert')}<span>${esc(a.text)}</span></li>`).join('')}</ul></section>` : ''}
    ${prods.length ? `<ul class="cards">${prods.map(p => {
      const al = alerts.filter(a => a.p.id === p.id);
      return `<li class="card prod" data-id="${p.id}">
        <div class="row-between"><div><h3>${esc(p.name)}</h3><p class="small muted">${esc([p.brand, PRODUCT_TYPES[p.type], p.concentration].filter(Boolean).join(' · '))}</p></div>
        <div class="stock"><strong>${fmtNum(p.qty)}</strong> ${esc(p.unit)}</div></div>
        ${al.length ? `<p class="badges">${al.map(a => `<span class="badge st-${a.kind === 'vence' ? 'bajo' : 'atencion'}">${icon(a.kind === 'vence' ? 'clock' : 'alert')}<span>${{ agotado: 'Agotado', bajo: 'Stock bajo', vencido: 'Vencido', vence: 'Próximo a vencer' }[a.kind]}</span></span>`).join('')}</p>` : ''}
        <p class="small muted">Mínimo: ${p.minQty != null ? fmtNum(p.minQty) + ' ' + esc(p.unit) : 'sin definir'}${p.expiry ? ' · Vence: ' + fmtDate(p.expiry) : ''}</p>
        <div class="btn-row"><button type="button" class="btn ghost small-btn" data-adj>${icon('edit')}<span>Corregir stock</span></button><button type="button" class="btn ghost small-btn" data-edit>Editar</button><button type="button" class="btn ghost small-btn" data-hist>Consumo</button></div>
      </li>`;
    }).join('')}</ul>` : emptyState('Todavía no cargaste productos. Cuando compres algo de la lista, podés pasarlo al inventario.')}`;
  el.querySelector('[data-new]').onclick = () => productForm();
  el.querySelectorAll('.prod').forEach(li => {
    const p = S.products.find(x => x.id === li.dataset.id);
    li.querySelector('[data-edit]').onclick = () => productForm(p);
    li.querySelector('[data-adj]').onclick = () => adjustForm(p);
    li.querySelector('[data-hist]').onclick = () => consumption(p);
  });
}

export async function productForm(p = null, preset = {}) {
  const x = p || { type: 'otro', unit: 'L', qty: 0, autoShopping: true, ...preset };
  const photoIds = [...(x.photoIds || [])];
  return sheet({
    title: p ? 'Editar producto' : 'Nuevo producto',
    body: `<form id="pf" novalidate>
      ${field({ name: 'name', label: 'Nombre', value: x.name, required: true })}
      <div class="row2">${field({ name: 'brand', label: 'Marca', value: x.brand })}${field({ name: 'type', label: 'Tipo de producto', options: Object.entries(PRODUCT_TYPES), value: x.type })}</div>
      <div class="row2">${field({ name: 'qty', label: 'Cantidad disponible', decimal: true, value: x.qty, required: true })}${field({ name: 'unit', label: 'Unidad', options: UNIT_KEYS.map(u => [u, UNITS[u].label]), value: x.unit })}</div>
      ${field({ name: 'presentation', label: 'Presentación', value: x.presentation, placeholder: 'Ej.: bidón de 5 L' })}
      ${field({ name: 'minQty', label: 'Nivel mínimo de stock', decimal: true, value: x.minQty, hint: 'Cuando la cantidad llegue a este valor, se muestra una alerta.' })}
      ${checkbox({ name: 'autoShopping', label: 'Agregar a la lista de compras al llegar al mínimo', checked: x.autoShopping !== false })}
      <fieldset class="fs"><legend>Concentración y dosis (para la calculadora)</legend>
        ${field({ name: 'concentration', label: 'Concentración (texto de la etiqueta)', value: x.concentration, placeholder: 'Ej.: 80 g/L de cloro activo' })}
        <div class="row2">${field({ name: 'concValue', label: 'Principio activo', decimal: true, value: x.concValue })}${field({ name: 'concUnit', label: 'Unidad', options: [['', '—'], ['gl', 'g/L'], ['pv', '% p/v'], ['pp', '% p/p (en masa)']], value: x.concUnit || '' })}</div>
        ${field({ name: 'density', label: 'Densidad (g/mL), solo si la concentración es % p/p', decimal: true, value: x.density })}
        <p class="hint">Dosis del fabricante: «cantidad cada volumen de agua (para cambiar tantas unidades)».</p>
        <div class="row2">${field({ name: 'doseQty', label: 'Cantidad', decimal: true, value: x.doseQty })}${field({ name: 'doseUnit', label: 'Unidad', options: [['', '—'], ...UNIT_KEYS.map(u => [u, UNITS[u].label])], value: x.doseUnit || '' })}</div>
        <div class="row2">${field({ name: 'perVolume', label: 'Cada', decimal: true, value: x.perVolume })}${field({ name: 'perVolumeUnit', label: 'Volumen', options: [['m3', 'm³'], ['L', 'litros']], value: x.perVolumeUnit || 'm3' })}</div>
        ${field({ name: 'effect', label: 'Cambio que produce esa dosis (si la etiqueta lo indica)', decimal: true, value: x.effect, placeholder: 'Ej.: 0,2 (de pH) o 10 (ppm)' })}
      </fieldset>
      <div class="row2">${field({ name: 'buyDate', label: 'Fecha de compra', type: 'date', value: x.buyDate })}${field({ name: 'expiry', label: 'Vencimiento', type: 'date', value: x.expiry })}</div>
      <div class="row2">${field({ name: 'price', label: 'Precio', decimal: true, value: x.price, unit: '$' })}${field({ name: 'place', label: 'Lugar de compra', value: x.place })}</div>
      ${field({ name: 'link', label: 'Enlace de compra', type: 'url', value: x.link })}
      ${field({ name: 'instructions', label: 'Instrucciones del fabricante', type: 'textarea', value: x.instructions })}
      <div class="field"><label>Fotografía</label><div class="photos" id="pphotos"></div>
        <label class="btn ghost small-btn">${icon('camera')}<span>Agregar foto</span><input type="file" accept="image/*" id="pphoto" hidden></label></div>
      </form>
      ${p ? `<button type="button" class="btn danger ghost block" data-del>${icon('trash')}<span>Eliminar producto</span></button>` : ''}`,
    actions: `<button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn primary" data-save>Guardar</button>`,
    onMount: (d) => {
      const box = d.querySelector('#pphotos');
      const draw = () => renderPhotoStrip(box, photoIds, (id) => { photoIds.splice(photoIds.indexOf(id), 1); draw(); });
      draw();
      d.querySelector('#pphoto').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { photoIds.push(await savePhoto(await compressImage(f))); draw(); } catch (err) { toast(err.message, { kind: 'error' }); } };
      d.querySelector('[data-del]')?.addEventListener('click', async () => {
        if (!await confirmDialog(`¿Eliminar «${p.name}» del inventario?`, { ok: 'Eliminar', danger: true, detail: 'El historial de aplicaciones se conserva.' })) return;
        await remove('products', p.id); d.finish(true); refresh();
        toast('Producto eliminado.', { undo: async () => { await save('products', p); refresh(); } });
      });
      d.querySelector('[data-save]').onclick = async () => {
        const { values, ok } = readForm(d.querySelector('#pf'), { ranges: { qty: { min: 0, max: 1e6 } } });
        if (!ok) return;
        const rec = { ...(p || {}), ...values, photoIds, typeLabel: PRODUCT_TYPES[values.type] };
        if (!p) rec.id = uid('pr');
        await save('products', rec);
        if (!p && rec.qty > 0) await save('stockMoves', { id: uid('mv'), productId: rec.id, ts: new Date().toISOString(), qty: rec.qty, unit: rec.unit, reason: 'Alta en inventario' });
        d.finish(rec); toast('Producto guardado.'); refresh();
      };
    }
  });
}

async function adjustForm(p) {
  await sheet({
    title: 'Corregir stock',
    body: `<p><strong>${esc(p.name)}</strong>: ${fmtNum(p.qty)} ${esc(p.unit)} registrados.</p>
      <form id="af" novalidate>${field({ name: 'qty', label: 'Cantidad real disponible', decimal: true, value: p.qty, unit: p.unit, required: true })}${field({ name: 'reason', label: 'Motivo', value: 'Corrección manual' })}</form>`,
    actions: `<button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn primary" data-save>Guardar</button>`,
    onMount: (d) => d.querySelector('[data-save]').onclick = async () => {
      const { values, ok } = readForm(d.querySelector('#af'), { ranges: { qty: { min: 0, max: 1e6 } } });
      if (!ok) return;
      await adjustStock(p, values.qty - (p.qty || 0), p.unit, values.reason || 'Corrección manual');
      d.finish(true); toast('Stock actualizado.'); refresh();
    }
  });
}

async function consumption(p) {
  const moves = S.stockMoves.filter(m => m.productId === p.id).sort((a, b) => b.ts.localeCompare(a.ts));
  await sheet({
    title: `Consumo: ${p.name}`,
    body: moves.length ? `<ul class="simple">${moves.map(m => `<li><span>${fmtDateTime(m.ts)} · ${esc(m.reason)}</span><strong>${m.qty > 0 ? '+' : ''}${fmtNum(m.qty)} ${esc(m.unit)}</strong></li>`).join('')}</ul>` : emptyState('Sin movimientos registrados.')
  });
}

// ================= COMPRAS =================
const CATS = [['imprescindible', 'Imprescindibles'], ['recomendado', 'Recomendados'], ['opcional', 'Opcionales'], ['futuro', 'Compras futuras']];
const SH_ST = { pendiente: ['circle', 'Pendiente'], comprado: ['check', 'Comprado'], instaladores: ['box', 'Incluido por los instaladores'], no_necesario: ['minus', 'No necesario'] };
let shFilter = 'todos';

function renderShopping(el) {
  const items = S.shopping;
  const active = items.filter(i => i.status !== 'no_necesario' && i.status !== 'instaladores');
  const budget = active.reduce((s, i) => s + (i.priceEst || 0) * (i.qty || 1), 0);
  const spent = items.filter(i => i.status === 'comprado').reduce((s, i) => s + (i.pricePaid || 0), 0);
  const pendingAmt = items.filter(i => i.status === 'pendiente').reduce((s, i) => s + (i.priceEst || 0) * (i.qty || 1), 0);
  const nBought = items.filter(i => i.status === 'comprado').length;
  const nPending = items.filter(i => i.status === 'pendiente').length;
  const noPrice = items.filter(i => i.status === 'pendiente' && i.priceEst == null).length;
  const shown = items.filter(i => shFilter === 'todos' || i.status === shFilter);
  el.innerHTML = `
    <section class="card"><div class="stats4">
      <div><span class="st-l">Presupuesto estimado</span><strong>${fmtMoney(budget)}</strong></div>
      <div><span class="st-l">Gasto realizado</span><strong>${fmtMoney(spent)}</strong></div>
      <div><span class="st-l">Gasto pendiente</span><strong>${fmtMoney(pendingAmt)}</strong></div>
      <div><span class="st-l">Comprados / pendientes</span><strong>${nBought} / ${nPending}</strong></div></div>
      ${noPrice ? `<p class="small muted">${noPrice} productos pendientes no tienen precio estimado y no suman al presupuesto.</p>` : ''}</section>
    <button type="button" class="btn primary block" data-new>${icon('plus')}<span>Agregar a la lista</span></button>
    <div class="seg scroll" aria-label="Filtrar">${[['todos', 'Todos'], ['pendiente', 'Pendientes'], ['comprado', 'Comprados'], ['instaladores', 'De instaladores'], ['no_necesario', 'No necesarios']].map(([v, l]) => `<button type="button" aria-selected="${v === shFilter}" data-f="${v}">${l}</button>`).join('')}</div>
    ${CATS.map(([cat, label]) => {
      const list = shown.filter(i => i.category === cat).sort((a, b) => ({ alta: 0, media: 1, baja: 2 }[a.priority] - { alta: 0, media: 1, baja: 2 }[b.priority]));
      if (!list.length) return '';
      return `<section class="card"><h2>${label}</h2><ul class="shop">${list.map(i => `
        <li class="sh st-${i.status}" data-id="${i.id}">
          <button type="button" class="task-check" role="checkbox" aria-checked="${i.status === 'comprado'}" aria-label="Marcar «${esc(i.name)}» como comprado" data-toggle>${icon(SH_ST[i.status][0])}</button>
          <button type="button" class="task-body" data-edit><span class="task-title">${esc(i.name)}</span>
            <span class="task-meta"><strong>${SH_ST[i.status][1]}</strong> · Prioridad ${esc(i.priority)} · Cant. ${fmtNum(i.qty)}${i.priceEst != null ? ' · Est. ' + fmtMoney(i.priceEst) : ''}${i.pricePaid != null ? ' · Pagado ' + fmtMoney(i.pricePaid) : ''}${i.plannedDate ? ' · Prevista ' + fmtDate(i.plannedDate) : ''}${i.movedToInventory ? ' · En inventario' : ''}</span></button>
          ${i.link ? `<a class="icon-btn" href="${esc(i.link)}" target="_blank" rel="noopener" aria-label="Abrir enlace de compra">${icon('share')}</a>` : ''}
        </li>`).join('')}</ul></section>`;
    }).join('') || emptyState('No hay productos en este filtro.')}`;
  el.querySelector('[data-new]').onclick = () => shopForm();
  el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { shFilter = b.dataset.f; renderShopping(el); });
  el.querySelectorAll('.sh').forEach(li => {
    const it = S.shopping.find(x => x.id === li.dataset.id);
    li.querySelector('[data-toggle]').onclick = async () => {
      it.status = it.status === 'comprado' ? 'pendiente' : 'comprado';
      if (it.status === 'comprado' && !it.boughtDate) it.boughtDate = todayKey();
      await save('shopping', it); await syncExpense(it);
      refresh();
      if (it.status === 'comprado') toast('Marcado como comprado. Tocalo para registrar el precio o pasarlo al inventario.');
    };
    li.querySelector('[data-edit]').onclick = () => shopForm(it);
  });
}

async function syncExpense(it) {
  const id = 'exp_' + it.id;
  const exists = S.expenses.find(e => e.id === id);
  if (it.status === 'comprado' && it.pricePaid > 0) {
    await save('expenses', { ...(exists || {}), id, date: it.boughtDate || todayKey(), concept: it.name, category: 'Compras', amount: it.pricePaid, notes: it.place || '', shoppingId: it.id });
  } else if (exists) await remove('expenses', id);
}

async function shopForm(it = null) {
  const x = it || { category: 'imprescindible', priority: 'alta', qty: 1, status: 'pendiente' };
  await sheet({
    title: it ? 'Editar producto de la lista' : 'Agregar a la lista',
    body: `<form id="sf" novalidate>
      ${field({ name: 'name', label: 'Producto', value: x.name, required: true })}
      <div class="row2">${field({ name: 'category', label: 'Categoría', options: CATS, value: x.category })}${field({ name: 'priority', label: 'Prioridad', options: [['alta', 'Alta'], ['media', 'Media'], ['baja', 'Baja']], value: x.priority })}</div>
      <div class="row2">${field({ name: 'qty', label: 'Cantidad', decimal: true, value: x.qty })}${field({ name: 'status', label: 'Estado', options: Object.entries(SH_ST).map(([k, v]) => [k, v[1]]), value: x.status })}</div>
      <div class="row2">${field({ name: 'priceEst', label: 'Precio estimado (unitario)', decimal: true, value: x.priceEst, unit: '$' })}${field({ name: 'pricePaid', label: 'Precio pagado (total)', decimal: true, value: x.pricePaid, unit: '$' })}</div>
      <div class="row2">${field({ name: 'boughtDate', label: 'Fecha de compra', type: 'date', value: x.boughtDate })}${field({ name: 'plannedDate', label: 'Compra prevista', type: 'date', value: x.plannedDate })}</div>
      ${field({ name: 'place', label: 'Lugar de compra', value: x.place })}
      ${field({ name: 'link', label: 'Enlace', type: 'url', value: x.link })}
      ${field({ name: 'note', label: 'Nota', type: 'textarea', value: x.note })}
    </form>
    ${it ? `<div class="btn-col">
      ${!it.movedToInventory ? `<button type="button" class="btn ghost block" data-inv>${icon('box')}<span>Pasar al inventario</span></button>` : '<p class="small muted">Ya se pasó al inventario.</p>'}
      <button type="button" class="btn danger ghost block" data-del>${icon('trash')}<span>Eliminar de la lista</span></button></div>` : ''}`,
    actions: `<button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn primary" data-save>Guardar</button>`,
    onMount: (d) => {
      const collect = () => { const r = readForm(d.querySelector('#sf')); return r.ok ? { ...(it || {}), ...r.values } : null; };
      d.querySelector('[data-save]').onclick = async () => {
        const rec = collect(); if (!rec) return;
        if (rec.status === 'comprado' && !rec.boughtDate) rec.boughtDate = todayKey();
        if (!it) { rec.id = uid('sh'); rec.createdAt = new Date().toISOString(); }
        await save('shopping', rec); await syncExpense(rec);
        d.finish(true); toast('Lista actualizada.'); refresh();
      };
      d.querySelector('[data-del]')?.addEventListener('click', async () => {
        if (!await confirmDialog(`¿Eliminar «${it.name}» de la lista?`, { ok: 'Eliminar', danger: true })) return;
        await remove('shopping', it.id); await syncExpense({ ...it, status: 'eliminado' });
        d.finish(true); refresh();
        toast('Eliminado de la lista.', { undo: async () => { await save('shopping', it); await syncExpense(it); refresh(); } });
      });
      d.querySelector('[data-inv]')?.addEventListener('click', async () => {
        const rec = collect(); if (!rec) return;
        d.finish(null);
        const prod = await productForm(null, { name: rec.name, type: rec.productType || 'otro', qty: rec.qty || 1, unit: 'unidad', price: rec.pricePaid, place: rec.place, link: rec.link, buyDate: rec.boughtDate || todayKey() });
        if (prod) {
          rec.movedToInventory = true; rec.productId = prod.id;
          if (rec.status === 'pendiente') { rec.status = 'comprado'; rec.boughtDate = rec.boughtDate || todayKey(); }
          await save('shopping', rec); await syncExpense(rec); refresh();
        }
      });
    }
  });
}

// ================= CALCULADORA =================
let calcType = 'cloro_liquido';
const CALC_TYPES = [['cloro_liquido', 'Cloro líquido'], ['cloro_granulado', 'Cloro granulado'], ['ph_menos', 'Reductor de pH'], ['ph_mas', 'Elevador de pH'], ['alcalinidad', 'Alcalinidad'], ['estabilizante', 'Estabilizante'], ['clarificador', 'Clarificador'], ['alguicida', 'Alguicida'], ['otro', 'Otro producto']];

function renderCalculator(el) {
  const cap = capacityL();
  const est = S.settings.pool.capacityEstimated;
  const latest = latestValues(S.measurements);
  const lv = (k) => latest[k]?.value;
  const prods = S.products.filter(p => p.type === calcType && !p.archived);
  const P = prods[0] || {};
  const rg = S.settings.ranges;
  const mid = (r) => (r.min != null && r.max != null) ? Math.round(((r.min + r.max) / 2) * 10) / 10 : (r.min ?? r.max ?? '');
  let fields = '';
  const vol = field({ name: 'volume', label: 'Volumen de agua', decimal: true, value: cap, unit: 'L', required: true, hint: est ? '<strong>Capacidad estimada:</strong> el resultado será provisional hasta que cargues la capacidad real en Configuración.' : 'Capacidad configurada de la pileta.' });
  const cur = (k, label, unit) => field({ name: 'current', label: `${label} actual`, decimal: true, value: lv(k) ?? '', unit, required: true, hint: latest[k] ? `Última medición: ${fmtDateTime(latest[k].ts)}` : 'No hay mediciones: ingresá el valor medido.' });
  const tgt = (k, label, unit) => field({ name: 'target', label: `${label} objetivo`, decimal: true, value: mid(rg[k] || {}), unit, required: true });
  const mfr = (needsDelta, effLabel) => `
    <fieldset class="fs"><legend>Dosis indicada por el fabricante (en la etiqueta)</legend>
      <div class="row2">${field({ name: 'doseQty', label: 'Cantidad', decimal: true, value: P.doseQty ?? '', required: true })}${field({ name: 'doseUnit', label: 'Unidad', options: UNIT_KEYS.map(u => [u, UNITS[u].label]), value: P.doseUnit || 'g' })}</div>
      <div class="row2">${field({ name: 'perVolume', label: 'Cada', decimal: true, value: P.perVolume ?? '', required: true })}${field({ name: 'perVolumeUnit', label: 'Volumen', options: [['m3', 'm³'], ['L', 'litros']], value: P.perVolumeUnit || 'm3' })}</div>
      ${needsDelta ? field({ name: 'effect', label: effLabel, decimal: true, value: P.effect ?? '', required: true }) : ''}
    </fieldset>`;
  switch (calcType) {
    case 'cloro_liquido':
      fields = vol + cur('cl', 'Cloro libre', 'ppm') + tgt('cl', 'Cloro libre', 'ppm') + `
        <div class="row2">${field({ name: 'conc', label: 'Cloro activo', decimal: true, value: P.concValue ?? '', required: true })}${field({ name: 'concUnit', label: 'Unidad', options: [['gl', 'g/L'], ['pv', '% p/v'], ['pp', '% p/p (en masa)']], value: P.concUnit || 'gl' })}</div>
        ${field({ name: 'density', label: 'Densidad (g/mL), solo para % p/p', decimal: true, value: P.density ?? '' })}
        <p class="hint">La etiqueta del cloro líquido suele indicar los gramos de cloro activo por litro (g/L). No uses la concentración de hipoclorito si no es la de cloro activo.</p>`;
      break;
    case 'cloro_granulado':
      fields = vol + cur('cl', 'Cloro libre', 'ppm') + tgt('cl', 'Cloro libre', 'ppm') + field({ name: 'pct', label: 'Cloro disponible del producto', decimal: true, value: P.concValue ?? '', unit: '%', required: true });
      break;
    case 'ph_menos': case 'ph_mas':
      fields = vol + cur('ph', 'pH', '') + tgt('ph', 'pH', '') + mfr(true, 'Cuánto cambia el pH esa dosis (ej.: 0,2)');
      break;
    case 'alcalinidad':
      fields = vol + cur('alk', 'Alcalinidad', 'ppm') + tgt('alk', 'Alcalinidad', 'ppm') + `
        ${field({ name: 'method', label: 'Producto', options: [['bicarb', 'Bicarbonato de sodio puro (para subir)'], ['mfr', 'Regulador comercial (dosis del fabricante)']], value: 'bicarb' })}
        <div data-method="mfr" class="hidden">${mfr(true, 'Cuántas ppm cambia esa dosis')}</div>`;
      break;
    case 'estabilizante':
      fields = vol + cur('cya', 'Ácido cianúrico', 'ppm') + tgt('cya', 'Ácido cianúrico', 'ppm') + field({ name: 'purity', label: 'Pureza del producto (ácido cianúrico)', decimal: true, value: P.concValue ?? 100, unit: '%', required: true });
      break;
    default:
      fields = vol + mfr(false) + (calcType === 'otro' ? field({ name: 'pname', label: 'Nombre del producto', value: P.name || '' }) : '');
  }
  el.innerHTML = `
    <section class="card">
      ${field({ name: 'ctype', label: 'Producto a calcular', options: CALC_TYPES, value: calcType })}
      ${prods.length ? `<p class="small muted">Datos precargados de «${esc(P.name)}» del inventario. Revisalos contra la etiqueta.</p>` : ''}
      <form id="cf" novalidate>${fields}</form>
      <button type="button" class="btn primary block" data-calc>${icon('calc')}<span>Calcular</span></button>
    </section>
    <div id="result"></div>
    <p class="small muted center">Los cálculos son estimaciones teóricas. No reemplazan las instrucciones del fabricante.</p>`;
  el.querySelector('[name="ctype"]').onchange = (e) => { calcType = e.target.value; renderCalculator(el); };
  const mSel = el.querySelector('[name="method"]');
  if (mSel) mSel.onchange = () => el.querySelector('[data-method="mfr"]').classList.toggle('hidden', mSel.value !== 'mfr');
  el.querySelector('[data-calc]').onclick = () => {
    const form = el.querySelector('#cf');
    // Los campos ocultos no se validan como obligatorios.
    form.querySelectorAll('.hidden [required]').forEach(i => i.dataset.req = i.required = '');
    const { values, ok } = readForm(form, { ranges: { volume: { min: 1, max: 1e7 } } });
    if (!ok) { el.querySelector('#result').innerHTML = `<section class="card note warn">${icon('alert')}<p>Faltan datos o hay valores inválidos. No se recomienda ninguna cantidad hasta completarlos.</p></section>`; return; }
    showResult(el.querySelector('#result'), compute(values, P), values, est);
  };
}

function compute(v, P) {
  const volumeL = v.volume;
  switch (calcType) {
    case 'cloro_liquido': return chlorineLiquid({ volumeL, current: v.current, target: v.target, conc: v.conc, concUnit: v.concUnit, density: v.density });
    case 'cloro_granulado': return chlorineGranular({ volumeL, current: v.current, target: v.target, pct: v.pct });
    case 'ph_menos': case 'ph_mas': {
      if (calcType === 'ph_menos' && v.target >= v.current) return { ok: true, none: true, message: 'El pH medido no está por encima del objetivo. No hace falta reductor.' };
      if (calcType === 'ph_mas' && v.target <= v.current) return { ok: true, none: true, message: 'El pH medido no está por debajo del objetivo. No hace falta elevador.' };
      return manufacturerDose({ ...v, volumeL, needsDelta: true });
    }
    case 'alcalinidad':
      if (v.method === 'bicarb') return bicarbonate({ volumeL, current: v.current, target: v.target });
      return manufacturerDose({ ...v, volumeL, needsDelta: true });
    case 'estabilizante': return stabilizer({ volumeL, current: v.current, target: v.target, purity: v.purity });
    default: return manufacturerDose({ ...v, volumeL, needsDelta: false });
  }
}

const WARN = {
  cloro_liquido: ['No mezclar el cloro con reductor de pH ni con otros productos.', 'Distribuirlo por el perímetro de la pileta con el filtrado funcionando.', 'Aplicarlo preferentemente al atardecer: el sol degrada el cloro.'],
  cloro_granulado: ['Si la etiqueta lo indica, disolverlo antes en un balde con agua de la pileta (siempre producto sobre agua).', 'No dejar gránulos depositados sobre la fibra.', 'Si es dicloro o tricloro, también aporta ácido cianúrico; si es hipoclorito de calcio, aporta calcio.'],
  ph_menos: ['La respuesta del pH no es lineal y depende de la alcalinidad: el cálculo es solo una referencia.', 'Aplicar primero una parte de la cantidad estimada, filtrar y volver a medir antes de completar.', 'No aplicar al mismo tiempo que el cloro.'],
  ph_mas: ['La respuesta del pH no es lineal y depende de la alcalinidad: el cálculo es solo una referencia.', 'Aplicar primero una parte de la cantidad estimada, filtrar y volver a medir antes de completar.', 'Si la alcalinidad está baja, corregirla primero.'],
  alcalinidad: ['El bicarbonato de sodio solo sube la alcalinidad. Para bajarla se usa reductor de pH según el fabricante.', 'Aplicar en partes y volver a medir alcalinidad y pH.'],
  estabilizante: ['El ácido cianúrico no se consume ni se evapora: solo baja al renovar parte del agua. No superar el rango objetivo.', 'Se disuelve lentamente: seguir el método de aplicación del fabricante.', 'Medir antes de agregar. Con el estabilizante alto, el cloro pierde eficacia.'],
  clarificador: ['Verificar que sea compatible con tu tipo de filtro (arena, vidrio o cartucho).', 'Usarlo solo con pH y cloro en rango.'],
  alguicida: ['Preferir alguicida sin cobre: el cobre puede manchar la fibra.', 'El alguicida no reemplaza al cloro. En exceso puede generar espuma.'],
  otro: ['Seguir estrictamente la etiqueta del fabricante.']
};
const REMEASURE = { cloro_liquido: 'cloro libre y pH', cloro_granulado: 'cloro libre y pH', ph_menos: 'pH', ph_mas: 'pH', alcalinidad: 'alcalinidad y pH', estabilizante: 'ácido cianúrico (después de varios días de disolución)', clarificador: 'transparencia y presión del filtro', alguicida: 'cloro libre y transparencia', otro: 'los parámetros correspondientes' };

function showResult(box, r, v, est) {
  if (!r.ok) { box.innerHTML = `<section class="card note warn">${icon('alert')}<div><strong>No se puede calcular todavía</strong><ul>${r.errors.map(e => `<li>${esc(e)}</li>`).join('')}</ul><p class="small">Sin estos datos no se recomienda ninguna cantidad.</p></div></section>`; return; }
  if (r.none) { box.innerHTML = `<section class="card note info">${icon('info')}<p>${esc(r.message)}</p></section>`; return; }
  const pq = prettyQty(r.qty, r.unit);
  const label = CALC_TYPES.find(c => c[0] === calcType)[1];
  const reason = r.delta != null ? `${r.delta > 0 ? 'Subir' : 'Bajar'} de ${fmtNum(v.current)} a ${fmtNum(v.target)}` : 'Dosis de mantenimiento según la etiqueta';
  const nonLinear = calcType === 'ph_menos' || calcType === 'ph_mas';
  let extra = '';
  if (calcType === 'cloro_liquido') extra = `<p class="small">Incremento teórico de cloro libre: ${fmtNum(r.delta)} ppm usando ${fmtNum(r.gl)} g/L de cloro activo.</p>`;
  box.innerHTML = `<section class="card result">
    ${est ? `<p class="badge st-atencion">${icon('alert')}<span>Cálculo provisional: la capacidad es estimada</span></p>` : ''}
    <p class="eyebrow">${esc(label)}</p>
    <p class="big">${fmtNum(pq.qty, pq.qty < 10 ? 2 : 0)} <span>${esc(pq.unit)}</span></p>
    <p><strong>Motivo:</strong> ${esc(reason)}.</p>${extra}
    ${nonLinear ? `<p class="note warn">${icon('alert')}<span>Referencia teórica proporcional a la etiqueta. El pH no responde de forma lineal.</span></p>` : ''}
    <h3>Advertencias</h3><ul>${WARN[calcType].map(w => `<li>${esc(w)}</li>`).join('')}<li>Nunca mezclar productos entre sí.</li></ul>
    <h3>Cómo aplicarlo</h3><ol><li>Usar guantes y antiparras.</li><li>Medir la cantidad con una jarra de uso exclusivo.</li><li>Aplicar con el filtrado funcionando, siguiendo la etiqueta.</li><li>Esperar el tiempo indicado por el fabricante.</li><li><strong>Volver a medir ${REMEASURE[calcType]}</strong> antes de agregar más.</li></ol>
    <button type="button" class="btn primary block" data-apply>${icon('check')}<span>Registrar que lo apliqué</span></button>
    <p class="small muted">Calcular no descuenta nada del inventario. Se descuenta solo al registrar la aplicación.</p>
  </section>`;
  box.querySelector('[data-apply]').onclick = () => openApplicationForm({ productType: calcType, qty: pq.qty, unit: pq.unit, reason, productName: v.pname, calcNote: `Cantidad calculada: ${fmtNum(pq.qty, 2)} ${pq.unit}. Si aplicaste otra cantidad, corregila antes de guardar.` });
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ================= APLICACIONES =================
function renderApplications(el) {
  const list = [...S.applications].sort((a, b) => b.ts.localeCompare(a.ts));
  el.innerHTML = `<button type="button" class="btn primary block" data-new>${icon('plus')}<span>Registrar aplicación</span></button>
    ${list.length ? `<section class="card"><ul class="simple">${list.slice(0, 100).map(a => `<li data-id="${a.id}"><span><strong>${esc(a.productName)}</strong> · ${fmtNum(a.qty)} ${esc(a.unit)}<br><span class="small muted">${fmtDateTime(a.ts)}${a.reason ? ' · ' + esc(a.reason) : ''}${a.productId ? ' · descontado' : ''}</span></span><button type="button" class="icon-btn" data-del aria-label="Eliminar aplicación">${icon('trash')}</button></li>`).join('')}</ul></section>` : emptyState('Todavía no registraste aplicaciones de productos.')}`;
  el.querySelector('[data-new]').onclick = () => openApplicationForm();
  el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => deleteApplication(S.applications.find(a => a.id === b.closest('li').dataset.id)));
}
