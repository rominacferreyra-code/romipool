// Lógica del control guiado: decide qué poner a partir de pH, cloro libre, foto del agua y datos de las etiquetas.
// Funciones puras (sin base de datos) para poder probarlas.
import { diffDays, addDays } from './util.js';
import { bicarbonate } from './calc.js';
import { clRange } from './water.js';

/** Datos de etiquetas encontrados públicamente. Se ofrecen para precargar; siempre hay que verificarlos con el envase. */
export const PRESETS = {
  chlorine: [
    { id: 'nataclor_instantaneo', label: 'Nataclor Cloro Activo Granulado Instantáneo', name: 'Cloro granulado Nataclor Instantáneo', qty: 20, unit: 'g', perL: 10000, pct: null, freq: 'diaria', stabilized: true,
      wait: 'Esparcilo sobre toda la superficie al caer el sol, con el filtro funcionando.',
      note: 'Dato de publicaciones de venta: 20 g cada 10.000 L todos los días en verano y una vez por semana en invierno; duplicar con uso excesivo, lluvia o mucho calor. Se vende como estabilizado ante el sol.' }
  ],
  algaecide: [
    { id: 'nataclor_alguicida', label: 'Nataclor Alguicida (envase de 1 L)', name: 'Alguicida Nataclor', qty: 1000, unit: 'mL', perL: 100000, strongQty: null,
      wait: 'Agregalo sin bañistas y hacé recircular el agua 3 horas. Tiempo de contacto: 24 horas la primera vez y 6 horas en las siguientes.',
      note: 'Etiqueta: 1 litro cada 100.000 litros de agua, una vez por semana. Compatible con todos los tipos de cloro. No indica dosis de choque.' },
    { id: 'clorotec_alguicida', label: 'Clorotec Alguicida de mantenimiento', name: 'Alguicida Clorotec', qty: 50, unit: 'mL', perL: 10000, strongQty: null, wait: 'Dejá recircular al menos 1 hora.',
      note: 'Dato de publicaciones de venta: 50 mL cada 10.000 L una vez por semana.' }
  ],
  phPlus: [
    { id: 'clorotec_elevador', label: 'Clorotec Elevador de pH líquido', name: 'Elevador de pH Clorotec', mode: 'tabla', unit: 'mL',
      table: [{ min: null, max: 6.8, dose: 40 }, { min: 6.8, max: 7.0, dose: 30 }],
      wait: 'Diluilo en un balde con agua de la pileta y repartilo por los bordes, con el filtro funcionando. Recirculá 2 horas y volvé a medir el pH. La pileta se puede usar 1 hora después.',
      note: 'Etiqueta: pH de 6,8 a 7,0: 30 mL por m³; debajo de 6,8: 40 mL por m³. Corregir primero la alcalinidad (80 a 120 ppm) y luego el pH (7,0 a 7,4).' }
  ],
  phMinus: [
    { id: 'clorotec_reductor', label: 'Clorotec Reductor de pH líquido (completar dosis de la tabla)', name: 'Reductor de pH Clorotec', mode: 'tabla', unit: 'mL',
      table: [{ min: 7.4, max: 8.0, dose: null }, { min: 8.0, max: null, dose: null }],
      wait: 'Con el filtro funcionando, repartilo en el agua. Si a las 4 horas el pH sigue alto, repetí la dosis. La pileta se puede usar 1 hora después.',
      note: 'Completá los mL por m³ de la tabla de tu envase (filas «pH entre 7,4 y 8,0» y «pH arriba de 8,0»).' },
    { id: 'nataclor_phmenos', label: 'Nataclor Regulador pH menos (granulado)', name: 'Reductor de pH Nataclor', mode: 'efecto', qty: 300, unit: 'g', perL: 40000, effect: 0.1, wait: '',
      note: 'Dato de publicaciones de venta: 300 g cada 40.000 L para bajar 0,1 de pH.' }
  ],
  gel: [
    { id: 'nataclor_gel', label: 'Nataclor Gel clarificador 75 g', name: 'Gel clarificador Nataclor', days: 20,
      note: 'Duración aproximada de 20 días según uso; el envase no indica días. Revisalo cuando te avise.' }
  ]
};

export function defaultQuick() {
  return {
    weeklyDay: 6,
    chlorine: { name: '', qty: null, unit: 'g', perL: null, pct: null, freq: 'diaria' },
    phMinus: { name: '', mode: 'efecto', qty: null, unit: 'mL', perL: null, effect: null, table: [], alkDose: null, wait: '' },
    phPlus: { name: '', mode: 'efecto', qty: null, unit: 'mL', perL: null, effect: null, table: [], wait: '' },
    algaecide: { name: '', qty: null, unit: 'mL', perL: null, strongQty: null, wait: '' },
    gel: { name: 'Gel clarificador', days: null, placed: '', nextCheck: '' }
  };
}

