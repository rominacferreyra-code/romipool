// Pruebas del control guiado. Requiere fotos de prueba en /tmp (ver tests/README.md).
import { chromium } from 'playwright';
const BASE = process.env.ROMIPOOL_URL || 'http://127.0.0.1:8080/romipool/';
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, timezoneId: 'America/Argentina/Buenos_Aires' });
// Sábado 12/12/2026 10:30 en Buenos Aires, para que haya mantenimiento semanal.
await ctx.addInitScript(() => { window.__ROMIPOOL_NOW = '2026-12-12T13:30:00Z'; });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });

// Lógica pura
const unit = await p.goto(BASE + 'manifest.webmanifest').then(() => p.evaluate(async (base) => {
  const Q = await import(base + 'js/quick.js');
  const S = await import(base + 'js/seed.js');
  const set = S.defaultSettings();
  const q = Q.defaultQuick();
  const R = [];
  const ok = (c, m) => R.push([!!c, m]);
  ok(Q.decidePH(7.4, set, q, 38000).state === 'ok', 'pH 7,4 en rango');
  const ph1 = Q.decidePH(7.8, set, q, 38000);
  ok(ph1.state === 'alto' && ph1.missing, 'pH 7,8 sin dosis cargada pide la etiqueta');
  q.phMinus = { name: 'Reductor', qty: 300, unit: 'g', perL: 40000, effect: 0.1 };
  ok(Q.decidePH(7.8, set, q, 38000).dose.qty === 1140, 'Reductor 300 g/40.000 L por 0,1: 7,8→7,4 en 38.000 L = 1.140 g');
  ok(Q.decidePH(8.0, set, q, 38000).unsafe, 'pH 8,0 fuera del límite de baño');
  ok(Q.decidePH(7.0, set, q, 38000).missing && !Q.decidePH(7.0, set, q, 38000).dose, 'pH bajo sin elevador cargado no inventa cantidad');
  ok(Q.decideCl(2.6, set, q, 38000).state === 'ok' && !Q.decideCl(2.6, set, q, 38000).dose, 'Cloro 2,6: no agregar');
  ok(Q.decideCl(3.5, set, q, 38000).text.includes('no agregues'), 'Cloro 3,5: no agregar');
  ok(Q.decideCl(12, set, q, 38000).unsafe, 'Cloro 12: no apto');
  ok(Q.decideCl(1.5, set, q, 38000).missing, 'Cloro bajo sin etiqueta pide datos');
  q.chlorine = { name: 'Nataclor', qty: 20, unit: 'g', perL: 10000, pct: null, freq: 'diaria' };
  const c1 = Q.decideCl(1.5, set, q, 38000, { stabilized: true });
  ok(c1.dose.qty === 76 && c1.unsafe && c1.recheck, 'Cloro 1,5 estabilizado: 76 g, no apto, volver a medir');
  ok(Q.decideCl(2.2, set, q, 38000).dose.qty === 76 && !Q.decideCl(2.2, set, q, 38000).unsafe, 'Cloro 2,2: dosis de mantenimiento 76 g');
  q.chlorine.pct = 56;
  ok(Q.decideCl(1.5, set, q, 38000).dose.qty === 68, 'Con 56 % disponible: (2,5−1,5)×38.000/1000/0,56 = 68 g');
  q.algaecide = { name: 'Alguicida', qty: 400, unit: 'mL', perL: 40000, strongQty: 800 };
  ok(Q.decideAlgae({ lastAlgaecideDays: 2 }, q, 38000).level === 'ninguno', 'Sin señales y alguicida reciente: no hace falta');
  ok(Q.decideAlgae({ lastAlgaecideDays: 7 }, q, 38000).dose.qty === 380, 'A los 7 días: dosis semanal 380 mL');
  ok(Q.decideAlgae({ photoLevel: 'leve', lastAlgaecideDays: 2 }, q, 38000).level === 'preventivo', 'Leve tono verde: preventivo');
  ok(Q.decideAlgae({ greenSpots: true }, q, 38000).dose.qty === 760, 'Puntos verdes: dosis fuerte 760 mL');
  const qn = { ...q, algaecide: { name: 'Nataclor', qty: 1000, unit: 'mL', perL: 100000, strongQty: null } };
  const dn = Q.decideAlgae({ greenSpots: true }, qn, 38000);
  ok(dn.dose.qty === 380 && dn.dose.noStrong, 'Etiqueta sin dosis de choque: usa la semanal (380 mL), no inventa');
  const el = Q.PRESETS.phPlus[0];
  const qe = { ...q, phPlus: { ...el } };
  ok(Q.decidePH(6.9, set, qe, 38000).dose.qty === 1140, 'Elevador Clorotec: pH 6,9 → 30 mL/m³ × 38 = 1.140 mL');
  ok(Q.decidePH(6.8, set, qe, 38000).dose.qty === 1140, 'pH 6,8 entra en la fila «6,8 a 7,0»');
  ok(Q.decidePH(6.5, set, qe, 38000).dose.qty === 1520, 'pH 6,5 → 40 mL/m³ × 38 = 1.520 mL');
  const n71 = Q.decidePH(7.1, set, qe, 38000);
  ok(!n71.dose && n71.text.includes('no indica dosis'), 'pH 7,1: la etiqueta no indica dosis, no inventa');
  const qr = { ...q, phMinus: { ...Q.PRESETS.phMinus[0] } };
  ok(Q.decidePH(7.8, set, qr, 38000).missing, 'Reductor con tabla sin completar: pide los mL por m³');
  qr.phMinus.table = [{ min: 7.4, max: 8.0, dose: 10 }, { min: 8.0, max: null, dose: 20 }];
  ok(Q.decidePH(7.8, set, qr, 38000).dose.qty === 380 && Q.decidePH(8.0, set, qr, 38000).dose.qty === 380 && Q.decidePH(8.2, set, qr, 38000).dose.qty === 760, 'Reductor por tabla: 7,8 y 8,0 → 380 mL; 8,2 → 760 mL');
  ok(Q.decideAlgae({ bottomVisible: false }, q, 38000).unsafe, 'Sin ver el fondo: no apto');
  const gs = Q.gelStatus({ days: 30, placed: '2026-11-13' }, '2026-12-12');
  ok(gs.left === 1 && !gs.ask && gs.due === '2026-12-13', 'Gel: falta 1 día, todavía no pregunta');
  const g20 = { days: 20, placed: '2026-12-06' };
  ok(Q.gelStatus(g20, '2026-12-26').ask && !Q.gelStatus(g20, '2026-12-25').ask, 'Gel de 20 días puesto el 06/12: pregunta el 26/12');
  const g2 = Q.applyGelAnswer(g20, 'queda', '2026-12-26');
  ok(g2.nextCheck === '2026-12-31' && !Q.gelStatus(g2, '2026-12-27').ask && Q.gelStatus(g2, '2026-12-31').ask, 'Respuesta «queda bastante»: vuelve a preguntar en 5 días');
  ok(Q.applyGelAnswer(g20, 'nuevo', '2026-12-26').placed === '2026-12-26', 'Gel nuevo reinicia la fecha');
  ok(!Q.gelStatus({ days: 30, placed: '2026-12-01' }, '2026-12-12').ask, 'Gel con 19 días restantes no pregunta');
  const plan = Q.buildPlan(Q.decidePH(7.8, set, q, 38000), Q.decideCl(1.5, set, q, 38000), Q.decideAlgae({ photoLevel: 'leve' }, q, 38000));
  ok(plan.items.map(i => i.type).join() === 'ph_menos,alguicida,cloro_granulado', 'Orden: pH, alguicida, cloro');
  return R;
}, BASE));
for (const [c, m] of unit) ok(c, m);

