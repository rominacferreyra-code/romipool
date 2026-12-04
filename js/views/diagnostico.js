import { S, save } from '../state.js';
import { PROBLEMS, runDiagnosis, SAFETY_RULES } from '../diagnose.js';
import { latestValues, PARAM } from '../water.js';
import { icon } from '../icons.js';
import { esc, fmtDateTime, fmtNum, uid, todayKey, now } from '../util.js';
import { field, readForm, toast, checkbox } from '../ui.js';
import { createOneoffs, refresh } from '../actions.js';

let state = { step: 1, problem: null, values: {}, answers: {}, result: null };

export async function render(el) {
  if (state.step === 1) return step1(el);
  if (state.step === 2) return step2(el);
  return step3(el);
}

function head(n) {
  return `<header class="page-head"><h1>Asistente de diagnóstico</h1><p class="sub">Paso ${n} de 3 · Funciona con reglas locales, sin conexión.</p></header>`;
}

function step1(el) {
  el.innerHTML = `${head(1)}<section class="card"><h2>¿Qué problema observás?</h2>
    <div class="choice-list">${PROBLEMS.map(p => `<button type="button" class="choice" data-p="${p.id}">${icon('steth')}<span>${esc(p.label)}</span>${icon('chev')}</button>`).join('')}</div></section>
    <p class="small muted center">Las causas que se muestran son posibles, no diagnósticos confirmados.</p>`;
  el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { state = { step: 2, problem: b.dataset.p, values: {}, answers: {}, result: null }; render(el); });
}

function step2(el) {
  const p = PROBLEMS.find(x => x.id === state.problem);
  const latest = latestValues(S.measurements);
  const limit = 48 * 3600 * 1000;
  const pu = S.settings.pool.pressureUnit || 'kg/cm²';
  el.innerHTML = `${head(2)}<section class="card"><h2>${esc(p.label)}</h2>
    <form id="df" novalidate>
      ${p.asks.length ? `<p class="small">Mediciones necesarias. Se completan con tus mediciones de las últimas 48 horas; podés corregirlas.</p>` : ''}
      ${p.asks.map(k => {
        const l = latest[k];
        const recent = l && (now() - new Date(l.ts)) < limit;
        return field({ name: k, label: PARAM[k].label, decimal: true, unit: k === 'pressure' ? pu : PARAM[k].unit, value: recent ? l.value : '', hint: recent ? `De la medición del ${fmtDateTime(l.ts)}.` : l ? `Última medición: ${fmtNum(l.value)} el ${fmtDateTime(l.ts)} (no es reciente).` : 'Sin mediciones registradas.' });
      }).join('')}
      ${p.extra.map(q => field({ name: 'q_' + q.id, label: q.q, options: [['', 'Elegir…'], ...q.options] })).join('')}
      ${p.asks.length ? checkbox({ name: 'saveM', label: 'Guardar estos valores como una medición nueva', checked: false }) : ''}
    </form>
    <div class="btn-row"><button type="button" class="btn ghost" data-back>${icon('back')}<span>Volver</span></button><button type="button" class="btn primary" data-next>Ver resultado ${icon('chev')}</button></div></section>`;
  el.querySelector('[data-back]').onclick = () => { state.step = 1; render(el); };
  el.querySelector('[data-next]').onclick = async () => {
    const { values, ok } = readForm(el.querySelector('#df'), { ranges: { ph: { min: 0, max: 14 }, cl: { min: 0, max: 50 } } });
    if (!ok) return;
    const vals = {}, ans = {};
    for (const k of p.asks) if (typeof values[k] === 'number') vals[k] = values[k];
    for (const q of p.extra) if (values['q_' + q.id]) ans[q.id] = values['q_' + q.id];
    if (values.saveM && Object.keys(vals).length) { await save('measurements', { id: uid('me'), ts: new Date().toISOString(), ...vals, notes: `Registrada desde el diagnóstico: ${p.label}` }); toast('Medición guardada.'); }
    state.values = vals; state.answers = ans; state.result = runDiagnosis(p.id, vals, ans, S.settings); state.step = 3;
    render(el);
  };
}

function step3(el) {
  const r = state.result;
  const risk = r.risk;
  el.innerHTML = `${head(3)}
  ${risk.includes('electrico') ? `<section class="card status st-noapto"><div class="status-head">${icon('stop')}<div><h2>Riesgo eléctrico</h2><p>No uses la pileta ni toques los equipos hasta que un profesional matriculado revise la instalación.</p></div></div></section>` : ''}
  ${risk.includes('sanitario') ? `<section class="card status st-noapto"><div class="status-head">${icon('stop')}<div><h2>No usar la pileta hasta resolverlo</h2><p>Según los datos ingresados existe un posible riesgo sanitario.</p></div></div></section>` : ''}
  <section class="card"><h2>${esc(r.problem.label)}</h2>
    ${r.missing.length ? `<p class="note warn">${icon('alert')}<span>Faltan mediciones: ${r.missing.map(k => PARAM[k].label).join(', ')}. El análisis es incompleto; medí antes de aplicar productos.</span></p>` : ''}
    <h3>Causas posibles (no confirmadas)</h3><ul>${r.causes.map(c => `<li>${esc(c)}</li>`).join('')}</ul>
    <h3>Pasos sugeridos, en orden</h3><ol class="steps">${r.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>
    ${r.remeasure.length ? `<h3>Qué volver a medir</h3><ul>${r.remeasure.map(s => `<li>${esc(s)}</li>`).join('')}</ul>` : ''}
    <p class="note info">${icon('leaf')}<span>${esc(r.avoid.join(' '))}</span></p>
  </section>
  <section class="card"><h2>Registrar lo que hiciste</h2>
    <form id="tf" novalidate>${field({ name: 'treatment', label: 'Tratamiento realizado', type: 'textarea', placeholder: 'Ej.: cepillé, ajusté el pH y apliqué cloro según la calculadora' })}</form>
    ${r.followups.length ? checkbox({ name: 'follow', label: `Agregar ${r.followups.length} tareas de seguimiento a Hoy y a los próximos días`, checked: true }) : ''}
    <div class="btn-col"><button type="button" class="btn primary block" data-save>${icon('check')}<span>Guardar en el historial</span></button>
    <a class="btn ghost block" href="#/productos/calculadora">${icon('calc')}<span>Abrir la calculadora</span></a>
    <button type="button" class="btn ghost block" data-restart>${icon('back')}<span>Diagnosticar otro problema</span></button></div>
  </section>
  <section class="card"><h2 class="h-ic">${icon('alert')}Seguridad química</h2><ul>${SAFETY_RULES.map(s => `<li>${esc(s)}</li>`).join('')}</ul></section>`;
  el.querySelector('[data-restart]').onclick = () => { state = { step: 1 }; render(el); };
  el.querySelector('[data-save]').onclick = async () => {
    const tr = el.querySelector('[name="treatment"]').value.trim();
    const follow = el.querySelector('[name="follow"]')?.checked;
    await save('incidents', { id: uid('in'), date: todayKey(), type: 'Diagnóstico', title: r.problem.label, treatment: tr, notes: `Causas posibles: ${r.causes.join(' ')}`, values: state.values, answers: state.answers });
    let n = 0;
    if (follow) n = await createOneoffs(r.followups, 'diagnostico');
    toast(n ? `Guardado. Se agregaron ${n} tareas de seguimiento.` : 'Guardado en el historial.');
    state = { step: 1 };
    refresh();
  };
}
