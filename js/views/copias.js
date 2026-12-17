import { S, reload } from '../state.js';
import { buildBackup, validateBackup, importBackup, CSV_EXPORTS } from '../backup.js';
import { getAll, setMeta, replaceAll, BACKUP_STORES } from '../db.js';
import { deliverFile, downloadBlob, toast, confirmDialog, sheet, checkbox } from '../ui.js';
import { icon } from '../icons.js';
import { esc, fmtDateTime, todayKey, diffDays, fmtNum } from '../util.js';
import { refresh } from '../actions.js';

const LABELS = { measurements: 'Mediciones', taskLog: 'Tareas registradas', applications: 'Aplicaciones', products: 'Productos', shopping: 'Lista de compras', expenses: 'Gastos', routines: 'Rutinas', oneoffs: 'Recordatorios puntuales', equipment: 'Equipos', maintenance: 'Mantenimientos', waterEvents: 'Movimientos de agua', incidents: 'Incidentes', photos: 'Fotos', extraTemplates: 'Rutinas extraordinarias' };

export async function render(el) {
  const persisted = navigator.storage?.persisted ? await navigator.storage.persisted().catch(() => null) : null;
  const est = navigator.storage?.estimate ? await navigator.storage.estimate().catch(() => null) : null;
  const snaps = (await getAll('snapshots')).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const days = S.lastBackup ? diffDays(S.lastBackup.slice(0, 10), todayKey()) : null;
  el.innerHTML = `<header class="page-head"><h1>Copias de seguridad</h1></header>
  <section class="card note warn">${icon('alert')}<div><p><strong>Tus datos están solo en este dispositivo.</strong> Se pueden perder si se borran los datos de Safari o del sitio, si eliminás RomiPool de la pantalla de inicio, si cambiás de teléfono o si el sistema libera espacio. Hacé copias periódicas y guardalas en iCloud Drive.</p></div></section>
  <section class="card">
    <h2>Última copia</h2>
    <p class="lead">${S.lastBackup ? `${fmtDateTime(S.lastBackup)} (hace ${days} ${days === 1 ? 'día' : 'días'})` : 'Todavía no hiciste ninguna copia.'}</p>
    ${checkbox({ name: 'photos', label: 'Incluir fotografías (el archivo será más grande)', checked: true })}
    <button type="button" class="btn primary block" data-export>${icon('share')}<span>Exportar copia completa</span></button>
    <p class="small muted">En el iPhone se abre la hoja de compartir: elegí <strong>Guardar en Archivos</strong> > <strong>iCloud Drive</strong>. Si no aparece, el archivo se descarga y queda en la carpeta Descargas.</p>
  </section>
  <section class="card">
    <h2>Recuperar una copia</h2>
    <p class="small">Elegí un archivo <em>.json</em> de RomiPool. Antes de reemplazar algo, se verifica el archivo y se te pide confirmación. Además se guarda automáticamente una copia interna de tus datos actuales.</p>
    <label class="btn ghost block">${icon('upload')}<span>Elegir archivo de copia</span><input type="file" accept=".json,application/json" hidden data-import></label>
  </section>
  ${snaps.length ? `<section class="card"><h2>Copias automáticas internas</h2><p class="small muted">Se crean antes de importar o borrar datos. Se guardan las 3 más recientes (sin fotos).</p>
    <ul class="simple">${snaps.map(s => `<li data-id="${s.id}"><span>${fmtDateTime(s.createdAt)} · ${esc(s.reason)}</span><button type="button" class="btn ghost small-btn" data-restore>Restaurar</button></li>`).join('')}</ul></section>` : ''}
  <section class="card">
    <h2>Exportar registros en CSV</h2>
    <p class="small muted">Para abrir en Excel o Numbers. Usan punto y coma como separador y coma decimal.</p>
    <div class="btn-col">${Object.entries(CSV_EXPORTS).map(([k, v]) => `<button type="button" class="btn ghost block" data-csv="${k}">${icon('download')}<span>${esc(v.label)}</span></button>`).join('')}</div>
  </section>
  <section class="card">
    <h2>Almacenamiento</h2>
    <p>${persisted === true ? `${icon('check', 'inline')} El navegador concedió almacenamiento persistente.` : persisted === false ? `${icon('question', 'inline')} El almacenamiento no está marcado como persistente.` : `${icon('info', 'inline')} Este navegador no informa si el almacenamiento es persistente.`}</p>
    ${est ? `<p class="small muted">Espacio usado: ${fmtNum((est.usage || 0) / 1048576, 1)} MB.</p>` : ''}
    ${navigator.storage?.persist ? `<button type="button" class="btn ghost block" data-persist>${icon('shield')}<span>Solicitar almacenamiento persistente</span></button>` : ''}
    <p class="small muted">iOS puede rechazar el pedido o no informarlo. Aunque se conceda, igual conviene hacer copias.</p>
  </section>
  <section class="card"><h2>Empezar de cero los registros</h2><p class="small">Borra mediciones, tareas marcadas, productos aplicados, fotos e historial. <strong>Conserva</strong> la configuración de la pileta, Mis productos, el stock, la lista de compras, los equipos y las rutinas. Antes se guarda una copia automática interna.</p>
    <button type="button" class="btn ghost block" data-reset>${icon('history')}<span>Empezar de cero los registros</span></button></section>
  <section class="card"><h2>Borrar todos los datos</h2><p class="small muted">Elimina todos los registros de este dispositivo. Antes se guarda una copia automática interna.</p>
    <button type="button" class="btn danger ghost block" data-wipe>${icon('trash')}<span>Borrar todos los datos</span></button></section>`;

  el.querySelector('[data-export]').onclick = async () => {
    try {
      const inc = el.querySelector('[name="photos"]').checked;
      const b = await buildBackup({ includePhotos: inc });
      const stamp = new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-');
      const res = await deliverFile(JSON.stringify(b), `romipool-copia-${stamp}.json`, 'application/json');
      if (res !== 'cancelled') {
        const nowISO = new Date().toISOString();
        await setMeta('lastBackup', nowISO); S.lastBackup = nowISO;
        toast('Copia exportada. Verificá que quedó guardada en iCloud Drive.');
        render(el);
      }
    } catch (err) { toast('No se pudo exportar la copia: ' + err.message, { kind: 'error' }); }
  };
  el.querySelector('[data-import]').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    let obj;
    try { obj = JSON.parse(await f.text()); } catch { toast('El archivo no es un JSON válido.', { kind: 'error' }); return; }
    const v = validateBackup(obj);
    if (!v.ok) { await sheet({ title: 'No se puede importar', body: `<ul class="alert-list">${v.errors.map(x => `<li>${icon('alert')}<span>${esc(x)}</span></li>`).join('')}</ul><p class="small">Tus datos actuales no se modificaron.</p>` }); return; }
    const ok = await sheet({
      title: 'Confirmar importación',
      body: `<p>Copia del <strong>${fmtDateTime(v.exportedAt)}</strong>. Contiene:</p><ul class="simple">${Object.entries(v.summary).filter(([k]) => LABELS[k]).map(([k, n]) => `<li><span>${LABELS[k]}</span><strong>${n}</strong></li>`).join('')}</ul>
        <p class="note warn">${icon('alert')}<span>Los datos actuales de este dispositivo se reemplazarán por los de la copia. Antes se guardará una copia automática interna.</span></p>`,
      actions: `<button type="button" class="btn ghost" data-close>Cancelar</button><button type="button" class="btn danger" data-ok>Reemplazar datos</button>`,
      onMount: (d) => d.querySelector('[data-ok]').onclick = () => d.finish(true)
    });
    if (!ok) return;
    try { await importBackup(obj); await reload(); window.dispatchEvent(new Event('romipool:theme')); toast('Copia importada correctamente.'); refresh(); }
    catch (err) { toast('No se pudo importar: ' + err.message, { kind: 'error' }); }
  };
  el.querySelectorAll('[data-restore]').forEach(b => b.onclick = async () => {
    const s = snaps.find(x => x.id === b.closest('li').dataset.id);
    if (!await confirmDialog('¿Restaurar esta copia automática?', { ok: 'Restaurar', danger: true, detail: 'Los datos actuales se reemplazarán. Esta copia no incluye fotos.' })) return;
    try { await importBackup(s.backup); await reload(); toast('Datos restaurados.'); refresh(); }
    catch (err) { toast(err.message, { kind: 'error' }); }
  });
  el.querySelectorAll('[data-csv]').forEach(b => b.onclick = async () => {
    const def = CSV_EXPORTS[b.dataset.csv];
    const text = await def.build();
    await deliverFile(text, `romipool-${b.dataset.csv}-${todayKey()}.csv`, 'text/csv');
  });
  el.querySelector('[data-persist]')?.addEventListener('click', async () => {
    const r = await navigator.storage.persist().catch(() => false);
    toast(r ? 'El navegador concedió almacenamiento persistente.' : 'El navegador no concedió el almacenamiento persistente. Seguí haciendo copias.', { kind: r ? 'ok' : 'error' });
    render(el);
  });
  el.querySelector('[data-reset]').onclick = async () => {
    if (!await confirmDialog('¿Empezar de cero los registros?', { ok: 'Sí, empezar de cero', danger: true, detail: 'Se borran mediciones, tareas marcadas, aplicaciones, fotos e historial. Se conservan la configuración, Mis productos, el stock y las rutinas.' })) return;
    const { saveSnapshot } = await import('../backup.js');
    await saveSnapshot('Antes de empezar de cero los registros');
    const { resetRecords } = await import('../state.js');
    await resetRecords();
    toast('Listo: registros en cero. Ahora podés cargar la medición inicial.');
    location.hash = '#/mas/inicial';
  };
  el.querySelector('[data-wipe]').onclick = async () => {
    if (!await confirmDialog('¿Borrar todos los datos de RomiPool en este dispositivo?', { ok: 'Sí, borrar', danger: true, detail: 'Se guardará una copia automática interna antes de borrar.' })) return;
    if (!await confirmDialog('Última confirmación: esta acción elimina mediciones, tareas, productos y configuración.', { ok: 'Borrar definitivamente', danger: true })) return;
    const { saveSnapshot } = await import('../backup.js');
    await saveSnapshot('Antes de borrar todos los datos');
    const empty = Object.fromEntries(BACKUP_STORES.map(s => [s, []]));
    await replaceAll(empty);
    location.hash = '#/hoy';
    location.reload();
  };
}