// Flujo completo en la interfaz
await p.goto(BASE); await p.waitForSelector('#wf');
await p.fill('[name=name]', 'Prueba'); await p.selectOption('[name=type]', 'Fibra de vidrio'); await p.fill('[name=capacityL]', '38000'); await p.uncheck('[name=capacityEstimated]');
await p.click('button[type=submit]'); await p.waitForSelector('.control-card');
ok((await p.textContent('.control-card')).includes('Cargá Mis productos'), 'Hoy invita a cargar Mis productos');
ok((await p.textContent('main')).includes('Mantenimiento semanal'), 'Sábado: aviso de mantenimiento semanal');
await p.goto(BASE + '#/mas/misproductos'); await p.waitForSelector('#mp');
await p.selectOption('[data-preset="chlorine"]', 'nataclor_instantaneo');
ok((await p.inputValue('[name=chlorine_qty]')) === '20' && (await p.inputValue('[name=chlorine_perL]')) === '10000', 'Precarga de etiqueta de cloro');
await p.selectOption('[data-preset="algaecide"]', 'nataclor_alguicida');
await p.selectOption('[name=phMinus_mode]', 'efecto'); await p.fill('[name=phMinus_name]', 'Reductor líquido'); await p.fill('[name=phMinus_qty]', '100'); await p.selectOption('[name=phMinus_unit]', 'mL'); await p.selectOption('[name=phMinus_perL]', '10000'); await p.fill('[name=phMinus_effect]', '0,1');
await p.selectOption('[data-preset="phPlus"]', 'clorotec_elevador');
await p.selectOption('[data-preset="gel"]', 'nataclor_gel'); await p.fill('[name=gel_placed]', '2026-11-22');
await p.click('#mp button[type=submit]'); await p.waitForTimeout(400);
ok((await p.inputValue('[name=gel_days]')) === '20' && (await p.textContent('main')).includes('12/12/2026'), 'Gel: 20 días, revisión el 12/12');
await p.goto(BASE + '#/hoy'); await p.waitForSelector('.control-card');
ok(!(await p.textContent('.control-card')).includes('Cargá Mis productos'), 'Con productos cargados ya no pide datos');
ok((await p.textContent('main')).includes('Toca revisarlo'), 'Hoy avisa revisar el gel');
await p.screenshot({ path: '/tmp/q_hoy.png' });
await p.click('.control-card .big-btn'); await p.waitForSelector('.stepper');
await p.fill('#num', '7,8'); await p.screenshot({ path: '/tmp/q_ph.png' }); await p.click('[data-next]');
await p.waitForSelector('text=¿Cuánto te dio el cloro libre?');
await p.click('[data-d="-1"]'); ok(true, 'Botones de ajuste');
await p.fill('#num', 'abc'); await p.click('[data-next]'); ok(await p.isVisible('#nerr'), 'Valida número inválido');
await p.fill('#num', '1,5'); await p.click('[data-next]');
await p.waitForSelector('#ph', { state: 'attached' });
for (const [file, expect] of [['/tmp/agua-verde.jpg', 'verde marcado'], ['/tmp/gris.jpg', 'No se distingue'], ['/tmp/agua-turquesa.jpg', 'azul o turquesa'], ['/tmp/agua-leve.jpg', 'leve tono verdoso']]) {
  await p.setInputFiles('#ph', file);
  const got = await p.waitForFunction((t) => document.querySelector('main').textContent.includes(t), expect, { timeout: 8000 }).then(() => true).catch(() => false);
  ok(got, `Foto ${file.split('/').pop()}: ${expect}`);
}
await p.screenshot({ path: '/tmp/q_foto.png', fullPage: true });
await p.click('[data-next]'); await p.waitForSelector('.wk');
const nWk = await p.locator('.wk li').count();
ok(nWk === 8, 'Sábado 12/12: 8 tareas semanales = ' + nWk);
const lis = p.locator('.wk li');
for (let i = 0; i < nWk; i++) await lis.nth(i).locator(`[data-v="${i === 0 ? 'no_necesaria' : i === 1 ? 'pendiente' : 'realizada'}"]`).click();
await p.screenshot({ path: '/tmp/q_sem.png' });
await p.click('[data-next]'); await p.waitForSelector('[data-g]');
await p.click('[data-g="nuevo"]'); await p.click('[data-next]'); await p.waitForSelector('.plan');
const res = await p.textContent('main');
ok(res.includes('1.520') && res.includes('76') && res.includes('380'), 'Plan: 1.520 mL reductor, 380 mL alguicida, 76 g cloro');
ok(res.includes('No uses la pileta por ahora'), 'Aviso de no apto (cloro 1,5 con estabilizado)');
await p.screenshot({ path: '/tmp/q_res.png', fullPage: true });
await p.click('[data-fin="aplicado"]'); await p.waitForSelector('text=Control guardado');
const counts = await p.evaluate(async (base) => { const st = await import(base + 'js/state.js'); return { apps: st.S.applications.length, meas: st.S.measurements.length, gel: st.S.settings.quick.gel.placed, photo: st.S.measurements[0]?.photoIds?.length, algae: st.S.measurements[0]?.algae }; }, BASE);
ok(counts.apps === 4 && counts.meas === 1 && counts.photo === 1, `Registros: ${counts.apps} aplicaciones, ${counts.meas} medición con foto`);
ok(counts.gel === '2026-12-12', 'Gel registrado como colocado hoy');
await p.goto(BASE + '#/hoy'); await p.waitForTimeout(400);
const hoy = await p.textContent('main');
ok(hoy.includes('Control hecho hoy a las 10:30'), 'Hoy muestra el control hecho');
ok(!hoy.includes('Toca revisarlo') && hoy.includes('01/01/2027'), 'Gel nuevo: próxima revisión el 01/01/2027');
await p.click('#tasks-fold summary');
const done = await p.locator('#today-tasks .task.st-realizada').count();
const nn = await p.locator('#today-tasks .task.st-no_necesaria').count();
ok(done === 11 && nn === 1, `Tareas marcadas: ${done} realizadas, ${nn} no necesaria`);
ok((await p.textContent('main')).includes('Mantenimiento semanal: 1 tarea'), 'Queda 1 tarea semanal para más tarde');
await p.screenshot({ path: '/tmp/q_hoy2.png', fullPage: false });

