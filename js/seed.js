import { defaultQuick } from './quick.js';
// Datos iniciales. No contiene mediciones ni datos personales: solo configuraciones predeterminadas editables.

export function defaultSettings() {
  return {
    key: 'main',
    pool: {
      name: 'Mi pileta',
      location: '',
      type: '',
      length: null,
      width: null,
      maxDepth: null,
      minDepth: null,
      beach: false,
      capacityL: null,
      capacityEstimated: true,
      fillDate: '',
      heaterPlanned: '',
      filtrationSystem: '',
      pumpBrand: '',
      pumpModel: '',
      pumpFlow: null, // m³/h efectivo
      filterType: '',
      filterCleanPressure: null,
      pressureUnit: 'kg/cm²',
      cover: '',
      disinfection: 'Cloro líquido',
      saltPlanned: false,
      stabilizer: 'desconocido' // 'si' | 'no' | 'desconocido'
    },
    ranges: {
      ph: { min: 7.2, max: 7.6 },
      cl: { min: 2, max: 3 },
      cc: { min: null, max: 0.4 },
      alk: { min: 80, max: 120 },
      cya: { min: 30, max: 50 },
      ch: { min: null, max: null },
      temp: { min: null, max: null }
    },
    // Límites a partir de los cuales la app indica "No apto para el baño según los parámetros registrados".
    safety: { phMin: 7.0, phMax: 7.8, clMinNoCya: 1, clMinCya: 2, clMax: 10, cyaMax: 90 },
    quick: defaultQuick(),
    // Parámetros que se piden en el formulario de medición. Los demás quedan guardados en «Otros parámetros».
    measureKeys: ['ph', 'cl', 'alk', 'cya', 'temp', 'level', 'clarity', 'algae', 'sediment', 'odor'],
    recencyHours: 36,
    intensive: false,
    theme: 'auto',
    backupReminderDays: 7,
    filtration: {
      verano: [{ from: '09:00', to: '13:00' }, { from: '15:00', to: '19:00' }],
      otono: [{ from: '10:00', to: '15:00' }],
      invierno: [{ from: '12:00', to: '15:00' }],
      primavera: [{ from: '10:00', to: '15:00' }],
      intensivo: [{ from: '09:00', to: '13:00' }, { from: '15:00', to: '19:00' }]
    },
    startup: {
      items: [
        'Confirmar capacidad real de la pileta',
        'Registrar datos de la bomba',
        'Registrar datos del filtro',
        'Confirmar el tratamiento inicial realizado por los instaladores',
        'Registrar las mediciones iniciales',
        'Confirmar el funcionamiento del sistema de filtrado',
        'Registrar la presión normal del filtro limpio',
        'Confirmar los accesorios incluidos',
        'Verificar las instrucciones del fabricante',
        'Registrar los productos utilizados',
        'Confirmar la habilitación de los equipos por los instaladores'
      ].map((text, i) => ({ id: 'pm' + (i + 1), text, done: false, note: '' }))
    }
  };
}

let n = 0;
const r = (o) => ({
  id: o.id || `rt_${String(++n).padStart(3, '0')}`,
  active: true, reminder: true, notes: '', scope: 'normal', category: 'control', hideInIntensive: false,
  ...o
});
const DAILY = { type: 'daily' };
const SAT = { type: 'weekly', days: [6] };
const FIRST_SAT = { type: 'monthlyNth', nth: 1, weekday: 6 };
const LMV = { type: 'weekly', days: [1, 3, 5] };
const MAR_SAB = { type: 'weekly', days: [2, 6] };

