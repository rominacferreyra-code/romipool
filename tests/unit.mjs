import { chromium } from 'playwright';
const b = await chromium.launch();
const ctx = await b.newContext({ timezoneId: 'UTC' }); // zona del navegador distinta a propósito: la app debe usar Buenos Aires igual
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto((process.env.ROMIPOOL_URL || 'http://127.0.0.1:8080/romipool/') + 'manifest.webmanifest');
const res = await p.evaluate(async () => {
  const R = [];
  const ok = (c, m) => R.push([!!c, m]);
  const U = await import('/romipool/js/util.js');
  const T = await import('/romipool/js/tasks.js');
  const C = await import('/romipool/js/calc.js');
  const I = await import('/romipool/js/ics.js');
  const W = await import('/romipool/js/water.js');
  const S = await import('/romipool/js/seed.js');
  const B = await import('/romipool/js/backup.js');
  const D = await import('/romipool/js/diagnose.js');
  // Zona horaria y formatos
  ok(U.tzParts(new Date('2026-12-05T02:30:00Z')).key === '2026-12-04', '02:30 UTC del 05/12 es 04/12 en Buenos Aires');
  ok(U.tzParts(new Date('2026-12-05T02:30:00Z')).hm === '23:30', 'Hora 23:30 (24 h) en Buenos Aires');
  ok(U.instantFrom('2026-12-04', '07:00').toISOString() === '2026-12-04T10:00:00.000Z', '07:00 Buenos Aires = 10:00 UTC');
  ok(U.fmtDate('2026-12-04') === '04/12/2026', 'Formato DD/MM/AAAA');
  ok(U.fmtNum(1234.5) === '1.234,5', 'Separadores argentinos: ' + U.fmtNum(1234.5));
  ok(U.fmtMoney(1500).replace(/\s/g, ' ').includes('1.500'), 'Moneda ARS: ' + U.fmtMoney(1500));
  ok(U.parseNum('7,4') === 7.4 && U.parseNum('7.4') === 7.4 && U.parseNum('1.234,5') === 1234.5 && U.parseNum('30.000') === 30000, 'Lectura de números');
  ok(isNaN(U.parseNum('abc')), 'Número inválido');
  // Estaciones y cambios de mes/año
  const seasons = [['2026-11-30','primavera'],['2026-12-01','verano'],['2027-02-28','verano'],['2027-03-01','otono'],['2027-05-31','otono'],['2027-06-01','invierno'],['2027-08-31','invierno'],['2027-09-01','primavera']];
  ok(seasons.every(([k,s]) => U.seasonOf(k) === s), 'Cambios de estación en los límites');
  ok(U.addDays('2026-12-31', 1) === '2027-01-01' && U.addDays('2027-03-01', -1) === '2027-02-28' && U.addDays('2028-02-28', 1) === '2028-02-29', 'Cambios de mes, año y bisiesto');
  ok(U.diffDays('2026-12-04', '2027-12-04') === 365, 'Diferencia de días');
  // Recurrencias
  const settings = S.defaultSettings(); settings.pool.fillDate = '2026-12-04';
  const routines = S.defaultRoutines();
  const ctx = { routines, oneoffs: [], logs: new Map(), settings };
  const n = (k) => T.tasksForDate(k, ctx).length;
  ok(n('2026-12-04') === 14, 'Vie 04/12/2026 (llenado): 10 diarias + 4 de puesta = ' + n('2026-12-04'));
  ok(n('2026-12-11') === 10, 'Vie 11/12: 10 diarias (terminó puesta) = ' + n('2026-12-11'));
  ok(n('2026-12-05') === 4+10+8+4, 'Sáb 05/12 (primer sábado, dureza opcional desactivada): 10+8+4+4 puesta = ' + n('2026-12-05'));
  ok(n('2026-12-12') === 18, 'Sáb 12/12: 10 diarias + 8 sabatinas = ' + n('2026-12-12'));
  ok(n('2027-01-02') === 22, 'Sáb 02/01/2027 primer sábado del año = ' + n('2027-01-02'));
  ok(n('2027-03-01') === 1, 'Lun 01/03/2027 otoño: control pH y cloro = ' + n('2027-03-01'));
  ok(n('2027-03-06') === 4, 'Sáb 06/03/2027 otoño: hojas, limpieza, equipos y alcalinidad (primer sábado) = ' + n('2027-03-06'));
  ok(n('2027-06-01') === 1 && n('2027-06-02') === 0, 'Invierno: martes sí, miércoles no');
  ok(T.tasksForDate('2027-11-15', ctx).some(t => t.title.startsWith('Análisis completo')), 'Análisis anual 15/11 en primavera');
  ok(T.freqMatches({type:'monthlyNth',nth:-1,weekday:6}, '2026-12-26'), 'Último sábado de diciembre 2026');
  ok(T.freqMatches({type:'monthlyDay',day:31}, '2027-02-28'), 'Día 31 en febrero cae el último día');
  ok(T.freqMatches({type:'everyN',n:3,from:'2026-12-04'}, '2026-12-10') && !T.freqMatches({type:'everyN',n:3,from:'2026-12-04'}, '2026-12-11'), 'Cada 3 días');
  settings.intensive = true;
  ok(n('2027-07-07') === 6, 'Modo intensivo en invierno (miércoles): 5 diarias + cepillado = ' + n('2027-07-07'));
  ok(T.tasksForDate('2026-12-11', ctx).filter(t => t.title.includes('pH')).length === 2, 'Intensivo en verano reemplaza mediciones sin duplicar');
  settings.intensive = false;
  // Historial: registros se conservan aunque la rutina se elimine
  const logs = new Map([['rt_001|2026-12-04', { id: 'rt_001|2026-12-04', date: '2026-12-04', title: 'Medir pH', status: 'realizada', kind: 'routine' }]]);
  const ctx2 = { routines: routines.filter(r => r.id !== 'rt_001'), oneoffs: [], logs, settings };
  ok(T.tasksForDate('2026-12-04', ctx2).some(t => t.id === 'rt_001|2026-12-04' && t.status === 'realizada'), 'Historial conservado tras eliminar la rutina');
  const od = T.overdueTasks('2026-12-06', '2026-12-04', ctx);
  ok(od.length === 14 + 26, 'Vencidas desde el inicio: ' + od.length);
  ok(T.overdueTasks('2026-12-04', '2026-12-04', ctx).length === 0, 'Sin vencidas el primer día');
  // Calculadora
  const cl = C.chlorineLiquid({ volumeL: 30000, current: 1, target: 3, conc: 80, concUnit: 'gl' });
  ok(Math.abs(cl.qty - 0.75) < 1e-9, 'Cloro líquido 80 g/L: 30.000 L de 1 a 3 ppm = 0,75 L');
  ok(Math.abs(C.chlorineIncrease({ volumeL: 30000, liters: 0.75, conc: 80, concUnit: 'gl' }) - 2) < 1e-9, 'Incremento teórico inverso = 2 ppm');
  const pp = C.chlorineLiquid({ volumeL: 30000, current: 1, target: 3, conc: 10, concUnit: 'pp' });
  ok(!pp.ok && pp.errors.some(e => e.includes('densidad')), '% p/p sin densidad no calcula');
  const pp2 = C.chlorineLiquid({ volumeL: 30000, current: 1, target: 3, conc: 10, concUnit: 'pp', density: 1.2 });
  ok(Math.abs(pp2.qty - 0.5) < 1e-9, '10 % p/p con densidad 1,2 = 120 g/L → 0,5 L');
  ok(Math.abs(C.chlorineLiquid({ volumeL: 30000, current: 1, target: 3, conc: 10, concUnit: 'pv' }).qty - 0.6) < 1e-9, '10 % p/v = 100 g/L → 0,6 L');
  ok(C.chlorineLiquid({ volumeL: 30000, current: 3, target: 2, conc: 80, concUnit: 'gl' }).none, 'Sin dosis si ya alcanza el objetivo');
  ok(!C.chlorineLiquid({ volumeL: null, current: 1, target: 3, conc: 80, concUnit: 'gl' }).ok, 'Sin volumen no calcula');
  ok(Math.abs(C.chlorineGranular({ volumeL: 30000, current: 0, target: 2, pct: 60 }).qty - 100) < 1e-9, 'Granulado 60 %: 30 m³, +2 ppm = 100 g');
  ok(Math.abs(C.bicarbonate({ volumeL: 30000, current: 70, target: 80 }).qty - 504) < 1e-9, 'Bicarbonato: 30 m³ +10 ppm = 504 g');
  ok(Math.abs(C.stabilizer({ volumeL: 30000, current: 0, target: 30, purity: 100 }).qty - 900) < 1e-9, 'Cianúrico: 30 m³ a 30 ppm = 900 g');
  const md = C.manufacturerDose({ volumeL: 30000, doseQty: 100, doseUnit: 'g', perVolume: 10, perVolumeUnit: 'm3', effect: 0.2, current: 7.8, target: 7.4, needsDelta: true });
  ok(Math.abs(md.qty - 600) < 1e-9, 'Dosis fabricante 100 g/10 m³ por 0,2 → 7,8 a 7,4 en 30 m³ = 600 g');
  ok(!C.manufacturerDose({ volumeL: 30000, doseQty: 100, doseUnit: 'g', perVolume: 10, perVolumeUnit: 'm3', current: 7.8, target: 7.4, needsDelta: true }).ok, 'pH sin dato de efecto no calcula');
  ok(C.convert(1, 'L', 'mL') === 1000 && C.convert(500, 'g', 'kg') === 0.5 && C.convert(1, 'L', 'g') === null, 'Conversión de unidades');
  ok(Math.abs(C.turnoverHours(30000, 6) - 5) < 1e-9, 'Recirculación 30 m³ / 6 m³/h = 5 h');
  // Evaluación del agua
  const sset = S.defaultSettings();
  ok(W.evaluate('ph', 7.4, sset).state === 'ok' && W.evaluate('ph', 7.7, sset).state === 'alto' && W.evaluate('ph', 7.9, sset).state === 'noapto', 'Estados de pH');
  ok(W.evaluate('cl', 0.8, sset).state === 'noapto' && W.evaluate('cl', 1.5, sset).state === 'ok' && W.evaluate('cl', 1.5, { ...sset, quick: { chlorine: { stabilized: true } } }).state === 'noapto' && W.evaluate('cl', 2.5, { ...sset, quick: { chlorine: { stabilized: true } } }).state === 'ok' && W.evaluate('cl', 1.5, { ...sset, pool: { ...sset.pool, stabilizer: 'si' } }).state === 'noapto', 'Cloro mínimo según estabilizante');
  ok(W.evaluate('clarity', 'No se ve el fondo', sset).state === 'noapto', 'Sin ver el fondo → no apto');
  const st0 = W.overallStatus([], sset, new Date());
  ok(st0.state === 'sin' && st0.title === 'Estado del agua sin verificar', 'Sin mediciones → sin verificar');
  const old = W.overallStatus([{ id: 'a', ts: '2026-12-01T10:00:00Z', ph: 7.4, cl: 2.5 }], sset, new Date('2026-12-04T12:00:00Z'));
  ok(old.state === 'sin', 'Mediciones de hace 3 días → sin verificar');
  // ICS
  const groups = I.groupRoutines(routines, settings);
  const { text, count } = I.buildICS(groups, { startKey: '2026-12-04', settings });
  ok(text.startsWith('BEGIN:VCALENDAR\r\n') && text.trim().endsWith('END:VCALENDAR'), 'ICS bien formado');
  ok(text.includes('TZID:America/Argentina/Buenos_Aires') && text.includes('DTSTART;TZID=America/Argentina/Buenos_Aires:20261204T070000'), 'ICS con zona horaria y fecha de inicio');
  ok(text.includes('RRULE:FREQ=DAILY;BYMONTH=1,2,12'), 'ICS diario solo en verano');
  ok(text.includes('RRULE:FREQ=MONTHLY;BYDAY=1SA;BYMONTH=1,2,12'), 'ICS primer sábado del mes');
  ok(text.includes('RRULE:FREQ=DAILY;UNTIL=20261210T235959Z'), 'ICS puesta en marcha termina el 10/12');
  ok(text.includes('BEGIN:VALARM') && text.includes('TRIGGER:-PT0M'), 'ICS con alarma');
  ok(text.split('\r\n').every(l => new TextEncoder().encode(l).length <= 75), 'ICS líneas plegadas a 75 octetos');
  const autumnStart = text.split('BEGIN:VEVENT').find(e => e.includes('BYDAY=MO,WE,FR'));
  ok(autumnStart && autumnStart.includes(':20270301T100000'), 'ICS de otoño empieza el 01/03/2027');
  const uids = [...text.matchAll(/UID:(.+)/g)].map(m => m[1]);
  ok(new Set(uids).size === uids.length && uids.length === count, `UIDs únicos (${count} eventos)`);
  const again = I.buildICS(I.groupRoutines(routines, settings), { startKey: '2026-12-04', settings }).text;
  ok(JSON.stringify([...again.matchAll(/UID:(.+)/g)].map(m => m[1])) === JSON.stringify(uids), 'UIDs estables entre exportaciones');
  ok(I.escText('a,b;c\nd') === 'a\\,b\\;c\\nd', 'Escape de texto ICS');
  // CSV
  const csv = B.toCSV(['A', 'B'], [['1,5', 'x;y'], ['"q"', 'l\nm']]);
  ok(csv.startsWith('﻿A;B\r\n') && csv.includes('1,5;"x;y"') && csv.includes('"""q""";"l\nm"'), 'CSV con BOM, punto y coma y comillas');
  // Validación de copias
  ok(!B.validateBackup({ app: 'otra' }).ok, 'Rechaza archivo ajeno');
  ok(!B.validateBackup({ app: 'romipool', schema: 99, data: { settings: [{ key: 'main' }] } }).ok, 'Rechaza versión futura');
  ok(B.validateBackup({ app: 'romipool', schema: 1, data: { settings: [{ key: 'main' }], measurements: [{ id: 'm1' }] } }).ok, 'Acepta copia válida');
  ok(!B.validateBackup({ app: 'romipool', schema: 1, data: { settings: [{ key: 'main' }], measurements: [{ x: 1 }] } }).ok, 'Rechaza registros sin id');
  // Diagnóstico
  const dg = D.runDiagnosis('verde', { ph: 7.9, cl: 0.5 }, { fondo: 'No' }, sset);
  ok(dg.risk.includes('sanitario') && dg.causes.length >= 3 && dg.steps.length >= 5, 'Diagnóstico agua verde con riesgo sanitario');
  const dc = D.runDiagnosis('circulacion', {}, { sintoma: 'Salta la térmica o el disyuntor' }, sset);
  ok(dc.risk.includes('electrico'), 'Riesgo eléctrico detectado');
  ok(D.PROBLEMS.length === 15, 'Problemas cubiertos: ' + D.PROBLEMS.length);
  ok(!JSON.stringify(D.PROBLEMS.map(x => x.rules({}, {}, sset))).replace(/kg\/cm/g, '').match(/\d+\s?(ml|mL|g|kg|L)\b/), 'El diagnóstico no inventa dosis');
  return R;
});
for (const [c, m] of res) console.log((c ? 'OK   ' : 'FAIL ') + m);
console.log(errs.length ? 'ERRORES: ' + errs.join(' | ') : 'Sin errores');
console.log(`${res.filter(r => r[0]).length}/${res.length} pruebas superadas`);
await b.close();
