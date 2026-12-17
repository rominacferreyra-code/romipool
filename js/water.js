// Evaluación de mediciones. Los rangos son orientativos y editables; nunca garantizan seguridad sanitaria.

export const PARAMS = [
  { key: 'ph', label: 'pH', short: 'pH', unit: '', dec: 1, num: true, min: 0, max: 14 },
  { key: 'cl', label: 'Cloro libre', short: 'Cloro libre', unit: 'ppm', dec: 1, num: true, min: 0, max: 50 },
  { key: 'cc', label: 'Cloro combinado', short: 'Cloro comb.', unit: 'ppm', dec: 1, num: true, min: 0, max: 20 },
  { key: 'alk', label: 'Alcalinidad total', short: 'Alcalinidad', unit: 'ppm', dec: 0, num: true, min: 0, max: 1000 },
  { key: 'ch', label: 'Dureza cálcica', short: 'Dureza', unit: 'ppm', dec: 0, num: true, min: 0, max: 2000 },
  { key: 'cya', label: 'Estabilizante (ácido cianúrico)', short: 'Estabilizante', unit: 'ppm', dec: 0, num: true, min: 0, max: 500 },
  { key: 'temp', label: 'Temperatura del agua', short: 'Temperatura', unit: '°C', dec: 1, num: true, min: -5, max: 50 },
  { key: 'tds', label: 'Sólidos disueltos totales (TDS)', short: 'TDS', unit: 'ppm', dec: 0, num: true, min: 0, max: 20000 },
  { key: 'ec', label: 'Conductividad eléctrica (EC)', short: 'EC', unit: 'µS/cm', dec: 0, num: true, min: 0, max: 40000 },
  { key: 'pressure', label: 'Presión del filtro', short: 'Presión filtro', unit: '', dec: 2, num: true, min: 0, max: 100 },
  { key: 'level', label: 'Nivel del agua', short: 'Nivel', options: ['Normal', 'Bajo (debajo de la mitad del skimmer)', 'Alto'] },
  { key: 'clarity', label: 'Transparencia', short: 'Transparencia', options: ['Cristalina', 'Levemente turbia', 'Turbia', 'No se ve el fondo'] },
  { key: 'algae', label: 'Presencia de algas', short: 'Algas', options: ['No', 'Posible (paredes resbaladizas o puntos verdes)', 'Sí, visibles'] },
  { key: 'sediment', label: 'Presencia de sedimentos', short: 'Sedimentos', options: ['No', 'Pocos', 'Muchos'] },
  { key: 'odor', label: 'Olor', short: 'Olor', options: ['Sin olor fuerte', 'Olor fuerte a cloro', 'Olor desagradable'] }
];
export const PARAM = Object.fromEntries(PARAMS.map(p => [p.key, p]));

export const STATES = {
  ok: { label: 'Dentro del rango objetivo', short: 'En rango', icon: 'check', rank: 1 },
  info: { label: 'Registrado (sin rango configurado)', short: 'Registrado', icon: 'info', rank: 0 },
  bajo: { label: 'Bajo', short: 'Bajo', icon: 'down', rank: 2 },
  alto: { label: 'Elevado', short: 'Elevado', icon: 'up', rank: 2 },
  atencion: { label: 'Requiere atención', short: 'Revisar', icon: 'alert', rank: 3 },
  noapto: { label: 'No apto para el baño según los parámetros registrados', short: 'No apto', icon: 'stop', rank: 4 },
  sin: { label: 'Sin medición reciente', short: 'Sin medir', icon: 'question', rank: -1 }
};

/** ¿Se usa estabilizante? Determina el mínimo de cloro libre aceptable. */
export function usesStabilizer(settings, latest) {
  if (settings.pool?.stabilizer === 'si') return true;
  if (settings.pool?.stabilizer === 'no') return false;
  const cya = latest?.cya?.value;
  return typeof cya === 'number' && cya > 0;
}

/** Rango objetivo de cloro libre: más alto cuando hay estabilizante, porque le quita fuerza al cloro. */
export function clRange(settings, stabilized) {
  return stabilized ? (settings.ranges.clStab || { min: 2, max: 4 }) : settings.ranges.cl;
}

export function evaluate(key, value, settings, latest = {}) {
  if (value === null || value === undefined || value === '') return { state: 'sin' };
  const stab = usesStabilizer(settings, latest) || !!settings.quick?.chlorine?.stabilized;
  const rg = key === 'cl' ? clRange(settings, stab) : (settings.ranges[key] || {});
  const sf = settings.safety;
  const range = (v) => {
    if (rg.min != null && v < rg.min) return 'bajo';
    if (rg.max != null && v > rg.max) return 'alto';
    if (rg.min == null && rg.max == null) return 'info';
    return 'ok';
  };
  switch (key) {
    case 'ph':
      if (value < sf.phMin || value > sf.phMax) return { state: 'noapto', note: `Fuera de ${fmt(sf.phMin)} a ${fmt(sf.phMax)}` };
      return { state: range(value) };
    case 'cl': {
      const minSafe = stab ? sf.clMinCya : sf.clMinNoCya;
      if (value < minSafe) return { state: 'noapto', note: `Menor a ${fmt(minSafe)} ppm` };
      if (value > sf.clMax) return { state: 'noapto', note: `Mayor a ${fmt(sf.clMax)} ppm` };
      return { state: range(value) };
    }
    case 'cc':
      if (rg.max != null && value > rg.max) return { state: 'atencion', note: 'Cloro combinado elevado: puede indicar cloraminas' };
      return { state: 'ok' };
    case 'cya':
      if (value > sf.cyaMax) return { state: 'atencion', note: 'Estabilizante muy alto: podría requerir una renovación parcial del agua' };
      if (settings.pool?.stabilizer === 'no') return { state: 'info' };
      return { state: range(value) };
    case 'level':
      return { state: value === 'Normal' ? 'ok' : 'atencion' };
    case 'clarity':
      if (value === 'No se ve el fondo') return { state: 'noapto', note: 'Si no se ve el fondo en la parte más profunda, no se debe usar la pileta' };
      if (value === 'Cristalina') return { state: 'ok' };
      return { state: 'atencion' };
    case 'algae':
      if (value === 'No') return { state: 'ok' };
      return { state: 'atencion' };
    case 'sediment':
      return { state: value === 'No' ? 'ok' : 'atencion' };
    case 'odor':
      return { state: value === 'Sin olor fuerte' ? 'ok' : 'atencion' };
    default:
      if (typeof value === 'number') return { state: range(value) };
      return { state: 'info' };
  }
}
function fmt(n) { return String(n).replace('.', ','); }

