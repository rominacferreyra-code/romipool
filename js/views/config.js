import { S, saveSettings, save } from '../state.js';
import { field, readForm, checkbox, toast } from '../ui.js';
import { icon } from '../icons.js';
import { esc, fmtNum, isValidHM, hmToMin } from '../util.js';
import { estimateVolumeL } from '../calc.js';
import { PARAM, PARAMS } from '../water.js';
import { refresh } from '../actions.js';

const SEASONS = [['verano', 'Verano (dic–feb)'], ['otono', 'Otoño (mar–may)'], ['invierno', 'Invierno (jun–ago)'], ['primavera', 'Primavera (sep–nov)'], ['intensivo', 'Modo intensivo']];
const RANGE_KEYS = ['ph', 'cl', 'cc', 'alk', 'cya', 'ch', 'temp'];

export async function render(el) {
  const st = S.settings, p = st.pool;
  el.innerHTML = `<header class="page-head"><h1>Configuración</h1></header>
  <form id="cfg" novalidate>
  <section class="card"><h2>Datos de la pileta</h2>
    ${field({ name: 'name', label: 'Nombre', value: p.name, required: true })}
    ${field({ name: 'location', label: 'Ubicación', value: p.location, hint: 'Opcional. Queda guardada solo en este dispositivo.' })}
    ${field({ name: 'type', label: 'Material', value: p.type })}
    <div class="row2">${field({ name: 'length', label: 'Largo', decimal: true, value: p.length, unit: 'm' })}${field({ name: 'width', label: 'Ancho', decimal: true, value: p.width, unit: 'm' })}</div>
    <div class="row2">${field({ name: 'minDepth', label: 'Prof. mínima', decimal: true, value: p.minDepth, unit: 'm' })}${field({ name: 'maxDepth', label: 'Prof. máxima', decimal: true, value: p.maxDepth, unit: 'm' })}</div>
    ${checkbox({ name: 'beach', label: 'Tiene playa húmeda', checked: p.beach })}
    ${field({ name: 'capacityL', label: 'Capacidad', decimal: true, value: p.capacityL, unit: 'litros' })}
    ${checkbox({ name: 'capacityEstimated', label: 'Capacidad estimada (sin confirmar)', checked: p.capacityEstimated })}
    <button type="button" class="btn ghost small-btn" data-est>${icon('calc')}<span>Estimar con las medidas</span></button><p class="small" id="est" aria-live="polite"></p>
    ${field({ name: 'fillDate', label: 'Fecha de llenado', type: 'date', value: p.fillDate })}
    ${field({ name: 'heaterPlanned', label: 'Climatizador (previsto o instalado)', value: p.heaterPlanned })}
    ${field({ name: 'cover', label: 'Cobertor', value: p.cover })}
    ${field({ name: 'disinfection', label: 'Desinfección', options: ['Cloro líquido', 'Cloro granulado', 'Pastillas de cloro', 'Cloración salina', 'Otra'], value: p.disinfection })}
    ${checkbox({ name: 'saltPlanned', label: 'Prevé incorporar cloración salina', checked: p.saltPlanned })}
    ${field({ name: 'stabilizer', label: '¿Se usa estabilizante (ácido cianúrico)?', options: [['desconocido', 'No sé / según mediciones'], ['si', 'Sí'], ['no', 'No']], value: p.stabilizer, hint: 'Define el mínimo de cloro libre: 1 ppm sin estabilizante y 2 ppm con estabilizante (valores de referencia editables abajo).' })}
  </section>
  <section class="card"><h2>Filtrado y equipos</h2>
    ${field({ name: 'filtrationSystem', label: 'Sistema de filtración', value: p.filtrationSystem })}
    <div class="row2">${field({ name: 'pumpBrand', label: 'Marca de bomba', value: p.pumpBrand })}${field({ name: 'pumpModel', label: 'Modelo de bomba', value: p.pumpModel })}</div>
    ${field({ name: 'pumpFlow', label: 'Caudal efectivo de la bomba', decimal: true, value: p.pumpFlow, unit: 'm³/h' })}
    ${field({ name: 'filterType', label: 'Tipo de filtro', value: p.filterType })}
    <div class="row2">${field({ name: 'filterCleanPressure', label: 'Presión con filtro limpio', decimal: true, value: p.filterCleanPressure })}${field({ name: 'pressureUnit', label: 'Unidad del manómetro', options: ['kg/cm²', 'bar', 'psi'], value: p.pressureUnit || 'kg/cm²' })}</div>
    <h3>Horarios de filtrado orientativos</h3>
    <p class="hint">Escribí uno o más períodos separados por coma, en formato 24 horas. Ej.: 09:00-13:00, 15:00-19:00. Ajustalos según capacidad, temperatura, uso y caudal de la bomba.</p>
    ${SEASONS.map(([k, l]) => field({ name: 'filt_' + k, label: l, value: (st.filtration[k] || []).map(f => `${f.from}-${f.to}`).join(', ') })).join('')}
  </section>
  <section class="card"><h2>Qué medís</h2>
    <p class="hint">Solo estos aparecen en «Registrar medición» y en Agua. Los demás quedan plegados en «Otros parámetros», por si algún día los medís.</p>
    <div class="days">${PARAMS.map(p => `<label class="day"><input type="checkbox" name="mk_${p.key}" ${(st.measureKeys || []).includes(p.key) ? 'checked' : ''}><span>${p.short}</span></label>`).join('')}</div>
  </section>
  <section class="card"><h2>Modo de uso</h2>
    ${checkbox({ name: 'intensive', label: 'Modo intensivo (pileta climatizada o uso frecuente)', checked: st.intensive, hint: 'Activa controles diarios más frecuentes en cualquier estación. Las rutinas reducidas de otoño, invierno y primavera son solo para períodos sin uso.' })}
  </section>
  <section class="card"><h2>Rangos objetivo (orientativos)</h2>
    <p class="hint">Son valores de referencia editables. No garantizan la seguridad sanitaria.</p>
    <div class="range-row"><span>Cloro libre con estabilizante (cloro granulado, pastillas o ácido cianúrico en el agua) (ppm)</span><div class="row2">
      ${field({ name: 'r_clStab_min', label: 'Mínimo', decimal: true, value: st.ranges.clStab?.min })}${field({ name: 'r_clStab_max', label: 'Máximo', decimal: true, value: st.ranges.clStab?.max })}</div>
      <p class="hint">El estabilizante le quita fuerza al cloro, por eso con estabilizante el rango es más alto.</p></div>
    ${RANGE_KEYS.map(k => `<div class="range-row"><span>${PARAM[k].label}${PARAM[k].unit ? ' (' + PARAM[k].unit + ')' : ''}</span><div class="row2">
      ${field({ name: `r_${k}_min`, label: 'Mínimo', decimal: true, value: st.ranges[k]?.min })}${field({ name: `r_${k}_max`, label: 'Máximo', decimal: true, value: st.ranges[k]?.max })}</div></div>`).join('')}
  </section>
  <section class="card"><h2>Límites para «No apto para el baño»</h2>
    <p class="hint">Fuera de estos valores, RomiPool indica que no se debe usar la pileta según los parámetros registrados.</p>
    <div class="row2">${field({ name: 's_phMin', label: 'pH mínimo', decimal: true, value: st.safety.phMin })}${field({ name: 's_phMax', label: 'pH máximo', decimal: true, value: st.safety.phMax })}</div>
    <div class="row2">${field({ name: 's_clMinNoCya', label: 'Cloro libre mínimo sin estabilizante', decimal: true, value: st.safety.clMinNoCya, unit: 'ppm' })}${field({ name: 's_clMinCya', label: 'Cloro libre mínimo con estabilizante', decimal: true, value: st.safety.clMinCya, unit: 'ppm' })}</div>
    <div class="row2">${field({ name: 's_clMax', label: 'Cloro libre máximo', decimal: true, value: st.safety.clMax, unit: 'ppm' })}${field({ name: 's_cyaMax', label: 'Ácido cianúrico máximo', decimal: true, value: st.safety.cyaMax, unit: 'ppm' })}</div>
  </section>
  <section class="card"><h2>Avisos y apariencia</h2>
    ${field({ name: 'recencyHours', label: 'Una medición de pH y cloro deja de ser reciente después de', decimal: true, value: st.recencyHours, unit: 'horas' })}
    ${field({ name: 'backupReminderDays', label: 'Recordarme hacer copia de seguridad cada', decimal: true, value: st.backupReminderDays, unit: 'días' })}
    ${field({ name: 'theme', label: 'Apariencia', options: [['auto', 'Automática (según el teléfono)'], ['claro', 'Modo claro'], ['oscuro', 'Modo oscuro']], value: st.theme })}
  </section>
  <button type="submit" class="btn primary block sticky-save">${icon('check')}<span>Guardar configuración</span></button>
  </form>`;
  const form = el.querySelector('#cfg');
  el.querySelector('[data-est]').onclick = () => {
    const { values } = readForm(form);
    const avg = values.minDepth && values.maxDepth ? (values.minDepth + values.maxDepth) / 2 : null;
    const v = estimateVolumeL(values.length, values.width, avg);
    const msg = el.querySelector('#est');
    if (!v) { msg.textContent = 'Completá largo, ancho y ambas profundidades.'; return; }
    const r = Math.round(v / 100) * 100;
    form.capacityL.value = String(r); form.capacityEstimated.checked = true;
    msg.textContent = `Estimación rectangular: ${fmtNum(r)} litros. Confirmá la capacidad real con el instalador o fabricante.`;
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const { values, ok } = readForm(form, { ranges: { capacityL: { min: 100, max: 5e6 }, recencyHours: { min: 1, max: 720 }, backupReminderDays: { min: 1, max: 365 }, s_phMin: { min: 0, max: 14 }, s_phMax: { min: 0, max: 14 } } });
    if (!ok) return;
    const filtration = {};
    for (const [k, l] of SEASONS) {
      const txt = values['filt_' + k] || '';
      const parts = txt.split(',').map(s => s.trim()).filter(Boolean);
      const list = [];
      for (const part of parts) {
        const m = part.match(/^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/);
        const norm = (h) => h.padStart(5, '0');
        if (!m || !isValidHM(norm(m[1])) || !isValidHM(norm(m[2])) || hmToMin(norm(m[1])) >= hmToMin(norm(m[2]))) { toast(`Horario de filtrado inválido en ${l}: «${part}». Usá el formato 09:00-13:00.`, { kind: 'error' }); return; }
        list.push({ from: norm(m[1]), to: norm(m[2]) });
      }
      filtration[k] = list;
    }
    const pKeys = ['name', 'location', 'type', 'length', 'width', 'minDepth', 'maxDepth', 'beach', 'capacityL', 'capacityEstimated', 'fillDate', 'heaterPlanned', 'cover', 'disinfection', 'saltPlanned', 'stabilizer', 'filtrationSystem', 'pumpBrand', 'pumpModel', 'pumpFlow', 'filterType', 'filterCleanPressure', 'pressureUnit'];
    for (const k of pKeys) st.pool[k] = values[k];
    for (const k of RANGE_KEYS) st.ranges[k] = { min: values[`r_${k}_min`], max: values[`r_${k}_max`] };
    st.ranges.clStab = { min: values.r_clStab_min, max: values.r_clStab_max };
    for (const k of Object.keys(st.safety)) if (values['s_' + k] != null) st.safety[k] = values['s_' + k];
    st.filtration = filtration;
    st.measureKeys = PARAMS.filter(p => values['mk_' + p.key]).map(p => p.key);
    if (!st.measureKeys.includes('ph') || !st.measureKeys.includes('cl')) { st.measureKeys = [...new Set(['ph', 'cl', ...st.measureKeys])]; toast('pH y cloro libre quedan siempre: son la base del control.'); }
    st.intensive = values.intensive;
    st.recencyHours = values.recencyHours || 36;
    st.backupReminderDays = values.backupReminderDays || 7;
    st.theme = values.theme;
    await saveSettings();
    const pump = S.equipment.find(x => x.id === 'eq_bomba');
    if (pump) await save('equipment', { ...pump, brand: pump.brand || values.pumpBrand, model: pump.model || values.pumpModel, flow: values.pumpFlow ?? pump.flow });
    window.dispatchEvent(new Event('romipool:theme'));
    toast('Configuración guardada.');
    refresh();
  };
}
