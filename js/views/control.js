// Control guiado de hoy: pH → cloro libre → foto del agua → mantenimiento semanal → gel → qué poner.
import { S, ctx, save, setTaskStatus, savePhoto, saveSettings, capacityL } from '../state.js';
import { decidePH, decideCl, decideAlk, decideCya, decideAlgae, analyzeWaterPixels, WATER_LEVEL_TEXT, gelStatus, buildPlan, GEL_ANSWERS, applyGelAnswer } from '../quick.js';
import { tasksForDate } from '../tasks.js';
import { usesStabilizer, latestValues } from '../water.js';
import { now, todayKey, nowHM, addDays, diffDays, keyOfISO, fmtDate, fmtNum, esc, uid, hmToMin, parseNum } from '../util.js';
import { icon } from '../icons.js';
import { toast, compressImage } from '../ui.js';
import { adjustStock } from '../actions.js';
import { CATEGORY_NAMES } from '../seed.js';

let st = null;

function weeklyPending() {
  const out = [];
  const c = ctx();
  for (let i = 6; i >= 0; i--) {
    const k = addDays(todayKey(), -i);
    if (k < S.startKey) continue;
    for (const t of tasksForDate(k, c)) {
      if (t.status !== 'pendiente' || t.kind !== 'routine') continue;
      const rt = S.routines.find(r => r.id === t.sourceId);
      if (!rt || rt.freq.type === 'daily') continue;
      // Las mediciones que ya se hacen en el control no se vuelven a preguntar como tarea semanal.
      const ms = (t.measure || '').split(',').filter(Boolean);
      if (ms.length && ms.every(x => ['ph', 'cl', 'alk', 'cya', 'clarity'].includes(x))) continue;
      if (i > 0 || k === todayKey()) out.push(t);
    }
  }
  return out;
}

function stripProduct() { return S.products.find(p => !p.archived && (p.type === 'reactivo' || /cinta/i.test(p.name)) && p.qty > 0); }
function gelProduct() { return S.products.find(p => !p.archived && p.type === 'clarificador' && /gel/i.test(p.name)); }

function newState() {
  const weekly = weeklyPending();
  const gel = gelStatus(S.settings.quick.gel, todayKey());
  const steps = ['ph', 'cl', 'alk', 'cya', 'foto'];
  if (weekly.length) steps.push('semanal');
  if (gel.configured && gel.ask) steps.push('gel');
  steps.push('resultado');
  return { i: 0, steps, ph: null, cl: null, alk: null, cya: null, skipped: {}, photo: null, photoBlob: null, analysis: null, bottom: true, slippery: false, spots: false, weekly, weeklyAns: {}, gel, gelAns: null, extra: {}, strip: !!stripProduct(), done: false };
}

export async function render(el, params) {
  if (!st || params[0] === 'nuevo' || st.done && params[0] !== 'listo') { st = newState(); if (params[0] === 'nuevo') history.replaceState(null, '', '#/control'); }
  draw(el);
}

function head(title) {
  const n = st.steps.length;
  return `<a class="back" href="#/hoy">${icon('back')}<span>Hoy</span></a>
  <header class="page-head"><p class="eyebrow">Control de hoy · paso ${st.i + 1} de ${n}</p><h1>${title}</h1></header>
  <div class="progress" aria-hidden="true"><span style="width:${((st.i) / (n - 1)) * 100}%"></span></div>`;
}
const nav = (nextLabel = 'Siguiente', disabled = false) => `<div class="btn-row wizard-nav">
  ${st.i > 0 ? `<button type="button" class="btn ghost" data-prev>${icon('back')}<span>Atrás</span></button>` : ''}
  <button type="button" class="btn primary" data-next ${disabled ? 'disabled' : ''}><span>${nextLabel}</span>${icon('chev')}</button></div>`;

function draw(el) {
  const step = st.steps[st.i];
  if (NUM[step]) return numberStep(el, step);
  if (step === 'foto') return photoStep(el);
  if (step === 'semanal') return weeklyStep(el);
  if (step === 'gel') return gelStep(el);
  return resultStep(el);
}
function bindNav(el, onNext) {
  el.querySelector('[data-prev]')?.addEventListener('click', () => { st.i--; draw(el); window.scrollTo(0, 0); });
  el.querySelector('[data-next]')?.addEventListener('click', () => { if (onNext && onNext() === false) return; st.i++; draw(el); window.scrollTo(0, 0); });
}

