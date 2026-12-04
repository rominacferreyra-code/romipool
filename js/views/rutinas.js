import { S, save, remove } from '../state.js';
import { field, readForm, checkbox, toast, confirmDialog, sheet } from '../ui.js';
import { icon } from '../icons.js';
import { esc, uid, isValidHM } from '../util.js';
import { describeFreq } from '../tasks.js';
import { CATEGORY_NAMES, defaultRoutines } from '../seed.js';
import { PARAMS } from '../water.js';
import { refresh } from '../actions.js';

const GROUPS = [
  ['verano', 'Verano (diciembre, enero y febrero)'], ['otono', 'Otoño (marzo, abril y mayo)'], ['invierno', 'Invierno (junio, julio y agosto)'],
  ['primavera', 'Primavera (septiembre, octubre y noviembre)'], ['todas', 'Todo el año'], ['intensivo', 'Modo intensivo'], ['puesta', 'Puesta en marcha (7 días)']
];
const groupOf = (r) => r.scope === 'intensivo' ? 'intensivo' : r.scope === 'puesta' ? 'puesta' : (r.seasons || ['todas']).includes('todas') ? 'todas' : r.seasons[0];

export async function render(el) {
  el.innerHTML = `<header class="page-head"><h1>Rutinas</h1><p class="sub">Tareas que se generan solas cada día que corresponde. Editarlas no borra el historial.</p></header>
    <button type="button" class="btn primary block" data-new>${icon('plus')}<span>Nueva tarea recurrente</span></button>
    ${S.settings.intensive ? `<p class="note info">${icon('flame')}<span>El modo intensivo está activo: algunas mediciones diarias de verano se reemplazan por las del modo intensivo.</span></p>` : ''}
    ${GROUPS.map(([g, label]) => {
      const list = S.routines.filter(r => groupOf(r) === g).sort((a, b) => a.time.localeCompare(b.time) || a.title.localeCompare(b.title, 'es'));
      if (!list.length) return '';
      return `<section class="card"><h2>${label}</h2><ul class="simple">${list.map(r => `
        <li data-id="${r.id}" class="${r.active ? '' : 'inactive'}"><button type="button" class="task-body" data-edit>
          <span class="task-title">${esc(r.title)}</span>
          <span class="task-meta">${r.time} · ${esc(describeFreq(r.freq))} · ${esc(CATEGORY_NAMES[r.category] || '')}${r.active ? '' : ' · <strong>Desactivada</strong>'}${r.reminder ? ' · con recordatorio' : ''}${(r.seasons || []).length > 1 ? ' · varias estaciones' : ''}</span></button>
          ${icon('chev')}</li>`).join('')}</ul></section>`;
    }).join('')}
    <button type="button" class="btn ghost block" data-restore>${icon('history')}<span>Recuperar rutinas predeterminadas eliminadas</span></button>`;
  el.querySelector('[data-new]').onclick = () => routineForm();
  el.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => routineForm(S.routines.find(r => r.id === b.closest('li').dataset.id)));
  el.querySelector('[data-restore]').onclick = async () => {
    const missing = defaultRoutines().filter(d => !S.routines.some(r => r.id === d.id));
    if (!missing.length) { toast('No falta ninguna rutina predeterminada.'); return; }
    for (const m of missing) await save('routines', m);
    toast(`Se recuperaron ${missing.length} rutinas.`); refresh();
  };
}

