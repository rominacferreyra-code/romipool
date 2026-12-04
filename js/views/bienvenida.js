// Pantalla de bienvenida: aparece solo la primera vez. Configura la pileta de cada persona en su propio dispositivo.
import { S, saveSettings, save } from '../state.js';
import { setMeta } from '../db.js';
import { field, readForm, checkbox, toast } from '../ui.js';
import { icon } from '../icons.js';
import { todayKey, fmtNum } from '../util.js';
import { estimateVolumeL } from '../calc.js';

export async function render(el, onDone) {
  const p = S.settings.pool;
  el.innerHTML = `
  <section class="welcome">
    <img src="./icons/icon-192.png" alt="" class="welcome-logo" width="88" height="88">
    <h1>Te damos la bienvenida a RomiPool</h1>
    <p class="lead">Organizá el mantenimiento de tu pileta: tareas del día, mediciones, productos y recordatorios.</p>
    <div class="note info">${icon('shield')}<p>Tus datos se guardan solamente en este dispositivo. No hace falta crear una cuenta y nada se envía a internet. Podés cambiar todo después desde Más > Configuración.</p></div>
    <form id="wf" class="card" novalidate>
      <h2>Tu pileta</h2>
      ${field({ name: 'name', label: 'Nombre de la pileta', value: p.name === 'Mi pileta' ? '' : p.name, placeholder: 'Ej.: Pileta de casa', required: true })}
      ${field({ name: 'type', label: 'Material', options: [['', 'Elegir…'], 'Fibra de vidrio', 'Hormigón / material', 'Vinilo (liner)', 'Estructural / lona', 'Otro'], value: p.type, required: true })}
      ${checkbox({ name: 'beach', label: 'Tiene playa húmeda', checked: p.beach })}
      <h3>Medidas</h3>
      <div class="row2">${field({ name: 'length', label: 'Largo', decimal: true, value: p.length, unit: 'm' })}${field({ name: 'width', label: 'Ancho', decimal: true, value: p.width, unit: 'm' })}</div>
      <div class="row2">${field({ name: 'minDepth', label: 'Profundidad mínima', decimal: true, value: p.minDepth, unit: 'm' })}${field({ name: 'maxDepth', label: 'Profundidad máxima', decimal: true, value: p.maxDepth, unit: 'm' })}</div>
      <h3>Capacidad</h3>
      ${field({ name: 'capacityL', label: 'Capacidad', decimal: true, value: p.capacityL, unit: 'litros', hint: 'Es el dato más importante para la calculadora de productos.' })}
      <button type="button" class="btn ghost small-btn" data-est>${icon('calc')}<span>Estimar con las medidas</span></button>
      <p class="small" id="est-msg" aria-live="polite"></p>
      ${checkbox({ name: 'capacityEstimated', label: 'La capacidad es estimada (todavía no la confirmé)', checked: p.capacityEstimated !== false })}
      ${field({ name: 'fillDate', label: 'Fecha de llenado', type: 'date', value: p.fillDate || todayKey(), required: true, hint: 'Durante los primeros 7 días desde esta fecha se activa el modo puesta en marcha.' })}
      <h3>Equipamiento</h3>
      <p class="small muted">Si todavía no lo sabés, dejalo vacío y completalo más adelante.</p>
      <div class="row2">${field({ name: 'pumpBrand', label: 'Marca de la bomba', value: p.pumpBrand })}${field({ name: 'pumpModel', label: 'Modelo de la bomba', value: p.pumpModel })}</div>
      ${field({ name: 'pumpFlow', label: 'Caudal efectivo de la bomba', decimal: true, value: p.pumpFlow, unit: 'm³/h' })}
      ${field({ name: 'filterType', label: 'Tipo de filtro', options: [['', 'No sé todavía'], 'Arena', 'Vidrio filtrante', 'Cartucho', 'Otro'], value: p.filterType })}
      ${field({ name: 'disinfection', label: 'Desinfección', options: ['Cloro líquido', 'Cloro granulado', 'Pastillas de cloro', 'Cloración salina', 'Otra'], value: p.disinfection })}
      <button type="submit" class="btn primary block">${icon('check')}<span>Empezar a usar RomiPool</span></button>
    </form>
  </section>`;
  const form = el.querySelector('#wf');
  el.querySelector('[data-est]').onclick = () => {
    const { values } = readForm(form);
    const avg = values.minDepth && values.maxDepth ? (values.minDepth + values.maxDepth) / 2 : null;
    const v = estimateVolumeL(values.length, values.width, avg);
    const msg = el.querySelector('#est-msg');
    if (!v) { msg.textContent = 'Para estimar, completá largo, ancho, profundidad mínima y profundidad máxima.'; return; }
    const r = Math.round(v / 100) * 100;
    form.capacityL.value = String(r);
    form.capacityEstimated.checked = true;
    msg.textContent = `Estimación rectangular: ${fmtNum(r)} litros. Las formas irregulares, escalones o playa húmeda cambian el volumen real: confirmalo con el instalador o el fabricante.`;
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const { values, ok } = readForm(form, { ranges: { length: { min: 0.5, max: 100 }, width: { min: 0.5, max: 100 }, minDepth: { min: 0.1, max: 10 }, maxDepth: { min: 0.1, max: 10 }, capacityL: { min: 100, max: 5e6 }, pumpFlow: { min: 0.1, max: 200 } } });
    if (!ok) return;
    Object.assign(S.settings.pool, values);
    await saveSettings();
    const pump = S.equipment.find(x => x.id === 'eq_bomba');
    if (pump) await save('equipment', { ...pump, brand: values.pumpBrand || pump.brand, model: values.pumpModel || pump.model, flow: values.pumpFlow ?? pump.flow });
    const filt = S.equipment.find(x => x.id === 'eq_filtro');
    if (filt && values.filterType) await save('equipment', { ...filt, filterMedia: values.filterType });
    await setMeta('onboarded', true);
    await setMeta('startKey', todayKey());
    S.startKey = todayKey();
    toast('¡Listo! Tu pileta quedó configurada.');
    onDone();
  };
}