const NUM = {
  ph: { title: '¿Cuánto te dio el pH?', hint: 'Escribí el número que marca el medidor o la cinta.', step: 0.1, dec: 1, def: 7.4, max: 14, unit: '', ex: '7,4' },
  cl: { title: '¿Cuánto te dio el cloro libre?', hint: 'Escribí el valor en ppm que marca la cinta.', step: 0.5, dec: 1, def: 2, max: 50, unit: 'ppm', ex: '2' },
  alk: { title: '¿Cuánto te dio la alcalinidad?', hint: 'En la cinta suele figurar como «Alcalinidad total» o «TA», en ppm.', step: 10, dec: 0, def: 100, max: 500, unit: 'ppm', ex: '120', skip: true },
  cya: { title: '¿Cuánto te dio el estabilizante?', hint: 'En la cinta suele figurar como «Estabilizante», «Ácido cianúrico» o «CYA», en ppm.', step: 10, dec: 0, def: 30, max: 300, unit: 'ppm', ex: '30', skip: true, extras: true }
};

function numberStep(el, key) {
  const c = NUM[key];
  const rg = S.settings.ranges[key];
  const last = latestValues(S.measurements)[key];
  const val = st[key] ?? (last ? last.value : c.def);
  el.innerHTML = `${head(c.title)}
  <section class="card">
    <p class="small muted">${c.hint} Objetivo: ${fmtNum(rg.min)} a ${fmtNum(rg.max)}${c.unit ? ' ' + c.unit : ''}.</p>
    <div class="stepper">
      <button type="button" class="step-btn" data-d="-1" aria-label="Restar ${fmtNum(c.step)}">−</button>
      <input id="num" type="text" inputmode="decimal" value="${st[key] === null && st.skipped?.[key] ? '' : fmtNum(val, c.dec)}" aria-label="${esc(c.title)}">
      <button type="button" class="step-btn" data-d="1" aria-label="Sumar ${fmtNum(c.step)}">+</button>
    </div>
    <p class="center small muted">${c.unit}${last ? `${c.unit ? ' · ' : ''}Última medición: ${fmtNum(last.value, c.dec)}` : ''}</p>
    <p class="err center" id="nerr" hidden></p>
    ${c.skip ? `<button type="button" class="btn ghost block" data-skip>${icon('minus')}<span>Hoy no lo medí</span></button>` : ''}
    ${!c.extras ? '' : `${stripProduct() ? `<label class="check"><input type="checkbox" id="strip" ${st.strip ? 'checked' : ''}><span>Usé una cinta reactiva (se descuenta 1 del stock: quedan ${fmtNum(stripProduct().qty)})</span></label>` : ''}
    <details class="more"><summary>Otras mediciones (opcional)</summary>
      <div class="row2"><div class="field"><label for="x_temp">Temperatura del agua</label><div class="input-wrap"><input id="x_temp" inputmode="decimal" value="${st.extra.tempRaw ?? ''}"></div></div>
        <div class="field"><label for="x_tu">Unidad</label><div class="input-wrap"><select id="x_tu"><option value="C" ${st.extra.tu !== 'F' ? 'selected' : ''}>°C</option><option value="F" ${st.extra.tu === 'F' ? 'selected' : ''}>°F</option></select></div></div></div>
      <div class="row2"><div class="field"><label for="x_tds">TDS (ppm)</label><div class="input-wrap"><input id="x_tds" inputmode="decimal" value="${st.extra.tds ?? ''}"></div></div>
        <div class="field"><label for="x_ec">EC (µS/cm)</label><div class="input-wrap"><input id="x_ec" inputmode="decimal" value="${st.extra.ec ?? ''}"></div></div></div>
      <p class="hint">Son los valores del medidor TDS y EC. El «ppm» de ese medidor son sólidos disueltos: no es cloro.</p>
    </details>`}
  </section>${nav()}`;
  const inp = el.querySelector('#num');
  el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => {
    const n = parseNum(inp.value);
    const base = (n === null || isNaN(n)) ? val : n;
    const v = Math.max(0, Math.round((base + c.step * +b.dataset.d) * 10) / 10);
    inp.value = fmtNum(v, c.dec);
  });
  inp.onfocus = () => inp.select();
  const readExtras = (err) => {
    if (!c.extras) return true;
    const g = (id) => el.querySelector(id)?.value?.trim() ?? '';
    const tRaw = g('#x_temp'), tds = g('#x_tds'), ec = g('#x_ec'), tu = g('#x_tu') || 'C';
    const tn = tRaw === '' ? null : parseNum(tRaw), tdn = tds === '' ? null : parseNum(tds), ecn = ec === '' ? null : parseNum(ec);
    if ([tn, tdn, ecn].some(v => v !== null && (isNaN(v) || v < 0))) { err.textContent = 'Revisá las otras mediciones: tienen que ser números.'; err.hidden = false; return false; }
    st.extra = { tempRaw: tRaw, tu, temp: tn === null ? null : Math.round((tu === 'F' ? (tn - 32) * 5 / 9 : tn) * 10) / 10, tds: tdn, ec: ecn };
    const sc = el.querySelector('#strip'); if (sc) st.strip = sc.checked;
    return true;
  };
  el.querySelector('[data-skip]')?.addEventListener('click', () => {
    if (!readExtras(el.querySelector('#nerr'))) return;
    st[key] = null; st.skipped = { ...(st.skipped || {}), [key]: true };
    st.i++; draw(el); window.scrollTo(0, 0);
  });
  bindNav(el, () => {
    const n = parseNum(inp.value);
    const err = el.querySelector('#nerr');
    if (n === null || isNaN(n) || n < 0 || n > c.max) { err.textContent = `Escribí un número entre 0 y ${c.max}, por ejemplo ${c.ex}.${c.skip ? ' Si no lo mediste, tocá «Hoy no lo medí».' : ''}`; err.hidden = false; inp.focus(); return false; }
    st[key] = n;
    if (st.skipped) delete st.skipped[key];
    return readExtras(err);
  });
}

