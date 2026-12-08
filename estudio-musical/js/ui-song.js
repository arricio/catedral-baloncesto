// Vista «Canción»: arreglo de pistas en el tiempo + inspector
import { h, uid, clamp, TRACK_COLORS, deepClone } from './util.js';
import { SYNTHS, KITS } from './instruments.js';
import { knob, menu, instrumentPicker, typeIcon, confirmBox, promptBox } from './ui-common.js';
import { barSec, audioClipLen } from './engine.js';
import { newPattern } from './state.js';

let app, root, scrollEl, gridEl, playheadEl, inspEl;
const HW = () => (innerWidth <= 640 ? 150 : 230);

export function initSong(a) { app = a; root = document.getElementById('view-song'); }

const trackSub = (t, app) => t.type === 'synth' ? SYNTHS[t.preset]?.name : t.type === 'drums' ? 'Batería · ' + (KITS[t.kit]?.name || '') : t.type === 'sampler' ? 'Sampler · ' + (app.store.assetInfo(t.audioId)?.name || 'sin audio') : 'Audio · ' + t.clips.length + ' clip' + (t.clips.length === 1 ? '' : 's');

export function addTrackMenu(anchor) {
  menu(anchor, [
    { header: 'Añadir pista' },
    { icon: '🎹', label: 'Instrumento (piano, bajo, sintes…)', run: () => app.addTrack('synth') },
    { icon: '🥁', label: 'Batería', run: () => app.addTrack('drums') },
    { icon: '✂️', label: 'Sampler (trocear un audio)', run: () => app.addTrack('sampler') },
    '-',
    { icon: '📂', label: 'Importar audio o vídeo…', run: () => app.pickAudioFile(id => app.placeAudio(id)) },
    { icon: '🎙️', label: 'Grabar voz o instrumento', run: () => app.recordToggle() },
  ]);
}

export function renderSong() {
  const s = app.store, p = s.p, bw = s.ui.bw || 56, th = 64;
  const prevScroll = scrollEl ? [scrollEl.scrollLeft, scrollEl.scrollTop] : [0, 0];
  root.innerHTML = '';
  const addBtn = h('button', { class: 'btn primary small', onclick: e => addTrackMenu(e.currentTarget) }, '+ Añadir pista');
  const barsIn = h('input', { type: 'number', min: 1, max: 400, value: p.bars, style: { width: '64px' }, onchange: e => s.change(pp => (pp.bars = clamp(+e.target.value || 16, 1, 400))) });
  const toolbar = h('div', { class: 'bar' }, addBtn, h('span', { class: 'sep' }),
    h('span', { class: 'lbl' }, 'Duración'), barsIn, h('span', { class: 'lbl' }, 'compases'),
    h('span', { class: 'sep' }),
    h('span', { class: 'lbl' }, 'Zoom'),
    h('button', { class: 'ibtn', title: 'Alejar', onclick: () => { s.ui.bw = Math.max(16, bw / 1.3); renderSong(); } }, '−'),
    h('button', { class: 'ibtn', title: 'Acercar', onclick: () => { s.ui.bw = Math.min(200, bw * 1.3); renderSong(); } }, '+'),
    h('span', { class: 'grow' }),
    h('span', { class: 'muted small hide-sm' }, 'Pulsa en una pista vacía para colocar el patrón · arrastra para mover · doble clic para editar'));
  scrollEl = h('div', { class: 'arr-scroll' });
  const W = Math.max(p.bars + 8, 32) * bw;
  gridEl = h('div', { class: 'arr-grid', style: { '--bw': bw + 'px', '--th': th + 'px', '--hw': HW() + 'px' } });
  gridEl.append(h('div', { class: 'corner' }, p.tracks.length + ' pistas'), ruler(p, bw, W));
  for (const t of p.tracks) gridEl.append(trackHead(t), lane(t, bw, W));
  gridEl.append(h('div', { class: 'addrow' }, h('button', { class: 'btn small', onclick: e => addTrackMenu(e.currentTarget) }, '+ Pista')), h('div', { style: { width: W + 'px' } }));
  playheadEl = h('div', { class: 'playhead' }); gridEl.append(playheadEl);
  scrollEl.append(gridEl);
  if (!p.tracks.length) scrollEl.append(h('div', { class: 'empty-hint' }, 'Tu canción está vacía. Añade una pista o ve a «Componer con estilo» para crear una canción completa en un clic.'));
  inspEl = h('aside', { class: 'inspector' });
  root.append(h('div', { class: 'song' }, h('div', { class: 'arr' }, toolbar, scrollEl), inspEl));
  scrollEl.scrollLeft = prevScroll[0]; scrollEl.scrollTop = prevScroll[1];
  renderInspector(); tickSong(app.engine.currentStep());
}

