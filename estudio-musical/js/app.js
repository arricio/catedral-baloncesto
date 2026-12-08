// Acorde · Estudio musical — arranque y coordinación de vistas
import { $, $$, h, toast, NOTE_NAMES, SCALES, fmtTime, uid, download, safeName, clamp, inScale, noteName } from './util.js';
import { Store, DB, starterProject, newProject, newTrack } from './state.js';
import { Engine, stepDur, renderSong as renderOffline, encodeWav, exportMidi } from './engine.js';
import { peaks as calcPeaks, bufferFrom } from './dsp.js';
import { modal, confirmBox, menu, progressBox } from './ui-common.js';
import { initSong, renderSong, tickSong, renderInspector } from './ui-song.js';
import { initEditor, renderEditor, tickEditor, editorKey, recordedNote } from './ui-editor.js';
import { initMixer, renderMixer, tickMixer } from './ui-mixer.js';
import { initAssist, renderAssist } from './ui-assist.js';
import { initAudio, renderAudio, focusAsset } from './ui-audio.js';
import { DRUM_ROWS } from './instruments.js';
import { initCreate, renderCreate, makePlayer, hfToken } from './ui-create.js';

const store = new Store(), engine = new Engine(store);
const RENDER = { create: renderCreate, song: renderSong, editor: renderEditor, mixer: renderMixer, assist: renderAssist, audio: renderAudio };
const dirty = { create: false, song: true, editor: true, mixer: true, assist: true, audio: true };
const peakCache = new Map();
let view = 'create';

const app = {
  store, engine,
  setView, selectTrack, settingsDialog, openEditor, addTrack, pickAudioFile, importFile, placeAudio, recordToggle, refreshTransport, openProject,
  peaks(id, n) { const k = id + ':' + n; if (!peakCache.has(k)) { const b = store.assets.get(id); peakCache.set(k, b ? calcPeaks(b, n) : new Float32Array(n)); } return peakCache.get(k); },
};
window.acorde = app; // útil para depurar
[initSong, initEditor, initMixer, initAssist, initAudio].forEach(f => f(app));