function photoStep(el) {
  const a = st.analysis;
  const yn = (name, q, val) => `<fieldset class="yn"><legend>${q}</legend>
    <label><input type="radio" name="${name}" value="si" ${val === true ? 'checked' : ''}><span>Sí</span></label>
    <label><input type="radio" name="${name}" value="no" ${val === false ? 'checked' : ''}><span>No</span></label></fieldset>`;
  el.innerHTML = `${head('Foto del agua')}
  <section class="card">
    <p class="small">Sacale una foto al agua, de cerca y mirando hacia abajo, sin sombras fuertes. RomiPool analiza el tono para ver si hay verde y te lo dice en texto.</p>
    ${st.photo ? `<img class="photo-prev" src="${st.photo}" alt="Foto del agua">` : ''}
    <div class="btn-row">
      <label class="btn ${st.photo ? 'ghost' : 'primary'}">${icon('camera')}<span>Sacar foto</span><input type="file" accept="image/*" capture="environment" hidden id="phcam"></label>
      <label class="btn ghost">${icon('upload')}<span>Elegir de la galería</span><input type="file" accept="image/*" hidden id="ph"></label>
    </div>
    ${a ? (a.ok ? `<div class="note ${a.level === 'azul' ? 'info' : 'warn'}">${icon(a.level === 'azul' ? 'check' : 'alert')}<p><strong>${WATER_LEVEL_TEXT[a.level]}</strong><br><span class="small">Porcentaje de tono verde: ${fmtNum(a.ratio * 100, 0)} %. La luz y el reflejo pueden alterar el resultado: tomalo como orientación.</span></p></div>`
      : `<div class="note warn">${icon('alert')}<p>${esc(a.reason)}</p></div>`) : ''}
  </section>
  <section class="card"><h2>Tres preguntas rápidas</h2>
    ${yn('bottom', '¿Ves bien el fondo en la parte más profunda?', st.bottom)}
    ${yn('slippery', '¿Las paredes están resbaladizas al tocarlas?', st.slippery)}
    ${yn('spots', '¿Ves puntos o manchas verdes?', st.spots)}
  </section>${nav(st.photo ? 'Siguiente' : 'Seguir sin foto')}`;
  const onPick = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const blob = await compressImage(f);
      st.photoBlob = blob;
      st.photo = URL.createObjectURL(blob);
      st.analysis = await analyzeBlob(blob);
    } catch (err) { toast(err.message, { kind: 'error' }); }
    draw(el);
  };
  el.querySelector('#ph').onchange = onPick;
  el.querySelector('#phcam').onchange = onPick;
  el.querySelectorAll('input[type=radio]').forEach(r => r.onchange = () => {
    st[r.name] = r.value === 'si';
    if (r.name === 'bottom' && r.value === 'no') toast('Si no se ve el fondo, no uses la pileta hasta resolverlo.', { kind: 'error' });
  });
  bindNav(el);
}