export async function routineForm(r = null) {
  const x = r || { title: '', time: '10:00', category: 'control', seasons: ['todas'], scope: 'normal', freq: { type: 'daily' }, active: true, reminder: true, measure: '' };
  const f = x.freq;
  const days = f.type === 'weekly' ? f.days : [];
  const measures = (x.measure || '').split(',').filter(Boolean);
  await sheet({
    title: r ? 'Editar tarea recurrente' : 'Nueva tarea recurrente',
    body: `<form id="rf" novalidate>
      ${field({ name: 'title', label: 'Tarea', value: x.title, required: true })}
      <div class="row2">${field({ name: 'time', label: 'Hora', type: 'time', value: x.time, required: true })}${field({ name: 'category', label: 'Tipo', options: Object.entries(CATEGORY_NAMES).filter(([k]) => !['seguimiento', 'extra'].includes(k)), value: x.category })}</div>
      ${field({ name: 'scope', label: 'Se aplica', options: [['normal', 'Según la estación'], ['intensivo', 'Solo en modo intensivo'], ['puesta', 'Solo en la puesta en marcha']], value: x.scope || 'normal' })}
      <fieldset class="fs" data-seasons><legend>Estaciones</legend>
        ${[['todas', 'Todo el año'], ['verano', 'Verano'], ['otono', 'Otoño'], ['invierno', 'Invierno'], ['primavera', 'Primavera']].map(([k, l]) => checkbox({ name: 'sea_' + k, label: l, checked: (x.seasons || []).includes(k) })).join('')}
      </fieldset>
      ${field({ name: 'ftype', label: 'Frecuencia', options: [['daily', 'Todos los días'], ['weekly', 'Algunos días de la semana'], ['monthlyNth', 'Un día de la semana por mes (ej.: primer sábado)'], ['monthlyDay', 'Un día fijo del mes'], ['yearly', 'Una vez por año'], ['everyN', 'Cada cierta cantidad de días']], value: f.type })}
      <div data-f="weekly"><fieldset class="fs"><legend>Días</legend><div class="days">${[1, 2, 3, 4, 5, 6, 0].map(d => `<label class="day"><input type="checkbox" name="d_${d}" ${days.includes(d) ? 'checked' : ''}><span>${['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'][d]}</span></label>`).join('')}</div></fieldset></div>
      <div data-f="monthlyNth" class="row2">${field({ name: 'nth', label: 'Cuál', options: [['1', 'Primer'], ['2', 'Segundo'], ['3', 'Tercer'], ['4', 'Cuarto'], ['-1', 'Último']], value: String(f.nth ?? 1) })}${field({ name: 'nthWd', label: 'Día', options: [['1', 'lunes'], ['2', 'martes'], ['3', 'miércoles'], ['4', 'jueves'], ['5', 'viernes'], ['6', 'sábado'], ['0', 'domingo']], value: String(f.weekday ?? 6) })}</div>
      <div data-f="monthlyDay">${field({ name: 'mday', label: 'Día del mes', decimal: true, value: f.day ?? 1 })}</div>
      <div data-f="yearly" class="row2">${field({ name: 'ymonth', label: 'Mes', options: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'].map((m, i) => [String(i + 1), m]), value: String(f.month ?? 1) })}${field({ name: 'yday', label: 'Día', decimal: true, value: f.day ?? 1 })}</div>
      <div data-f="everyN" class="row2">${field({ name: 'everyN', label: 'Cada (días)', decimal: true, value: f.n ?? 2 })}${field({ name: 'everyFrom', label: 'A partir del', type: 'date', value: f.from || '' })}</div>
      <fieldset class="fs"><legend>Acceso directo para registrar medición (opcional)</legend><div class="days">${PARAMS.filter(p => ['ph', 'cl', 'cc', 'alk', 'ch', 'cya', 'pressure', 'clarity', 'temp'].includes(p.key)).map(p => `<label class="day"><input type="checkbox" name="m_${p.key}" ${measures.includes(p.key) ? 'checked' : ''}><span>${p.short}</span></label>`).join('')}</div></fieldset>
      <div class="row2">${field({ name: 'from', label: 'Desde (opcional)', type: 'date', value: x.from || '' })}${field({ name: 'until', label: 'Hasta (opcional)', type: 'date', value: x.until || '' })}</div>
      ${field({ name: 'notes', label: 'Indicaciones', type: 'textarea', value: x.notes || '' })}
      ${checkbox({ name: 'active', label: 'Activa', checked: x.active })}
      ${checkbox({ name: 'reminder', label: 'Incluir en los recordatorios del Calendario del iPhone', checked: x.reminder })}
    </form>
    ${r ? `<button type="button" class="btn danger ghost block" data-del>${icon('trash')}<span>Eliminar tarea recurrente</span></button>` : ''}`,
    actions: `<button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn primary" data-save>Guardar</button>`,
    onMount: (d) => {
      const form = d.querySelector('#rf');
      const sync = () => {
        d.querySelectorAll('[data-f]').forEach(b => b.classList.toggle('hidden', b.dataset.f !== form.ftype.value));
        d.querySelector('[data-seasons]').classList.toggle('hidden', form.scope.value !== 'normal');
      };
      form.ftype.onchange = sync; form.scope.onchange = sync; sync();
      d.querySelector('[data-del]')?.addEventListener('click', async () => {
        if (!await confirmDialog(`¿Eliminar «${r.title}»?`, { ok: 'Eliminar', danger: true, detail: 'Las tareas ya registradas en el historial se conservan.' })) return;
        await remove('routines', r.id); d.finish(true); refresh();
        toast('Tarea eliminada.', { undo: async () => { await save('routines', r); refresh(); } });
      });
      d.querySelector('[data-save]').onclick = async () => {
        const { values, ok } = readForm(form);
        if (!ok) return;
        if (!isValidHM(values.time)) { toast('La hora no es válida.', { kind: 'error' }); return; }
        let freq;
        switch (values.ftype) {
          case 'daily': freq = { type: 'daily' }; break;
          case 'weekly': {
            const ds = [0, 1, 2, 3, 4, 5, 6].filter(i => values['d_' + i]);
            if (!ds.length) { toast('Elegí al menos un día de la semana.', { kind: 'error' }); return; }
            freq = { type: 'weekly', days: ds }; break;
          }
          case 'monthlyNth': freq = { type: 'monthlyNth', nth: +values.nth, weekday: +values.nthWd }; break;
          case 'monthlyDay': if (!(values.mday >= 1 && values.mday <= 31)) { toast('El día del mes debe estar entre 1 y 31.', { kind: 'error' }); return; } freq = { type: 'monthlyDay', day: Math.round(values.mday) }; break;
          case 'yearly': if (!(values.yday >= 1 && values.yday <= 31)) { toast('El día debe estar entre 1 y 31.', { kind: 'error' }); return; } freq = { type: 'yearly', month: +values.ymonth, day: Math.round(values.yday) }; break;
          case 'everyN': if (!(values.everyN >= 1) || !values.everyFrom) { toast('Indicá cada cuántos días y desde qué fecha.', { kind: 'error' }); return; } freq = { type: 'everyN', n: Math.round(values.everyN), from: values.everyFrom }; break;
        }
        let seasons = ['todas', 'verano', 'otono', 'invierno', 'primavera'].filter(k => values['sea_' + k]);
        if (values.scope !== 'normal' || seasons.includes('todas') || !seasons.length) seasons = ['todas'];
        if (values.from && values.until && values.from > values.until) { toast('La fecha «Desde» debe ser anterior a «Hasta».', { kind: 'error' }); return; }
        const rec = {
          ...(r || {}), id: r?.id || uid('rt'), title: values.title, time: values.time, category: values.category, scope: values.scope,
          seasons, freq, active: values.active, reminder: values.reminder, notes: values.notes, from: values.from || '', until: values.until || '',
          measure: PARAMS.filter(p => values['m_' + p.key]).map(p => p.key).join(',')
        };
        await save('routines', rec);
        d.finish(true); toast('Tarea recurrente guardada.'); refresh();
      };
    }
  });
}
