import { chromium } from 'playwright';
import fs from 'node:fs';
const BASE = process.env.ROMIPOOL_URL || 'http://127.0.0.1:8080/romipool/';
const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 430, height: 932 }, acceptDownloads: true, timezoneId: 'America/Argentina/Buenos_Aires' });
const p = await ctx.newPage();
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto(BASE); await p.waitForSelector('#wf');
await p.fill('[name=name]', 'Prueba'); await p.selectOption('[name=type]', 'Fibra de vidrio'); await p.fill('[name=capacityL]', '30000');
await p.click('button[type=submit]'); await p.waitForSelector('#today-tasks');
// Producto en inventario
await p.goto(BASE + '#/productos/inventario'); await p.click('[data-new]');
await p.fill('#pf [name=name]', 'Cloro líquido de prueba'); await p.selectOption('#pf [name=type]', 'cloro_liquido');
await p.fill('#pf [name=qty]', '5'); await p.selectOption('#pf [name=unit]', 'L'); await p.fill('#pf [name=minQty]', '4,5');
await p.fill('#pf [name=concValue]', '80'); await p.selectOption('#pf [name=concUnit]', 'gl');
await p.click('dialog [data-save]'); await p.waitForTimeout(400);
ok((await p.textContent('main')).includes('Cloro líquido de prueba'), 'Producto agregado al inventario');
// Calculadora → aplicación → descuento
await p.goto(BASE + '#/productos/calculadora'); await p.waitForTimeout(300);
ok((await p.inputValue('#cf [name=conc]')) === '80', 'Calculadora precarga concentración del inventario');
await p.fill('#cf [name=current]', '1'); await p.fill('#cf [name=target]', '3');
await p.click('[data-calc]'); await p.waitForTimeout(300);
const big = await p.textContent('.result .big');
ok(big.replace(/\s/g, '') === '750mL', 'Resultado 750 mL: ' + big.trim());
ok((await p.textContent('.result')).includes('provisional'), 'Cálculo marcado como provisional (capacidad estimada)');
await p.goto(BASE + '#/productos/inventario'); await p.waitForTimeout(300);
ok((await p.textContent('.prod .stock')).includes('5'), 'Calcular no descuenta stock');
await p.goto(BASE + '#/productos/calculadora'); await p.fill('#cf [name=current]', '1'); await p.fill('#cf [name=target]', '3'); await p.click('[data-calc]'); await p.waitForTimeout(200);
await p.click('[data-apply]'); await p.waitForSelector('#aform');
await p.click('dialog [data-save]'); await p.waitForTimeout(500);
await p.goto(BASE + '#/productos/inventario'); await p.waitForTimeout(300);
const stock = await p.textContent('.prod .stock');
ok(stock.includes('4,25'), 'Aplicación descontó 0,75 L: ' + stock.trim());
ok((await p.textContent('main')).includes('Stock bajo'), 'Alerta de stock bajo');
await p.goto(BASE + '#/productos/compras'); await p.waitForTimeout(300);
ok((await p.textContent('main')).includes('Agregado automáticamente') || (await p.locator('.sh').count()) === 27, 'Producto agregado a compras por stock bajo');
// Compras: marcar comprado
await p.locator('.sh [data-toggle]').first().click(); await p.waitForTimeout(300);
ok((await p.locator('.sh.st-comprado').count()) === 1, 'Lista de compras: marcado como comprado');
// Medición para la copia
await p.goto(BASE + '#/hoy'); await p.click('[data-act="measure"]'); await p.fill('#mform [name=ph]', '7,5'); await p.fill('#mform [name=cl]', '2'); await p.click('dialog [data-save]'); await p.waitForTimeout(300);
// ICS por la interfaz
await p.goto(BASE + '#/mas/recordatorios'); await p.waitForTimeout(300);
let dl = p.waitForEvent('download'); await p.click('[data-dl]'); const ics = await (await dl).path();
const icsText = fs.readFileSync(ics, 'utf8');
ok(icsText.includes('BEGIN:VEVENT') && icsText.includes('X-WR-CALNAME:RomiPool'), 'Descarga de .ics desde la interfaz');
// CSV
await p.goto(BASE + '#/mas/copias'); await p.waitForTimeout(300);
dl = p.waitForEvent('download'); await p.click('[data-csv="mediciones"]'); const csv = fs.readFileSync(await (await dl).path(), 'utf8');
ok(csv.startsWith('﻿Fecha;Hora;pH') && csv.includes(';7,5;2;'), 'CSV de mediciones con coma decimal');
// Copia JSON
dl = p.waitForEvent('download'); await p.click('[data-export]'); const dlo = await dl; const bpath = '/tmp/backup-test.json'; await dlo.saveAs(bpath);
const bk = JSON.parse(fs.readFileSync(bpath, 'utf8'));
ok(bk.app === 'romipool' && bk.data.measurements.length === 1 && bk.data.products.length === 1, 'Copia JSON completa exportada: ' + dlo.suggestedFilename());
await p.waitForTimeout(300);
ok(!(await p.textContent('main')).includes('Todavía no hiciste'), 'Fecha de última copia registrada');
// Borrar todo y reimportar
p.once('dialog', d => d.accept());
await p.click('[data-wipe]'); await p.click('dialog [data-ok]'); await p.waitForTimeout(200); await p.click('dialog [data-ok]');
await p.waitForSelector('#wf', { timeout: 10000 });
ok(true, 'Borrado total vuelve a la bienvenida');
await p.fill('[name=name]', 'Otra'); await p.selectOption('[name=type]', 'Otro'); await p.click('button[type=submit]'); await p.waitForSelector('#today-tasks');
await p.goto(BASE + '#/mas/copias'); await p.waitForTimeout(300);
await p.setInputFiles('[data-import]', { name: 'malo.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"x"}') });
await p.waitForTimeout(300);
ok((await p.textContent('dialog')).includes('No se puede importar'), 'Importación rechaza archivo inválido');
await p.click('dialog [data-close]');
await p.setInputFiles('[data-import]', bpath); await p.waitForSelector('dialog [data-ok]');
ok((await p.textContent('dialog')).includes('Mediciones'), 'Resumen antes de importar');
await p.click('dialog [data-ok]'); await p.waitForTimeout(800);
await p.goto(BASE + '#/agua'); await p.waitForTimeout(300);
ok((await p.locator('.mitem').count()) === 1, 'Importación restauró mediciones');
await p.goto(BASE + '#/productos/inventario'); await p.waitForTimeout(300);
ok((await p.textContent('main')).includes('4,25'), 'Importación restauró inventario');
await p.goto(BASE + '#/hoy'); await p.waitForTimeout(300);
ok((await p.textContent('.page-head')).includes('PRUEBA') || (await p.textContent('.page-head')).includes('Prueba'), 'Importación restauró configuración');
// Offline
await p.evaluate(() => navigator.serviceWorker.ready);
await p.reload(); await p.waitForTimeout(800);
ok(await p.evaluate(() => !!navigator.serviceWorker.controller), 'Service worker controla la página');
await ctx.setOffline(true);
await p.reload(); await p.waitForSelector('#today-tasks', { timeout: 10000 });
for (const r of ['#/agua', '#/calendario', '#/productos/calculadora', '#/mas/diagnostico', '#/mas/estadisticas', '#/mas/copias', '#/mas/recordatorios']) { await p.goto(BASE + r); await p.waitForTimeout(300); }
ok((await p.textContent('main h1')) === 'Recordatorios en el iPhone', 'Navegación completa sin conexión');
await p.goto(BASE + '#/agua'); await p.waitForTimeout(300);
ok((await p.locator('.mitem').count()) === 1, 'Datos disponibles sin conexión');
await ctx.setOffline(false);
// Actualización
const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
fs.writeFileSync(new URL('../sw.js', import.meta.url), sw.replace("const VERSION = '1.0.0'", "const VERSION = '1.0.0-prueba'"));
try {
  await p.goto(BASE + '#/hoy'); await p.reload();
  await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
  await p.waitForSelector('#update:not([hidden])', { timeout: 15000 });
  ok(true, 'Aviso de versión nueva');
  await Promise.all([p.waitForEvent('load', { timeout: 15000 }), p.click('#update button')]);
  await p.waitForSelector('#today-tasks');
  const cacheKeys = await p.evaluate(() => caches.keys());
  ok(cacheKeys.length === 1 && cacheKeys[0] === 'romipool-1.0.0-prueba', 'Caché vieja eliminada: ' + cacheKeys);
  await p.goto(BASE + '#/agua'); await p.waitForTimeout(300);
  ok((await p.locator('.mitem').count()) === 1, 'La actualización conservó los datos');
} finally { fs.writeFileSync(new URL('../sw.js', import.meta.url), sw); }
console.log(errs.length ? 'ERRORES: ' + errs.join(' | ') : 'Sin errores de consola');
await b.close();
