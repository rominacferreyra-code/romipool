// Cálculos químicos. Funciones puras: no tocan la base de datos.
// 1 ppm = 1 mg/L = 1 g/m³.

export const UNITS = {
  L: { family: 'vol', toBase: 1000, label: 'L' },
  mL: { family: 'vol', toBase: 1, label: 'mL' },
  cm3: { family: 'vol', toBase: 1, label: 'cm³' },
  kg: { family: 'mass', toBase: 1000, label: 'kg' },
  g: { family: 'mass', toBase: 1, label: 'g' },
  unidad: { family: 'count', toBase: 1, label: 'unidad' },
  pastilla: { family: 'count', toBase: 1, label: 'pastilla' }
};
export const UNIT_KEYS = Object.keys(UNITS);

export function convert(qty, from, to) {
  if (from === to) return qty;
  const a = UNITS[from], b = UNITS[to];
  if (!a || !b || a.family !== b.family) return null;
  return (qty * a.toBase) / b.toBase;
}
export const sameFamily = (a, b) => UNITS[a] && UNITS[b] && UNITS[a].family === UNITS[b].family;

/** Concentración de cloro activo en g/L a partir de la unidad elegida. */
export function chlorineGL(conc, unit, density) {
  if (!(conc > 0)) return { error: 'Falta la concentración de cloro activo del producto.' };
  switch (unit) {
    case 'gl': return { value: conc };
    case 'pv': return { value: conc * 10 }; // % p/v = g por 100 mL
    case 'pp':
      if (!(density > 0)) return { error: 'Para un porcentaje en masa (% p/p) hace falta la densidad del producto en g/mL (figura en la ficha técnica).' };
      return { value: (conc / 100) * density * 1000 };
    default: return { error: 'Unidad de concentración no reconocida.' };
  }
}

function need(volumeL, current, target) {
  const errors = [];
  if (!(volumeL > 0)) errors.push('Falta el volumen de agua de la pileta.');
  if (current === null || current === undefined || isNaN(current)) errors.push('Falta el valor actual medido.');
  if (target === null || target === undefined || isNaN(target)) errors.push('Falta el valor objetivo.');
  return errors;
}

/** Cloro líquido: litros necesarios para subir el cloro libre de current a target. */
export function chlorineLiquid({ volumeL, current, target, conc, concUnit, density }) {
  const errors = need(volumeL, current, target);
  const c = chlorineGL(conc, concUnit, density);
  if (c.error) errors.push(c.error);
  if (errors.length) return { ok: false, errors };
  const delta = target - current;
  if (delta <= 0) return { ok: true, none: true, message: 'El cloro libre medido ya alcanza o supera el objetivo. No hace falta agregar cloro.' };
  const mg = delta * volumeL;
  const liters = mg / (c.value * 1000);
  return { ok: true, qty: liters, unit: 'L', delta, gl: c.value };
}

/** Incremento teórico de cloro libre (ppm) al agregar una cantidad de cloro líquido. */
export function chlorineIncrease({ volumeL, liters, conc, concUnit, density }) {
  const c = chlorineGL(conc, concUnit, density);
  if (c.error || !(volumeL > 0) || !(liters > 0)) return null;
  return (liters * c.value * 1000) / volumeL;
}

/** Cloro granulado: gramos necesarios según porcentaje de cloro disponible. */
export function chlorineGranular({ volumeL, current, target, pct }) {
  const errors = need(volumeL, current, target);
  if (!(pct > 0 && pct <= 100)) errors.push('Falta el porcentaje de cloro disponible del producto (entre 0 y 100 %).');
  if (errors.length) return { ok: false, errors };
  const delta = target - current;
  if (delta <= 0) return { ok: true, none: true, message: 'El cloro libre medido ya alcanza o supera el objetivo. No hace falta agregar cloro.' };
  const grams = (delta * volumeL) / 1000 / (pct / 100);
  return { ok: true, qty: grams, unit: 'g', delta };
}

/**
 * Dosis según el fabricante: "doseQty doseUnit cada perVolume perVolumeUnit [para cambiar effect unidades]".
 * Si se indica effect, se escala por la diferencia entre actual y objetivo (relación proporcional teórica).
 */
