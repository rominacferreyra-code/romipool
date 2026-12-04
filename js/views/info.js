import { icon } from '../icons.js';
import { esc } from '../util.js';
import { SAFETY_RULES } from '../diagnose.js';
import { appURL, inviteText, whatsappURL, shareText } from '../share.js';
import { toast } from '../ui.js';
import { APP_VERSION } from '../version.js';

export const SOURCES = [
  { t: 'CDC (Centros para el Control y la Prevención de Enfermedades, EE. UU.): tratamiento y análisis del agua de piletas domésticas', u: 'https://www.cdc.gov/healthy-swimming/about/home-pool-and-hot-tub-water-treatment-and-testing.html', d: 'Recomienda pH entre 7,0 y 7,8 y cloro libre de al menos 1 ppm, o 2 ppm si se usa ácido cianúrico. Base de los límites de «No apto para el baño».' },
  { t: 'CDC: pautas para una pileta segura y saludable', u: 'https://www.cdc.gov/healthy-swimming/safety/what-you-can-do-to-stay-healthy-in-swimming-pools.html', d: 'Sugiere controlar cloro y pH al menos dos veces por día, y más seguido con uso intenso. Respalda las mediciones de las 07:00 y 19:00 en verano.' },
  { t: 'CDC: seguridad con productos químicos para piletas', u: 'https://www.cdc.gov/healthy-swimming/toolkit/pool-chemical-safety.html', d: 'Guardar cada producto por separado, protegido de la humedad y fuera del alcance de niños y animales; no mezclar productos.' },
  { t: 'Autoridad de Salud de Oregón (EE. UU.): estándares de calidad del agua', u: 'https://www.oregon.gov/oha/PH/HEALTHYENVIRONMENTS/RECREATION/POOLSLODGING/Documents/wqstandards.pdf', d: 'Cloro combinado máximo de 0,4 ppm; ácido cianúrico máximo de 90 ppm. Son normas para piletas públicas, usadas aquí como referencia.' },
  { t: 'Código Administrativo de Texas (EE. UU.), §265.204', u: 'https://texreg.sos.state.tx.us/fids/25_0265_0204-4.html', d: 'pH ideal 7,4 a 7,6 (no menos de 7,0 ni más de 7,8). El fondo y el desagüe principal deben verse con claridad en la parte más profunda.' },
  { t: 'Departamento de Salud de Maryland (EE. UU.): parámetros de equilibrio del agua', u: 'https://health.maryland.gov/qahealth/SiteAssets/documents/Water%20Balance%20Parameters.pdf', d: 'Alcalinidad total ideal de 80 a 120 ppm; pH ideal 7,4 a 7,6.' },
  { t: 'Condado de Shasta (EE. UU.): ficha de química de piletas', u: 'https://www.shastacounty.gov/sites/default/files/fileattachments/environmental_health/page/2895/pool_chemistry_fact_sheet.pdf', d: 'Indica que 1,5 libras de bicarbonato cada 10.000 galones suben la alcalinidad 10 ppm (unos 18 g por m³). La calculadora usa el valor estequiométrico de 16,8 g por m³ cada 10 ppm.' },
  { t: 'Manual de usuario de Fluidra (fabricante de equipos)', u: 'https://dam.fluidra.com/m/478cd02010613451/original/UserManual_WPPAPA_ES_2026_02.pdf', d: 'Advierte no vaciar completamente la pileta durante un período prolongado porque la estructura puede deformarse.' }
];

