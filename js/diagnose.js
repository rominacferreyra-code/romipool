// Asistente de diagnóstico basado en reglas locales. Indica causas POSIBLES, nunca diagnósticos confirmados.
// No inventa dosis: para cantidades remite a la calculadora y a las instrucciones del fabricante.

export const SAFETY_RULES = [
  'Nunca mezclar productos químicos entre sí, ni siquiera en el mismo balde o jarra.',
  'Agregar siempre el producto al agua, nunca agua sobre el producto.',
  'Respetar las instrucciones del fabricante de cada producto.',
  'Guardar los productos en sus envases originales, cerrados, secos y bajo sombra.',
  'Mantenerlos lejos de niñas, niños y animales.',
  'No dejar cloro granulado depositado sobre la fibra: puede mancharla o dañarla.',
  'Apagar la bomba antes de cambiar la posición de la válvula selectora.',
  'Usar guantes y antiparras al manipular productos.',
  'No aplicar cloro y reductor de pH al mismo tiempo: aplicar uno, dejar filtrar y recién después el otro, según indiquen los fabricantes.',
  'No usar la pileta mientras existan condiciones inseguras.'
];

const P = (id, label, asks, extra, rules) => ({ id, label, asks, extra: extra || [], rules });

function v(values, k) { const x = values[k]; return typeof x === 'number' ? x : null; }