function ruler(p, bw, W) {
  const r = h('div', { class: 'ruler', style: { width: W + 'px' }, title: 'Clic: ir a ese compás · arrastrar: marcar zona de bucle' });
  for (const sec of p.sections || []) r.append(h('div', { class: 'sec', style: { left: sec.start * bw + 'px', width: sec.bars * bw + 'px' } }, sec.name));
  const every = bw < 28 ? 4 : bw < 44 ? 2 : 1;
  for (let b = 0; b < W / bw; b += every) r.append(h('div', { class: 'num', style: { left: b * bw + 'px' } }, b + 1));
  const L = p.loop; r.append(h('div', { class: 'loopz' + (L.on ? ' on' : ''), style: { left: L.start * bw + 'px', width: (L.end - L.start) * bw + 'px' } }));
  const end = h('div', { class: 'endm', style: { left: p.bars * bw + 'px' }, title: 'Final de la canción (arrastra)' }); r.append(end);
  end.addEventListener('pointerdown', e => {
    e.stopPropagation(); end.setPointerCapture(e.pointerId);
    const rect = r.getBoundingClientRect();
    const mv = ev => { const b = Math.max(1, Math.round((ev.clientX - rect.left) / bw)); end.style.left = b * bw + 'px'; end.dataset.b = b; };
    end.addEventListener('pointermove', mv);
    end.addEventListener('pointerup', () => { end.removeEventListener('pointermove', mv); if (end.dataset.b) app.store.change(pp => (pp.bars = +end.dataset.b)); }, { once: true });
  });
  r.addEventListener('pointerdown', e => {
    const rect = r.getBoundingClientRect(), b0 = Math.max(0, Math.floor((e.clientX - rect.left) / bw)); let moved = false;
    r.setPointerCapture(e.pointerId);
    const mv = ev => {
      const b1 = Math.max(0, Math.floor((ev.clientX - rect.left) / bw));
      if (b1 !== b0 || moved) { moved = true; const a = Math.min(b0, b1), z = Math.max(b0, b1) + 1; app.store.change(pp => { pp.loop = { on: true, start: a, end: z }; }, 'loop', false); const lz = r.querySelector('.loopz'); lz.className = 'loopz on'; lz.style.left = a * bw + 'px'; lz.style.width = (z - a) * bw + 'px'; }
    };
    r.addEventListener('pointermove', mv);
    r.addEventListener('pointerup', () => { r.removeEventListener('pointermove', mv); if (moved) { app.store.commit(); app.refreshTransport(); } else app.engine.seek(b0 * 16); }, { once: true });
  });
  return r;
}

function trackHead(t) {
  const s = app.store, sel = s.p.selTrack === t.id;
  const el = h('div', { class: 'thead' + (sel ? ' sel' : ''), 'data-id': t.id, onclick: () => app.selectTrack(t.id), ondblclick: () => app.openEditor(t.id) },
    h('div', { class: 'cbar', style: { background: t.color } }), typeIcon(t.type),
    h('div', { class: 'tinfo' }, h('span', { class: 'tname' }, t.name), h('span', { class: 'tsub' }, trackSub(t, app))),
    h('div', { class: 'ms' },
      h('button', { class: 'm' + (t.mute ? ' on' : ''), title: 'Silenciar', onclick: e => { e.stopPropagation(); s.change(() => (t.mute = !t.mute), 'mixall'); } }, 'M'),
      h('button', { class: 's' + (t.solo ? ' on' : ''), title: 'Solo', onclick: e => { e.stopPropagation(); s.change(() => (t.solo = !t.solo), 'mixall'); } }, 'S'),
      h('button', { title: 'Más opciones', onclick: e => { e.stopPropagation(); trackMenu(e.currentTarget, t); } }, '⋯')));
  return el;
}