/** Último valor registrado de cada parámetro, con su fecha. */
export function latestValues(measurements) {
  const sorted = [...measurements].sort((a, b) => b.ts.localeCompare(a.ts) || (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  const out = {};
  for (const p of PARAMS) {
    const m = sorted.find(x => x[p.key] !== undefined && x[p.key] !== null && x[p.key] !== '');
    if (m) out[p.key] = { value: m[p.key], ts: m.ts, id: m.id };
  }
  return out;
}

/** Estado general. Nunca dice "seguro": solo describe los parámetros registrados.
 *  Devuelve también `issues`: cada parámetro que causa el estado, con su valor y fecha, para mostrarlo con nombre. */
export function overallStatus(measurements, settings, nowDate = new Date()) {
  const latest = latestValues(measurements);
  const limitMs = (settings.recencyHours || 36) * 3600 * 1000;
  const staleMs = 30 * 24 * 3600 * 1000; // otros parámetros: cuentan hasta 30 días
  const recent = (k) => latest[k] && (nowDate - new Date(latest[k].ts)) <= limitMs;
  const evals = {};
  const issues = [];
  let worst = 'ok';
  for (const p of PARAMS) {
    if (!latest[p.key]) continue;
    const e = evaluate(p.key, latest[p.key].value, settings, latest);
    evals[p.key] = { ...e, ts: latest[p.key].ts, value: latest[p.key].value, recent: recent(p.key) };
    // pH y cloro solo cuentan si son recientes; los demás, si se midieron en los últimos 30 días.
    if ((p.key === 'ph' || p.key === 'cl') && !recent(p.key)) continue;
    if (p.key !== 'ph' && p.key !== 'cl' && (nowDate - new Date(latest[p.key].ts)) > staleMs) continue;
    if (['bajo', 'alto', 'atencion', 'noapto'].includes(e.state)) issues.push({ key: p.key, label: p.label, unit: p.unit, dec: p.dec, state: e.state, value: latest[p.key].value, ts: latest[p.key].ts, note: e.note || '' });
    if ((STATES[e.state]?.rank || 0) > STATES[worst].rank) worst = e.state;
  }
  issues.sort((a, b) => (STATES[b.state].rank - STATES[a.state].rank));
  const verified = recent('ph') && recent('cl');
  let state, title, detail;
  if (!verified) {
    state = 'sin';
    title = 'Estado del agua sin verificar';
    detail = `Falta una medición de pH y cloro libre de las últimas ${settings.recencyHours || 36} horas.`;
    if (worst === 'noapto') { state = 'noapto'; title = 'No apto para el baño según los parámetros registrados'; detail = 'Además, faltan mediciones recientes de pH y cloro libre.'; }
  } else if (worst === 'noapto') {
    state = 'noapto'; title = 'No apto para el baño según los parámetros registrados'; detail = 'Corregí los valores señalados y volvé a medir antes de usar la pileta.';
  } else if (worst === 'atencion') {
    state = 'atencion'; title = 'Requiere atención'; detail = 'Revisá lo que figura abajo.';
  } else if (worst === 'bajo' || worst === 'alto') {
    state = 'atencion'; title = issues.length === 1 ? `${issues[0].label}: ${issues[0].state === 'bajo' ? 'bajo' : 'elevado'}` : 'Parámetros fuera del rango objetivo';
    detail = 'El pH y el cloro pueden estar bien y aun así otro parámetro estar fuera de rango. Abajo figura cuál.';
  } else {
    state = 'ok'; title = 'Parámetros medidos dentro del rango objetivo';
    detail = 'Según la última medición. Los rangos son orientativos y no garantizan por sí solos la seguridad sanitaria.';
  }
  return { state, title, detail, latest, evals, verified, issues };
}

/** Datos para gráficos: [{ts, value}] filtrado por período. */
export function series(measurements, key, fromISO, toISO) {
  return measurements
    .filter(m => typeof m[key] === 'number' && (!fromISO || m.ts >= fromISO) && (!toISO || m.ts <= toISO))
    .sort((a, b) => a.ts.localeCompare(b.ts))
    .map(m => ({ ts: m.ts, value: m[key] }));
}

/** Detecta cambios importantes entre mediciones consecutivas. */
export function bigChanges(points, threshold) {
  const out = [];
  for (let i = 1; i < points.length; i++) {
    const d = points[i].value - points[i - 1].value;
    if (Math.abs(d) >= threshold) out.push({ ts: points[i].ts, from: points[i - 1].value, to: points[i].value, delta: d });
  }
  return out;
}
export const CHANGE_THRESHOLDS = { ph: 0.3, cl: 1, cc: 0.3, alk: 20, ch: 50, cya: 10, temp: 4, pressure: 0.3 };