export async function analyzeBlob(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('No se pudo leer la foto.')); i.src = url; });
    const sc = Math.min(1, 96 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * sc)); c.height = Math.max(1, Math.round(img.naturalHeight * sc));
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, c.width, c.height);
    return analyzeWaterPixels(g.getImageData(0, 0, c.width, c.height).data);
  } finally { URL.revokeObjectURL(url); }
}

function weeklyStep(el) {
  const today = todayKey();
  el.innerHTML = `${head('Mantenimiento semanal')}
  <section class="card"><p class="small">Contestá cada una. «Más tarde» la deja pendiente en Hoy.</p>
  <ul class="wk">${st.weekly.map(t => {
    const a = st.weeklyAns[t.id];
    return `<li><p class="wk-t"><strong>${esc(t.title)}</strong><span class="small muted">${t.date === today ? 'Hoy' : 'Desde el ' + fmtDate(t.date)} · ${esc(CATEGORY_NAMES[t.category] || '')}</span>${t.notes ? `<span class="small">${esc(t.notes)}</span>` : ''}</p>
      <div class="seg wk-seg" role="radiogroup" aria-label="${esc(t.title)}">
        ${[['realizada', 'Lo hice', 'check'], ['pendiente', 'Más tarde', 'clock'], ['no_necesaria', 'No hace falta', 'minus']].map(([v, l, ic]) => `<button type="button" role="radio" aria-checked="${a === v}" aria-selected="${a === v}" data-t="${esc(t.id)}" data-v="${v}">${icon(ic)}<span>${l}</span></button>`).join('')}
      </div></li>`;
  }).join('')}</ul></section>${nav()}`;
  el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { st.weeklyAns[b.dataset.t] = b.dataset.v; weeklyStep(el); });
  bindNav(el);
}

function gelStep(el) {
  const g = st.gel;
  const gel = S.settings.quick.gel;
  const gp = gelProduct();
  el.innerHTML = `${head('Gel clarificador')}
  <section class="card"><p class="lead">Pasaron ${g.elapsed} días desde que pusiste el gel (${fmtDate(gel.placed)}). ¿Lo revisaste? ¿Cómo está?</p>
    <p class="small muted">Dura aproximadamente ${gel.days} días según lo que cargaste.${gp ? ` En stock: ${fmtNum(gp.qty)} ${esc(gp.unit)}.` : ''}</p>
    <div class="choice-list">${GEL_ANSWERS.map(([v, l, d]) => `<button type="button" class="choice" data-g="${v}" aria-pressed="${st.gelAns === v}">${icon({ queda: 'check', poco: 'clock', nuevo: 'plus', sin: 'cart', luego: 'question' }[v])}<span>${l}<br><span class="small muted">${d}</span></span></button>`).join('')}</div>
  </section>${nav()}`;
  el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { st.gelAns = b.dataset.g; gelStep(el); });
  bindNav(el);
}

function decisions() {
  const vol = capacityL();
  const q = S.settings.quick;
  const latest = latestValues(S.measurements);
  // El mínimo de cloro depende de si hay estabilizante en el agua: manda la medición de hoy si existe.
  const stab = typeof st.cya === 'number' ? st.cya > 0 : (usesStabilizer(S.settings, latest) || !!q.chlorine.stabilized);
  const lastAlg = [...S.applications].filter(a => a.productType === 'alguicida').sort((a, b) => b.ts.localeCompare(a.ts))[0];
  const lastAlgDays = lastAlg ? diffDays(keyOfISO(lastAlg.ts), todayKey()) : null;
  const phD = decidePH(st.ph, S.settings, q, vol);
  const clD = decideCl(st.cl, S.settings, q, vol, { stabilized: stab });
  const alD = decideAlgae({ photoLevel: st.analysis?.ok ? st.analysis.level : null, slippery: st.slippery, greenSpots: st.spots, bottomVisible: st.bottom, lastAlgaecideDays: lastAlgDays }, q, vol);
  const alkD = decideAlk(st.alk, S.settings, q, vol);
  const cyaD = decideCya(st.cya, S.settings, q);
  const plan = buildPlan(phD, clD, alD, alkD);
  if (st.gelAns === 'nuevo') plan.items.push({ product: q.gel.name || 'Gel clarificador', qty: 1, unit: 'unidad', type: 'clarificador', how: 'Colocalo en el canasto del skimmer o del prefiltro, como indica el envase.', order: 4, gel: true });
  return { vol, phD, clD, alD, alkD, cyaD, plan };
}

