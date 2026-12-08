import { chromium } from 'playwright';
const BASE = process.env.ROMIPOOL_URL || 'http://127.0.0.1:8080/romipool/';
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, deviceScaleFactor: 2, colorScheme: 'dark', timezoneId: 'America/Argentina/Buenos_Aires', permissions: ['clipboard-read', 'clipboard-write'] });
await ctx.addInitScript(() => { window.__ROMIPOOL_NOW = '2026-12-04T15:00:00Z'; }); // viernes 04/12/2026, 12:00
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto(BASE); await p.waitForSelector('#wf');
await p.fill('[name=name]', 'Prueba'); await p.selectOption('[name=type]', 'Fibra de vidrio'); await p.click('button[type=submit]'); await p.waitForSelector('.control-card');
// Diagnóstico
await p.goto(BASE + '#/mas/diagnostico'); await p.click('[data-p="verde"]');
await p.fill('#df [name=ph]', '7,9'); await p.fill('#df [name=cl]', '0,3'); await p.selectOption('#df [name=q_fondo]', 'No');
await p.click('[data-next]'); await p.waitForTimeout(300);
const dtxt = await p.textContent('main');
ok(dtxt.includes('No usar la pileta hasta resolverlo') && dtxt.includes('Causas posibles'), 'Diagnóstico muestra riesgo y causas');
await p.screenshot({ path: '/tmp/diag.png' });
await p.fill('[name=treatment]', 'Cepillado y cloro'); await p.click('[data-save]'); await p.waitForTimeout(500);
await p.goto(BASE + '#/hoy'); await p.waitForTimeout(300);
ok((await p.textContent('#today-tasks')).includes('agua verde'), 'Seguimiento del diagnóstico agregado a Hoy');
// Rutina extraordinaria
await p.goto(BASE + '#/mas/extra'); await p.waitForSelector('section[data-id] [data-act]'); await p.locator('section[data-id] [data-act]').first().click(); await p.click('dialog [data-ok]'); await p.waitForTimeout(800);
ok((await p.textContent('#today-tasks')).includes('(agua turbia)'), 'Rutina extraordinaria agrega tareas a Hoy');
// Nueva rutina recurrente
await p.goto(BASE + '#/mas/rutinas'); await p.click('[data-new]');
await p.fill('#rf [name=title]', 'Revisar tapa del skimmer'); await p.fill('#rf [name=time]', '08:30');
await p.check('#rf [name=sea_todas]'); await p.selectOption('#rf [name=ftype]', 'weekly');
await p.click('#rf .day:has-text("Vie")'); await p.click('dialog [data-save]'); await p.waitForTimeout(400);
await p.goto(BASE + '#/hoy'); await p.waitForTimeout(300);
ok((await p.textContent('#today-tasks')).includes('Revisar tapa del skimmer'), 'Rutina nueva (viernes) aparece hoy viernes');
// Configuración: capacidad real y modo intensivo
await p.goto(BASE + '#/mas/config'); await p.fill('#cfg [name=capacityL]', '30000'); await p.uncheck('#cfg [name=capacityEstimated]'); await p.check('#cfg [name=intensive]');
await p.click('#cfg button[type=submit]'); await p.waitForTimeout(400);
await p.goto(BASE + '#/hoy'); await p.waitForTimeout(300);
const h = await p.textContent('.page-head');
ok(h.includes('Modo intensivo') && !h.includes('Capacidad estimada'), 'Configuración guardada (intensivo y capacidad real)');
await p.goto(BASE + '#/mas/config'); await p.fill('#cfg [name=filt_verano]', '25:00-13:00'); await p.click('#cfg button[type=submit]'); await p.waitForTimeout(300);
ok((await p.textContent('#toast')).includes('inválido'), 'Valida horarios de filtrado');
// Conservación
await p.goto(BASE + '#/mas/conservacion'); await p.click('[data-new]'); await p.fill('#wf [name=liters]', '500'); await p.click('dialog [data-save]'); await p.waitForTimeout(300);
ok((await p.textContent('main')).includes('500 L'), 'Retrolavado registrado con litros');
// Equipo
await p.goto(BASE + '#/mas/equipamiento'); await p.locator('[data-edit]').first().click(); await p.fill('#ef [name=flow]', '6'); await p.click('dialog [data-save]'); await p.waitForTimeout(400);
ok((await p.textContent('#tres')).includes('5,0 horas'), 'Recirculación 30.000 L / 6 m³/h = 5 horas');
// Resumen diario compartido (sin hoja nativa → portapapeles)
await p.goto(BASE + '#/hoy'); await p.waitForTimeout(300);
await p.evaluate(() => { delete navigator.share; });
await p.click('[data-act="share"]'); await p.waitForTimeout(400);
const clip = await p.evaluate(() => navigator.clipboard.readText());
ok(clip.startsWith('Prueba · Resumen del 04/12/2026') && clip.includes('Tareas realizadas'), 'Resumen del día generado como texto');
console.log('---\n' + clip + '\n---');
// Compartir por WhatsApp
await p.goto(BASE + '#/mas/compartir'); const href = await p.getAttribute('a[href^="https://wa.me/"]', 'href');
ok(decodeURIComponent(href).includes('http://127.0.0.1:8080/romipool/'), 'Enlace de WhatsApp con la dirección de la app');
// Búsqueda de textos en inglés o valores rotos
const routes = ['#/hoy', '#/agua', '#/calendario', '#/productos/inventario', '#/productos/compras', '#/productos/calculadora', '#/productos/aplicaciones', '#/mas', '#/mas/config', '#/mas/puesta', '#/mas/equipamiento', '#/mas/conservacion', '#/mas/rutinas', '#/mas/extra', '#/mas/recordatorios', '#/mas/historial', '#/mas/estadisticas', '#/mas/diagnostico', '#/mas/copias', '#/mas/compartir', '#/mas/seguridad', '#/mas/fuentes', '#/mas/ayuda'];
const bad = [];
for (const r of routes) {
  await p.goto(BASE + r); await p.waitForTimeout(250);
  const t = await p.evaluate(() => document.body.innerText + ' ' + [...document.querySelectorAll('[aria-label],[placeholder],[title]')].map(e => (e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('placeholder') || '') + ' ' + (e.getAttribute('title') || '')).join(' '));
  const m = t.match(/\b(undefined|NaN|null|Infinity|Save|Cancel|Loading|Error|Submit|Delete|Edit|Close|Settings|Today|Back|Next|Invalid)\b/g);
  if (m) bad.push(r + ': ' + [...new Set(m)].join(','));
  if (r === '#/hoy' || r === '#/agua' || r === '#/mas/diagnostico') await p.screenshot({ path: `/tmp/dark_${r.replace(/[#/]/g, '')}.png` });
}
ok(!bad.length, 'Sin textos en inglés ni valores rotos' + (bad.length ? ': ' + bad.join(' | ') : ''));
console.log(errs.length ? 'ERRORES: ' + errs.join(' | ') : 'Sin errores de consola');
await b.close();