// Enlace personal de carga y medición inicial (otro dispositivo limpio)
const p2 = await ctx.newPage();
p2.on('pageerror', e => errs.push(e.message));
const payload = { v: 1, capacityL: 38000,
  quick: { gel: { name: 'Gel clarificador Nataclor', days: 20, placed: '2026-12-10' } },
  products: [{ name: 'Gel clarificador Nataclor', type: 'clarificador', qty: 3, unit: 'unidad', minQty: 1 }, { name: 'Cintas reactivas 2 en 1 Nataclor', type: 'reactivo', qty: 90, unit: 'unidad', minQty: 10 }],
  equipment: [{ name: 'Medidor TDS y EC Hemmel', notes: 'Mide sólidos disueltos, conductividad y temperatura. No mide cloro ni pH.' }] };
const enc = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
await p2.goto(BASE + '#/cargar/' + enc); await p2.waitForSelector('[data-ok]');
ok((await p2.textContent('main')).includes('Cintas reactivas 2 en 1 Nataclor'), 'Enlace de carga muestra lo que va a sumar');
await p2.click('[data-ok]'); await p2.waitForTimeout(600);
const inv = await p2.evaluate(async (base) => { const st = await import(base + 'js/state.js'); return { n: st.S.products.length, strips: st.S.products.find(x => x.type === 'reactivo')?.qty, eq: st.S.equipment.some(e => e.name.includes('TDS')), gel: st.S.settings.quick.gel.placed }; }, BASE);
ok(inv.n >= 2 && inv.strips === 90 && inv.eq && inv.gel === '2026-12-10', 'Carga: stock, equipo y gel guardados');
await p2.goto(BASE + '#/cargar/basura'); await p2.waitForTimeout(300);
ok((await p2.textContent('main')).includes('Enlace no válido'), 'Enlace dañado no modifica nada');
// Otro control con cinta, °F y TDS
await p2.goto(BASE + '#/control/nuevo'); await p2.waitForSelector('.stepper');
await p2.fill('#num', '7,4'); await p2.click('[data-next]'); await p2.waitForSelector('#strip');
await p2.fill('#num', '2,8');
await p2.click('details.more summary'); await p2.fill('#x_temp', '80,9'); await p2.selectOption('#x_tu', 'F'); await p2.fill('#x_tds', '415'); await p2.fill('#x_ec', '830');
await p2.click('[data-next]'); await p2.waitForSelector('#ph', { state: 'attached' });
await p2.click('[data-next]');
while (!(await p2.locator('.plan').count())) { if (await p2.locator('.wk').count()) { for (const b of await p2.locator('.wk [data-v="realizada"]').all()) await b.click(); } await p2.click('[data-next]'); await p2.waitForTimeout(200); }
await p2.click('[data-fin]'); await p2.waitForSelector('text=Control guardado');
const c2 = await p2.evaluate(async (base) => { const st = await import(base + 'js/state.js'); const m = [...st.S.measurements].sort((a, b) => b.ts.localeCompare(a.ts) || (b.updatedAt || '').localeCompare(a.updatedAt || ''))[0]; return { temp: m.temp, tds: m.tds, ec: m.ec, strips: st.S.products.find(x => x.type === 'reactivo')?.qty }; }, BASE);
ok(c2.temp === 27.2 && c2.tds === 415 && c2.ec === 830, `80,9 °F guardado como ${c2.temp} °C, TDS ${c2.tds}, EC ${c2.ec}`);
ok(c2.strips === 89, 'Se descontó 1 cinta reactiva (quedan 89)');
// Medición inicial
await p2.goto(BASE + '#/mas/inicial'); await p2.waitForSelector('#ini');
await p2.fill('#ini [name=ph]', '7,6'); await p2.fill('#ini [name=cl]', '1');
await p2.fill('.ini-row [data-f=name]', 'Cloro granulado Nataclor Instantáneo'); await p2.fill('.ini-row [data-f=qty]', '150'); await p2.fill('.ini-row [data-f=date]', '2026-12-05'); await p2.fill('.ini-row [data-f=time]', '19:30');
await p2.click('[data-add]');
const r2 = p2.locator('.ini-row').nth(1);
await r2.locator('[data-f=name]').fill('Gel clarificador Nataclor'); await r2.locator('[data-f=qty]').fill('1'); await r2.locator('[data-f=unit]').selectOption('unidad'); await r2.locator('[data-f=date]').fill('2026-12-11'); await r2.locator('[data-f=time]').fill('10:00');
await p2.click('#ini button[type=submit]'); await p2.waitForTimeout(700);
const ini = await p2.evaluate(async (base) => { const st = await import(base + 'js/state.js'); const apps = st.S.applications.filter(a => a.reason === 'Registro inicial'); return { apps: apps.map(a => a.productName + ' ' + a.qty + a.unit + ' ' + a.ts).join(' | '), initial: st.S.measurements.some(m => m.initial && m.ph === 7.6), gel: st.S.settings.quick.gel.placed, gelStock: st.S.products.find(x => x.type === 'clarificador')?.qty }; }, BASE);
ok(ini.initial, 'Medición inicial guardada');
ok(ini.apps.includes('150g 2026-12-05T22:30:00.000Z') && ini.apps.includes('Gel clarificador Nataclor 1unidad'), 'Productos con día y hora: ' + ini.apps);
ok(ini.gel === '2026-12-11' && ini.gelStock === 3, 'Gel inicial actualiza la fecha y no descuenta stock (sin marcar)');
await p2.screenshot({ path: '/tmp/q_ini.png' });
console.log(errs.length ? 'ERRORES: ' + errs.join(' | ') : 'Sin errores de consola');
await b.close();