function resultStep(el) {
  const { vol, phD, clD, alD, alkD, cyaD, plan } = decisions();
  const est = S.settings.pool.capacityEstimated;
  const missing = [alkD.missing, plan.phDeferred ? null : phD.missing, clD.missing, alD.missing].filter(Boolean);
  const stIcon = (s) => ({ ok: 'check', alto: 'up', bajo: 'down', noapto: 'stop', sin: 'question', atencion: 'alert' }[s] || 'info');
  el.innerHTML = `${head('Qué tenés que poner hoy')}
  ${plan.unsafe ? `<section class="card status st-noapto"><div class="status-head">${icon('stop')}<div><h2>No uses la pileta por ahora</h2><p class="small">Según lo que registraste, hay valores fuera de los límites. Corregí y volvé a medir antes de bañarte.</p></div></div></section>` : ''}
  <section class="card plan">
    ${plan.items.length ? `<ol class="plan-list">${plan.items.map(it => `<li><div class="plan-q"><strong>${fmtNum(it.qty)}</strong> <span>${esc(it.unit === 'unidad' ? 'unidad' : it.unit)}</span></div>
      <div><p class="plan-p">${esc(it.product)}</p><p class="small">${esc(it.how)}</p>${it.basis ? `<p class="small muted">${esc(it.basis)}</p>` : ''}${it.wait ? `<p class="small muted">${esc(it.wait)}</p>` : ''}</div></li>`).join('')}</ol>`
      : `<p class="lead">${icon('check', 'inline')} Hoy no hace falta poner ningún producto.</p>`}
    ${vol ? `<p class="small muted">Calculado para ${fmtNum(vol)} litros${est ? ' (capacidad estimada: cantidades provisionales)' : ''}, con las dosis de etiqueta que cargaste en Mis productos.</p>` : `<p class="note warn">${icon('alert')}<span>Falta la capacidad de la pileta en Configuración: sin ese dato no se calculan cantidades.</span></p>`}
    ${missing.length ? `<div class="note warn">${icon('alert')}<div>${missing.map(m => `<p class="small">${esc(m)}</p>`).join('')}<a class="link" href="#/mas/misproductos">Cargar Mis productos ${icon('chev')}</a></div></div>` : ''}
    <p class="small"><strong>Nunca mezcles productos entre sí.</strong> Ponelos de a uno, en este orden, con el filtro funcionando.</p>
  </section>
  <section class="card"><h2>Por qué</h2>
    <ul class="why">
      <li>${icon(stIcon(phD.state))}<span>${esc(phD.text)}${phD.dose?.basis && !plan.phDeferred ? ' ' + esc(phD.dose.basis) : ''}${phD.note ? ' ' + esc(phD.note) : ''}${plan.phDeferred ? ' Primero se corrige la alcalinidad; el pH lo ajustás en el próximo control, con una medición nueva.' : ''}</span></li>
      <li>${icon(stIcon(clD.state))}<span>${esc(clD.text)}</span></li>
      <li>${icon(stIcon(alkD.state))}<span>${esc(alkD.text)}</span></li>
      <li>${icon(stIcon(cyaD.state))}<span>${esc(cyaD.text)}</span></li>
      <li>${icon(alD.level === 'ninguno' ? 'check' : 'leaf')}<span>${st.analysis?.ok ? esc(WATER_LEVEL_TEXT[st.analysis.level]) + ' ' : ''}${esc(alD.text)}</span></li>
      ${alD.steps.map(s => `<li>${icon('wave')}<span>${esc(s)}</span></li>`).join('')}
    </ul></section>
  <div class="btn-col">
    <button type="button" class="btn primary block" data-fin="aplicado">${icon('check')}<span>${plan.items.length ? 'Ya lo puse' : 'Guardar control'}</span></button>
    ${plan.items.length ? `<button type="button" class="btn ghost block" data-fin="solo">${icon('agua')}<span>Guardar sin registrar productos</span></button>` : ''}
    <button type="button" class="btn ghost block" data-prev>${icon('back')}<span>Atrás</span></button>
  </div>`;
  el.querySelector('[data-prev]').onclick = () => { st.i--; draw(el); };
  el.querySelectorAll('[data-fin]').forEach(b => b.onclick = async () => { b.disabled = true; await finish(b.dataset.fin === 'aplicado', plan); st.done = true; doneView(el, plan, b.dataset.fin === 'aplicado'); });
}

