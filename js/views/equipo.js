import { S, save, remove, capacityL, savePhoto } from '../state.js';
import { field, readForm, toast, confirmDialog, sheet, compressImage, emptyState } from '../ui.js';
import { icon } from '../icons.js';
import { esc, uid, fmtDate, fmtNum, fmtMoney, todayKey, diffDays } from '../util.js';
import { turnoverHours } from '../calc.js';
import { refresh, renderPhotoStrip } from '../actions.js';

const TYPES = [['bomba', 'Bomba'], ['filtro', 'Filtro'], ['valvula', 'Válvula selectora'], ['skimmer', 'Skimmer'], ['climatizador', 'Climatizador'], ['temporizador', 'Temporizador'], ['cobertor', 'Cobertor'], ['salino', 'Clorador salino'], ['otro', 'Otro equipo']];
const STATUS = [['instalado', 'Instalado'], ['previsto', 'Previsto / futuro'], ['fuera', 'Fuera de servicio']];

export async function render(el) {
  const pump = S.equipment.find(e => e.type === 'bomba');
  const flow = pump?.flow ?? S.settings.pool.pumpFlow;
  el.innerHTML = `<header class="page-head"><h1>Equipamiento</h1></header>
    <section class="card"><h2>Recirculación teórica</h2>
      <form id="tc" class="row2" novalidate>${field({ name: 'vol', label: 'Volumen', decimal: true, value: capacityL(), unit: 'L' })}${field({ name: 'flow', label: 'Caudal efectivo', decimal: true, value: flow, unit: 'm³/h' })}</form>
      <p class="lead" id="tres" aria-live="polite"></p>
      <p class="small muted">Es el tiempo para que pase por el filtro un volumen igual al de la pileta. El caudal efectivo suele ser menor que el nominal de la bomba por las pérdidas de carga. La recirculación teórica no garantiza por sí sola una filtración suficiente.</p></section>
    <button type="button" class="btn primary block" data-new>${icon('plus')}<span>Agregar equipo</span></button>
    <ul class="cards">${S.equipment.map(e => {
      const next = e.nextMaintenance ? diffDays(todayKey(), e.nextMaintenance) : null;
      const wEnd = e.warrantyEnd ? diffDays(todayKey(), e.warrantyEnd) : null;
      return `<li class="card" data-id="${e.id}"><div class="row-between"><div><h3>${esc(e.name)}</h3>
        <p class="small muted">${esc([e.brand, e.model].filter(Boolean).join(' ') || 'Sin datos cargados')} · ${STATUS.find(s => s[0] === e.status)?.[1] || ''}</p></div>
        <button type="button" class="btn ghost small-btn" data-edit>Abrir</button></div>
        ${next !== null ? `<p class="small">${icon(next < 0 ? 'alert' : 'wrench', 'inline')} Próximo mantenimiento: ${fmtDate(e.nextMaintenance)}${next < 0 ? ' (vencido)' : ''}</p>` : ''}
        ${wEnd !== null ? `<p class="small">${icon('shield', 'inline')} Garantía hasta ${fmtDate(e.warrantyEnd)}${wEnd < 0 ? ' (vencida)' : ''}</p>` : ''}</li>`;
    }).join('')}</ul>`;
  const calc = () => {
    const { values } = readForm(el.querySelector('#tc'));
    const h = turnoverHours(values.vol, values.flow);
    el.querySelector('#tres').textContent = h ? `${fmtNum(h, 1)} horas por recirculación completa` : 'Completá el volumen y el caudal efectivo de la bomba para calcular.';
  };
  el.querySelector('#tc').oninput = calc; calc();
  el.querySelector('[data-new]').onclick = () => equipForm();
  el.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => equipForm(S.equipment.find(e => e.id === b.closest('li').dataset.id)));
}

