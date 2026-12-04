// Componentes de interfaz: hojas modales, confirmaciones, avisos, campos de formulario, fotos y archivos.
import { esc, parseNum, fmtNum } from './util.js';
import { icon } from './icons.js';
import { STATES } from './water.js';

// ---------- Avisos breves ----------
let toastTimer;
export function toast(msg, { undo, kind = 'ok', ms = 4500 } = {}) {
  const el = document.getElementById('toast');
  clearTimeout(toastTimer);
  el.className = 'toast show ' + kind;
  el.innerHTML = `${icon(kind === 'error' ? 'alert' : 'check')}<span>${esc(msg)}</span>${undo ? '<button type="button" class="toast-undo">Deshacer</button>' : ''}`;
  if (undo) el.querySelector('.toast-undo').onclick = async () => { el.className = 'toast'; await undo(); };
  toastTimer = setTimeout(() => { el.className = 'toast'; }, undo ? 7000 : ms);
}

// ---------- Hoja modal ----------
const stack = [];
export function sheet({ title, body, onMount, actions, wide = false }) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'sheet' + (wide ? ' wide' : '');
    dlg.innerHTML = `
      <div class="sheet-head"><h2>${esc(title)}</h2><button type="button" class="icon-btn" data-close aria-label="Cerrar">${icon('close')}</button></div>
      <div class="sheet-body">${body}</div>
      ${actions ? `<div class="sheet-actions">${actions}</div>` : ''}`;
    document.body.appendChild(dlg);
    stack.push(dlg);
    const close = (val) => { if (!dlg.open) return; dlg.close(); };
    dlg.addEventListener('close', () => { stack.splice(stack.indexOf(dlg), 1); dlg.remove(); resolve(dlg.returnValue === '' ? dlg._result : dlg._result); });
    dlg.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { dlg._result = null; close(); });
    dlg.addEventListener('cancel', () => { dlg._result = null; });
    dlg.finish = (v) => { dlg._result = v; close(); };
    dlg.showModal();
    onMount && onMount(dlg);
  });
}

export function confirmDialog(message, { ok = 'Confirmar', danger = false, detail = '' } = {}) {
  return sheet({
    title: 'Confirmación',
    body: `<p class="lead">${esc(message)}</p>${detail ? `<p class="muted small">${esc(detail)}</p>` : ''}`,
    actions: `<button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(ok)}</button>`,
    onMount: (d) => { d.querySelector('[data-ok]').onclick = () => d.finish(true); }
  }).then(v => v === true);
}

// ---------- Campos ----------
export function field({ name, label, value = '', type = 'text', hint = '', required = false, options, decimal = false, placeholder = '', unit = '', rows = 3, attrs = '' }) {
  const id = 'f_' + name + '_' + Math.random().toString(36).slice(2, 6);
  let input;
  const v = value ?? '';
  if (options) {
    input = `<select id="${id}" name="${name}" ${required ? 'required' : ''} ${attrs}>${options.map(o => {
      const [val, lab] = Array.isArray(o) ? o : [o, o];
      return `<option value="${esc(val)}" ${String(val) === String(v) ? 'selected' : ''}>${esc(lab)}</option>`;
    }).join('')}</select>`;
  } else if (type === 'textarea') {
    input = `<textarea id="${id}" name="${name}" rows="${rows}" placeholder="${esc(placeholder)}" ${attrs}>${esc(v)}</textarea>`;
  } else if (decimal) {
    const shown = typeof v === 'number' ? String(v).replace('.', ',') : v;
    input = `<input id="${id}" name="${name}" type="text" inputmode="decimal" autocomplete="off" value="${esc(shown)}" placeholder="${esc(placeholder)}" ${required ? 'required' : ''} data-decimal ${attrs}>`;
  } else {
    input = `<input id="${id}" name="${name}" type="${type}" value="${esc(v)}" placeholder="${esc(placeholder)}" ${required ? 'required' : ''} ${attrs}>`;
  }
  return `<div class="field"><label for="${id}">${esc(label)}${required ? ' <span class="req" aria-label="obligatorio">*</span>' : ''}</label>
    <div class="input-wrap">${input}${unit ? `<span class="unit">${esc(unit)}</span>` : ''}</div>
    ${hint ? `<p class="hint">${hint}</p>` : ''}<p class="err" hidden></p></div>`;
}
export function checkbox({ name, label, checked = false, hint = '' }) {
  return `<label class="check"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}><span>${esc(label)}</span></label>${hint ? `<p class="hint">${hint}</p>` : ''}`;
}

/** Lee un formulario. Valida decimales; devuelve { values, ok }. */
export function readForm(form, { numbers = [], ranges = {} } = {}) {
  const values = {};
  let ok = true;
  form.querySelectorAll('.err').forEach(e => { e.hidden = true; e.textContent = ''; });
  form.querySelectorAll('[aria-invalid]').forEach(e => e.removeAttribute('aria-invalid'));
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') { values[el.name] = el.checked; continue; }
    if (el.type === 'radio') { if (el.checked) values[el.name] = el.value; continue; }
    let v = el.value.trim();
    const fail = (msg) => {
      ok = false; el.setAttribute('aria-invalid', 'true');
      const err = el.closest('.field')?.querySelector('.err');
      if (err) { err.textContent = msg; err.hidden = false; }
    };
    if (el.required && v === '') { fail('Este dato es obligatorio.'); continue; }
    if (el.dataset.decimal !== undefined || numbers.includes(el.name)) {
      if (v === '') { values[el.name] = null; continue; }
      const n = parseNum(v);
      if (isNaN(n)) { fail('Escribí un número válido (por ejemplo 7,4).'); continue; }
      const r = ranges[el.name];
      if (r && ((r.min != null && n < r.min) || (r.max != null && n > r.max))) { fail(`El valor debe estar entre ${fmtNum(r.min)} y ${fmtNum(r.max)}.`); continue; }
      values[el.name] = n;
    } else values[el.name] = v;
  }
  if (!ok) form.querySelector('[aria-invalid]')?.focus();
  return { values, ok };
}

export function stateBadge(state, text, short = false) {
  const st = STATES[state] || STATES.info;
  const t = text || (short ? st.short : st.label);
  return `<span class="badge st-${state}"${short && !text ? ` title="${esc(st.label)}"` : ''}>${icon(st.icon)}<span>${esc(t)}</span></span>`;
}

// ---------- Fotos ----------
/** Comprime una imagen: lado mayor 1280 px, JPEG calidad 0,72. */
export async function compressImage(file, maxSide = 1280, quality = 0.72) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('No se pudo leer la imagen.')); i.src = url; });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale), h = Math.round(img.naturalHeight * scale);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', quality));
    if (!blob) throw new Error('No se pudo comprimir la imagen.');
    return blob;
  } finally { URL.revokeObjectURL(url); }
}

// ---------- Archivos ----------
/** Ofrece compartir (hoja de iOS: Guardar en Archivos / iCloud Drive) o descargar. */
export async function deliverFile(text, filename, mime) {
  const blob = text instanceof Blob ? text : new Blob([text], { type: mime });
  const file = new File([blob], filename, { type: mime });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return 'shared'; }
    catch (e) { if (e.name === 'AbortError') return 'cancelled'; }
  }
  downloadBlob(blob, filename);
  return 'downloaded';
}
export function downloadBlob(blob, filename) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(blob);
  a.href = url; a.download = filename; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function emptyState(text, actionHTML = '') {
  return `<div class="empty">${icon('wave')}<p>${esc(text)}</p>${actionHTML}</div>`;
}
