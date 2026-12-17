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
      cl: { min: 1, max: 3 },
      clStab: { min: 2, max: 4 }, // cloro libre cuando hay estabilizante (cloro granulado, pastillas o ácido cianúrico)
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
// «atardecer» se convierte en la hora del atardecer según la estación; «ahora+N» suma N horas.
export function defaultExtraTemplates() {
  return [
    { id: 'ex_tormenta', name: 'Después de una tormenta o de semanas sin uso', steps: [
      step(0, 'ahora', 'Si entró agua al tablero, a la bomba o al motor, no los enciendas: primero revisión eléctrica'),
      step(0, 'ahora', 'Pasá el sacahojas por toda la superficie antes de que lo que flota se hunda'),
      step(0, 'ahora', 'Con la bomba apagada, vaciá el canasto del skimmer y el del prefiltro de la bomba'),
      step(0, 'ahora', 'Revisá el nivel: tiene que quedar a la mitad de la boca del skimmer. Para bajarlo, válvula en desagote (girala siempre con la bomba apagada)'),
      step(0, 'ahora', 'Pasá el barrefondo despacio, de la parte baja a la profunda: en filtrar si hay poca suciedad; en desagote si hay mucha, reponiendo agua'),
      step(0, 'ahora', 'Hacé el control de hoy: medí alcalinidad, pH y cloro. Primero se corrige la alcalinidad, después el pH'),
      step(0, 'atardecer', 'Con el pH en rango: cloración de refuerzo al atardecer con la bomba funcionando (tu cloro indica duplicar la dosis después de lluvias)'),
      step(0, 'atardecer', 'Justo después del cloro, cepillá paredes, escalones, playa húmeda y fondo'),
      step(0, 'atardecer', 'Dejá la bomba filtrando toda la noche'),
      step(1, '09:00', 'Medí cloro y pH. Si el cloro dio casi cero, repetí el refuerzo esta noche y volvé a cepillar'),
      step(1, '10:00', 'Revisá la presión del filtro: retrolavado si subió respecto de la de filtro limpio'),
      step(1, '10:00', 'Si el agua sigue opaca con los valores en rango, filtrá un día más antes de pensar en clarificador')
    ] },
    { id: 'ex_algas', name: 'Agua verde (algas)', steps: [
      step(0, 'ahora', 'No uses la pileta hasta que el agua esté clara y el cloro medido en rango'),
      step(0, 'ahora', 'Revisá primero: que no haya barro en el fondo, que el filtro funcione y que el agua no sea marrón (metales). Si pasa algo de eso, resolvelo antes'),
      step(0, 'ahora', 'Medí alcalinidad y pH. Llevá el pH a 7,2–7,4 antes de clorar: con pH alto el cloro trabaja con mucha menos fuerza'),
      step(0, 'ahora+6', 'Volvé a medir el pH: se corrige por tandas, esperando unas 6 horas entre una y otra'),
      step(0, 'atardecer', 'Cepillá toda la pileta: paredes, piso, escalones y rincones'),
      step(0, 'atardecer', 'Cloración de choque completa al atardecer, con la bomba funcionando (Más > Asistente de diagnóstico > Agua verde)'),
      step(0, 'atardecer', 'Filtrá sin cortar: mínimo 12 horas, mejor 24'),
      step(1, '09:00', 'Mirá el agua a las 24 horas. Igual de verde: medí y corregí el pH y repetí el choque completo. Gris o blanquecina: va bien, seguí filtrando'),
      step(1, '10:00', 'Recién cuando dejó de estar verde (gris, blanca o clara), poné el alguicida. Nunca antes'),
      step(2, '09:00', 'Si arriba está clara y la suciedad bajó al fondo: aspirá en desagote, reponiendo agua para que el nivel no baje del skimmer'),
      step(3, '09:00', 'Medí pH y cloro. Si después de 3 choques completos con el pH bien sigue verde, o se vuelve verde en horas, no agregues más productos: revisá filtro, bomba y pérdidas con un técnico'),
      step(4, '09:00', 'Dejá el agua estable: pH 7,2–7,6 y cloro en rango. Nadie al agua hasta que el cloro medido esté en rango')
    ] },
    { id: 'ex_lluvia', name: 'Lluvias intensas', steps: [
      step(0, 'ahora', 'Retirá hojas y residuos de la superficie'),
      step(0, 'ahora', 'Con la bomba apagada, limpiá el canasto del skimmer'),
      step(0, 'ahora', 'Revisá el nivel: a la mitad de la boca del skimmer'),
      step(0, 'ahora', 'Medí alcalinidad, pH y cloro: la lluvia los baja y diluye'),
      step(0, 'atardecer', 'Si hace falta cloro, ponelo al atardecer (después de la lluvia, no antes de una tormenta anunciada)'),
      step(1, '09:00', 'Medí pH, cloro y transparencia')
    ] },
    { id: 'ex_calor', name: 'Ola de calor', steps: [
      step(0, '19:00', 'Medí pH y cloro libre'),
      step(0, '19:00', 'Extendé las horas de filtrado según el caudal de la bomba'),
      step(1, '07:00', 'Medí pH y cloro libre'),
      step(1, '19:00', 'Medí pH y cloro libre'),
      step(2, '07:00', 'Medí pH y cloro libre'),
      step(2, '19:00', 'Medí pH y cloro libre'),
      step(0, '20:00', 'Colocá el cobertor cuando no se use la pileta')
    ] },
    { id: 'ex_reunion', name: 'Reunión con muchas personas', steps: [
      step(0, 'ahora', 'Medí pH y cloro libre antes de que lleguen'),
      step(0, '20:00', 'Medí pH y cloro libre después del uso'),
      step(0, '20:00', 'Limpiá el canasto del skimmer'),
      step(1, '09:00', 'Medí pH y cloro libre'),
      step(1, '10:00', 'Cepillá paredes y playa húmeda')
    ] },
    { id: 'ex_uso', name: 'Uso intensivo de la pileta', steps: [
      step(0, '20:00', 'Medí pH y cloro libre'),
      step(0, '20:00', 'Limpiá el canasto del skimmer'),
      step(1, '09:00', 'Medí pH, cloro libre y transparencia'),
      step(1, '09:00', 'Verificá que el filtrado haya funcionado')
    ] },
    { id: 'ex_turbia', name: 'Agua turbia', steps: [
      step(0, 'ahora', 'No uses la pileta si no se ve con claridad el fondo en la parte más profunda'),
      step(0, 'ahora', 'Medí alcalinidad, pH y cloro libre'),
      step(0, 'ahora', 'Revisá la presión del filtro y los canastos'),
      step(0, 'atardecer', 'Si el cloro está bajo, reforzalo al atardecer con la bomba funcionando'),
      step(1, '09:00', 'Medí pH, cloro libre y transparencia'),
      step(2, '09:00', 'Si sigue opaca con los valores en rango, recién ahí clarificador compatible con tu filtro')
    ] },
    { id: 'ex_filtrado', name: 'Interrupción del filtrado', steps: [
      step(0, 'ahora', 'Identificá la causa del corte (luz, temporizador, térmica, bomba). No manipules equipos eléctricos mojados'),
      step(0, 'ahora', 'Antes de encender: canasto del prefiltro sin hojas y nivel por encima de la mitad del skimmer (la bomba no debe chupar aire)'),
      step(0, 'ahora', 'Cuando vuelva a funcionar, medí pH y cloro libre'),
      step(1, '09:00', 'Medí pH, cloro libre y transparencia')
    ] },
    { id: 'ex_viaje', name: 'Antes de irme de viaje', steps: [
      step(0, 'ahora', 'Hacé el control de hoy y dejá pH y cloro en rango'),
      step(0, 'ahora', 'Poné la dosis semanal de alguicida'),
      step(0, 'ahora', 'Vaciá los canastos y dejá el nivel a la mitad del skimmer'),
      step(0, 'ahora', 'Programá la bomba con temporizador: que no quede apagada'),
      step(0, 'ahora', 'Al volver, activá «Después de una tormenta o de semanas sin uso»')
    ] },
    { id: 'ex_cierre', name: 'Cierre de otoño (agua por debajo de 15 °C)', steps: [
      step(0, 'ahora', 'Sacahojas por toda la superficie, hasta la última hoja'),
      step(0, 'ahora', 'Cepillá paredes, escalones, rincones y fondo aunque el agua se vea bien'),
      step(0, 'ahora', 'Barrefondo despacio: que no quede nada pudriéndose en el fondo'),
      step(0, 'ahora', 'Con la bomba apagada, vaciá los canastos y dejá el nivel a la mitad del skimmer'),
      step(0, 'ahora', 'Retrolavado y enjuague del filtro (bomba apagada en cada cambio de válvula)'),
      step(0, 'ahora', 'Medí alcalinidad, pH y estabilizante y dejalos en rango'),
      step(0, 'atardecer', 'Con el pH en rango, cloración de refuerzo al atardecer con la bomba funcionando'),
      step(1, '10:00', 'Poné el alguicida (dosis de la etiqueta)'),
      step(1, '10:00', 'Programá la bomba de 2 a 4 horas por día: no la desenchufes todo el invierno')
    ] },
    { id: 'ex_apertura', name: 'Apertura de primavera (agua por encima de 15 °C)', steps: [
      step(0, 'ahora', 'Si tiene cobertor, sacalo sin volcar adentro la suciedad acumulada'),
      step(0, 'ahora', 'Reponé el nivel hasta la mitad del skimmer y vaciá los canastos'),
      step(0, 'ahora', 'Sacahojas, cepillado completo y barrefondo'),
      step(0, 'ahora', 'Retrolavado y enjuague; bomba de 4 a 6 horas por día'),
      step(1, '10:00', 'Medí alcalinidad, pH y estabilizante; corregí primero la alcalinidad'),
      step(1, 'atardecer', 'Con el pH en rango, cloración de refuerzo al atardecer con la bomba funcionando'),
      step(2, '09:00', 'Medí pH y cloro: con el agua clara y el cloro en rango, la pileta está lista')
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