export async function render(el, params, id) {
  if (id === 'compartir') return renderShare(el);
  if (id === 'seguridad') {
    el.innerHTML = `<header class="page-head"><h1>Seguridad química</h1></header>
      <section class="card"><ol class="steps">${SAFETY_RULES.map(s => `<li>${esc(s)}</li>`).join('')}</ol></section>
      <section class="card note warn">${icon('alert')}<p>Si alguien inhala vapores, tiene contacto con los ojos o ingiere un producto, seguí las indicaciones de la etiqueta y buscá atención médica de inmediato. En Argentina podés consultar a un centro de toxicología.</p></section>`;
    return;
  }
  if (id === 'fuentes') {
    el.innerHTML = `<header class="page-head"><h1>Fuentes y referencias</h1></header>
      <section class="card"><h2>Tipos de información en RomiPool</h2><ul>
        <li><strong>Valores orientativos:</strong> rangos objetivo y límites de la configuración. Son editables.</li>
        <li><strong>Valores medidos:</strong> lo que registrás vos con tus medidores.</li>
        <li><strong>Estimaciones:</strong> resultados de la calculadora y capacidad estimada.</li>
        <li><strong>Instrucciones del fabricante:</strong> dosis y modos de uso que cargás desde la etiqueta. Siempre tienen prioridad.</li>
        <li><strong>Recomendaciones generales:</strong> rutinas, diagnósticos y consejos de mantenimiento.</li></ul>
        <p class="small">Los rangos iniciales para uso doméstico (pH 7,2 a 7,6; cloro libre 2 a 3 ppm; alcalinidad 80 a 120 ppm; ácido cianúrico 30 a 50 ppm) están dentro de los márgenes de las fuentes. Varias de ellas son normas de piletas públicas de Estados Unidos: no son normativa argentina y se usan solo como referencia.</p>
        <p class="small">Química básica: 1 ppm equivale a 1 mg por litro, o 1 g por m³.</p></section>
      <section class="card"><h2>Fuentes consultadas</h2><ul class="sources">${SOURCES.map(s => `<li><a href="${s.u}" target="_blank" rel="noopener">${esc(s.t)}</a><p class="small">${esc(s.d)}</p></li>`).join('')}</ul>
      <p class="small muted">Las fuentes están en inglés salvo la de Fluidra; las explicaciones son traducciones resumidas. Revisadas en diciembre de 2026.</p></section>`;
    return;
  }
  el.innerHTML = `<header class="page-head"><h1>Ayuda y acerca de</h1></header>
    <section class="card"><h2>Instalar en el iPhone</h2><ol class="steps">
      <li>Abrí el enlace de RomiPool en <strong>Safari</strong>.</li><li>Tocá el botón <strong>Compartir</strong> (cuadrado con flecha hacia arriba).</li>
      <li>Elegí <strong>Agregar a pantalla de inicio</strong> y confirmá con <strong>Agregar</strong>.</li><li>Abrí RomiPool siempre desde ese ícono: así funciona como una aplicación, también sin conexión.</li></ol>
      <p class="small muted">Los datos de Safari y los de la app instalada pueden estar separados. Usá siempre el ícono de la pantalla de inicio.</p></section>
    <section class="card"><h2>Cómo funciona</h2><ul>
      <li><strong>Hoy</strong> muestra el estado del agua según tus mediciones, las tareas del día y las alertas.</li>
      <li>Las tareas se generan solas según la estación. Marcar tareas no indica que el agua esté en condiciones: eso lo indican las mediciones.</li>
      <li>Si no hay mediciones recientes de pH y cloro, el estado aparece como «sin verificar».</li>
      <li>RomiPool no está conectada a la bomba ni al filtro.</li>
      <li>Todo se guarda solo en este dispositivo. No hay cuentas ni servidores, y cada persona que use RomiPool tiene sus propios datos.</li></ul></section>
    <section class="card note warn">${icon('info')}<p>RomiPool ayuda a organizar el mantenimiento de una pileta doméstica. No reemplaza las especificaciones del fabricante, las indicaciones del instalador ni una evaluación profesional cuando hay un problema de seguridad.</p></section>
    <p class="small muted center">RomiPool versión ${APP_VERSION} · Software libre y gratuito, sin publicidad ni rastreadores.</p>`;
}

function renderShare(el) {
  const url = appURL();
  el.innerHTML = `<header class="page-head"><h1>Compartir RomiPool</h1><p class="sub">Es gratuita. Cada persona configura su propia pileta y sus datos quedan solo en su teléfono.</p></header>
    <section class="card">
      <a class="btn primary block" href="${whatsappURL(inviteText())}" target="_blank" rel="noopener">${icon('share')}<span>Compartir por WhatsApp</span></a>
      <button type="button" class="btn ghost block" data-native>${icon('share')}<span>Otras opciones para compartir</span></button>
      <button type="button" class="btn ghost block" data-copy>${icon('list')}<span>Copiar enlace</span></button>
      <p class="small muted">Enlace: <span class="mono">${esc(url)}</span></p></section>
    <section class="card note info">${icon('shield')}<p>Al compartir el enlace no se envía ningún dato tuyo: la otra persona empieza con la app vacía y la pantalla de bienvenida.</p></section>`;
  el.querySelector('[data-native]').onclick = () => shareText(inviteText(), 'RomiPool');
  el.querySelector('[data-copy]').onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Enlace copiado.'); } catch { toast('No se pudo copiar. Mantené presionado el enlace para copiarlo.', { kind: 'error' }); } };
}
