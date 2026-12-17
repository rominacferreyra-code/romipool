import { S, save, remove } from '../state.js';
import { field, readForm, toast, confirmDialog, sheet } from '../ui.js';
import { icon } from '../icons.js';
import { esc, uid, todayKey, isValidHM, fmtDate } from '../util.js';
import { createOneoffs, refresh } from '../actions.js';

const timeText = (t) => t === 'ahora' ? 'ahora' : t === 'atardecer' ? 'al atardecer' : /^ahora\+\d+$/.test(t || '') ? `${t.split('+')[1]} horas después` : t;
const when = (s) => `${s.offset === 0 ? 'Hoy' : s.offset === 1 ? 'Mañana' : `En ${s.offset} días`}${s.time ? ', ' + timeText(s.time) : ''}`;

export async function render(el) {
  const recent = S.incidents.filter(i => i.type === 'Rutina extraordinaria').sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  el.innerHTML = `<header class="page-head"><h1>Rutinas extraordinarias</h1><p class="sub">Al activar una, sus tareas se agregan a Hoy y a los días siguientes.</p></header>
    ${[...S.extraTemplates].sort((a, b) => a.name.localeCompare(b.name, 'es')).map(t => `<section class="card" data-id="${t.id}"><div class="row-between"><h2>${esc(t.name)}</h2><span class="count">${t.steps.length} tareas</span></div>
      <details><summary>Ver tareas</summary><ul class="small">${t.steps.map(s => `<li><strong>${when(s)}:</strong> ${esc(s.title)}</li>`).join('')}</ul></details>
      <div class="btn-row"><button type="button" class="btn primary" data-act>${icon('play')}<span>Activar</span></button><button type="button" class="btn ghost" data-edit>${icon('edit')}<span>Editar</span></button></div></section>`).join('')}
    <button type="button" class="btn ghost block" data-new>${icon('plus')}<span>Nueva rutina extraordinaria</span></button>
    ${recent.length ? `<section class="card"><h2>Activadas recientemente</h2><ul class="simple">${recent.map(i => `<li><span>${fmtDate(i.date)} · ${esc(i.title)}</span></li>`).join('')}</ul></section>` : ''}`;
  el.querySelectorAll('[data-act]').forEach(b => b.onclick = async () => {
    const t = S.extraTemplates.find(x => x.id === b.closest('[data-id]').dataset.id);
    if (!await confirmDialog(`¿Activar «${t.name}»?`, { ok: 'Activar', detail: `Se agregarán ${t.steps.length} tareas a partir de hoy.` })) return;
    const n = await createOneoffs(t.steps, 'extra', ` (${t.name.toLowerCase()})`);
    await save('incidents', { id: uid('in'), date: todayKey(), type: 'Rutina extraordinaria', title: t.name, notes: `${n} tareas agregadas` });
    toast(`Se agregaron ${n} tareas. Las vas a ver en Hoy.`);
    location.hash = '#/hoy';
  });
  el.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => templateForm(S.extraTemplates.find(x => x.id === b.closest('[data-id]').dataset.id)));
  el.querySelector('[data-new]').onclick = () => templateForm();
}

async function templateForm(t = null) {
  const steps = t ? t.steps.map(s => ({ ...s })) : [{ offset: 0, time: 'ahora', title: '' }];
  const rowHTML = (s, i) => `<div class="step-row" data-i="${i}">
    <select name="off_${i}" aria-label="Día">${[0, 1, 2, 3, 4, 5, 6, 7].map(o => `<option value="${o}" ${o === s.offset ? 'selected' : ''}>${o === 0 ? 'Hoy' : o === 1 ? 'Mañana' : `Día +${o}`}</option>`).join('')}</select>
    <input name="time_${i}" aria-label="Hora (o «ahora»)" value="${esc(s.time)}" placeholder="09:00, ahora o atardecer">
    <input name="title_${i}" aria-label="Tarea" value="${esc(s.title)}" placeholder="Tarea">
    <button type="button" class="icon-btn" data-rm="${i}" aria-label="Quitar tarea">${icon('close')}</button></div>`;
  await sheet({
    title: t ? 'Editar rutina extraordinaria' : 'Nueva rutina extraordinaria', wide: true,
    body: `<form id="tf" novalidate>${field({ name: 'name', label: 'Nombre', value: t?.name || '', required: true })}
      <p class="hint">Para cada tarea elegí el día, la hora (formato 24 horas, o escribí «ahora» o «atardecer») y la descripción.</p>
      <div id="steps"></div><button type="button" class="btn ghost small-btn" data-add>${icon('plus')}<span>Agregar tarea</span></button></form>
      ${t ? `<button type="button" class="btn danger ghost block" data-del>${icon('trash')}<span>Eliminar rutina</span></button>` : ''}`,
    actions: `<button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn primary" data-save>Guardar</button>`,
    onMount: (d) => {
      const box = d.querySelector('#steps');
      const read = () => steps.forEach((s, i) => { const f = d.querySelector('#tf'); s.offset = +f[`off_${i}`].value; s.time = f[`time_${i}`].value.trim(); s.title = f[`title_${i}`].value.trim(); });
      const draw = () => { box.innerHTML = steps.map(rowHTML).join(''); box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { read(); steps.splice(+b.dataset.rm, 1); draw(); }); };
      draw();
      d.querySelector('[data-add]').onclick = () => { read(); steps.push({ offset: 0, time: '09:00', title: '' }); draw(); };
      d.querySelector('[data-del]')?.addEventListener('click', async () => {
        if (!await confirmDialog(`¿Eliminar «${t.name}»?`, { ok: 'Eliminar', danger: true })) return;
        await remove('extraTemplates', t.id); d.finish(true); refresh();
        toast('Rutina eliminada.', { undo: async () => { await save('extraTemplates', t); refresh(); } });
      });
      d.querySelector('[data-save]').onclick = async () => {
        read();
        const { values, ok } = readForm(d.querySelector('#tf'));
        if (!ok) return;
        const clean = steps.filter(s => s.title);
        if (!clean.length) { toast('Agregá al menos una tarea.', { kind: 'error' }); return; }
        const special = (t) => t === 'ahora' || t === 'atardecer' || /^ahora\+\d+$/.test(t);
        const bad = clean.find(s => s.time !== '' && !special(s.time) && !isValidHM(s.time.padStart(5, '0')));
        if (bad) { toast(`Hora inválida en «${bad.title}». Usá 09:00, «ahora» o «atardecer».`, { kind: 'error' }); return; }
        clean.forEach(s => { if (s.time && !special(s.time)) s.time = s.time.padStart(5, '0'); });
        await save('extraTemplates', { ...(t || {}), id: t?.id || uid('ex'), name: values.name, steps: clean });
        d.finish(true); toast('Rutina guardada.'); refresh();
      };
    }
  });
}