async function finish(applied, plan) {
  const nowISO = now().toISOString();
  const photoIds = st.photoBlob ? [await savePhoto(st.photoBlob)] : [];
  const m = { id: uid('me'), ts: nowISO, ph: st.ph, cl: st.cl, photoIds, notes: 'Control de hoy' };
  if (typeof st.alk === 'number') m.alk = st.alk;
  if (typeof st.cya === 'number') m.cya = st.cya;
  if (st.extra.temp != null) m.temp = st.extra.temp;
  if (st.extra.tds != null) m.tds = st.extra.tds;
  if (st.extra.ec != null) m.ec = st.extra.ec;
  if (!st.bottom) m.clarity = 'No se ve el fondo';
  if (st.spots || st.analysis?.level === 'verde') m.algae = 'Sí, visibles';
  else if (st.slippery || st.analysis?.level === 'leve') m.algae = 'Posible (paredes resbaladizas o puntos verdes)';
  else if (st.analysis?.ok) m.algae = 'No';
  await save('measurements', m);
  if (applied) {
    for (const it of plan.items) {
      const prod = S.products.find(p => !p.archived && p.type === it.type);
      const app = { id: uid('ap'), ts: nowISO, productId: null, linkedProductId: prod?.id || null, productName: prod?.name || it.product, productType: it.type, qty: it.qty, unit: it.unit, reason: 'Control de hoy', notes: '' };
      if (prod) { try { await adjustStock(prod, -it.qty, it.unit, 'Control de hoy', app.id); app.productId = prod.id; } catch { /* unidad incompatible: se registra sin descontar */ } }
      await save('applications', app);
    }
  }
  const sp = stripProduct();
  if (st.strip && sp) { try { await adjustStock(sp, -1, 'unidad', 'Control de hoy'); } catch { /* unidad distinta: no se descuenta */ } }
  if (st.gelAns && (st.gelAns !== 'nuevo' || applied)) {
    S.settings.quick.gel = applyGelAnswer(S.settings.quick.gel, st.gelAns, todayKey());
    await saveSettings();
    if (st.gelAns === 'sin' && !S.shopping.some(x => /gel/i.test(x.name) && x.status === 'pendiente')) {
      await save('shopping', { id: uid('sh'), name: S.settings.quick.gel.name || 'Gel clarificador', category: 'recomendado', qty: 1, unit: 'unidad', priceEst: null, pricePaid: null, link: '', place: '', priority: 'alta', status: 'pendiente', note: 'Agregado desde el control de hoy', createdAt: nowISO });
    }
  }
  // Tareas: mediciones de hoy hasta la hora actual (más 90 minutos) y respuestas semanales.
  const limit = hmToMin(nowHM()) + 90;
  for (const t of tasksForDate(todayKey(), ctx())) {
    if (t.status !== 'pendiente') continue;
    const measures = (t.measure || '').split(',');
    const measured = ['ph', 'cl', 'clarity', ...(typeof st.alk === 'number' ? ['alk'] : []), ...(typeof st.cya === 'number' ? ['cya'] : [])];
    const isMeasure = (measures.filter(Boolean).length && measures.filter(Boolean).every(x => measured.includes(x))) || /agregar productos/i.test(t.title);
    if (isMeasure && (!t.time || hmToMin(t.time) <= limit)) await setTaskStatus(t, 'realizada', { reason: 'Hecho en el control de hoy' });
  }
  for (const t of st.weekly) {
    const a = st.weeklyAns[t.id];
    if (a && a !== 'pendiente') await setTaskStatus(t, a, a === 'no_necesaria' ? { reason: 'Indicado en el control de hoy' } : {});
  }
}

function doneView(el, plan, applied) {
  el.innerHTML = `<header class="page-head"><p class="eyebrow">Control de hoy</p><h1>Listo</h1></header>
  <section class="card status st-ok"><div class="status-head">${icon('check')}<div><h2>Control guardado</h2>
    <p class="small">${applied && plan.items.length ? `Registré ${plan.items.length} ${plan.items.length === 1 ? 'producto aplicado' : 'productos aplicados'} y marqué las mediciones de hoy como realizadas.` : 'Guardé la medición y marqué las tareas de medición de hoy como realizadas.'}</p></div></div></section>
  <div class="btn-col">
    <button type="button" class="btn ghost block" data-share>${icon('share')}<span>Compartir resumen del día</span></button>
    <a class="btn primary block" href="#/hoy">${icon('hoy')}<span>Volver a Hoy</span></a>
  </div>`;
  el.querySelector('[data-share]').onclick = async () => { const { dailySummary, shareText } = await import('../share.js'); shareText(dailySummary(todayKey()), 'Resumen del día'); };
}