async function equipForm(e = null) {
  const x = e || { type: 'otro', name: '', status: 'instalado', photoIds: [] };
  const photoIds = [...(x.photoIds || [])];
  const logs = e ? S.maintenance.filter(m => m.equipmentId === e.id).sort((a, b) => b.date.localeCompare(a.date)) : [];
  await sheet({
    title: e ? e.name : 'Nuevo equipo',
    body: `<form id="ef" novalidate>
      <div class="row2">${field({ name: 'name', label: 'Nombre', value: x.name, required: true })}${field({ name: 'type', label: 'Tipo', options: TYPES, value: x.type })}</div>
      ${field({ name: 'status', label: 'Estado', options: STATUS, value: x.status })}
      <div class="row2">${field({ name: 'brand', label: 'Marca', value: x.brand })}${field({ name: 'model', label: 'Modelo', value: x.model })}</div>
      ${field({ name: 'serial', label: 'Número de serie', value: x.serial })}
      ${x.type === 'bomba' ? field({ name: 'flow', label: 'Caudal efectivo', decimal: true, value: x.flow, unit: 'm³/h' }) : ''}
      ${x.type === 'filtro' ? field({ name: 'filterMedia', label: 'Material filtrante', value: x.filterMedia }) : ''}
      <div class="row2">${field({ name: 'buyDate', label: 'Fecha de compra', type: 'date', value: x.buyDate })}${field({ name: 'installDate', label: 'Fecha de instalación', type: 'date', value: x.installDate })}</div>
      <div class="row2">${field({ name: 'price', label: 'Precio', decimal: true, value: x.price, unit: '$' })}${field({ name: 'warranty', label: 'Garantía', value: x.warranty, placeholder: 'Ej.: 12 meses' })}</div>
      <div class="row2">${field({ name: 'warrantyEnd', label: 'Vence la garantía', type: 'date', value: x.warrantyEnd })}${field({ name: 'nextMaintenance', label: 'Próximo mantenimiento', type: 'date', value: x.nextMaintenance })}</div>
      ${field({ name: 'manual', label: 'Manual de instrucciones (enlace o ubicación)', value: x.manual })}
      ${field({ name: 'links', label: 'Enlaces', value: x.links })}
      ${field({ name: 'notes', label: 'Observaciones', type: 'textarea', value: x.notes })}
      <div class="field"><label>Fotografías</label><div class="photos" id="ephotos"></div>
        <label class="btn ghost small-btn">${icon('camera')}<span>Agregar foto</span><input type="file" accept="image/*" id="ephoto" hidden></label></div>
    </form>
    ${e ? `<h3>Mantenimiento realizado</h3>
      <form id="mf" class="row2" novalidate>${field({ name: 'date', label: 'Fecha', type: 'date', value: todayKey() })}${field({ name: 'title', label: 'Tarea', placeholder: 'Ej.: limpieza del prefiltro' })}</form>
      <button type="button" class="btn ghost small-btn" data-addm>${icon('plus')}<span>Registrar mantenimiento</span></button>
      ${logs.length ? `<ul class="simple">${logs.map(m => `<li data-mid="${m.id}"><span>${fmtDate(m.date)} · ${esc(m.title)}</span><button type="button" class="icon-btn" data-delm aria-label="Eliminar">${icon('trash')}</button></li>`).join('')}</ul>` : '<p class="small muted">Sin mantenimientos registrados.</p>'}
      <button type="button" class="btn danger ghost block" data-del>${icon('trash')}<span>Eliminar equipo</span></button>` : ''}`,
    actions: `<button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn primary" data-save>Guardar</button>`,
    onMount: (d) => {
      const box = d.querySelector('#ephotos');
      const draw = () => renderPhotoStrip(box, photoIds, (id) => { photoIds.splice(photoIds.indexOf(id), 1); draw(); });
      draw();
      d.querySelector('#ephoto').onchange = async (ev) => { const f = ev.target.files[0]; if (!f) return; try { photoIds.push(await savePhoto(await compressImage(f))); draw(); } catch (err) { toast(err.message, { kind: 'error' }); } };
      d.querySelector('[data-addm]')?.addEventListener('click', async () => {
        const { values } = readForm(d.querySelector('#mf'));
        if (!values.title || !values.date) { toast('Indicá la fecha y la tarea realizada.', { kind: 'error' }); return; }
        await save('maintenance', { id: uid('mt'), equipmentId: e.id, date: values.date, title: values.title });
        d.finish(true); toast('Mantenimiento registrado.'); refresh();
      });
      d.querySelectorAll('[data-delm]').forEach(b => b.onclick = async () => { await remove('maintenance', b.closest('li').dataset.mid); d.finish(true); refresh(); });
      d.querySelector('[data-del]')?.addEventListener('click', async () => {
        if (!await confirmDialog(`¿Eliminar «${e.name}»?`, { ok: 'Eliminar', danger: true })) return;
        await remove('equipment', e.id); d.finish(true); refresh();
        toast('Equipo eliminado.', { undo: async () => { await save('equipment', e); refresh(); } });
      });
      d.querySelector('[data-save]').onclick = async () => {
        const { values, ok } = readForm(d.querySelector('#ef'), { ranges: { flow: { min: 0.1, max: 500 } } });
        if (!ok) return;
        await save('equipment', { ...x, ...values, id: e?.id || uid('eq'), photoIds });
        if (values.type === 'bomba' && values.flow) { S.settings.pool.pumpFlow = values.flow; const { saveSettings } = await import('../state.js'); await saveSettings(); }
        d.finish(true); toast('Equipo guardado.'); refresh();
      };
    }
  });
}
