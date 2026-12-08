import { chromium } from 'playwright';
const BASE = process.env.ROMIPOOL_URL || 'http://127.0.0.1:8080/romipool/';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, locale: 'es-AR', timezoneId: 'America/Argentina/Buenos_Aires' });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', e => errs.push('pageerror: ' + e.message));
p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
await p.goto(BASE);
await p.waitForSelector('#wf');
// Bienvenida
await p.fill('[name=name]', 'Pileta de prueba');
await p.selectOption('[name=type]', 'Fibra de vidrio');
await p.check('[name=beach]');
await p.fill('[name=length]', '7,80'); await p.fill('[name=width]', '3,40');
await p.fill('[name=minDepth]', '1,0'); await p.fill('[name=maxDepth]', '1,70');
await p.click('[data-est]');
const est = await p.inputValue('[name=capacityL]');
ok(est === '35800', 'Estimación de capacidad 7,8×3,4×1,35 = ' + est);
await p.fill('[name=capacityL]', '30000');
await p.click('button[type=submit]');
await p.waitForSelector('.control-card');
await p.click('#tasks-fold summary');
ok(await p.isVisible('.tabbar'), 'Barra inferior visible tras bienvenida');
const title = await p.textContent('#st-title');
ok(title.includes('sin verificar'), 'Estado sin mediciones: ' + title);
const nTasks = await p.locator('#today-tasks .task').count();
ok(nTasks > 0, 'Tareas de hoy generadas: ' + nTasks);
await p.screenshot({ path: '/tmp/hoy1.png', fullPage: true });
// Marcar tarea
await p.locator('#today-tasks .task [data-toggle]').first().click();
await p.waitForTimeout(300);
ok(await p.locator('#today-tasks .task.st-realizada').count() === 1, 'Tarea marcada como realizada');
// Menú de tarea: no necesaria con motivo
await p.locator('#today-tasks .task').nth(1).locator('.icon-btn').click();
await p.click('[data-st="no_necesaria"]');
await p.fill('#xf [name=reason]', 'Prueba de motivo');
await p.click('#extra [data-ok]');
await p.waitForTimeout(300);
ok(await p.locator('#today-tasks .task.st-no_necesaria').count() === 1, 'Tarea marcada como no necesaria');
ok((await p.textContent('#today-tasks')).includes('Prueba de motivo'), 'Motivo visible');
// Posponer
await p.locator('#today-tasks .task').nth(2).locator('.icon-btn').click();
await p.click('[data-st="pospuesta"]');
await p.click('#extra [data-ok]');
await p.waitForTimeout(300);
ok(await p.locator('#today-tasks .task.st-pospuesta').count() === 1, 'Tarea pospuesta');
// Medición
await p.click('[data-act="measure"]');
await p.fill('#mform [name=ph]', '7,4');
await p.fill('#mform [name=cl]', '2,5');
await p.selectOption('#mform [name=clarity]', 'Cristalina');
await p.click('[data-save]');
await p.waitForTimeout(400);
const t2 = await p.textContent('#st-title');
ok(t2.includes('dentro del rango'), 'Estado con medición en rango: ' + t2);
// Medición inválida
await p.click('[data-act="measure"]');
await p.fill('#mform [name=ph]', '15');
await p.click('[data-save]');
ok(await p.isVisible('#mform .err:not([hidden])'), 'Validación de pH fuera de 0–14');
await p.click('dialog [data-close]');
// Medición no apta
await p.click('[data-act="measure"]');
await p.fill('#mform [name=cl]', '0,4');
await p.click('[data-save]');
await p.waitForTimeout(400);
ok((await p.textContent('#st-title')).includes('No apto'), 'Cloro 0,4 ppm → No apto');
await p.screenshot({ path: '/tmp/hoy2.png', fullPage: true });
// Filtrado
await p.click('[data-act="filter"]'); await p.waitForTimeout(300);
ok((await p.textContent('main')).includes('Confirmado manualmente'), 'Confirmación de filtrado');
// Navegar a todas las pestañas y secciones
const routes = ['#/agua', '#/calendario', '#/productos/inventario', '#/productos/compras', '#/productos/calculadora', '#/productos/aplicaciones', '#/mas',
  '#/mas/config', '#/mas/puesta', '#/mas/equipamiento', '#/mas/conservacion', '#/mas/rutinas', '#/mas/extra', '#/mas/recordatorios', '#/mas/historial', '#/mas/estadisticas', '#/mas/diagnostico', '#/mas/copias', '#/mas/compartir', '#/mas/seguridad', '#/mas/fuentes', '#/mas/ayuda'];
for (const r of routes) {
  await p.goto(BASE + r); await p.waitForTimeout(350);
  const h = await p.textContent('main h1').catch(() => null);
  ok(!!h && !(await p.textContent('main')).includes('Ocurrió un error'), `Ruta ${r} → ${h}`);
  await p.screenshot({ path: `/tmp/r_${r.replace(/[#/]/g, '_')}.png`, fullPage: true });
}
// Persistencia tras recarga
await p.goto(BASE + '#/agua'); await p.reload(); await p.waitForTimeout(500);
ok((await p.locator('.mitem').count()) === 2, 'Persistencia de mediciones tras recargar');
console.log(errs.length ? 'ERRORES:\n' + errs.join('\n') : 'Sin errores de consola');
await ctx.storageState({ path: '/tmp/state.json' });
await b.close();