export function trackMenu(anchor, t) {
  const s = app.store;
  menu(anchor, [
    { icon: '✏️', label: 'Renombrar', run: async () => { const n = await promptBox('Nombre de la pista', t.name); if (n) s.change(() => (t.name = n)); } },
    { icon: '🎨', label: 'Cambiar color', run: () => s.change(() => (t.color = TRACK_COLORS[(TRACK_COLORS.indexOf(t.color) + 1) % TRACK_COLORS.length])) },
    { icon: '📄', label: 'Duplicar pista', run: () => s.change(p => { const c = deepClone(t); c.id = uid(); c.name = t.name + ' (copia)'; c.clips.forEach(x => (x.id = uid())); p.tracks.splice(p.tracks.indexOf(t) + 1, 0, c); p.selTrack = c.id; }) },
    { icon: '⬆️', label: 'Subir', run: () => s.change(p => { const i = p.tracks.indexOf(t); if (i > 0) p.tracks.splice(i - 1, 0, p.tracks.splice(i, 1)[0]); }) },
    { icon: '⬇️', label: 'Bajar', run: () => s.change(p => { const i = p.tracks.indexOf(t); if (i < p.tracks.length - 1) p.tracks.splice(i + 1, 0, p.tracks.splice(i, 1)[0]); }) },
    '-',
    { icon: '🗑️', label: 'Borrar pista', run: async () => { if (await confirmBox('¿Borrar la pista «' + t.name + '»?', 'Puedes recuperarla con Deshacer (Ctrl+Z).', 'Borrar', true)) s.change(p => { p.tracks = p.tracks.filter(x => x !== t); if (p.selTrack === t.id) p.selTrack = p.tracks[0]?.id || null; }); } },
  ]);
}

function clipBars(t, c) {
  if (t.type === 'audio') { const buf = app.store.assets.get(c.audioId); return buf ? audioClipLen(c, buf) / barSec(app.store.p) : 1; }
  return t.patterns[c.pat]?.bars || 1;
}

function lane(t, bw, W) {
  const s = app.store, el = h('div', { class: 'lane' + (s.p.selTrack === t.id ? ' sel' : ''), 'data-id': t.id, style: { width: W + 'px' } });
  for (const c of t.clips) el.append(clipEl(t, c, bw));
  el.addEventListener('pointerdown', e => {
    if (e.target !== el) return;
    app.selectTrack(t.id, true);
    if (t.type === 'audio') { s.ui.clip = null; document.querySelectorAll('.clip.sel').forEach(k => k.classList.remove('sel')); renderInspector(); return; }
    const rect = el.getBoundingClientRect(), pat = t.patterns[t.curPat] || t.patterns[0]; if (!pat) return;
    const put = b => { if (b < 0) return false; const busy = t.clips.some(c => { const cb = t.patterns[c.pat]?.bars || 1; return b < c.start + cb && c.start < b + pat.bars; }); if (busy) return false; t.clips.push({ id: uid(), start: b, pat: t.curPat }); return true; };
    const b0 = Math.floor((e.clientX - rect.left) / bw / pat.bars) * pat.bars;
    s.change(() => put(b0), 'arr', false); redrawLane(el, t, bw);
    el.setPointerCapture(e.pointerId);
    const mv = ev => { const b = Math.floor((ev.clientX - rect.left) / bw / pat.bars) * pat.bars; if (put(b)) redrawLane(el, t, bw); };
    el.addEventListener('pointermove', mv);
    el.addEventListener('pointerup', () => { el.removeEventListener('pointermove', mv); s.commit(); renderSong(); }, { once: true });
  });
  return el;
}
function redrawLane(el, t, bw) { el.querySelectorAll('.clip').forEach(c => c.remove()); for (const c of t.clips) el.append(clipEl(t, c, bw)); }