// ---------------- vistas ----------------
function renderView(v) { dirty[v] = false; RENDER[v](); }
function setView(v, arg) {
  if (v === 'audio' && arg) focusAsset(arg);
  view = v; $$('.tabs [data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === v));
  $$('.view').forEach(s => s.classList.toggle('on', s.id === 'view-' + v));
  document.body.classList.toggle('v-create', v === 'create');
  if (v !== 'create' && app.player?.cur) app.player.pause();
  if (dirty[v] || v === 'audio' || v === 'mixer') renderView(v);
}
function markDirty() { for (const k in dirty) if (k !== 'create') dirty[k] = true; }

store.addEventListener('change', e => {
  const what = e.detail;
  engine.sync();
  if (what === 'mix') return;
  markDirty();
  if (what === 'load' || what === 'all' || what === 'mixall') { if (view !== 'create') renderView(view); refreshTransport(); }
  else if (what === 'assets') { if (view === 'audio') renderView('audio'); }
  else if (what === 'loop') refreshTransport();
  else if (what === 'notes' && view === 'editor') dirty.editor = false;
  updateUndo();
});

function selectTrack(id, light) {
  if (store.p.selTrack === id) { if (light) return; }
  store.p.selTrack = id; store.saveSoon(); markDirty();
  if (light && view === 'song') {
    $$('#view-song .thead, #view-song .lane').forEach(el => el.classList.toggle('sel', el.dataset.id === id));
    renderInspector(); dirty.song = false;
  } else renderView(view);
  renderDock();
}
function openEditor(trackId, clipId) {
  const t = store.trackById(trackId); if (!t) return;
  store.p.selTrack = trackId;
  if (clipId) { store.ui.clip = clipId; const c = t.clips.find(x => x.id === clipId); if (c && t.patterns) t.curPat = c.pat; }
  markDirty(); setView('editor'); renderDock();
}
function addTrack(type, opts = {}) {
  const t = newTrack(type, opts, store.p.tracks.length);
  if (type === 'drums') { const pat = t.patterns[0]; [0, 8].forEach(s => pat.notes.push({ p: 0, s, l: 1, v: 0.9 })); [4, 12].forEach(s => pat.notes.push({ p: 1, s, l: 1, v: 0.85 })); for (let s = 0; s < 16; s += 2) pat.notes.push({ p: 3, s, l: 1, v: 0.6 }); }
  if (type === 'sampler' && !t.audioId) t.audioId = store.p.assets.find(a => store.assets.has(a.id))?.id || null;
  store.change(p => { p.tracks.push(t); p.selTrack = t.id; });
  if (type !== 'audio') toast('Pista añadida. Pulsa en su carril para colocar el patrón o ábrela en el Editor.');
  return t;
}

// ---------------- audio: importar, colocar, grabar ----------------
function pickAudioFile(cb) {
  const inp = h('input', { type: 'file', accept: 'audio/*,video/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,.opus,.webm,.mp4', multiple: true });
  inp.onchange = async () => { let last = null; for (const f of inp.files) { const id = await importFile(f); if (id) last = id; } if (last) cb?.(last); };
  inp.click();
}
async function importFile(file) {
  const pb = progressBox('Importando «' + file.name + '»', 'Leyendo y descodificando el audio…'); pb.set(0.3);
  try {
    const ctx = await engine.ensure(), buf = await ctx.decodeAudioData(await file.arrayBuffer());
    pb.set(0.9);
    const id = await store.addAsset(buf, file.name.replace(/\.[^.]+$/, ''), 'import');
    toast('«' + file.name + '» importado (' + fmtTime(buf.duration) + ').'); return id;
  } catch (e) { console.error(e); toast('No se pudo leer este archivo. Prueba con MP3, WAV, M4A u OGG.', 'error'); return null; }
  finally { pb.close(); }
}
function placeAudio(assetId, trackId, opts = {}) {
  const a = store.assetInfo(assetId); if (!a) return;
  let t = trackId && store.trackById(trackId);
  store.change(p => {
    if (!t) { t = newTrack('audio', { name: opts.name || a.name.slice(0, 28) }, p.tracks.length); p.tracks.push(t); }
    const start = opts.start ?? (trackId ? Math.floor(engine.pos / 16) : 0);
    const clip = { id: uid(), start, audioId: assetId, offset: opts.alignBeat && a.offset ? -a.offset : 0, trimStart: 0, trimEnd: 0, gain: 1 };
    t.clips.push(clip); p.selTrack = t.id; store.ui.clip = clip.id;
    const end = Math.ceil(start + (a.dur || 0) / (stepDur(p) * 16)); if (end > p.bars) p.bars = end;
  });
}

let recUI = null;
async function recordToggle() {
  if (engine.recording) {
    const btn = $('#btnRec'); btn.classList.remove('on'); recUI?.remove(); recUI = null;
    const r = await engine.stopRecording(); if (!r) return;
    let t = store.track; if (!t || t.type !== 'audio') t = null;
    const n = store.p.assets.filter(a => a.kind === 'rec').length + 1;
    const id = await store.addAsset(r.buffer, 'Grabación ' + n, 'rec');
    placeAudio(id, t?.id || recTarget?.id, { start: r.fromBar });
    recTarget = null; toast('Toma guardada. Puedes ajustar su posición fina en el panel de la pista si va un poco adelantada o retrasada.');
    return;
  }
  let t = store.track;
  if (!t || t.type !== 'audio') { t = newTrack('audio', { name: 'Grabación' }, store.p.tracks.length); store.change(p => { p.tracks.push(t); p.selTrack = t.id; }); }
  recTarget = t;
  const fromBar = Math.floor((engine.playing ? engine.currentStep() : engine.pos) / 16);
  try {
    await engine.startRecording(fromBar, false);
    $('#btnRec').classList.add('on');
    const lvl = h('i');
    recUI = h('div', { class: 'recbanner' }, '● Grabando en «' + t.name + '»', h('span', { class: 'lvl' }, lvl), h('button', { class: 'btn small', onclick: recordToggle }, 'Terminar'));
    recUI._lvl = lvl; document.body.append(recUI);
  } catch (e) { console.error(e); toast(e.name === 'NotAllowedError' ? 'Necesito permiso para usar el micrófono.' : (e.message || 'No se pudo grabar.'), 'error'); }
}
let recTarget = null;

// ---------------- barra superior ----------------
const keySel = $('#keySel'), scaleSel = $('#scaleSel'), bpmIn = $('#bpm');
NOTE_NAMES.forEach((n, i) => keySel.append(h('option', { value: i }, n)));
Object.entries(SCALES).forEach(([k, v]) => scaleSel.append(h('option', { value: k }, v.name)));
keySel.onchange = () => store.change(p => (p.key = +keySel.value));
scaleSel.onchange = () => store.change(p => (p.scale = scaleSel.value));
bpmIn.onchange = () => store.change(p => (p.bpm = clamp(Math.round(+bpmIn.value) || 120, 40, 240)));
$('#projName').onchange = e => store.change(p => (p.name = e.target.value.trim() || 'Sin título'));
$('#btnPlay').onclick = togglePlay;
$('#btnStop').onclick = () => { if (engine.recording) recordToggle(); else { engine.stop(); } };
$('#btnHome').onclick = () => engine.seek(store.p.loop.on ? store.p.loop.start * 16 : 0);
$('#btnRec').onclick = recordToggle;
$('#btnLoop').onclick = () => store.change(p => { p.loop.on = !p.loop.on; if (p.loop.end <= p.loop.start) p.loop = { on: true, start: 0, end: 4 }; }, 'loopall');
$('#btnMetro').onclick = () => store.change(p => (p.metro = !p.metro), 'loop');
$('#btnUndo').onclick = () => { engine.stop(true); if (store.undo()) toast('Deshecho'); };
$('#btnRedo').onclick = () => { if (store.redo()) toast('Rehecho'); };
$('#btnProjects').onclick = projectsDialog;
$('#btnExport').onclick = exportDialog;
$('#btnHelp').onclick = helpDialog;
$('#btnKeys').onclick = () => toggleDock();
$$('.tabs [data-view]').forEach(b => (b.onclick = () => setView(b.dataset.view)));
store.addEventListener('change', e => { if (e.detail === 'loopall') { refreshTransport(); if (view === 'song') renderSong(); } });

async function togglePlay() {
  if (engine.recording) return recordToggle();
  if (engine.playing) engine.pause(); else engine.play(engine.pos);
}
engine.addEventListener('transport', () => { document.body.classList.toggle('playing', engine.playing); });

function refreshTransport() {
  const p = store.p; if (!p) return;
  if (document.activeElement !== bpmIn) bpmIn.value = p.bpm;
  keySel.value = p.key; scaleSel.value = p.scale;
  if (document.activeElement !== $('#projName')) $('#projName').value = p.name;
  $('#btnLoop').classList.toggle('on', p.loop.on); $('#btnMetro').classList.toggle('on', !!p.metro);
  document.title = p.name + ' · Acorde';
  updateUndo();
}
function updateUndo() { $('#btnUndo').disabled = store.hist.length < 2; $('#btnRedo').disabled = !store.future.length; }

// ---------------- bucle de animación ----------------
const scope = $('#scope'), sg = scope.getContext('2d'), sdata = new Float32Array(1024);
function frame() {
  const p = store.p;
  if (p) {
    const step = engine.currentStep(), sd = stepDur(p);
    $('#lcdPos').textContent = (Math.floor(step / 16) + 1) + '.' + (Math.floor((step % 16) / 4) + 1);
    $('#lcdTime').textContent = fmtTime(step * sd);
    if (view === 'song') tickSong(step); else if (view === 'editor') tickEditor(step); else if (view === 'mixer') tickMixer();
    if (engine.G && scope.offsetParent) {
      engine.G.analyser.getFloatTimeDomainData(sdata);
      const W = scope.width, H = scope.height; sg.clearRect(0, 0, W, H);
      const grad = sg.createLinearGradient(0, 0, W, 0); grad.addColorStop(0, '#ff7a59'); grad.addColorStop(1, '#ffb547');
      sg.strokeStyle = grad; sg.lineWidth = 2; sg.beginPath();
      for (let i = 0; i < W; i++) { const v = sdata[Math.floor(i / W * sdata.length)]; const y = H / 2 - v * H * 0.9; i ? sg.lineTo(i, y) : sg.moveTo(i, y); }
      sg.stroke();
    }
    if (recUI) recUI._lvl.style.width = Math.min(100, engine.micLevel() * 140) + '%';
  }
  requestAnimationFrame(frame);
}

// ---------------- teclado (pantalla, ordenador y MIDI) ----------------
const dock = $('#dock'); let dockOn = false, octave = 4, recNotes = false;
const held = new Map();
function toggleDock(force) { dockOn = force ?? !dockOn; dock.classList.toggle('on', dockOn); $('#btnKeys').classList.toggle('on', dockOn); renderDock(); localStorage.setItem('acorde-teclado', dockOn ? '1' : ''); }
function targetTrack() { const t = store.track; return t && t.type !== 'audio' ? t : null; }
function renderDock() {
  if (!dockOn) return; dock.innerHTML = '';
  const t = targetTrack(), p = store.p;
  dock.append(h('div', { class: 'dbar' },
    h('span', { class: 'chip', style: t ? { background: t.color, color: '#111' } : {} }, t ? '🎹 ' + t.name : 'Selecciona una pista de instrumento'),
    h('span', { class: 'muted small' }, 'Octava'),
    h('button', { class: 'ibtn', onclick: () => { octave = Math.max(1, octave - 1); renderDock(); } }, '−'), h('b', {}, octave),
    h('button', { class: 'ibtn', onclick: () => { octave = Math.min(7, octave + 1); renderDock(); } }, '+'),
    h('button', { class: 'btn small' + (recNotes ? ' on' : ''), title: 'Mientras suena la canción, lo que toques se escribe en el patrón', onclick: () => { recNotes = !recNotes; renderDock(); } }, recNotes ? '● Grabando notas' : '○ Grabar notas'),
    h('span', { class: 'muted small' }, 'Teclas del ordenador: A W S E D F T G Y H U J K · Z/X cambian de octava')));
  const piano = h('div', { class: 'piano' }); let wi = 0;
  const lo = octave * 12 + 12, hi = lo + 24;
  for (let m = lo; m <= hi; m++) {
    const black = [1, 3, 6, 8, 10].includes(m % 12);
    const lbl = t?.type === 'drums' ? (DRUM_ROWS[m - lo] || '') : t?.type === 'sampler' ? (m - lo < t.slices ? String(m - lo + 1) : '') : (m % 12 === 0 ? noteName(m) : '');
    const k = h('div', { class: (black ? 'bk' : 'wk') + (!black && inScale(m, p.key, p.scale) && p.scale !== 'chromatic' ? ' sc' : ''), 'data-m': m }, black ? '' : lbl);
    if (black) k.style.left = (12 + wi * 37) + 'px'; else wi++;
    piano.append(k);
  }
  let down = null;
  const play = (el, on) => { if (!el?.dataset.m) return; const m = +el.dataset.m; if (on) liveOn(m, 'ptr'); else liveOff(m, 'ptr'); };
  piano.addEventListener('pointerdown', e => { piano.setPointerCapture(e.pointerId); down = e.target.closest('[data-m]'); play(down, true); });
  piano.addEventListener('pointermove', e => { if (!down) return; const el = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-m]'); if (el && el !== down) { play(down, false); down = el; play(el, true); } });
  const up = () => { if (down) play(down, false); down = null; };
  piano.addEventListener('pointerup', up); piano.addEventListener('pointercancel', up);
  dock.append(piano);
}
function mapMidi(t, m) { if (t.type === 'synth') return m; const lo = octave * 12 + 12; const i = m - lo; return t.type === 'drums' ? clamp(i, 0, 7) : clamp(i, 0, t.slices - 1); }
function liveOn(m, src) {
  const t = targetTrack(); if (!t) return; const n = mapMidi(t, m);
  engine.noteOn(t, n, 0.85); held.set(src + m, { n, step: engine.currentStep(), t });
  dock.querySelector(`[data-m="${m}"]`)?.classList.add('on');
}
function liveOff(m, src) {
  const hd = held.get(src + m); held.delete(src + m); dock.querySelector(`[data-m="${m}"]`)?.classList.remove('on');
  if (!hd) return; engine.noteOff(hd.t, hd.n);
  if (recNotes && engine.playing) { const end = engine.currentStep(); if (end > hd.step) { if (!recordedNote(hd.t, hd.n, hd.step, end)) toast('Para grabar notas, coloca primero un patrón en la pista donde suena.'); else { dirty.song = true; } } }
}
const KEYMAP = { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12, KeyO: 13, KeyL: 14, KeyP: 15, Semicolon: 16 };
if (navigator.requestMIDIAccess) navigator.requestMIDIAccess().then(acc => {
  const hook = inp => (inp.onmidimessage = ev => { const [st, d1, d2] = ev.data, c = st & 0xF0; if (c === 0x90 && d2 > 0) { const t = targetTrack(); if (t) { engine.noteOn(t, t.type === 'synth' ? d1 : mapMidi(t, d1), d2 / 127); held.set('midi' + d1, { n: t.type === 'synth' ? d1 : mapMidi(t, d1), step: engine.currentStep(), t }); } } else if (c === 0x80 || (c === 0x90 && d2 === 0)) liveOff(d1, 'midi'); });
  acc.inputs.forEach(hook); acc.onstatechange = () => acc.inputs.forEach(hook);
}).catch(() => { /* sin MIDI */ });

// ---------------- atajos ----------------
document.addEventListener('keydown', e => {
  const tag = e.target.tagName; if (tag === 'INPUT' && e.target.type !== 'range' && e.target.type !== 'checkbox' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  if (document.querySelector('.modal-back')) return;
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? $('#btnRedo').click() : $('#btnUndo').click(); return; }
  if (ctrl && e.key.toLowerCase() === 'y') { e.preventDefault(); $('#btnRedo').click(); return; }
  if (ctrl && e.key.toLowerCase() === 's') { e.preventDefault(); store.save().then(() => toast('Proyecto guardado en este dispositivo')); return; }
  if (e.code === 'Space') { e.preventDefault(); togglePlay(); return; }
  if (e.key === 'Home') { $('#btnHome').click(); return; }
  if (view === 'editor' && editorKey(e)) { e.preventDefault(); return; }
  if (view === 'song' && (e.key === 'Delete' || e.key === 'Backspace') && store.ui.clip) {
    const t = store.track; if (t) { store.change(() => (t.clips = t.clips.filter(c => c.id !== store.ui.clip))); store.ui.clip = null; } return;
  }
  if (ctrl || e.altKey) return;
  if (dockOn && !e.repeat) {
    if (e.code === 'KeyZ') { octave = Math.max(1, octave - 1); renderDock(); return; }
    if (e.code === 'KeyX') { octave = Math.min(7, octave + 1); renderDock(); return; }
    if (e.code in KEYMAP) { e.preventDefault(); liveOn(octave * 12 + 12 + KEYMAP[e.code], 'kbd'); return; }
  }
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  if (k === 'l') $('#btnLoop').click(); else if (k === 'm') $('#btnMetro').click(); else if (k === 'r') recordToggle(); else if (k === 'k') toggleDock();
  else if (k >= '1' && k <= '6') setView(['create', 'song', 'editor', 'mixer', 'assist', 'audio'][+k - 1]);
});
document.addEventListener('keyup', e => { if (e.code in KEYMAP) liveOff(octave * 12 + 12 + KEYMAP[e.code], 'kbd'); });

// ---------------- proyectos ----------------
async function openProject(p, isNew) {
  engine.stop(); await store.save();
  peakCache.clear(); store.load(p); await store.loadAssets();
  engine.rebuild(); markDirty(); if (view !== 'create') renderView(view); refreshTransport(); renderDock();
  if (isNew) await store.save();
}
async function projectsDialog() {
  const list = await DB.listProjects();
  const fileIn = h('input', { type: 'file', accept: '.acorde,.json,application/json', style: { display: 'none' }, onchange: async () => { m.close(); await importProjectFile(fileIn.files[0]); } });
  const m = modal(close => [
    h('button', { class: 'ibtn close', onclick: close, 'aria-label': 'Cerrar' }, '×'),
    h('h2', {}, 'Tus proyectos'), h('p', { class: 'sub' }, 'Se guardan solos en este dispositivo mientras trabajas.'),
    h('div', { class: 'row', style: { marginBottom: '14px' } },
      h('button', { class: 'btn primary small', onclick: () => { close(); openProject(starterProject(), true); } }, '+ Proyecto nuevo'),
      h('button', { class: 'btn small', onclick: () => { close(); setView('assist'); } }, '✨ Nuevo con estilo'),
      h('button', { class: 'btn small', onclick: () => fileIn.click() }, '📥 Importar archivo'),
      h('button', { class: 'btn small', onclick: () => { close(); exportProjectFile(); } }, '📤 Guardar copia en archivo'), fileIn),
    h('div', { class: 'plist' }, ...list.map(p => h('div', { class: 'pitem' + (p.id === store.p.id ? ' cur' : '') },
      h('div', { class: 'pn' }, h('b', {}, p.name), h('small', {}, new Date(p.updated).toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' }) + ' · ' + p.tracks.length + ' pistas · ' + p.bpm + ' BPM')),
      p.id === store.p.id ? h('span', { class: 'chip' }, 'Abierto') : h('button', { class: 'btn small primary', onclick: async () => { close(); await openProject(await DB.getProject(p.id)); toast('Abierto «' + p.name + '»'); } }, 'Abrir'),
      h('button', { class: 'ibtn', title: 'Más', onclick: e => menu(e.currentTarget, [
        { label: 'Duplicar', run: async () => { const c = JSON.parse(JSON.stringify(await DB.getProject(p.id))); c.id = uid(); c.name += ' (copia)'; c.updated = Date.now(); await DB.putProject(c); close(); projectsDialog(); } },
        { label: 'Borrar', run: async () => { if (p.id === store.p.id) { toast('No puedes borrar el proyecto abierto. Abre otro primero.'); return; } if (await confirmBox('¿Borrar «' + p.name + '»?', 'Esta acción no se puede deshacer.', 'Borrar', true)) { await deleteProject(p); close(); projectsDialog(); } } },
      ]) }, '⋯')))),
  ], { wide: true });
}
async function deleteProject(p) {
  const all = await DB.listProjects(), used = new Set(all.filter(x => x.id !== p.id).flatMap(x => x.assets.map(a => a.id)));
  for (const a of p.assets) if (!used.has(a.id)) await DB.deleteAsset(a.id);
  await DB.deleteProject(p.id);
}
async function exportProjectFile() {
  const pb = progressBox('Preparando el archivo del proyecto', 'Incluyendo los audios…');
  try {
    const out = JSON.parse(JSON.stringify(store.p)); out.audio = {};
    let i = 0;
    for (const a of store.p.assets) {
      const b = store.assets.get(a.id); if (!b) continue;
      const ab = await encodeWav(b).arrayBuffer(), u8 = new Uint8Array(ab); let bin = '';
      for (let k = 0; k < u8.length; k += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(k, k + 0x8000));
      out.audio[a.id] = btoa(bin); pb.set(++i / store.p.assets.length);
    }
    download(new Blob([JSON.stringify(out)], { type: 'application/json' }), safeName(store.p.name) + '.acorde');
  } finally { pb.close(); }
}
async function importProjectFile(file) {
  if (!file) return; const pb = progressBox('Importando proyecto', file.name);
  try {
    const p = JSON.parse(await file.text()); if (!p.tracks) throw new Error('No es un proyecto de Acorde.');
    const ctx = await engine.ensure(), audio = p.audio || {}; delete p.audio;
    const ids = Object.keys(audio); let i = 0;
    for (const id of ids) {
      const bin = atob(audio[id]), u8 = new Uint8Array(bin.length); for (let k = 0; k < bin.length; k++) u8[k] = bin.charCodeAt(k);
      const b = await ctx.decodeAudioData(u8.buffer), ch = []; for (let c = 0; c < b.numberOfChannels; c++) ch.push(b.getChannelData(c).slice());
      await DB.putAsset({ id, name: id, sr: b.sampleRate, ch, created: Date.now() }); pb.set(++i / ids.length);
    }
    p.id = uid(); p.updated = Date.now();
    await openProject(p, true); toast('Proyecto «' + p.name + '» importado.');
  } catch (e) { console.error(e); toast('No se pudo importar: ' + e.message, 'error'); } finally { pb.close(); }
}

// ---------------- exportar ----------------
function exportDialog() {
  const p = store.p, loopOnly = h('input', { type: 'checkbox' }), bits = h('select', {}, h('option', { value: 16 }, '16 bits (CD)'), h('option', { value: 24 }, '24 bits (estudio)'));
  const dur = p.bars * stepDur(p) * 16;
  modal(close => [
    h('button', { class: 'ibtn close', onclick: close, 'aria-label': 'Cerrar' }, '×'),
    h('h2', {}, 'Exportar «' + p.name + '»'), h('p', { class: 'sub' }, `${p.bars} compases · ${fmtTime(dur)} · ${p.bpm} BPM`),
    h('div', { class: 'cards' },
      h('div', { class: 'tool' }, h('h3', {}, h('span', { class: 'ico' }, '🎧'), 'Canción en WAV'), h('p', {}, 'La mezcla final con calidad máxima, lista para escuchar o subir.'),
        h('div', { class: 'row' }, bits), h('label', { class: 'check' }, loopOnly, 'Solo la zona del bucle'),
        h('button', { class: 'btn primary', onclick: () => { close(); exportWav(+bits.value, loopOnly.checked); } }, 'Descargar WAV')),
      h('div', { class: 'tool' }, h('h3', {}, h('span', { class: 'ico' }, '🎚️'), 'Pistas por separado'), h('p', {}, 'Un WAV por pista (stems), para mezclar en otro programa o compartir con otros músicos.'),
        h('button', { class: 'btn', onclick: () => { close(); exportStems(+bits.value); } }, 'Descargar pistas')),
      h('div', { class: 'tool' }, h('h3', {}, h('span', { class: 'ico' }, '🎼'), 'Partitura MIDI'), h('p', {}, 'Las notas de batería e instrumentos en un archivo .mid para cualquier programa musical.'),
        h('button', { class: 'btn', onclick: () => { close(); download(exportMidi(p), safeName(p.name) + '.mid'); toast('MIDI descargado'); } }, 'Descargar MIDI')),
      h('div', { class: 'tool' }, h('h3', {}, h('span', { class: 'ico' }, '💾'), 'Proyecto completo'), h('p', {}, 'Un archivo .acorde con todo (incluidos los audios) para abrirlo en otro dispositivo.'),
        h('button', { class: 'btn', onclick: () => { close(); exportProjectFile(); } }, 'Guardar proyecto'))),
  ], { wide: true });
}
async function exportWav(bits, loopOnly) {
  const p = store.p, pb = progressBox('Creando el WAV', 'Mezclando todas las pistas en alta calidad…'); pb.set(0.15);
  let k = 0.15; const iv = setInterval(() => pb.set((k = Math.min(0.92, k + 0.03))), 250);
  try {
    const opt = loopOnly && p.loop.on ? { fromBar: p.loop.start, toBar: p.loop.end } : {};
    const buf = await renderOffline(p, store.assets, opt);
    download(encodeWav(buf, bits), safeName(p.name) + '.wav'); toast('WAV descargado (' + fmtTime(buf.duration) + ')');
  } catch (e) { console.error(e); toast('No se pudo exportar: ' + e.message, 'error'); } finally { clearInterval(iv); pb.close(); }
}
async function exportStems(bits) {
  const p = store.p, pb = progressBox('Exportando pistas', '');
  try {
    for (let i = 0; i < p.tracks.length; i++) {
      const t = p.tracks[i]; pb.text('Pista ' + (i + 1) + ' de ' + p.tracks.length + ': ' + t.name); pb.set(i / p.tracks.length);
      const buf = await renderOffline(p, store.assets, { soloTrack: t.id });
      download(encodeWav(buf, bits), safeName(p.name) + ' - ' + String(i + 1).padStart(2, '0') + ' ' + safeName(t.name) + '.wav');
      await new Promise(r => setTimeout(r, 400));
    }
    toast(p.tracks.length + ' pistas descargadas');
  } catch (e) { toast('No se pudo exportar: ' + e.message, 'error'); } finally { pb.close(); }
}

// ---------------- ayuda y bienvenida ----------------
function helpDialog() {
  modal(close => [
    h('button', { class: 'ibtn close', onclick: close, 'aria-label': 'Cerrar' }, '×'),
    h('h2', {}, 'Cómo funciona Acorde'),
    h('ol', { class: 'steps' },
      h('li', {}, h('b', {}, 'Canción: '), 'cada fila es una pista. Pulsa en su carril para colocar el patrón seleccionado; arrastra los bloques para moverlos (con Alt, para copiarlos). Arrastra sobre la regla de arriba para marcar una zona que se repite.'),
      h('li', {}, h('b', {}, 'Editor: '), 'en instrumentos, pulsa para poner notas, arrastra su borde derecho para alargarlas, doble clic o clic derecho para borrarlas. Con «Acorde» pones acordes enteros de la tonalidad. En batería, toca las casillas.'),
      h('li', {}, h('b', {}, 'Componer con estilo: '), 'elige un estilo (pop, reggaetón, salsa, pasodoble, house…) y se crea una canción completa que luego puedes cambiar.'),
      h('li', {}, h('b', {}, 'Cover y Remix: '), 'importa una canción para quitarle la voz, cambiar su tempo o tono, sacar la melodía en notas o trocearla.'),
      h('li', {}, h('b', {}, 'Grabar: '), 'el botón ⏺ graba tu voz o un instrumento con el micrófono sobre la canción (usa auriculares).'),
      h('li', {}, h('b', {}, 'Exportar: '), 'descarga la canción en WAV, las pistas por separado, el MIDI o el proyecto completo.')),
    h('h3', { style: { margin: '18px 0 8px', fontSize: '15px' } }, 'Atajos de teclado'),
    h('div', { class: 'kbdlist' },
      h('kbd', {}, 'Espacio'), h('span', {}, 'Reproducir / pausa'), h('kbd', {}, 'Inicio'), h('span', {}, 'Volver al principio'),
      h('kbd', {}, 'Ctrl + Z'), h('span', {}, 'Deshacer (Ctrl + Mayús + Z: rehacer)'), h('kbd', {}, 'R'), h('span', {}, 'Grabar con el micrófono'),
      h('kbd', {}, 'L'), h('span', {}, 'Activar el bucle'), h('kbd', {}, 'M'), h('span', {}, 'Metrónomo'), h('kbd', {}, 'K'), h('span', {}, 'Mostrar el teclado musical'),
      h('kbd', {}, 'A W S E D F…'), h('span', {}, 'Tocar notas con el teclado del ordenador (con el teclado musical abierto)'),
      h('kbd', {}, '1 – 6'), h('span', {}, 'Cambiar de pestaña'), h('kbd', {}, 'Supr'), h('span', {}, 'Borrar notas o bloques seleccionados'),
      h('kbd', {}, 'Ctrl + A / Ctrl + D'), h('span', {}, 'Seleccionar todas las notas / duplicarlas'), h('kbd', {}, 'Flechas'), h('span', {}, 'Mover notas (Mayús: una octava)')),
    h('p', { class: 'muted small', style: { marginTop: '16px' } }, 'Todo funciona en tu navegador, también sin conexión una vez instalada. Tus canciones y audios no se suben a ningún sitio. Si tienes un teclado MIDI conectado, también puedes tocar con él.'),
  ], { wide: true });
}
function welcome(hasProjects) {
  modal(close => [
    h('h2', {}, '🎶 Bienvenido a Acorde'), h('p', { class: 'sub' }, 'Tu estudio de música en el navegador. ¿Qué te apetece hacer?'),
    h('div', { class: 'welcome-grid' },
      h('button', { class: 'wcard', onclick: () => { close(); setView('assist'); } }, h('span', { class: 'em' }, '✨'), h('b', {}, 'Crear una canción con un estilo'), h('small', {}, 'Pop, reggaetón, salsa, pasodoble, electrónica… en un clic.')),
      h('button', { class: 'wcard', onclick: () => { close(); setView('song'); } }, h('span', { class: 'em' }, '🎹'), h('b', {}, 'Empezar desde cero'), h('small', {}, 'Batería, piano y bajo listos para que compongas.')),
      h('button', { class: 'wcard', onclick: () => { close(); setView('audio'); } }, h('span', { class: 'em' }, '🎤'), h('b', {}, 'Hacer un cover'), h('small', {}, 'Quita la voz de una canción y canta tú encima.')),
      h('button', { class: 'wcard', onclick: () => { close(); setView('audio'); } }, h('span', { class: 'em' }, '🎛️'), h('b', {}, 'Hacer un remix'), h('small', {}, 'Cambia el tempo, el estilo y trocea una canción.')),
      hasProjects ? h('button', { class: 'wcard', onclick: () => { close(); projectsDialog(); } }, h('span', { class: 'em' }, '📁'), h('b', {}, 'Abrir un proyecto'), h('small', {}, 'Continúa donde lo dejaste.')) : null),
    h('p', { class: 'muted small', style: { marginTop: '14px' } }, 'Consejo: pulsa ? arriba a la derecha para ver la guía y los atajos.'),
  ], { wide: true });
}

function settingsDialog() {
  const inp = h('input', { type: 'password', value: hfToken(), placeholder: 'hf_…', autocomplete: 'off', spellcheck: 'false', style: { width: '100%' } });
  modal(close => [
    h('button', { class: 'ibtn close', onclick: close, 'aria-label': 'Cerrar' }, '×'),
    h('h2', {}, '🔑 Ajustes de IA'),
    h('p', { class: 'sub' }, 'La creación con voz usa el modelo abierto ACE-Step en Hugging Face, gratis. Sin token funciona, pero con cuota limitada y a veces con cola. Con tu propio token gratuito tendrás más cuota y letras escritas por IA.'),
    h('ol', { class: 'steps' },
      h('li', {}, 'Crea una cuenta gratis en huggingface.co.'),
      h('li', {}, 'Ve a Settings → Access Tokens y crea un token de tipo «Read».'),
      h('li', {}, 'Pégalo aquí. Solo se guarda en este dispositivo.')),
    inp,
    h('div', { class: 'actions' },
      h('a', { class: 'btn', href: 'https://huggingface.co/settings/tokens', target: '_blank', rel: 'noopener' }, 'Abrir Hugging Face'),
      h('button', { class: 'btn', onclick: () => { localStorage.removeItem('acorde-hf-token'); close(); toast('Token borrado'); renderCreate(); } }, 'Quitar'),
      h('button', { class: 'btn primary', onclick: () => { const v = inp.value.trim(); if (v) localStorage.setItem('acorde-hf-token', v); else localStorage.removeItem('acorde-hf-token'); close(); toast(v ? 'Token guardado' : 'Sin token'); renderCreate(); } }, 'Guardar')),
  ]);
}

// ---------------- arranque ----------------
async function boot() {
  let p = null;
  try { const last = localStorage.getItem('acorde-ultimo'); if (last) p = await DB.getProject(last); } catch (e) { console.warn(e); }
  const isFirst = !p;
  store.load(p || starterProject());
  try { await store.loadAssets(); } catch (e) { console.warn(e); }
  await initCreate(app); app.player = makePlayer($('#player'));
  renderView(view); refreshTransport();
  if (localStorage.getItem('acorde-teclado')) toggleDock(true);
  if (isFirst) await store.save();
  requestAnimationFrame(frame);
  // el audio se activa con el primer gesto del usuario
  const unlock = () => { engine.ensure(); document.removeEventListener('pointerdown', unlock); };
  document.addEventListener('pointerdown', unlock);
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  addEventListener('beforeunload', () => store.save());
  void newProject; void bufferFrom; void welcome;
}
boot();