export function manufacturerDose({ volumeL, doseQty, doseUnit, perVolume, perVolumeUnit, effect, current, target, needsDelta }) {
  const errors = [];
  if (!(volumeL > 0)) errors.push('Falta el volumen de agua de la pileta.');
  if (!(doseQty > 0)) errors.push('Falta la dosis indicada por el fabricante.');
  if (!doseUnit) errors.push('Falta la unidad de la dosis.');
  if (!(perVolume > 0)) errors.push('Falta el volumen de referencia de la dosis del fabricante.');
  let factor = 1, delta = null;
  if (needsDelta) {
    if (current === null || current === undefined || isNaN(current)) errors.push('Falta el valor actual medido.');
    if (target === null || target === undefined || isNaN(target)) errors.push('Falta el valor objetivo.');
    if (!(effect > 0)) errors.push('Falta cuánto cambia el parámetro con la dosis del fabricante (por ejemplo, 0,2 de pH).');
  }
  if (errors.length) return { ok: false, errors };
  if (needsDelta) {
    delta = target - current;
    if (delta === 0) return { ok: true, none: true, message: 'El valor medido coincide con el objetivo. No hace falta aplicar producto.' };
    factor = Math.abs(delta) / effect;
  }
  const refL = perVolumeUnit === 'm3' ? perVolume * 1000 : perVolume;
  const qty = doseQty * (volumeL / refL) * factor;
  return { ok: true, qty, unit: doseUnit, delta };
}

/** Bicarbonato de sodio puro para subir alcalinidad (expresada como CaCO₃): 1,68 g por m³ por cada ppm. */
export function bicarbonate({ volumeL, current, target, purity = 100 }) {
  const errors = need(volumeL, current, target);
  if (!(purity > 0 && purity <= 100)) errors.push('Pureza inválida.');
  if (errors.length) return { ok: false, errors };
  const delta = target - current;
  if (delta <= 0) return { ok: true, none: true, message: 'La alcalinidad medida ya alcanza o supera el objetivo. El bicarbonato solo sirve para subirla.' };
  const grams = (delta * (volumeL / 1000) * 1.68) / (purity / 100);
  return { ok: true, qty: grams, unit: 'g', delta };
}

/** Ácido cianúrico: 1 g por m³ sube 1 ppm (producto puro). */
export function stabilizer({ volumeL, current, target, purity = 100 }) {
  const errors = need(volumeL, current, target);
  if (!(purity > 0 && purity <= 100)) errors.push('Falta la pureza (% de ácido cianúrico) del producto.');
  if (errors.length) return { ok: false, errors };
  const delta = target - current;
  if (delta <= 0) return { ok: true, none: true, message: 'El ácido cianúrico medido ya alcanza o supera el objetivo. No se puede bajar con productos: solo baja al renovar parte del agua.' };
  const grams = (delta * (volumeL / 1000)) / (purity / 100);
  return { ok: true, qty: grams, unit: 'g', delta };
}

/** Recirculación teórica: horas para que pase un volumen igual al de la pileta. */
export function turnoverHours(volumeL, flowM3h) {
  if (!(volumeL > 0) || !(flowM3h > 0)) return null;
  return (volumeL / 1000) / flowM3h;
}

/** Volumen estimado de una pileta rectangular (m³ → L) a partir de largo, ancho y profundidad media. */
export function estimateVolumeL(length, width, avgDepth) {
  if (!(length > 0 && width > 0 && avgDepth > 0)) return null;
  return length * width * avgDepth * 1000;
}

/** Formatea una cantidad eligiendo una unidad legible (mL ↔ L, g ↔ kg). */
export function prettyQty(qty, unit) {
  if (unit === 'L' && qty < 1) return { qty: qty * 1000, unit: 'mL' };
  if (unit === 'mL' && qty >= 1000) return { qty: qty / 1000, unit: 'L' };
  if (unit === 'g' && qty >= 1000) return { qty: qty / 1000, unit: 'kg' };
  if (unit === 'kg' && qty < 1) return { qty: qty * 1000, unit: 'g' };
  return { qty, unit };
}