const r1 = (n) => Math.round(n * 10) / 10;
/** Redondea a una cantidad práctica de medir. */
export function practical(qty, unit) {
  if (unit === 'g' || unit === 'mL') return qty >= 100 ? Math.round(qty / 5) * 5 : Math.round(qty);
  return r1(qty);
}
const scale = (p, volumeL) => (p.qty > 0 && p.perL > 0 && volumeL > 0) ? p.qty * (volumeL / p.perL) : null;
const mid = (r) => Math.round(((r.min + r.max) / 2) * 10) / 10;

/** Decide qué hacer con el pH. */
export function decidePH(ph, settings, quick, volumeL) {
  const r = settings.ranges.ph, sf = settings.safety;
  if (typeof ph !== 'number') return { state: 'sin', text: 'No cargaste el pH.' };
  const unsafe = ph < sf.phMin || ph > sf.phMax;
  if (ph >= r.min && ph <= r.max) return { state: 'ok', text: `pH ${fmt(ph)}: está bien (objetivo ${fmt(r.min)} a ${fmt(r.max)}). No hace falta corregirlo.` };
  const target = mid(r);
  const high = ph > r.max;
  const p = high ? quick.phMinus : quick.phPlus;
  const kind = high ? 'reductor de pH' : 'elevador de pH';
  const out = { state: unsafe ? 'noapto' : (high ? 'alto' : 'bajo'), unsafe, high, target };
  const how = p.wait || `${high ? 'Reductor' : 'Elevador'} de pH: repartilo por el borde con el filtro funcionando.`;
  out.text = `pH ${fmt(ph)}: está ${high ? 'alto' : 'bajo'} (objetivo ${fmt(r.min)} a ${fmt(r.max)}).`;
  if (!(volumeL > 0)) { out.missing = 'Falta la capacidad de la pileta en Configuración.'; return out; }
  if (p.mode === 'tabla') {
    const rows = (p.table || []).filter(t => t.min != null || t.max != null);
    if (!rows.length) { out.missing = `Para calcular la cantidad, cargá en Mis productos la tabla de dosis del ${kind}.`; return out; }
    // Primero las filas con los dos límites (incluidos); después las abiertas («debajo de», «arriba de»).
    const ordered = [...rows].sort((a, b) => ((a.min == null || a.max == null) ? 1 : 0) - ((b.min == null || b.max == null) ? 1 : 0));
    const row = ordered.find(t => (t.min == null || ph >= t.min) && (t.max == null || ph <= t.max));
    if (!row) {
      out.text += ` La etiqueta de tu ${kind} no indica dosis para este valor.`;
      out.note = high ? 'Volvé a medir en el próximo control.' : 'La etiqueta considera correcto un pH entre 7,0 y 7,4: volvé a medir en el próximo control.';
      return out;
    }
    if (!(row.dose > 0)) { out.missing = `Falta la dosis (mL por m³) de la fila que corresponde a pH ${fmt(ph)} en Mis productos.`; return out; }
    out.dose = { product: p.name || kind, qty: practical(row.dose * volumeL / 1000, p.unit || 'mL'), unit: p.unit || 'mL', type: high ? 'ph_menos' : 'ph_mas', how, basis: `Tabla de la etiqueta: ${fmt(row.dose)} ${p.unit || 'mL'} por m³.` };
    return out;
  }
  if (!(p.qty > 0 && p.perL > 0 && p.effect > 0)) {
    out.text += ` Hay que ${high ? 'bajarlo' : 'subirlo'} hasta ${fmt(target)} con ${kind}.`;
    out.missing = `Para calcular la cantidad, cargá en Mis productos la dosis del ${kind} que figura en la etiqueta.`;
    return out;
  }
  const qty = p.qty * (volumeL / p.perL) * (Math.abs(ph - target) / p.effect);
  out.text += ` Hay que ${high ? 'bajarlo' : 'subirlo'} hasta ${fmt(target)}.`;
  out.dose = { product: p.name || kind, qty: practical(qty, p.unit), unit: p.unit, type: high ? 'ph_menos' : 'ph_mas', how };
  return out;
}