function clipEl(t, c, bw) {
  const s = app.store, bars = clipBars(t, c), sel = s.ui.clip === c.id;
  const left = (c.start + (t.type === 'audio' ? (c.offset || 0) / barSec(s.p) : 0)) * bw;
  const name = t.type === 'audio' ? (s.assetInfo(c.audioId)?.name || 'Audio') : 'Patrón ' + (t.patterns[c.pat]?.name || '?');
  const el = h('div', { class: 'clip' + (sel ? ' sel' : ''), style: { left: left + 'px', width: Math.max(8, bars * bw - 2) + 'px', background: `linear-gradient(180deg, ${t.color}, color-mix(in srgb, ${t.color} 70%, #000))` }, title: name },
    h('span', { class: 'cl-name' }, name));
  const cv = h('canvas'); el.append(cv);
  const x = h('button', { class: 'x', title: 'Quitar', 'aria-label': 'Quitar clip' }, '×'); el.append(x);
  x.addEventListener('pointerdown', e => { e.stopPropagation(); s.change(() => (t.clips = t.clips.filter(k => k !== c))); });
  requestAnimationFrame(() => drawClip(cv, t, c, Math.max(8, bars * bw - 2)));
  el.addEventListener('dblclick', e => { e.stopPropagation(); app.openEditor(t.id, c.id); });
  el.addEventListener('pointerdown', e => {
    if (e.target === x) return; e.stopPropagation();
    app.selectTrack(t.id, true); s.ui.clip = c.id; if (t.type !== 'audio') t.curPat = c.pat;
    document.querySelectorAll('.clip.sel').forEach(k => k.classList.remove('sel')); el.classList.add('sel');
    const x0 = e.clientX, start0 = c.start; let moved = false, dup = e.altKey || e.ctrlKey || e.metaKey;
    el.setPointerCapture(e.pointerId);
    const mv = ev => {
      const d = Math.round((ev.clientX - x0) / bw); if (!d && !moved) return; moved = true;
      c.start = Math.max(0, start0 + d); el.style.left = (c.start + (t.type === 'audio' ? (c.offset || 0) / barSec(s.p) : 0)) * bw + 'px';
    };
    el.addEventListener('pointermove', mv);
    el.addEventListener('pointerup', () => {
      el.removeEventListener('pointermove', mv);
      if (moved) { if (dup) { const copy = { ...c, id: uid(), start: start0 }; t.clips.push(copy); } s.commit(); renderSong(); }
      else renderInspector();
    }, { once: true });
  });
  return el;
}

function drawClip(cv, t, c, w) {
  const dpr = devicePixelRatio || 1, hgt = cv.clientHeight || 56; cv.width = w * dpr; cv.height = hgt * dpr;
  const g = cv.getContext('2d'); g.scale(dpr, dpr); g.fillStyle = 'rgba(0,0,0,.55)';
  if (t.type === 'audio') {
    const buf = app.store.assets.get(c.audioId); if (!buf) return;
    const pk = app.peaks(c.audioId, 2000), ts = (c.trimStart || 0) / buf.duration, te = (c.trimEnd > 0 ? c.trimEnd : buf.duration) / buf.duration;
    const mid = hgt / 2 + 6, amp = (hgt - 18) / 2;
    for (let x = 0; x < w; x++) { const i = Math.floor((ts + (te - ts) * x / w) * pk.length); const v = Math.min(1, pk[i] * (c.gain ?? 1) * 1.4) * amp; g.fillRect(x, mid - v, 1, v * 2 || 1); }
    return;
  }
  const pat = t.patterns[c.pat]; if (!pat || !pat.notes.length) return;
  const steps = pat.bars * 16, top = 16, H = hgt - top - 4;
  if (t.type === 'drums' || t.type === 'sampler') {
    const rows = t.type === 'drums' ? 8 : t.slices, rh = H / rows;
    for (const n of pat.notes) g.fillRect(n.s / steps * w, top + n.p * rh, Math.max(2, w / steps - 1), Math.max(1.5, rh - 1));
  } else {
    let lo = 127, hi = 0; for (const n of pat.notes) { lo = Math.min(lo, n.p); hi = Math.max(hi, n.p); }
    const span = Math.max(12, hi - lo + 1), rh = H / span;
    for (const n of pat.notes) g.fillRect(n.s / steps * w, top + (hi - n.p) * rh, Math.max(2, n.l / steps * w - 1), Math.max(2, rh));
  }
}

export function tickSong(step) {
  if (!playheadEl || !gridEl.isConnected) return;
  const bw = app.store.ui.bw || 56, x = HW() + step / 16 * bw;
  playheadEl.style.left = x + 'px';
  if (app.engine.playing && scrollEl) {
    const vis = scrollEl.scrollLeft + scrollEl.clientWidth;
    if (x > vis - 40 || x < scrollEl.scrollLeft + HW()) scrollEl.scrollLeft = x - HW() - 40;
  }
}