export const PROBLEMS = [
  P('verde', 'Agua verde', ['ph', 'cl', 'cya', 'pressure'], [
    { id: 'fondo', q: '¿Se ve el fondo en la parte más profunda?', options: ['Sí', 'No'] }
  ], (val, ans, s) => {
    const r = base(true);
    r.risk.push('sanitario');
    r.causes.push('Proliferación de algas.');
    if (v(val, 'cl') !== null && v(val, 'cl') < s.ranges.cl.min) r.causes.push(`Cloro libre bajo (${fmt(v(val, 'cl'))} ppm).`);
    if (v(val, 'ph') !== null && v(val, 'ph') > s.ranges.ph.max) r.causes.push(`pH elevado (${fmt(v(val, 'ph'))}): el cloro pierde eficacia.`);
    if (v(val, 'cya') !== null && v(val, 'cya') > s.ranges.cya.max) r.causes.push(`Ácido cianúrico alto (${fmt(v(val, 'cya'))} ppm): reduce la acción del cloro.`);
    r.causes.push('Filtrado insuficiente o cepillado poco frecuente.');
    r.steps.push(
      'No usar la pileta hasta que el agua esté clara y el cloro medido en rango.',
      'Antes de clorar, revisá que no haya barro en el fondo, que el filtro funcione y que el agua no sea marrón (puede haber metales). Si pasa algo de eso, resolvelo primero.',
      'Corregí primero la alcalinidad si está fuera de 80 a 120 ppm, y después llevá el pH a 7,2–7,4. Con el pH alto el cloro trabaja con mucha menos fuerza. Corregilo por tandas y esperá unas 6 horas entre medición y medición.',
      'Al atardecer, cepillá toda la pileta: paredes, piso, escalones y rincones.',
      'Enseguida, cloración de choque con la bomba funcionando, siguiendo la etiqueta de tu cloro. Un choque flojo no alcanza: tiene que ser la dosis completa.',
      'Filtrá sin cortar: mínimo 12 horas seguidas, mejor 24.',
      'A las 24 horas mirá el agua. Si sigue igual de verde: medí y corregí el pH y repetí el choque completo. Si se puso gris o blanquecina: son algas muertas, va bien; seguí filtrando.',
      'Recién cuando deja de estar verde, poné el alguicida. No reemplaza al cloro.',
      'Cuando arriba está clara y la suciedad bajó, aspirá en desagote reponiendo agua (bomba apagada al girar la válvula).',
      'Si después de 3 choques completos con el pH bien sigue verde, o se vuelve verde en pocas horas, no agregues más productos: revisá filtro, bomba, canastos y posibles pérdidas con un técnico.'
    );
    r.remeasure.push('pH y cloro libre cada 12 a 24 horas', 'Transparencia', 'Presión del filtro');
    r.followups.push(f(0, 'ahora+6', 'Volver a medir el pH (agua verde)'), f(0, 'atardecer', 'Cepillar toda la pileta y choque al atardecer (agua verde)'), f(1, '09:00', 'Mirar el agua a las 24 h y medir pH y cloro (agua verde)'), f(2, '09:00', 'Medir pH, cloro y transparencia (agua verde)'), f(3, '09:00', 'Medir pH, cloro y transparencia (agua verde)'));
    r.avoid.push('No desagotar: en la gran mayoría de los casos el agua verde se recupera con cloro, filtrado y cepillado.');
    return r;
  }),
  P('turbia', 'Agua turbia', ['ph', 'cl', 'alk', 'pressure'], [
    { id: 'fondo', q: '¿Se ve el fondo en la parte más profunda?', options: ['Sí', 'No'] }
  ], (val, ans, s) => {
    const r = base(ans.fondo === 'No');
    if (ans.fondo === 'No') r.risk.push('sanitario');
    r.causes.push('Filtrado insuficiente o filtro saturado.');
    if (v(val, 'cl') !== null && v(val, 'cl') < s.ranges.cl.min) r.causes.push('Cloro libre bajo: puede haber materia orgánica o algas incipientes.');
    if (v(val, 'ph') !== null && v(val, 'ph') > s.ranges.ph.max) r.causes.push('pH elevado: favorece la turbidez y reduce la eficacia del cloro.');
    if (v(val, 'alk') !== null && v(val, 'alk') > s.ranges.alk.max) r.causes.push('Alcalinidad alta: favorece la precipitación de sales.');
    if (s.pool.filterCleanPressure && v(val, 'pressure') !== null && v(val, 'pressure') > s.pool.filterCleanPressure) r.causes.push('La presión del filtro está por encima de la presión de filtro limpio registrada.');
    r.causes.push('Partículas muy finas que el filtro no retiene.');
    r.steps.push(
      'Corregir primero el pH y la alcalinidad si están fuera de rango.',
      'Llevar el cloro libre al rango objetivo.',
      'Revisar la presión del filtro; hacer retrolavado solo si corresponde según el manual (bomba apagada al mover la válvula).',
      'Extender las horas de filtrado hasta que el agua se aclare.',
      'Si después de 24 a 48 horas sigue turbia con parámetros en rango, evaluar un clarificador compatible con tu tipo de filtro, siguiendo la etiqueta.'
    );
    r.remeasure.push('pH y cloro libre', 'Transparencia', 'Presión del filtro');
    r.followups.push(f(1, '09:00', 'Medir pH, cloro libre y transparencia (seguimiento agua turbia)'), f(2, '09:00', 'Revisar transparencia y presión del filtro (seguimiento agua turbia)'));
    return r;
  }),
  P('blanquecina', 'Agua blanquecina', ['ph', 'alk', 'ch', 'cl'], [], (val, ans, s) => {
    const r = base(false);
    r.causes.push('Posible precipitación de calcio (pH, alcalinidad o dureza altos).');
    r.causes.push('Restos de un producto recién aplicado (por ejemplo cloro granulado con calcio).');
    r.causes.push('Filtro que no retiene partículas finas.');
    r.steps.push('Medir pH, alcalinidad y dureza cálcica.', 'Si el pH o la alcalinidad están altos, corregirlos de a poco siguiendo al fabricante.', 'Mantener el filtrado y revisar la presión del filtro.', 'Si persiste con valores en rango, evaluar un clarificador compatible con el filtro.');
    r.remeasure.push('pH', 'Alcalinidad', 'Dureza cálcica');
    r.followups.push(f(1, '09:00', 'Medir pH y alcalinidad (seguimiento agua blanquecina)'));
    return r;
  }),
  P('resbaladizas', 'Paredes resbaladizas', ['ph', 'cl'], [], (val, ans, s) => {
    const r = base(false);
    r.causes.push('Biopelícula o algas incipientes.');
    if (v(val, 'cl') !== null && v(val, 'cl') < s.ranges.cl.min) r.causes.push('Cloro libre por debajo del objetivo.');
    r.steps.push('Cepillar paredes, escalones y playa húmeda con cepillo de nylon.', 'Llevar el pH al rango y luego el cloro libre al objetivo.', 'Mantener el filtrado y limpiar el skimmer.', 'Repetir el cepillado al día siguiente.');
    r.remeasure.push('pH y cloro libre');
    r.followups.push(f(1, '10:00', 'Cepillar paredes y playa húmeda (seguimiento paredes resbaladizas)'), f(1, '09:00', 'Medir pH y cloro libre'));
    return r;
  }),
  P('manchas', 'Manchas en la fibra', ['ph', 'cl'], [
    { id: 'color', q: '¿De qué color son las manchas?', options: ['Verdes', 'Marrones, rojizas o negras', 'Blancas', 'No sé'] },
    { id: 'pozo', q: '¿El agua de llenado es de pozo?', options: ['Sí', 'No', 'No sé'] }
  ], (val, ans) => {
    const r = base(false);
    if (ans.color === 'Verdes') r.causes.push('Algas adheridas.');
    if (ans.color === 'Marrones, rojizas o negras') r.causes.push('Posibles metales (hierro o manganeso) u hojas en descomposición.');
    if (ans.color === 'Blancas') r.causes.push('Posibles depósitos de calcio.');
    if (ans.pozo === 'Sí') r.causes.push('El agua de pozo puede contener metales disueltos.');
    r.causes.push('Restos de cloro granulado depositado sobre la fibra.');
    r.steps.push('No usar productos abrasivos ni cepillos metálicos: pueden dañar la superficie de la fibra.', 'Cepillar suavemente con cepillo de nylon.', 'Antes de usar un quitamanchas o un ácido, consultar al fabricante o instalador de la pileta.', 'Registrar una foto para comparar la evolución.');
    r.remeasure.push('pH y cloro libre');
    r.followups.push(f(3, '10:00', 'Revisar evolución de las manchas (foto)'));
    return r;
  }),
  P('espuma', 'Exceso de espuma', ['cl'], [
    { id: 'alg', q: '¿Aplicaste alguicida en los últimos días?', options: ['Sí', 'No'] }
  ], (val, ans) => {
    const r = base(false);
    if (ans.alg === 'Sí') r.causes.push('Exceso de alguicida (algunos generan espuma).');
    r.causes.push('Restos de cremas, protectores solares, jabones o aceites.');
    r.steps.push('No agregar más alguicida.', 'Mantener el filtrado y limpiar el skimmer.', 'Llevar el cloro libre al objetivo.', 'Pedir ducharse antes de entrar a la pileta.');
    r.remeasure.push('Cloro libre');
    r.followups.push(f(1, '09:00', 'Revisar espuma y medir cloro libre'));
    return r;
  }),
  P('olor', 'Olor fuerte a cloro', ['cl', 'cc', 'ph'], [], (val, ans, s) => {
    const r = base(false);
    r.causes.push('El olor fuerte suele deberse a cloro combinado (cloraminas), no necesariamente a exceso de cloro libre.');
    if (v(val, 'cc') !== null && v(val, 'cc') > (s.ranges.cc.max ?? 0.4)) r.causes.push(`Cloro combinado elevado (${fmt(v(val, 'cc'))} ppm).`);
    if (v(val, 'cl') !== null && v(val, 'cl') > s.safety.clMax) { r.risk.push('sanitario'); r.causes.push('Cloro libre por encima del máximo configurado.'); }
    r.steps.push('Medir cloro libre y cloro combinado.', 'Si el cloro combinado está alto, seguir las instrucciones del fabricante para cloración de choque.', 'Mantener el filtrado y ventilar la zona si es cerrada.', 'No usar la pileta si el cloro libre supera el máximo configurado.');
    r.remeasure.push('Cloro libre', 'Cloro combinado');
    r.followups.push(f(1, '09:00', 'Medir cloro libre y combinado (seguimiento olor a cloro)'));
    return r;
  }),
  P('sedimentos', 'Sedimentos en el fondo', ['pressure'], [
    { id: 'tipo', q: '¿Cómo es el sedimento?', options: ['Tierra u hojas', 'Arena fina parecida a la del filtro', 'Polvo blanco', 'No sé'] }
  ], (val, ans) => {
    const r = base(false);
    if (ans.tipo === 'Arena fina parecida a la del filtro') r.causes.push('Posible falla interna del filtro (podría estar devolviendo material filtrante).');
    if (ans.tipo === 'Polvo blanco') r.causes.push('Posible precipitación de calcio o restos de producto.');
    r.causes.push('Viento, lluvias, hojas o uso de la pileta.');
    r.steps.push('Pasar barrefondo en modo filtrado, despacio, para no levantar el sedimento.', 'Limpiar el canasto del skimmer y el prefiltro de la bomba (con la bomba apagada).', 'Revisar la presión del filtro.');
    if (ans.tipo === 'Arena fina parecida a la del filtro') r.steps.push('Consultar al instalador o al servicio técnico del filtro antes de seguir usándolo de forma prolongada.');
    r.remeasure.push('Presión del filtro');
    return r;
  }),
  P('cloro_bajo', 'Cloro insuficiente', ['cl', 'ph', 'cya'], [
    { id: 'uso', q: '¿Hubo uso intensivo, lluvia o mucho sol en los últimos días?', options: ['Sí', 'No'] }
  ], (val, ans, s) => {
    const r = base(false);
    const cl = v(val, 'cl');
    const st = cl !== null && cl < (v(val, 'cya') ? s.safety.clMinCya : s.safety.clMinNoCya);
    if (st) r.risk.push('sanitario');
    if (ans.uso === 'Sí') r.causes.push('Mayor consumo de cloro por uso, lluvia o radiación solar.');
    if (v(val, 'cya') === null || v(val, 'cya') === 0) r.causes.push('Sin estabilizante, el sol degrada el cloro rápidamente (si corresponde usarlo en una pileta exterior).');
    if (v(val, 'cya') !== null && v(val, 'cya') > s.ranges.cya.max) r.causes.push('Ácido cianúrico alto: reduce la acción del cloro.');
    r.causes.push('Materia orgánica (hojas, suciedad) que consume cloro.');
    r.steps.push('Verificar el pH y corregirlo si está fuera de rango.', 'Calcular la cantidad de cloro en Productos > Calculadora y aplicarla siguiendo al fabricante, con el filtrado funcionando.', 'Retirar hojas y limpiar el skimmer.', 'Volver a medir después del tiempo de espera que indique el fabricante.');
    r.remeasure.push('Cloro libre', 'pH');
    r.followups.push(f(0, '20:00', 'Volver a medir cloro libre y pH'), f(1, '09:00', 'Medir cloro libre y pH'));
    return r;
  }),
  P('ph_alto', 'pH elevado', ['ph', 'alk'], [], (val, ans, s) => {
    const r = base(false);
    if (v(val, 'ph') !== null && v(val, 'ph') > s.safety.phMax) r.risk.push('sanitario');
    if (v(val, 'alk') !== null && v(val, 'alk') > s.ranges.alk.max) r.causes.push('Alcalinidad alta: tiende a hacer subir el pH.');
    r.causes.push('Aireación del agua (cascadas, uso intensivo) o características del agua de llenado.');
    r.steps.push('Calcular el reductor de pH en Productos > Calculadora usando la dosis del fabricante.', 'Aplicar primero una parte de la cantidad estimada, con el filtrado funcionando.', 'Esperar el tiempo indicado por el fabricante y volver a medir antes de agregar más.', 'No aplicar cloro al mismo tiempo.');
    r.remeasure.push('pH', 'Alcalinidad');
    r.followups.push(f(0, 'ahora+4', 'Volver a medir pH después de aplicar reductor'));
    return r;
  }),
  P('ph_bajo', 'pH bajo', ['ph', 'alk'], [], (val, ans, s) => {
    const r = base(false);
    if (v(val, 'ph') !== null && v(val, 'ph') < s.safety.phMin) r.risk.push('sanitario');
    if (v(val, 'alk') !== null && v(val, 'alk') < s.ranges.alk.min) r.causes.push('Alcalinidad baja: el pH se vuelve inestable.');
    r.causes.push('Exceso de reductor de pH aplicado anteriormente.', 'Lluvias.');
    r.steps.push('Si la alcalinidad está baja, corregirla primero.', 'Luego calcular el elevador de pH en la calculadora con la dosis del fabricante.', 'Aplicar por partes, filtrar y volver a medir.');
    r.remeasure.push('pH', 'Alcalinidad');
    r.followups.push(f(0, 'ahora+4', 'Volver a medir pH después de aplicar elevador'));
    return r;
  }),
  P('presion', 'Presión elevada del filtro', ['pressure'], [
    { id: 'post', q: '¿Ya hiciste un retrolavado y la presión sigue alta?', options: ['No', 'Sí'] }
  ], (val, ans, s) => {
    const r = base(false);
    r.causes.push('Filtro saturado de suciedad.');
    if (ans.post === 'Sí') r.causes.push('Posible obstrucción, material filtrante apelmazado o falla del equipo.');
    r.steps.push('Comparar con la presión de filtro limpio registrada en Configuración. Como referencia general, el retrolavado corresponde cuando sube alrededor de 0,5 kg/cm² sobre esa presión; si el manual del filtro indica otro valor, manda el manual.', 'Apagar la bomba antes de mover la válvula selectora.', 'Hacer el retrolavado y el enjuague como indica el manual del filtro.', 'Registrar el retrolavado en Más > Conservación del agua.');
    if (ans.post === 'Sí') r.steps.push('Si después del retrolavado la presión sigue alta, consultar al instalador o al servicio técnico.');
    if (!s.pool.filterCleanPressure) r.steps.unshift('Todavía no registraste la presión de filtro limpio: anotala después del próximo retrolavado para tener una referencia.');
    r.remeasure.push('Presión del filtro después del retrolavado');
    return r;
  }),
  P('circulacion', 'Problemas de circulación', [], [
    { id: 'sintoma', q: '¿Qué observás?', options: ['Sale poca agua por los retornos', 'La bomba hace ruido o vibra', 'Salta la térmica o el disyuntor', 'Olor a quemado o la bomba está muy caliente', 'Otro'] }
  ], (val, ans) => {
    const r = base(false);
    if (ans.sintoma === 'Salta la térmica o el disyuntor' || ans.sintoma === 'Olor a quemado o la bomba está muy caliente') {
      r.risk.push('electrico');
      r.causes.push('Posible falla eléctrica o del motor.');
      r.steps.push('Cortar la alimentación desde el tablero y no volver a encender.', 'No usar la pileta hasta que un profesional matriculado revise la instalación.');
      return r;
    }
    r.causes.push('Canasto del skimmer o prefiltro de la bomba obstruidos.', 'Nivel del agua bajo: la bomba aspira aire.', 'Válvulas cerradas o mal posicionadas.', 'Filtro saturado.');
    r.steps.push('Apagar la bomba.', 'Limpiar el canasto del skimmer y el prefiltro de la bomba.', 'Verificar que el nivel del agua llegue a la mitad de la boca del skimmer.', 'Revisar la posición de las válvulas y de la válvula selectora.', 'Encender y controlar la presión del filtro.');
    r.remeasure.push('Presión del filtro');
    return r;
  }),
  P('lluvia', 'Después de lluvias intensas', ['ph', 'cl'], [], (val, ans) => {
    const r = base(false);
    r.causes.push('El agua de lluvia diluye el cloro, puede bajar el pH y la alcalinidad, y arrastra tierra y hojas.');
    r.steps.push('Retirar hojas y residuos y limpiar el skimmer.', 'Revisar el nivel del agua.', 'Medir pH y cloro libre y corregir.', 'Medir alcalinidad al día siguiente.', 'Podés activar la rutina extraordinaria «Lluvias intensas» desde Más > Rutinas extraordinarias.');
    r.remeasure.push('pH', 'Cloro libre', 'Alcalinidad');
    r.followups.push(f(1, '09:00', 'Medir pH, cloro libre y alcalinidad (después de la lluvia)'));
    return r;
  }),
  P('uso', 'Uso excesivo de la pileta', ['ph', 'cl', 'cc'], [], (val, ans) => {
    const r = base(false);
    r.causes.push('Más bañistas aumentan el consumo de cloro y la materia orgánica.');
    r.steps.push('Medir pH, cloro libre y, si podés, cloro combinado.', 'Corregir pH y cloro según la calculadora.', 'Limpiar el skimmer y extender el filtrado.', 'Considerar activar el modo intensivo en Configuración mientras dure el uso frecuente.');
    r.remeasure.push('pH', 'Cloro libre', 'Cloro combinado');
    r.followups.push(f(1, '09:00', 'Medir pH y cloro libre (después de uso intensivo)'));
    return r;
  })
];