export function defaultRoutines() {
  n = 0;
  const V = ['verano'];
  const list = [
    // VERANO, 07:00
    r({ title: 'Medir pH', time: '07:00', seasons: V, freq: DAILY, category: 'medicion', measure: 'ph' , hideInIntensive: true}),
    r({ title: 'Medir cloro libre', time: '07:00', seasons: V, freq: DAILY, category: 'medicion', measure: 'cl' , hideInIntensive: true}),
    r({ title: 'Verificar transparencia', time: '07:00', seasons: V, freq: DAILY, category: 'medicion', measure: 'clarity' , hideInIntensive: true}),
    r({ title: 'Revisar nivel del agua', time: '07:00', seasons: V, freq: DAILY, category: 'control' }),
    r({ title: 'Retirar hojas e insectos si corresponde', time: '07:00', seasons: V, freq: DAILY, category: 'limpieza' }),
    // VERANO, 19:00
    r({ title: 'Volver a medir pH', time: '19:00', seasons: V, freq: DAILY, category: 'medicion', measure: 'ph' , hideInIntensive: true}),
    r({ title: 'Volver a medir cloro libre', time: '19:00', seasons: V, freq: DAILY, category: 'medicion', measure: 'cl' , hideInIntensive: true}),
    r({ title: 'Evaluar si hace falta agregar productos', time: '19:00', seasons: V, freq: DAILY, category: 'control' }),
    r({ title: 'Verificar funcionamiento del filtrado', time: '19:00', seasons: V, freq: DAILY, category: 'filtrado' , hideInIntensive: true}),
    r({ title: 'Colocar el cobertor cuando corresponda', time: '19:00', seasons: V, freq: DAILY, category: 'control', reminder: false }),
    // VERANO, sábados 10:00
    r({ title: 'Cepillar paredes', time: '10:00', seasons: V, freq: SAT, category: 'limpieza' }),
    r({ title: 'Cepillar escalones', time: '10:00', seasons: V, freq: SAT, category: 'limpieza' }),
    r({ title: 'Cepillar playa húmeda', time: '10:00', seasons: V, freq: SAT, category: 'limpieza' }),
    r({ title: 'Pasar barrefondo en modo filtrado si corresponde', time: '10:00', seasons: V, freq: SAT, category: 'limpieza' }),
    r({ title: 'Limpiar el canasto del skimmer', time: '10:00', seasons: V, freq: SAT, category: 'limpieza' }),
    r({ title: 'Revisar la presión del filtro', time: '10:00', seasons: V, freq: SAT, category: 'equipos', measure: 'pressure' }),
    r({ title: 'Retrolavado solo si corresponde según el equipo', time: '10:00', seasons: V, freq: SAT, category: 'equipos', notes: 'Hacerlo únicamente si la presión subió respecto de la presión de filtro limpio, según el manual del filtro. Apagar la bomba antes de mover la válvula selectora.' }),
    r({ title: 'Medir alcalinidad', time: '10:00', seasons: V, freq: SAT, category: 'medicion', measure: 'alk' }),
    // VERANO, primer sábado del mes
    r({ title: 'Medir dureza cálcica (opcional)', time: '11:00', seasons: V, freq: FIRST_SAT, category: 'medicion', measure: 'ch', active: false, notes: 'Opcional en piletas de fibra. Activala si tenés cómo medirla o si aparecen sarro o agua blanquecina.' }),
    r({ title: 'Medir ácido cianúrico', time: '11:00', seasons: V, freq: FIRST_SAT, category: 'medicion', measure: 'cya' }),
    r({ title: 'Revisar equipos', time: '11:00', seasons: V, freq: FIRST_SAT, category: 'equipos' }),
    r({ title: 'Revisar inventario', time: '11:00', seasons: V, freq: FIRST_SAT, category: 'inventario' }),
    r({ title: 'Verificar estado del cobertor', time: '11:00', seasons: V, freq: FIRST_SAT, category: 'control' }),

    // OTOÑO
    r({ title: 'Medir pH y cloro libre', time: '10:00', seasons: ['otono'], freq: LMV, category: 'medicion', measure: 'ph,cl', hideInIntensive: true }),
    r({ title: 'Retirar hojas', time: '10:00', seasons: ['otono'], freq: { type: 'weekly', days: [3, 6] }, category: 'limpieza' }),
    r({ title: 'Revisar si hace falta limpieza (cepillado, barrefondo, skimmer)', time: '10:30', seasons: ['otono'], freq: SAT, category: 'limpieza' }),
    r({ title: 'Control semanal de equipos y presión del filtro', time: '10:30', seasons: ['otono'], freq: SAT, category: 'equipos', measure: 'pressure' }),
    r({ title: 'Medir alcalinidad', time: '10:30', seasons: ['otono'], freq: FIRST_SAT, category: 'medicion', measure: 'alk' }),

    // INVIERNO
    r({ title: 'Medir pH y cloro libre', time: '11:00', seasons: ['invierno'], freq: MAR_SAB, category: 'medicion', measure: 'ph,cl', hideInIntensive: true }),
    r({ title: 'Revisar si hace falta limpieza', time: '11:30', seasons: ['invierno'], freq: SAT, category: 'limpieza' }),
    r({ title: 'Verificar que la pileta siga llena (nivel del agua)', time: '11:30', seasons: ['invierno'], freq: SAT, category: 'control' }),
    r({ title: 'Revisar cobertor y retirar hojas acumuladas', time: '11:30', seasons: ['invierno'], freq: SAT, category: 'control' }),
    r({ title: 'Revisar equipos y presión del filtro', time: '11:30', seasons: ['invierno'], freq: FIRST_SAT, category: 'equipos', measure: 'pressure' }),

    // PRIMAVERA
    r({ title: 'Medir pH y cloro libre', time: '10:00', seasons: ['primavera'], freq: LMV, category: 'medicion', measure: 'ph,cl', hideInIntensive: true }),
    r({ title: 'Limpieza semanal (cepillado, barrefondo, skimmer)', time: '10:30', seasons: ['primavera'], freq: SAT, category: 'limpieza' }),
    r({ title: 'Control de equipos y presión del filtro', time: '10:30', seasons: ['primavera'], freq: SAT, category: 'equipos', measure: 'pressure' }),
    r({ title: 'Análisis completo del agua antes de la temporada (pH, cloro, alcalinidad y estabilizante)', time: '10:00', seasons: ['primavera'], freq: { type: 'yearly', month: 11, day: 15 }, category: 'medicion', measure: 'ph,cl,alk,cya' }),

    // MODO INTENSIVO (pileta climatizada o uso frecuente), cualquier estación
    r({ title: 'Medir pH y cloro libre (mañana)', time: '07:00', seasons: ['todas'], scope: 'intensivo', freq: DAILY, category: 'medicion', measure: 'ph,cl' }),
    r({ title: 'Verificar transparencia y retirar residuos', time: '07:00', seasons: ['todas'], scope: 'intensivo', freq: DAILY, category: 'limpieza', measure: 'clarity' }),
    r({ title: 'Control de cloro libre (mediodía)', time: '13:00', seasons: ['todas'], scope: 'intensivo', freq: DAILY, category: 'medicion', measure: 'cl' }),
    r({ title: 'Medir pH y cloro libre (tarde)', time: '19:00', seasons: ['todas'], scope: 'intensivo', freq: DAILY, category: 'medicion', measure: 'ph,cl' }),
    r({ title: 'Verificar funcionamiento del filtrado', time: '19:00', seasons: ['todas'], scope: 'intensivo', freq: DAILY, category: 'filtrado' }),
    r({ title: 'Cepillado y limpieza del skimmer', time: '10:00', seasons: ['todas'], scope: 'intensivo', freq: { type: 'weekly', days: [3, 6] }, category: 'limpieza' }),
    r({ title: 'Medir alcalinidad y revisar presión del filtro', time: '10:00', seasons: ['todas'], scope: 'intensivo', freq: SAT, category: 'medicion', measure: 'alk,pressure' }),

    // PUESTA EN MARCHA (primeros 7 días desde el llenado)
    r({ title: 'Registrar pH y cloro libre (puesta en marcha)', time: '08:00', seasons: ['todas'], scope: 'puesta', freq: DAILY, category: 'medicion', measure: 'ph,cl' }),
    r({ title: 'Registrar transparencia (puesta en marcha)', time: '08:00', seasons: ['todas'], scope: 'puesta', freq: DAILY, category: 'medicion', measure: 'clarity' }),
    r({ title: 'Registrar productos agregados y consumo de cloro', time: '20:00', seasons: ['todas'], scope: 'puesta', freq: DAILY, category: 'control' }),
    r({ title: 'Anotar observaciones del día', time: '20:00', seasons: ['todas'], scope: 'puesta', freq: DAILY, category: 'control' })
  ];
  return list;
}