/** Alcalinidad total: se corrige antes que el pH (así lo indican las etiquetas de los reguladores de pH). */
export function decideAlk(alk, settings, quick, volumeL) {
  const r = settings.ranges.alk;
  if (typeof alk !== 'number') return { state: 'sin', text: 'No mediste la alcalinidad.' };
  if (alk >= r.min && alk <= r.max) return { state: 'ok', text: `Alcalinidad ${fmt(alk)} ppm: está bien (objetivo ${fmt(r.min)} a ${fmt(r.max)}).` };
  const out = { state: alk < r.min ? 'bajo' : 'alto', defersPH: true };
  if (alk < r.min) {
    const target = mid(r);
    out.text = `Alcalinidad ${fmt(alk)} ppm: está baja. Se corrige antes que el pH, con bicarbonato de sodio.`;
    const b = volumeL > 0 ? bicarbonate({ volumeL, current: alk, target }) : null;
    if (b?.ok && !b.none) out.dose = { product: 'Bicarbonato de sodio', qty: practical(b.qty, 'g'), unit: 'g', type: 'alcalinidad', basis: `Para llevarla a ${fmt(target)} ppm (1,68 g por m³ por cada ppm).`, how: 'Disolvelo en un balde con agua de la pileta y repartilo con el filtro funcionando. Mañana volvé a medir alcalinidad y pH.' };
    else out.missing = 'Falta la capacidad de la pileta para calcular el bicarbonato.';
    return out;
  }
  out.text = `Alcalinidad ${fmt(alk)} ppm: está alta. Hace que el pH tienda a subir. Se baja de a poco con reductor de pH.`;
  const p = quick.phMinus;
  if (p.alkDose > 0 && volumeL > 0) out.dose = { product: p.name || 'Reductor de pH', qty: practical(p.alkDose * volumeL / 1000, 'mL'), unit: 'mL', type: 'ph_menos', basis: `Fila «Alcalinidad arriba de 120 ppm» de la etiqueta: ${fmt(p.alkDose)} mL por m³.`, how: p.wait || 'Con el filtro funcionando, repartilo en el agua.' };
  else out.missing = 'Para calcular el reductor, cargá en Mis productos la dosis de la fila «Alcalinidad arriba de 120 ppm» de su etiqueta.';
  return out;
}

/** Estabilizante (ácido cianúrico). No se agrega a ciegas: el cloro estabilizado ya lo aporta. */
export function decideCya(cya, settings, quick) {
  const r = settings.ranges.cya, sf = settings.safety;
  const stab = !!quick.chlorine.stabilized;
  if (typeof cya !== 'number') return { state: 'sin', text: 'No mediste el estabilizante.' };
  if (cya > sf.cyaMax) return { state: 'atencion', text: `Estabilizante ${fmt(cya)} ppm: muy alto. El cloro pierde fuerza. Solo baja renovando parte del agua: consultá antes de desagotar.` };
  if (cya > r.max) return { state: 'alto', text: `Estabilizante ${fmt(cya)} ppm: por encima del objetivo (${fmt(r.min)} a ${fmt(r.max)}). No agregues estabilizante.${stab ? ' Tu cloro es estabilizado y lo sigue subiendo: vigilalo en cada control.' : ''}` };
  if (cya < r.min) return { state: 'bajo', text: stab ? `Estabilizante ${fmt(cya)} ppm: bajo, pero tu cloro es estabilizado y lo va subiendo solo. No hace falta agregarlo aparte.` : `Estabilizante ${fmt(cya)} ppm: bajo. El sol gasta el cloro más rápido. Podés calcular estabilizante en Productos > Calculadora.` };
  return { state: 'ok', text: `Estabilizante ${fmt(cya)} ppm: está bien.` };
}

