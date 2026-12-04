import { S } from '../state.js';
import { groupRoutines, buildICS, backupReminderGroup } from '../ics.js';
import { deliverFile, downloadBlob, toast, field } from '../ui.js';
import { icon } from '../icons.js';
import { esc, todayKey } from '../util.js';

export async function render(el) {
  const groups = groupRoutines(S.routines, S.settings);
  const bk = backupReminderGroup();
  const all = [...groups, bk];
  el.innerHTML = `<header class="page-head"><h1>Recordatorios en el iPhone</h1>
    <p class="sub">RomiPool genera un archivo de calendario con alarmas para que el Calendario del iPhone te avise aunque la app esté cerrada.</p></header>
  <section class="card note info">${icon('info')}<div>
    <p><strong>Por qué se usa el Calendario:</strong> RomiPool funciona sin servidores. Una aplicación web no puede garantizar notificaciones con la app cerrada, así que las alarmas las maneja el Calendario del iPhone.</p>
    <p>Las alertas de stock bajo y de tareas vencidas aparecen dentro de RomiPool cuando la abrís: no se envían solas al teléfono.</p></div></section>
  <section class="card">
    <h2>Elegí qué exportar</h2>
    <p class="small muted">Las tareas con el mismo horario se agrupan en un solo evento con una sola alarma. Para cambiar qué tareas tienen recordatorio, editá cada una en Más > Rutinas.</p>
    <div class="btn-row"><button type="button" class="btn ghost small-btn" data-all>Seleccionar todo</button><button type="button" class="btn ghost small-btn" data-none>Quitar selección</button></div>
    <ul class="checklist">${all.map((g, i) => `<li><label class="check"><input type="checkbox" data-i="${i}" checked><span><strong>${g.time} · ${esc(g.title)}</strong><br><span class="small muted">${esc(g.when)}${g.items && g.items.length > 1 ? ': ' + esc(g.items.map(x => x.title).join(', ')) : ''}</span></span></label></li>`).join('')}</ul>
    ${field({ name: 'alarm', label: 'Alarma', options: [['0', 'A la hora del evento'], ['5', '5 minutos antes'], ['10', '10 minutos antes'], ['15', '15 minutos antes'], ['30', '30 minutos antes']], value: '0' })}
    <div class="btn-col">
      <button type="button" class="btn primary block" data-share>${icon('share')}<span>Exportar y compartir (.ics)</span></button>
      <button type="button" class="btn ghost block" data-dl>${icon('download')}<span>Descargar archivo .ics</span></button>
    </div>
    <p class="small muted" id="count"></p>
  </section>
  <section class="card"><h2>Cómo agregarlos al Calendario del iPhone</h2>
    <ol class="steps">
      <li>En la app <strong>Calendario</strong>, creá un calendario nuevo llamado <strong>RomiPool</strong>: tocá <em>Calendarios</em> > <em>Agregar calendario</em>. Así los recordatorios quedan separados y es fácil borrarlos.</li>
      <li>En RomiPool tocá <strong>Exportar y compartir</strong> y elegí <strong>Guardar en Archivos</strong> (por ejemplo, en iCloud Drive).</li>
      <li>Abrí la app <strong>Archivos</strong>, tocá el archivo <em>romipool-recordatorios.ics</em> y elegí <strong>Agregar todo</strong>. Si te pregunta en qué calendario, elegí <strong>RomiPool</strong>.</li>
      <li>Revisá que las alertas estén activas: <em>Configuración</em> > <em>Calendario</em> > <em>Alertas predeterminadas</em> y <em>Configuración</em> > <em>Notificaciones</em> > <em>Calendario</em> > <em>Permitir notificaciones</em>.</li>
      <li>Abrí uno de los eventos y comprobá que tenga la alerta y la repetición correctas.</li>
    </ol>
    <h3>Para modificar o actualizar los recordatorios sin duplicados</h3>
    <ol class="steps">
      <li>En el Calendario, tocá <em>Calendarios</em>, luego la <strong>i</strong> junto a «RomiPool» y elegí <strong>Eliminar calendario</strong>. Se borran todos los recordatorios anteriores de una sola vez.</li>
      <li>Creá de nuevo el calendario «RomiPool».</li>
      <li>Exportá un archivo nuevo desde esta pantalla e importalo igual que la primera vez.</li>
    </ol>
    <p class="small muted">Si importás el mismo archivo dos veces sin borrar el calendario, pueden aparecer eventos duplicados. Para borrar un solo recordatorio, abrí el evento en el Calendario y tocá <em>Eliminar evento</em> > <em>Eliminar todos los eventos futuros</em>.</p>
    <p class="small muted">Los eventos usan la zona horaria de Buenos Aires y se repiten solo en los meses de la estación que corresponde.</p>
  </section>`;
  const sel = () => [...el.querySelectorAll('[data-i]')].filter(c => c.checked).map(c => all[+c.dataset.i]);
  const build = () => {
    const chosen = sel();
    if (!chosen.length) { toast('Elegí al menos un recordatorio.', { kind: 'error' }); return null; }
    const { text, count } = buildICS(chosen, { alarmMinutes: +el.querySelector('[name="alarm"]').value, startKey: todayKey(), settings: S.settings });
    el.querySelector('#count').textContent = `Archivo generado con ${count} eventos recurrentes.`;
    return text;
  };
  el.querySelector('[data-all]').onclick = () => el.querySelectorAll('[data-i]').forEach(c => c.checked = true);
  el.querySelector('[data-none]').onclick = () => el.querySelectorAll('[data-i]').forEach(c => c.checked = false);
  el.querySelector('[data-share]').onclick = async () => { const t = build(); if (t) await deliverFile(t, 'romipool-recordatorios.ics', 'text/calendar'); };
  el.querySelector('[data-dl]').onclick = () => { const t = build(); if (t) downloadBlob(new Blob([t], { type: 'text/calendar' }), 'romipool-recordatorios.ics'); };
}