const step = (offset, time, title) => ({ offset, time, title });
export function defaultExtraTemplates() {
  return [
    { id: 'ex_lluvia', name: 'Lluvias intensas', steps: [
      step(0, 'ahora', 'Retirar hojas y residuos de la superficie'),
      step(0, 'ahora', 'Limpiar el canasto del skimmer'),
      step(0, 'ahora', 'Revisar el nivel del agua (si subió mucho, consultar cómo bajarlo solo hasta el nivel normal del skimmer)'),
      step(0, 'ahora', 'Medir pH y cloro libre'),
      step(1, '09:00', 'Medir pH, cloro libre y transparencia'),
      step(1, '09:00', 'Medir alcalinidad'),
      step(1, '10:00', 'Cepillar paredes y fondo si hay sedimentos')
    ] },
    { id: 'ex_tormenta', name: 'Tormentas', steps: [
      step(0, 'ahora', 'No usar la pileta durante la tormenta eléctrica'),
      step(0, 'ahora', 'Si el tablero, la bomba o los cables se mojaron, no tocarlos y revisar la instalación eléctrica antes de volver a encender'),
      step(0, 'ahora', 'Retirar ramas, hojas y residuos'),
      step(0, 'ahora', 'Limpiar el canasto del skimmer'),
      step(1, '09:00', 'Medir pH, cloro libre y transparencia'),
      step(1, '10:00', 'Cepillar y pasar barrefondo si hay sedimentos')
    ] },
    { id: 'ex_calor', name: 'Ola de calor', steps: [
      step(0, '19:00', 'Medir pH y cloro libre'),
      step(0, '19:00', 'Evaluar extender las horas de filtrado según el caudal de la bomba'),
      step(1, '07:00', 'Medir pH y cloro libre'),
      step(1, '19:00', 'Medir pH y cloro libre'),
      step(2, '07:00', 'Medir pH y cloro libre'),
      step(2, '19:00', 'Medir pH y cloro libre'),
      step(0, '20:00', 'Colocar el cobertor cuando no se use la pileta')
    ] },
    { id: 'ex_reunion', name: 'Reunión con muchas personas', steps: [
      step(0, 'ahora', 'Medir pH y cloro libre antes de que lleguen'),
      step(0, '20:00', 'Medir pH y cloro libre después del uso'),
      step(0, '20:00', 'Verificar transparencia'),
      step(0, '20:00', 'Limpiar el canasto del skimmer'),
      step(1, '09:00', 'Medir pH, cloro libre y cloro combinado'),
      step(1, '10:00', 'Cepillar paredes y playa húmeda')
    ] },
    { id: 'ex_uso', name: 'Uso intensivo de la pileta', steps: [
      step(0, '20:00', 'Medir pH y cloro libre'),
      step(0, '20:00', 'Limpiar el canasto del skimmer'),
      step(1, '09:00', 'Medir pH, cloro libre y transparencia'),
      step(1, '09:00', 'Verificar que el filtrado haya funcionado')
    ] },
    { id: 'ex_algas', name: 'Aparición de algas', steps: [
      step(0, 'ahora', 'No usar la pileta hasta resolverlo si el agua está verde o no se ve el fondo'),
      step(0, 'ahora', 'Abrir el asistente de diagnóstico: Agua verde'),
      step(0, 'ahora', 'Medir pH y cloro libre'),
      step(0, 'ahora', 'Cepillar paredes, escalones, playa húmeda y fondo'),
      step(0, 'ahora', 'Mantener el filtrado funcionando'),
      step(1, '09:00', 'Medir pH, cloro libre y transparencia'),
      step(1, '10:00', 'Cepillar de nuevo y revisar la presión del filtro'),
      step(2, '09:00', 'Medir pH, cloro libre y transparencia'),
      step(3, '09:00', 'Medir pH, cloro libre y transparencia')
    ] },
    { id: 'ex_turbia', name: 'Agua turbia', steps: [
      step(0, 'ahora', 'No usar la pileta si no se ve con claridad el fondo en la parte más profunda'),
      step(0, 'ahora', 'Abrir el asistente de diagnóstico: Agua turbia'),
      step(0, 'ahora', 'Medir pH, cloro libre y alcalinidad'),
      step(0, 'ahora', 'Revisar la presión del filtro'),
      step(1, '09:00', 'Medir pH, cloro libre y transparencia'),
      step(2, '09:00', 'Medir pH, cloro libre y transparencia')
    ] },
    { id: 'ex_filtrado', name: 'Interrupción del filtrado', steps: [
      step(0, 'ahora', 'Identificar la causa del corte (luz, temporizador, térmica, bomba). No manipular equipos eléctricos mojados'),
      step(0, 'ahora', 'Cuando vuelva a funcionar, medir pH y cloro libre'),
      step(0, 'ahora', 'Revisar la presión del filtro y el canasto de la bomba'),
      step(1, '09:00', 'Medir pH, cloro libre y transparencia'),
      step(1, '19:00', 'Verificar funcionamiento del filtrado')
    ] }
  ];
}

