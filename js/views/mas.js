import { icon } from '../icons.js';
import { esc } from '../util.js';

const SECTIONS = [
  { group: 'Mi pileta', items: [
    ['inicial', 'Medición inicial', 'agua', 'Primera medición y productos que ya pusiste, con día y hora', () => import('./inicial.js')],
    ['misproductos', 'Mis productos', 'productos', 'Dosis de etiqueta para el control de hoy y gel clarificador', () => import('./misproductos.js')],
    ['config', 'Configuración', 'gear', 'Datos de la pileta, rangos, filtrado y apariencia', () => import('./config.js')],
    ['puesta', 'Puesta en marcha', 'play', 'Primeros 7 días desde el llenado', () => import('./puesta.js')],
    ['equipamiento', 'Equipamiento', 'wrench', 'Bomba, filtro, válvula y otros equipos', () => import('./equipo.js')],
    ['conservacion', 'Conservación del agua', 'leaf', 'Recargas, retrolavados y desagotes parciales', () => import('./conservacion.js')]
  ] },
  { group: 'Rutinas y avisos', items: [
    ['rutinas', 'Rutinas', 'list', 'Tareas recurrentes por estación', () => import('./rutinas.js')],
    ['extra', 'Rutinas extraordinarias', 'rain', 'Lluvias, tormentas, calor, algas y más', () => import('./extra.js')],
    ['recordatorios', 'Recordatorios en el iPhone', 'bell', 'Exportar alarmas al Calendario', () => import('./recordatorios.js')]
  ] },
  { group: 'Registros', items: [
    ['historial', 'Historial', 'history', 'Todo lo registrado, por fecha', () => import('./historial.js')],
    ['estadisticas', 'Estadísticas y gastos', 'chart', 'Consumos, gastos y cumplimiento', () => import('./estadisticas.js')],
    ['diagnostico', 'Asistente de diagnóstico', 'steth', 'Agua verde, turbia, pH y otros problemas', () => import('./diagnostico.js')]
  ] },
  { group: 'Datos y ayuda', items: [
    ['copias', 'Copias de seguridad', 'shield', 'Exportar, importar y guardar en iCloud Drive', () => import('./copias.js')],
    ['compartir', 'Compartir RomiPool', 'share', 'Enviar el enlace por WhatsApp', () => import('./info.js')],
    ['seguridad', 'Seguridad química', 'alert', 'Reglas para manipular productos', () => import('./info.js')],
    ['fuentes', 'Fuentes y referencias', 'book', 'De dónde salen los valores orientativos', () => import('./info.js')],
    ['ayuda', 'Ayuda y acerca de', 'info', 'Cómo usar RomiPool e instalarla', () => import('./info.js')]
  ] }
];
const ALL = SECTIONS.flatMap(s => s.items);

export async function render(el, params) {
  const sec = ALL.find(i => i[0] === params[0]);
  if (sec) {
    el.innerHTML = `<a class="back" href="#/mas">${icon('back')}<span>Más</span></a><div id="sec"></div>`;
    const mod = await sec[4]();
    await mod.render(el.querySelector('#sec'), params.slice(1), sec[0]);
    return;
  }
  el.innerHTML = `<header class="page-head"><p class="eyebrow">Configuración y registros</p><h1>Más</h1></header>
    ${SECTIONS.map(s => `<section class="menu-group"><h2 class="menu-h">${esc(s.group)}</h2><ul class="menu">${s.items.map(([id, l, ic, d]) => `
      <li><a href="#/mas/${id}">${icon(ic)}<span class="m-t"><strong>${esc(l)}</strong><span>${esc(d)}</span></span>${icon('chev')}</a></li>`).join('')}</ul></section>`).join('')}`;
}