/** Decide qué hacer con el cloro libre. */
export function decideCl(cl, settings, quick, volumeL, { stabilized = false } = {}) {
  const r = clRange(settings, stabilized), sf = settings.safety;
  if (typeof cl !== 'number') return { state: 'sin', text: 'No cargaste el cloro libre.' };
  const minSafe = stabilized ? sf.clMinCya : sf.clMinNoCya;
  const p = quick.chlorine;
  const target = mid(r);
  if (cl > sf.clMax) return { state: 'noapto', unsafe: true, text: `Cloro libre ${fmt(cl)} ppm: demasiado alto. No uses la pileta ni agregues cloro hasta que baje de ${fmt(sf.clMax)} ppm.` };
  if (cl > r.max) return { state: 'alto', text: `Cloro libre ${fmt(cl)} ppm: está por encima del objetivo (${fmt(r.min)} a ${fmt(r.max)}). Hoy no agregues cloro.` };
  if (cl >= target) return { state: 'ok', text: `Cloro libre ${fmt(cl)} ppm: está bien. Hoy no hace falta agregar cloro.` };
  const low = cl < r.min;
  const out = { state: cl < minSafe ? 'noapto' : (low ? 'bajo' : 'ok'), unsafe: cl < minSafe, low, target };
  const name = p.name || 'cloro';
  if (p.pct > 0 && volumeL > 0) {
    const g = ((target - cl) * volumeL) / 1000 / (p.pct / 100);
    out.text = low ? `Cloro libre ${fmt(cl)} ppm: está bajo. Hay que subirlo a ${fmt(target)} ppm.` : `Cloro libre ${fmt(cl)} ppm: dentro del rango pero en la parte baja. Conviene llevarlo a ${fmt(target)} ppm.`;
    out.dose = { product: name, qty: practical(g, 'g'), unit: 'g', type: 'cloro_granulado', how: p.wait || 'Esparcilo sobre toda la superficie, preferentemente al atardecer, con el filtro funcionando.' };
    return out;
  }
  const label = scale(p, volumeL);
  if (label === null) {
    out.text = low ? `Cloro libre ${fmt(cl)} ppm: está bajo. Hay que agregar cloro.` : `Cloro libre ${fmt(cl)} ppm: dentro del rango, en la parte baja. Corresponde la dosis de mantenimiento.`;
    out.missing = 'Para calcular la cantidad, cargá en Mis productos la dosis de tu cloro que figura en la etiqueta.';
    return out;
  }
  out.text = low ? `Cloro libre ${fmt(cl)} ppm: está bajo. Poné la dosis de la etiqueta y volvé a medir en 2 horas.` : `Cloro libre ${fmt(cl)} ppm: dentro del rango, en la parte baja. Poné la dosis de mantenimiento de la etiqueta.`;
  out.dose = { product: name, qty: practical(label, p.unit), unit: p.unit, type: 'cloro_granulado', how: p.wait || 'Esparcilo sobre toda la superficie, preferentemente al atardecer, con el filtro funcionando.' };
  if (low) out.recheck = `Si a las 2 horas sigue por debajo de ${fmt(r.min)} ppm, repetí la misma dosis.`;
  return out;
}

/**
 * Analiza el color del agua en una foto (datos RGBA de un canvas). Sin inteligencia artificial: solo tonos de color.
 * Devuelve la proporción de píxeles con tono verde respecto de los azul/turquesa.
 */
export function analyzeWaterPixels(data) {
  let green = 0, teal = 0, blue = 0, used = 0, hueSum = 0;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    const s = max === 0 ? 0 : d / max;
    if (s < 0.12 || max < 0.15 || max > 0.98) continue; // gris, sombra o reflejo
    let h;
    if (d === 0) continue;
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
    if (h < 0) h += 360;
    if (h >= 65 && h < 150) green++;          // verde
    else if (h >= 150 && h < 168) teal++;     // verde azulado: cuenta la mitad
    else if (h >= 168 && h < 260) blue++;     // turquesa o azul
    else continue; // tonos ajenos al agua (rojos, violetas, piel, ladrillo)
    used++; hueSum += h;
  }
  const water = green + teal + blue;
  if (water < 30) return { ok: false, reason: 'No se distingue suficiente agua en la foto. Sacala de cerca, mirando el agua, sin sombras fuertes.' };
  const ratio = (green + teal * 0.5) / water;
  const level = ratio >= 0.35 ? 'verde' : ratio >= 0.15 ? 'leve' : 'azul';
  return { ok: true, ratio, level, avgHue: hueSum / used, samples: water };
}

export const WATER_LEVEL_TEXT = {
  azul: 'El agua se ve azul o turquesa, sin tono verde.',
  leve: 'Se detecta un leve tono verdoso.',
  verde: 'Se detecta un tono verde marcado.'
};