const s = (name, category, extra = {}) => ({ name, category, qty: 1, unit: 'unidad', priceEst: null, pricePaid: null, link: '', place: '', priority: category === 'imprescindible' ? 'alta' : category === 'recomendado' ? 'media' : 'baja', status: 'pendiente', note: '', plannedDate: '', ...extra });
export function defaultShopping() {
  const list = [
    s('Cloro líquido para piscinas', 'imprescindible', { productType: 'cloro_liquido' }),
    s('Medidor digital de pH', 'imprescindible'),
    s('Soluciones de calibración para el medidor de pH', 'imprescindible'),
    s('Medidor de cloro libre DPD (preferentemente digital)', 'imprescindible'),
    s('Reductor de pH', 'imprescindible', { productType: 'ph_menos' }),
    s('Elevador de pH', 'imprescindible', { productType: 'ph_mas' }),
    s('Jarra medidora de uso exclusivo', 'imprescindible'),
    s('Guantes', 'imprescindible'),
    s('Antiparras', 'imprescindible'),
    s('Medidor de alcalinidad', 'recomendado'),
    s('Medidor de dureza cálcica', 'recomendado'),
    s('Medidor de ácido cianúrico', 'recomendado'),
    s('Estabilizante de cloro (según mediciones)', 'recomendado', { productType: 'estabilizante' }),
    s('Gel clarificador Nataclor (verificar compatibilidad con el filtro)', 'recomendado', { productType: 'clarificador' }),
    s('Sacahojas', 'recomendado'),
    s('Cepillo de nylon', 'recomendado'),
    s('Barrefondo apto para fibra de vidrio', 'recomendado'),
    s('Manguera flotante', 'recomendado'),
    s('Mango telescópico', 'recomendado'),
    s('Alguicida sin cobre (solo cuando corresponda)', 'opcional', { productType: 'alguicida' }),
    s('Accesorios adicionales de limpieza', 'opcional'),
    s('Cobertor', 'futuro'),
    s('Temporizador automático de filtrado', 'futuro'),
    s('Robot limpiafondos con filtro propio', 'futuro'),
    s('Climatizador', 'futuro'),
    s('Clorador salino', 'futuro')
  ];
  return list.map((it, i) => ({ id: `sh_${String(i + 1).padStart(3, '0')}`, createdAt: null, ...it }));
}