function base(unsafe) {
  return { risk: unsafe ? ['sanitario'] : [], causes: [], steps: [], remeasure: [], followups: [], avoid: [] };
}
function f(offset, time, title) { return { offset, time, title }; }
function fmt(n) { return String(n).replace('.', ','); }

/** Ejecuta el diagnóstico. values: mediciones (número por clave). answers: respuestas a preguntas extra. */
export function runDiagnosis(problemId, values, answers, settings) {
  const p = PROBLEMS.find(x => x.id === problemId);
  if (!p) throw new Error('Problema desconocido');
  const r = p.rules(values, answers || {}, settings);
  // Riesgo sanitario por valores medidos, aunque el problema elegido sea otro.
  const sf = settings.safety;
  if (typeof values.ph === 'number' && (values.ph < sf.phMin || values.ph > sf.phMax) && !r.risk.includes('sanitario')) r.risk.push('sanitario');
  if (typeof values.cl === 'number' && (values.cl > sf.clMax) && !r.risk.includes('sanitario')) r.risk.push('sanitario');
  if (answers?.fondo === 'No' && !r.risk.includes('sanitario')) r.risk.push('sanitario');
  r.missing = p.asks.filter(k => typeof values[k] !== 'number');
  r.problem = p;
  if (!r.avoid.length) r.avoid.push('No hace falta desagotar para resolver este problema. Ante cualquier duda sobre vaciar la pileta, consultá al instalador: una pileta de fibra no debe vaciarse por completo sin supervisión profesional.');
  return r;
}