// ---------------- inspector ----------------
export function renderInspector() {
  if (!inspEl) return;
  const s = app.store, t = s.track; inspEl.innerHTML = '';
  if (!t) { inspEl.append(h('p', { class: 'muted' }, 'Selecciona una pista para ver sus ajustes.')); return; }
  const nameIn = h('input', { type: 'text', value: t.name, style: { flex: 1, minWidth: 0, fontWeight: 700 }, onchange: e => s.change(() => (t.name = e.target.value || t.name)) });
  inspEl.append(h('h3', {}, h('span', { style: { width: '12px', height: '12px', borderRadius: '4px', background: t.color, flex: 'none' } }), nameIn,
    h('button', { class: 'ibtn', title: 'Opciones de pista', onclick: e => trackMenu(e.currentTarget, t) }, '⋯')));

  if (t.type === 'synth') {
    inspEl.append(h('div', { class: 'card' }, h('h4', {}, 'Instrumento'), instrumentPicker(t.preset, id => { s.change(() => { t.preset = id; if (/^(Instrumento|Piano|Bajo|.*\(.*)$/.test(t.name) || Object.values(SYNTHS).some(x => x.name === t.name)) t.name = SYNTHS[id].name; }); app.engine.preview(t, id.match(/bass|808|acid|reese/) ? 40 : 60, 0.5); })));
  } else if (t.type === 'drums') {
    const box = h('div', { class: 'instr-list' });
    for (const [id, k] of Object.entries(KITS)) box.append(h('button', { class: id === t.kit ? 'on' : '', onclick: () => { s.change(() => (t.kit = id)); app.engine.preview(t, 0); setTimeout(() => app.engine.preview(t, 1), 250); } }, k.name));
    inspEl.append(h('div', { class: 'card' }, h('h4', {}, 'Kit de batería'), box));
  } else if (t.type === 'sampler') {
    const sel = h('select', { style: { width: '100%' }, onchange: e => s.change(() => (t.audioId = e.target.value || null)) }, h('option', { value: '' }, '— Elige un audio —'),
      ...s.p.assets.map(a => h('option', { value: a.id, selected: a.id === t.audioId }, a.name)));
    const sl = h('select', { onchange: e => s.change(() => (t.slices = +e.target.value)) }, ...[4, 8, 16, 32].map(n => h('option', { value: n, selected: n === t.slices }, n + ' trozos')));
    inspEl.append(h('div', { class: 'card' }, h('h4', {}, 'Sampler'), h('div', { class: 'field' }, h('span', {}, 'Audio de origen'), sel),
      h('div', { class: 'row', style: { marginTop: '8px' } }, h('span', { class: 'muted small' }, 'Dividir en'), sl,
        h('button', { class: 'btn small', onclick: () => app.pickAudioFile(id => s.change(() => (t.audioId = id))) }, 'Importar…'))));
  } else if (t.type === 'audio') {
    const c = t.clips.find(x => x.id === s.ui.clip) || t.clips[0];
    const card = h('div', { class: 'card' }, h('h4', {}, 'Clip de audio'));
    if (c) {
      const buf = s.assets.get(c.audioId);
      const num = (label, key, step, unit, scale = 1) => h('label', { class: 'field' }, h('span', {}, label), h('input', { type: 'number', step, value: +((c[key] || 0) * scale).toFixed(3), onchange: e => s.change(() => (c[key] = (+e.target.value || 0) / scale)) }), unit ? h('small', {}, unit) : null);
      card.append(h('div', { class: 'muted small', style: { marginBottom: '8px' } }, (s.assetInfo(c.audioId)?.name || '') + (buf ? ' · ' + buf.duration.toFixed(1) + ' s' : ' · (audio no disponible)')),
        h('div', { class: 'knobs', style: { gridTemplateColumns: '1fr 1fr' } },
          num('Empieza en compás', 'start', 1, '', 1), num('Ajuste fino (ms)', 'offset', 5, '', 1000),
          num('Recortar inicio (s)', 'trimStart', 0.1), num('Recortar final (s)', 'trimEnd', 0.1, '0 = hasta el final'),
          num('Fundido entrada (s)', 'fadeIn', 0.1), num('Fundido salida (s)', 'fadeOut', 0.1)),
        h('div', { style: { marginTop: '8px' } }, knob({ label: 'Ganancia', value: c.gain ?? 1, min: 0, max: 2, def: 1, fmt: v => Math.round(v * 100) + '%', onInput: v => s.change(() => (c.gain = v), 'mix', false), onChange: () => { s.commit(); renderSong(); } })),
        h('div', { class: 'row', style: { marginTop: '8px' } },
          h('button', { class: 'btn small', onclick: () => app.setView('audio', c.audioId) }, '🎛️ Tempo, tono, separar voz…'),
          h('button', { class: 'btn small', onclick: () => app.openEditor(t.id, c.id) }, 'Ver onda')));
    } else card.append(h('p', { class: 'muted small' }, 'Esta pista no tiene audio todavía.'));
    card.append(h('div', { class: 'row', style: { marginTop: '8px' } }, h('button', { class: 'btn small', onclick: () => app.pickAudioFile(id => app.placeAudio(id, t.id)) }, '📂 Importar aquí'), h('button', { class: 'btn small', onclick: () => { app.selectTrack(t.id); app.recordToggle(); } }, '🎙️ Grabar aquí')));
    inspEl.append(card);
  }

  // patrones
  if (t.patterns) {
    const pats = h('div', { class: 'pats' }, ...t.patterns.map((pt, i) => h('button', { class: i === t.curPat ? 'on' : '', title: 'Patrón ' + pt.name + ' (' + pt.bars + ' comp.)', onclick: () => s.change(() => (t.curPat = i)) }, pt.name)),
      h('button', { title: 'Nuevo patrón vacío', onclick: () => s.change(() => { t.patterns.push(newPattern(t.patterns.length, t.patterns[t.curPat]?.bars || 1)); t.curPat = t.patterns.length - 1; }) }, '+'));
    inspEl.append(h('div', { class: 'card' }, h('h4', {}, 'Patrones'), pats,
      h('p', { class: 'muted small', style: { margin: '8px 0' } }, 'El patrón seleccionado es el que se coloca al pulsar en la pista.'),
      h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => app.openEditor(t.id) }, '✏️ Editar patrón'),
        h('button', { class: 'btn small', title: 'Coloca el patrón seleccionado desde el compás 1 hasta el final', onclick: () => fillTrack(t) }, '↔ Rellenar canción'))));
  }

  // mezcla
  const live = (fn) => v => { s.change(() => fn(v), 'mix', false); app.engine.sync(); };
  const commit = () => s.commit();
  inspEl.append(h('div', { class: 'card' }, h('h4', {}, 'Sonido y efectos'), h('div', { class: 'knobs' },
    knob({ label: 'Volumen', value: t.vol, def: 0.8, color: t.color, onInput: live(v => (t.vol = v)), onChange: commit }),
    knob({ label: 'Panorama', value: t.pan, min: -1, max: 1, def: 0, fmt: v => (Math.abs(v) < 0.02 ? 'C' : (v < 0 ? 'I ' : 'D ') + Math.round(Math.abs(v) * 100)), onInput: live(v => (t.pan = v)), onChange: commit }),
    knob({ label: 'Reverb', value: t.rev, def: 0.12, onInput: live(v => (t.rev = v)), onChange: commit }),
    knob({ label: 'Eco', value: t.dly, def: 0, onInput: live(v => (t.dly = v)), onChange: commit }),
    knob({ label: 'Filtro', value: t.cutoff, def: 1, fmt: v => (v > 0.99 ? 'abierto' : Math.round(60 * Math.pow(20000 / 60, v)) + ' Hz'), onInput: live(v => (t.cutoff = v)), onChange: commit }),
    knob({ label: 'Saturar', value: t.drive, def: 0, onInput: live(v => (t.drive = v)), onChange: commit }))));
}

function fillTrack(t) {
  const s = app.store, pat = t.patterns[t.curPat]; if (!pat) return;
  s.change(p => { t.clips = []; for (let b = 0; b < p.bars; b += pat.bars) t.clips.push({ id: uid(), start: b, pat: t.curPat }); });
}