export function defaultEquipment() {
  const e = (id, type, name, extra = {}) => ({ id, type, name, brand: '', model: '', serial: '', buyDate: '', installDate: '', price: null, warranty: '', warrantyEnd: '', manual: '', links: '', notes: '', nextMaintenance: '', photoIds: [], status: 'instalado', ...extra });
  return [
    e('eq_bomba', 'bomba', 'Bomba', { flow: null, power: '' }),
    e('eq_filtro', 'filtro', 'Filtro', { filterMedia: '', cleanPressure: null }),
    e('eq_valvula', 'valvula', 'Válvula selectora'),
    e('eq_skimmer', 'skimmer', 'Skimmer'),
    e('eq_clima', 'climatizador', 'Climatizador', { status: 'previsto' }),
    e('eq_timer', 'temporizador', 'Temporizador', { status: 'previsto' }),
    e('eq_cobertor', 'cobertor', 'Cobertor', { status: 'previsto' }),
    e('eq_salino', 'salino', 'Clorador salino', { status: 'previsto' })
  ];
}

export const PRODUCT_TYPES = {
  cloro_liquido: 'Cloro líquido',
  cloro_granulado: 'Cloro granulado',
  ph_menos: 'Reductor de pH',
  ph_mas: 'Elevador de pH',
  alcalinidad: 'Regulador de alcalinidad',
  estabilizante: 'Estabilizante',
  clarificador: 'Clarificador',
  alguicida: 'Alguicida',
  reactivo: 'Cintas o reactivos de medición',
  otro: 'Otro'
};

export const CATEGORY_NAMES = {
  medicion: 'Medición', limpieza: 'Limpieza', control: 'Control', equipos: 'Equipos',
  inventario: 'Inventario', filtrado: 'Filtrado', otro: 'Otro', seguimiento: 'Seguimiento', extra: 'Extraordinaria'
};