/** Decide sobre el alguicida combinando foto (opcional), respuestas y última aplicación. */
export function decideAlgae({ photoLevel = null, slippery = false, greenSpots = false, bottomVisible = true, lastAlgaecideDays = null }, quick, volumeL) {
  const p = quick.algaecide;
  const base = scale(p, volumeL);
  const strong = (p.strongQty > 0 && p.perL > 0) ? p.strongQty * (volumeL / p.perL) : null;
  const out = { level: 'ninguno', steps: [] };
  const seriousGreen = photoLevel === 'verde' || greenSpots || !bottomVisible;
  if (!bottomVisible) { out.unsafe = true; out.steps.push('No uses la pileta: si no se ve el fondo hay riesgo.'); }
  if (seriousGreen) {
    out.level = 'fuerte';
    out.text = 'Hay señales de algas. Corresponde alguicida en la dosis para fuerte presencia de algas, además de cepillar y mantener el cloro en rango.';
    out.steps.push('Cepillá paredes, escalones, playa húmeda y fondo.', 'Dejá el filtro funcionando más horas hasta que el agua se vea bien.');
    out.dose = strong ? { qty: practical(strong, p.unit), unit: p.unit } : base ? { qty: practical(base, p.unit), unit: p.unit, noStrong: true } : null;
  } else if (photoLevel === 'leve' || slippery) {
    out.level = 'preventivo';
    out.text = slippery ? 'Paredes resbaladizas: suele ser el comienzo de algas. Corresponde la dosis semanal de alguicida y cepillar.' : 'Leve tono verdoso: corresponde la dosis semanal de alguicida y cepillar.';
    out.steps.push('Cepillá paredes, escalones y playa húmeda.');
    out.dose = base ? { qty: practical(base, p.unit), unit: p.unit } : null;
  } else if (lastAlgaecideDays === null || lastAlgaecideDays >= 7) {
    out.level = 'semanal';
    out.text = lastAlgaecideDays === null ? 'No hay registro de alguicida: corresponde la dosis semanal de mantenimiento.' : `Pasaron ${lastAlgaecideDays} días desde el último alguicida: corresponde la dosis semanal de mantenimiento.`;
    out.dose = base ? { qty: practical(base, p.unit), unit: p.unit } : null;
  } else {
    out.text = `No hace falta alguicida: el agua no muestra señales de algas y el último lo pusiste hace ${lastAlgaecideDays} ${lastAlgaecideDays === 1 ? 'día' : 'días'}.`;
  }
  if (out.level !== 'ninguno' && !out.dose) out.missing = 'Para calcular la cantidad, cargá en Mis productos la dosis del alguicida que figura en la etiqueta.';
  if (out.dose) { out.dose.product = p.name || 'Alguicida'; out.dose.type = 'alguicida'; out.dose.how = p.wait || 'Repartilo alrededor de la pileta con el filtro funcionando.'; }
  return out;
}

/** Estado del gel clarificador. Pregunta cuando se cumplen los días o en la fecha de revisión que elegiste. */
export function gelStatus(gel, today) {
  if (!gel || !(gel.days > 0) || !gel.placed) return { configured: false };
  const due = addDays(gel.placed, gel.days);
  const check = gel.nextCheck && gel.nextCheck > due ? gel.nextCheck : due;
  const left = diffDays(today, check);
  return { configured: true, due, check, left, ask: left <= 0, elapsed: diffDays(gel.placed, today) };
}

export const GEL_ANSWERS = [
  ['queda', 'Lo revisé: todavía queda bastante', 'Te vuelvo a preguntar en 5 días.'],
  ['poco', 'Lo revisé: queda poco', 'Te vuelvo a preguntar en 2 días. Tené uno a mano.'],
  ['nuevo', 'Se terminó: pongo uno nuevo', 'Se registra el gel nuevo con la fecha de hoy y se descuenta del stock.'],
  ['sin', 'Se terminó y no tengo repuesto', 'Se agrega a la lista de compras.'],
  ['luego', 'Todavía no lo revisé', 'Te lo vuelvo a preguntar en el próximo control.']
];
export function applyGelAnswer(gel, answer, today) {
  const g = { ...gel };
  if (answer === 'queda') g.nextCheck = addDays(today, 5);
  if (answer === 'poco') g.nextCheck = addDays(today, 2);
  if (answer === 'nuevo') { g.placed = today; g.nextCheck = ''; }
  if (answer === 'sin') g.nextCheck = addDays(today, 1);
  return g;
}

/** Arma el plan final ordenado: alcalinidad, pH, alguicida y al final cloro (al atardecer).
 *  Si la alcalinidad está fuera de rango, el pH se corrige otro día (después de volver a medir). */
export function buildPlan(phD, clD, alD, alkD) {
  const items = [];
  let phDeferred = false;
  if (alkD?.dose) items.push({ ...alkD.dose, order: 0, wait: 'Recién después de que recircule, seguí con el producto siguiente.' });
  if (phD?.dose && alkD?.defersPH) phDeferred = true;
  else if (phD?.dose) items.push({ ...phD.dose, order: 1, wait: 'Recién cuando termine la recirculación que indica la etiqueta, pasá al producto siguiente.' });
  if (alD?.dose) items.push({ ...alD.dose, order: 2, wait: '' });
  if (clD?.dose) items.push({ ...clD.dose, order: 3, wait: clD.recheck || '' });
  const unsafe = !!(phD?.unsafe || clD?.unsafe || alD?.unsafe);
  return { items, unsafe, phDeferred };
}

function fmt(n) { return String(Math.round(n * 100) / 100).replace('.', ','); }
