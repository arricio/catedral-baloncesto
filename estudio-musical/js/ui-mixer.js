// Vista «Mezclador»
import { h } from './util.js';
import { knob } from './ui-common.js';

let app, root, meters = [];
export function initMixer(a) { app = a; root = document.getElementById('view-mixer'); }

export function renderMixer() {
  const s = app.store, p = s.p; root.innerHTML = ''; meters = [];
  const wrap = h('div', { class: 'mixer' });
  const live = fn => v => { s.change(() => fn(v), 'mix', false); app.engine.sync(); };
  const commit = () => s.commit();
  for (const t of p.tracks) {
    const meter = h('i'), db = h('span', { class: 'db' }, Math.round(t.vol * 100) + '%');
    const fader = h('input', { class: 'fader', type: 'range', min: 0, max: 1, step: 0.005, value: t.vol, style: { '--c': t.color }, 'aria-label': 'Volumen ' + t.name });
    fader.addEventListener('input', () => { live(v => (t.vol = v))(+fader.value); db.textContent = Math.round(t.vol * 100) + '%'; });
    fader.addEventListener('change', commit);
    const strip = h('div', { class: 'strip' + (p.selTrack === t.id ? ' sel' : ''), style: { '--c': t.color }, onclick: e => { if (e.target === strip) app.selectTrack(t.id); } },
      h('div', { class: 'sname', title: t.name, onclick: () => app.selectTrack(t.id) }, t.name),
      h('div', { class: 'knobs' },
        knob({ label: 'Pan', value: t.pan, min: -1, max: 1, def: 0, fmt: v => (Math.abs(v) < 0.02 ? 'C' : (v < 0 ? 'I' : 'D') + Math.round(Math.abs(v) * 100)), onInput: live(v => (t.pan = v)), onChange: commit }),
        knob({ label: 'Filtro', value: t.cutoff, def: 1, fmt: v => (v > 0.99 ? 'off' : Math.round(v * 100)), onInput: live(v => (t.cutoff = v)), onChange: commit }),
        knob({ label: 'Reverb', value: t.rev, def: 0.12, onInput: live(v => (t.rev = v)), onChange: commit }),
        knob({ label: 'Eco', value: t.dly, def: 0, onInput: live(v => (t.dly = v)), onChange: commit })),
      h('div', { class: 'faderbox' }, fader, h('div', { class: 'meter' }, meter)), db,
      h('div', { class: 'ms' },
        h('button', { class: 'm' + (t.mute ? ' on' : ''), title: 'Silenciar', onclick: () => s.change(() => (t.mute = !t.mute), 'mixall') }, 'M'),
        h('button', { class: 's' + (t.solo ? ' on' : ''), title: 'Solo', onclick: () => s.change(() => (t.solo = !t.solo), 'mixall') }, 'S')));
    wrap.append(strip); meters.push([t.id, meter]);
  }
  // master
  const m = p.master, mm = h('i'), mdb = h('span', { class: 'db' }, Math.round(m.vol * 100) + '%');
  const mf = h('input', { class: 'fader', type: 'range', min: 0, max: 1, step: 0.005, value: m.vol, style: { '--c': '#ff7a59' }, 'aria-label': 'Volumen general' });
  mf.addEventListener('input', () => { live(v => (m.vol = v))(+mf.value); mdb.textContent = Math.round(m.vol * 100) + '%'; }); mf.addEventListener('change', commit);
  const delaySel = h('select', { title: 'Tiempo del eco', onchange: e => { s.change(pp => (pp.fx.delay = e.target.value), 'mix'); app.engine.sync(); } },
    ...[['1/8', '1/8'], ['3/16', '1/8 con puntillo'], ['1/4', '1/4'], ['3/8', '1/4 con puntillo'], ['1/16', '1/16']].map(([v, l]) => h('option', { value: v, selected: p.fx.delay === v }, 'Eco ' + l)));
  wrap.append(h('div', { class: 'strip master' },
    h('div', { class: 'sname', style: { '--c': '#ff7a59' } }, 'General'),
    h('div', { class: 'knobs' },
      knob({ label: 'Graves', value: m.low, min: -12, max: 12, def: 0, fmt: v => (v > 0 ? '+' : '') + v.toFixed(1) + 'dB', onInput: live(v => (m.low = v)), onChange: commit }),
      knob({ label: 'Agudos', value: m.high, min: -12, max: 12, def: 0, fmt: v => (v > 0 ? '+' : '') + v.toFixed(1) + 'dB', onInput: live(v => (m.high = v)), onChange: commit }),
      knob({ label: 'Repet. eco', value: p.fx.fb, min: 0, max: 0.85, def: 0.35, onInput: live(v => (p.fx.fb = v)), onChange: commit }),
      knob({ label: 'Sala', value: p.fx.room, min: 0.6, max: 5, def: 2.6, fmt: v => v.toFixed(1) + 's', onInput: v => s.change(() => (p.fx.room = Math.round(v * 5) / 5), 'mix', false), onChange: () => { commit(); app.engine.sync(); } })),
    delaySel,
    h('button', { class: 'btn small' + (m.comp ? ' on' : ''), title: 'Compresor y limitador: sonido más compacto y sin saturar', onclick: () => { s.change(() => (m.comp = !m.comp), 'mixall'); } }, m.comp ? 'Masterizado ✓' : 'Masterizado'),
    h('div', { class: 'faderbox' }, mf, h('div', { class: 'meter' }, mm)), mdb));
  meters.push(['__master', mm]);
  root.append(wrap);
}

const buf = new Float32Array(512);
export function tickMixer() {
  const G = app.engine.G; if (!G) return;
  for (const [id, el] of meters) {
    const an = id === '__master' ? G.analyser : G.strips.get(id)?.an; if (!an) continue;
    const d = id === '__master' ? new Float32Array(an.fftSize) : buf; an.getFloatTimeDomainData(d);
    let pk = 0; for (let i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i]));
    const db = 20 * Math.log10(pk + 1e-6), v = Math.max(0, Math.min(1, (db + 48) / 50));
    el._v = Math.max(v, (el._v || 0) - 0.03); el.style.transform = `scaleY(${el._v})`; el.style.height = '100%';
  }
}
