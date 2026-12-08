// Vista «Editor»: piano roll, rejilla de batería/sampler y vista de onda
import { h, uid, clamp, noteName, inScale, snapToScale, SCALES, deepClone, toast } from './util.js';
import { DRUM_ROWS, KITS, SYNTHS } from './instruments.js';
import { menu } from './ui-common.js';
import { GENRES, PROGRESSIONS, chordsFor, chordPattern, melodyPattern, bassPattern, drumPattern } from './generator.js';
import { newPattern } from './state.js';
import { clipAt, barSec } from './engine.js';

let app, root, body;
const PR = { KW: 58, RUL: 24, LO: 21, HI: 108 };
const ed = { sel: new Set(), snap: 1, mode: 'note', chordSize: 3, scaleLock: false, lastLen: 2, sw: 22, rh: 15, cv: null, scroller: null, drag: null, cells: null };

export function initEditor(a) { app = a; root = document.getElementById('view-editor'); }

function curPat(t) { return t?.patterns?.[t.curPat]; }

export function renderEditor() {
  const s = app.store, t = s.track; root.innerHTML = ''; ed.sel.clear(); ed.cells = null; ed.cv = null;
  if (!t) { root.append(h('div', { class: 'empty-hint' }, 'Selecciona o crea una pista para editarla.')); return; }
  const bar = h('div', { class: 'bar' });
  body = h('div', { class: 'ed-body' });
  root.append(h('div', { class: 'editor' }, bar, body));
  bar.append(h('span', { class: 'chip', style: { background: t.color, color: '#111' } }, t.name));
  if (t.type === 'audio') { renderAudioEditor(t, bar); return; }
  const pat = curPat(t);
  bar.append(h('div', { class: 'pats' }, ...t.patterns.map((pt, i) => h('button', { class: i === t.curPat ? 'on' : '', title: 'Patrón ' + pt.name, onclick: () => { s.change(() => (t.curPat = i)); } }, pt.name)),
    h('button', { title: 'Patrón nuevo', onclick: () => s.change(() => { t.patterns.push(newPattern(t.patterns.length, pat?.bars || 1)); t.curPat = t.patterns.length - 1; }) }, '+')));
  bar.append(h('button', { class: 'ibtn', title: 'Duplicar patrón (crea una variación)', onclick: () => s.change(() => { const c = deepClone(pat); c.id = uid(); c.name = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'[t.patterns.length % 26]; t.patterns.push(c); t.curPat = t.patterns.length - 1; }) }, '⧉'));
  bar.append(h('select', { title: 'Duración del patrón', onchange: e => s.change(() => { pat.bars = +e.target.value; pat.notes = pat.notes.filter(n => n.s < pat.bars * 16); }) },
    ...[1, 2, 4, 8].map(b => h('option', { value: b, selected: b === pat.bars }, b + (b === 1 ? ' compás' : ' compases')))));
  bar.append(h('span', { class: 'sep' }));
  if (t.type === 'synth') synthToolbar(t, pat, bar); else gridToolbar(t, pat, bar);
  bar.append(h('span', { class: 'grow' }),
    h('button', { class: 'btn small', title: 'Escuchar este patrón en bucle', onclick: () => playPattern(t) }, '▶ Escuchar patrón'));
  if (t.type === 'synth') buildRoll(t); else buildGrid(t);
}

function playPattern(t) {
  const s = app.store; let c = t.clips.find(x => x.pat === t.curPat);
  if (!c) { const pat = curPat(t); let b = 0; while (t.clips.some(x => b < x.start + (t.patterns[x.pat]?.bars || 1) && x.start < b + pat.bars)) b++; s.change(() => t.clips.push(c = { id: uid(), start: b, pat: t.curPat }), 'arr'); }
  const bars = t.patterns[c.pat].bars;
  s.change(p => (p.loop = { on: true, start: c.start, end: c.start + bars }), 'loop');
  app.refreshTransport(); app.engine.play(c.start * 16);
}

// ---------------- piano roll ----------------
function synthToolbar(t, pat, bar) {
  const s = app.store;
  bar.append(h('select', { title: 'Instrumento', onchange: e => { s.change(() => (t.preset = e.target.value)); app.engine.preview(t, 60, 0.4); } }, ...Object.entries(SYNTHS).map(([id, x]) => h('option', { value: id, selected: id === t.preset }, x.name))));
  bar.append(h('select', { title: 'Rejilla: tamaño mínimo de nota', onchange: e => (ed.snap = +e.target.value) }, ...[[4, '1/4'], [2, '1/8'], [1, '1/16'], [0.5, '1/32']].map(([v, l]) => h('option', { value: v, selected: v === ed.snap }, 'Rejilla ' + l))));
  const seg = h('div', { class: 'seg', title: 'Qué se dibuja al pulsar' },
    h('button', { class: ed.mode === 'note' ? 'on' : '', onclick: () => { ed.mode = 'note'; renderEditor(); } }, 'Nota'),
    h('button', { class: ed.mode === 'chord' ? 'on' : '', onclick: () => { ed.mode = 'chord'; renderEditor(); } }, 'Acorde'),
    h('button', { class: ed.mode === 'chord4' ? 'on' : '', onclick: () => { ed.mode = 'chord4'; renderEditor(); } }, 'Acorde 7ª'));
  bar.append(seg);
  bar.append(h('button', { class: 'btn small' + (ed.scaleLock ? ' on' : ''), title: 'Solo deja poner notas de la tonalidad elegida', onclick: () => { ed.scaleLock = !ed.scaleLock; renderEditor(); } }, '🎯 Solo escala'));
  bar.append(h('button', { class: 'btn small', onclick: e => progMenu(e.currentTarget, t) }, '🎼 Acordes ▾'));
  bar.append(h('button', { class: 'btn small', onclick: e => genMenu(e.currentTarget, t) }, '✨ Crear ▾'));
  bar.append(h('button', { class: 'btn small', onclick: e => menu(e.currentTarget, [
    { label: 'Cuantizar a la rejilla', run: () => editNotes(t, ns => ns.forEach(n => { n.s = Math.round(n.s / ed.snap) * ed.snap; n.l = Math.max(ed.snap, Math.round(n.l / ed.snap) * ed.snap); })) },
    { label: 'Subir un semitono', run: () => editNotes(t, ns => ns.forEach(n => (n.p = clamp(n.p + 1, PR.LO, PR.HI)))) },
    { label: 'Bajar un semitono', run: () => editNotes(t, ns => ns.forEach(n => (n.p = clamp(n.p - 1, PR.LO, PR.HI)))) },
    { label: 'Subir una octava', run: () => editNotes(t, ns => ns.forEach(n => (n.p = clamp(n.p + 12, PR.LO, PR.HI)))) },
    { label: 'Bajar una octava', run: () => editNotes(t, ns => ns.forEach(n => (n.p = clamp(n.p - 12, PR.LO, PR.HI)))) },
    { label: 'Ajustar notas a la escala', run: () => editNotes(t, ns => ns.forEach(n => (n.p = snapToScale(n.p, s.p.key, s.p.scale)))) },
    { label: 'Humanizar (intensidad variada)', run: () => editNotes(t, ns => ns.forEach(n => (n.v = clamp(n.v + (Math.random() - 0.5) * 0.25, 0.3, 1)))) },
    { label: 'Más fuerte', run: () => editNotes(t, ns => ns.forEach(n => (n.v = clamp(n.v + 0.12, 0.1, 1)))) },
    { label: 'Más suave', run: () => editNotes(t, ns => ns.forEach(n => (n.v = clamp(n.v - 0.12, 0.1, 1)))) },
    { label: 'Duplicar notas a continuación', run: () => duplicateSel(t) },
    '-', { label: 'Borrar todas las notas', run: () => s.change(() => (pat.notes = [])) },
  ]) }, '🛠️ Herramientas ▾'));
  bar.append(h('button', { class: 'ibtn', title: 'Alejar', onclick: () => { ed.sw = Math.max(8, ed.sw / 1.25); drawRoll(); resizeRoll(t); } }, '−'), h('button', { class: 'ibtn', title: 'Acercar', onclick: () => { ed.sw = Math.min(60, ed.sw * 1.25); resizeRoll(t); } }, '+'));
}

function editNotes(t, fn) { const pat = curPat(t), ns = ed.sel.size ? [...ed.sel] : pat.notes; app.store.change(() => fn(ns), 'notes'); drawRoll(); }
function duplicateSel(t) {
  const pat = curPat(t), ns = ed.sel.size ? [...ed.sel] : pat.notes; if (!ns.length) return;
  const a = Math.min(...ns.map(n => n.s)), z = Math.max(...ns.map(n => n.s + n.l)), len = Math.ceil((z - a) / 4) * 4 || 4;
  const copies = ns.map(n => ({ ...n, s: n.s + len })).filter(n => n.s < pat.bars * 16);
  app.store.change(() => pat.notes.push(...copies), 'notes'); ed.sel = new Set(copies); drawRoll();
}

function progMenu(anchor, t) {
  const s = app.store, p = s.p, pat = curPat(t);
  const items = [{ header: 'Rellenar el patrón con una progresión' }];
  for (const pr of PROGRESSIONS) items.push({ label: pr.name, run: () => {
    const chords = chordsFor(p.key, pr.minor && !/minor|harmonic|dorian|phrygian/.test(p.scale) ? 'minor' : p.scale, pr.deg, { sevenths: pr.sev, andaluza: pr.andaluza });
    const bars = pat.bars, seq = Array.from({ length: Math.max(4, bars) }, (_, i) => chords[i % 4]);
    let notes = chordPattern(seq.slice(0, Math.max(bars, 1)), 'sustain', {});
    if (bars < 4) { notes = []; seq.slice(0, 4).forEach((c, i) => c.notes.forEach(n => notes.push({ p: n, s: i * bars * 4, l: bars * 4, v: 0.75 }))); }
    s.change(pp => { pat.notes = notes; pp.chords = chords.map(c => c.name); }, 'notes'); renderEditor();
    toast('Progresión colocada: ' + chords.map(c => c.name).join(' – '));
  } });
  items.push('-', { header: 'Ritmo de los acordes' });
  for (const [lbl, rh] of [['Notas largas', 'sustain'], ['Arpegio', 'arp'], ['Rasgueo (pop)', 'x..x..x.x..x..x.'], ['Contratiempo (house/ska)', '..x...x...x...x.'], ['Corcheas', 'x.x.x.x.x.x.x.x.']]) items.push({ label: lbl, run: () => rhythmize(t, rh) });
  menu(anchor, items);
}
function chordsFromPattern(pat) { // reconstruye los acordes por compás
  const bars = []; for (let b = 0; b < pat.bars; b++) { const ns = pat.notes.filter(n => n.s >= b * 16 && n.s < b * 16 + 16).map(n => n.p); const u = [...new Set(ns)].sort((a, z) => a - z).slice(0, 4); bars.push(u.length ? { notes: u, pcs: u.map(x => x % 12) } : bars[bars.length - 1] || null); }
  return bars.filter(Boolean);
}
function rhythmize(t, rh) {
  const pat = curPat(t), ch = chordsFromPattern(pat); if (!ch.length) { toast('Primero pon acordes en el patrón.'); return; }
  app.store.change(() => (pat.notes = chordPattern(ch.slice(0, pat.bars), rh, {})), 'notes'); renderEditor();
}
function projectChords(n) {
  const p = app.store.p;
  if (p.chords?.length) { // buscar la pista de acordes del proyecto
    const tr = p.tracks.find(x => x.type === 'synth' && /acorde/i.test(x.name)); const pt = tr && tr.patterns[0];
    if (pt) { const c = chordsFromPattern(pt); if (c.length) return Array.from({ length: n }, (_, i) => c[i % c.length]); }
  }
  const def = chordsFor(p.key, p.scale, /minor|harmonic|dorian|phrygian|pentaMinor|blues/.test(p.scale) ? [0, 5, 2, 6] : [0, 4, 5, 3], {});
  return Array.from({ length: n }, (_, i) => def[i % 4]);
}
function genMenu(anchor, t) {
  const s = app.store, p = s.p, pat = curPat(t);
  const items = [{ header: 'Crear automáticamente (sobre la tonalidad)' },
    { icon: '🎵', label: 'Melodía nueva', run: () => { const ch = projectChords(pat.bars); s.change(() => (pat.notes = melodyPattern(ch, p.key, p.scale, Date.now(), { lo: 64, hi: 84 })), 'notes'); renderEditor(); } },
    { icon: '🎵', label: 'Melodía tranquila', run: () => { const ch = projectChords(pat.bars); s.change(() => (pat.notes = melodyPattern(ch, p.key, p.scale, Date.now(), { lo: 62, hi: 79, density: 0.6 })), 'notes'); renderEditor(); } },
    { icon: '🎵', label: 'Melodía rápida', run: () => { const ch = projectChords(pat.bars); s.change(() => (pat.notes = melodyPattern(ch, p.key, p.scale, Date.now(), { lo: 64, hi: 86, density: 1.4 })), 'notes'); renderEditor(); } },
    { icon: '🎸', label: 'Línea de bajo', run: () => { const ch = projectChords(pat.bars); s.change(() => (pat.notes = bassPattern(ch, p.key, 'x.x.x.x.x.x.x.x.', {})), 'notes'); renderEditor(); } },
    { icon: '🎸', label: 'Bajo sincopado', run: () => { const ch = projectChords(pat.bars); s.change(() => (pat.notes = bassPattern(ch, p.key, 'x..x..x.x..x..x.', { oct: true })), 'notes'); renderEditor(); } },
    { icon: '🎹', label: 'Acordes de la canción', run: () => { const ch = projectChords(pat.bars); s.change(() => (pat.notes = chordPattern(ch, 'sustain', {})), 'notes'); renderEditor(); } },
    { icon: '🎹', label: 'Arpegio de la canción', run: () => { const ch = projectChords(pat.bars); s.change(() => (pat.notes = chordPattern(ch, 'arp', {})), 'notes'); renderEditor(); } }];
  menu(anchor, items);
}

function buildRoll(t) {
  const sc = h('div', { class: 'pr-scroll' }), spacer = h('div', { class: 'pr-spacer' }), cv = h('canvas');
  sc.append(cv, spacer); body.append(sc);
  ed.cv = cv; ed.scroller = sc; ed.spacer = spacer; ed.track = t;
  resizeRoll(t, true);
  sc.addEventListener('scroll', () => drawRoll());
  new ResizeObserver(() => { if (ed.cv === cv) resizeRoll(t); }).observe(sc);
  cv.addEventListener('pointerdown', e => rollDown(e, t));
  cv.addEventListener('pointermove', e => rollMove(e, t));
  cv.addEventListener('pointerup', e => rollUp(e, t));
  cv.addEventListener('pointercancel', e => rollUp(e, t));
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('dblclick', e => { const n = hitNote(e, t); if (n) { const pat = curPat(t); app.store.change(() => (pat.notes = pat.notes.filter(x => x !== n)), 'notes'); ed.sel.delete(n); drawRoll(); } });
  cv.addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); ed.sw = clamp(ed.sw * (e.deltaY < 0 ? 1.15 : 0.87), 8, 60); resizeRoll(t); } }, { passive: false });
}
function resizeRoll(t, first) {
  const sc = ed.scroller; if (!sc) return; const pat = curPat(t), steps = pat.bars * 16;
  const W = PR.KW + steps * ed.sw + 40, H = PR.RUL + (PR.HI - PR.LO + 1) * ed.rh;
  ed.spacer.style.width = W + 'px'; ed.spacer.style.height = H + 'px';
  const dpr = devicePixelRatio || 1, vw = sc.clientWidth, vh = sc.clientHeight;
  ed.cv.style.width = vw + 'px'; ed.cv.style.height = vh + 'px'; ed.cv.width = vw * dpr; ed.cv.height = vh * dpr;
  ed.cv.style.marginBottom = -vh + 'px';
  if (first) {
    const ps = pat.notes.map(n => n.p), mid = ps.length ? (Math.min(...ps) + Math.max(...ps)) / 2 : 62;
    sc.scrollTop = PR.RUL + (PR.HI - mid) * ed.rh - vh / 2;
  }
  drawRoll();
}
const nx = s => PR.KW + s * ed.sw - ed.scroller.scrollLeft;
const ny = p => PR.RUL + (PR.HI - p) * ed.rh - ed.scroller.scrollTop;
const isBlack = p => [1, 3, 6, 8, 10].includes(p % 12);

export function drawRoll(playStep = null) {
  const cv = ed.cv; if (!cv || !cv.isConnected) return;
  const t = ed.track, pat = curPat(t), p = app.store.p, g = cv.getContext('2d'), dpr = devicePixelRatio || 1;
  const W = cv.width / dpr, H = cv.height / dpr, steps = pat.bars * 16;
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#0d0f14'; g.fillRect(0, 0, W, H);
  const pTop = Math.min(PR.HI, PR.HI - Math.floor((ed.scroller.scrollTop) / ed.rh)), pBot = Math.max(PR.LO, pTop - Math.ceil(H / ed.rh) - 1);
  for (let m = pTop; m >= pBot; m--) {
    const y = ny(m); const insc = inScale(m, p.key, p.scale);
    g.fillStyle = isBlack(m) ? '#0b0c11' : '#12141b'; if (!insc) g.fillStyle = '#0a0b0f'; if ((m - p.key) % 12 === 0) g.fillStyle = '#1a1620';
    g.fillRect(PR.KW, y, W, ed.rh); g.fillStyle = '#1b1e28'; g.fillRect(PR.KW, y + ed.rh - 1, W, 1);
  }
  const endX = nx(steps);
  for (let s2 = 0; s2 <= steps; s2 += ed.snap < 1 ? 1 : ed.snap) {
    const x = nx(s2); if (x < PR.KW - 1 || x > W) continue;
    g.fillStyle = s2 % 16 === 0 ? '#3a4052' : s2 % 4 === 0 ? '#262a37' : '#181b24'; g.fillRect(Math.round(x), PR.RUL, 1, H);
  }
  g.fillStyle = 'rgba(0,0,0,.5)'; if (endX < W) g.fillRect(endX, PR.RUL, W - endX, H);
  // notas
  for (const n of pat.notes) {
    const x = nx(n.s), y = ny(n.p), w = Math.max(3, n.l * ed.sw - 1);
    if (x + w < PR.KW || x > W || y < PR.RUL - ed.rh || y > H) continue;
    const sel = ed.sel.has(n);
    g.globalAlpha = 0.45 + n.v * 0.55; g.fillStyle = t.color; roundRect(g, x + 0.5, y + 1, w, ed.rh - 2, 3); g.fill(); g.globalAlpha = 1;
    if (sel) { g.strokeStyle = '#fff'; g.lineWidth = 1.6; roundRect(g, x + 0.5, y + 1, w, ed.rh - 2, 3); g.stroke(); }
    if (w > 34 && ed.rh >= 12) { g.fillStyle = 'rgba(0,0,0,.7)'; g.font = '600 9.5px Manrope, sans-serif'; g.fillText(noteName(n.p), x + 4, y + ed.rh - 4); }
  }
  if (ed.drag?.mode === 'band') { const b = ed.drag; g.strokeStyle = '#ffb547'; g.setLineDash([4, 3]); g.strokeRect(Math.min(b.x0, b.x1), Math.min(b.y0, b.y1), Math.abs(b.x1 - b.x0), Math.abs(b.y1 - b.y0)); g.setLineDash([]); }
  // teclado
  for (let m = pTop; m >= pBot; m--) {
    const y = ny(m); g.fillStyle = isBlack(m) ? '#1a1c22' : '#e9eaee'; g.fillRect(0, y, PR.KW - 2, ed.rh - 1);
    if (inScale(m, p.key, p.scale) && p.scale !== 'chromatic') { g.fillStyle = '#ff7a59'; g.fillRect(PR.KW - 5, y + 2, 3, ed.rh - 5); }
    if (m % 12 === 0 || ed.rh >= 16) { g.fillStyle = isBlack(m) ? '#888' : '#555'; g.font = (m % 12 === 0 ? '700 ' : '500 ') + '9.5px Manrope, sans-serif'; g.fillText(noteName(m), 5, y + ed.rh - 4); }
  }
  // regla
  g.fillStyle = '#14161d'; g.fillRect(0, 0, W, PR.RUL); g.fillStyle = '#262a36'; g.fillRect(0, PR.RUL - 1, W, 1);
  g.font = '600 10.5px JetBrains Mono, monospace';
  for (let b = 0; b < pat.bars; b++) { const x = nx(b * 16); if (x > W) break; g.fillStyle = '#8d93a5'; g.fillText(String(b + 1), x + 4, 16); for (let q = 1; q < 4; q++) { const xq = nx(b * 16 + q * 4); g.fillStyle = '#3a4052'; g.fillRect(xq, PR.RUL - 6, 1, 6); } }
  g.fillStyle = '#14161d'; g.fillRect(0, 0, PR.KW, PR.RUL);
  if (playStep != null) { const x = nx(playStep); if (x >= PR.KW) { g.fillStyle = '#fff'; g.fillRect(x, 0, 2, H); } }
}
function roundRect(g, x, y, w, h0, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h0, r); g.arcTo(x + w, y + h0, x, y + h0, r); g.arcTo(x, y + h0, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

function pos(e) { const r = ed.cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
function hitNote(e, t) {
  const { x, y } = pos(e), pat = curPat(t);
  for (let i = pat.notes.length - 1; i >= 0; i--) { const n = pat.notes[i], nx0 = nx(n.s), ny0 = ny(n.p); if (x >= nx0 && x <= nx0 + Math.max(4, n.l * ed.sw) && y >= ny0 && y < ny0 + ed.rh) return n; }
  return null;
}
function pitchAt(y) { return clamp(PR.HI - Math.floor((y - PR.RUL + ed.scroller.scrollTop) / ed.rh), PR.LO, PR.HI); }
function stepAt(x) { return (x - PR.KW + ed.scroller.scrollLeft) / ed.sw; }
function chordFrom(root, size) {
  const p = app.store.p, iv = (SCALES[p.scale]?.iv.length === 7 ? SCALES[p.scale].iv : SCALES.major.iv), list = [];
  for (let m = 12; m < 120; m++) if (iv.includes((((m - p.key) % 12) + 12) % 12)) list.push(m);
  let i = list.indexOf(snapToScale(root, p.key, p.scale === 'chromatic' ? 'major' : p.scale)); if (i < 0) i = 0;
  return Array.from({ length: size }, (_, k) => list[i + k * 2]).filter(m => m <= PR.HI);
}

function rollDown(e, t) {
  const { x, y } = pos(e), pat = curPat(t), s = app.store;
  ed.cv.setPointerCapture(e.pointerId);
  if (y < PR.RUL) return;
  if (x < PR.KW) { const m = pitchAt(y); app.engine.noteOn(t, m, 0.8); ed.drag = { mode: 'key', m }; return; }
  const n = hitNote(e, t);
  if (n) {
    if (e.button === 2) { s.change(() => (pat.notes = pat.notes.filter(k => k !== n)), 'notes'); ed.sel.delete(n); drawRoll(); return; }
    if (e.shiftKey || e.ctrlKey || e.metaKey) { if (ed.sel.has(n)) ed.sel.delete(n); else ed.sel.add(n); }
    else if (!ed.sel.has(n)) { ed.sel.clear(); ed.sel.add(n); }
    const right = nx(n.s) + n.l * ed.sw;
    const mode = x > right - Math.min(8, n.l * ed.sw / 3) ? 'resize' : 'move';
    if (e.altKey && mode === 'move') { const copies = [...ed.sel].map(k => ({ ...k })); pat.notes.push(...copies); ed.sel = new Set(copies); }
    ed.drag = { mode, x0: x, y0: y, orig: [...ed.sel].map(k => [k, k.s, k.p, k.l]), moved: false, lastP: n.p };
    app.engine.preview(t, n.p, 0.25, n.v);
    drawRoll(); return;
  }
  if (e.shiftKey) { ed.drag = { mode: 'band', x0: x, y0: y, x1: x, y1: y }; return; }
  ed.sel.clear();
  let m = pitchAt(y); if (ed.scaleLock) m = snapToScale(m, s.p.key, s.p.scale);
  const st = Math.floor(stepAt(x) / ed.snap) * ed.snap; if (st < 0 || st >= pat.bars * 16) return;
  const pitches = ed.mode === 'note' ? [m] : chordFrom(m, ed.mode === 'chord4' ? 4 : 3);
  const created = pitches.map(pp => ({ p: pp, s: st, l: Math.min(ed.lastLen, pat.bars * 16 - st), v: 0.8 }));
  pat.notes.push(...created); created.forEach(k => ed.sel.add(k));
  pitches.forEach(pp => app.engine.preview(t, pp, 0.3));
  ed.drag = { mode: 'resize', x0: x, y0: y, orig: created.map(k => [k, k.s, k.p, k.l]), moved: true, created: true };
  s.emit('notes'); drawRoll();
}
function rollMove(e, t) {
  const d = ed.drag, { x, y } = pos(e);
  if (!d) { const n = hitNote(e, t); ed.cv.style.cursor = x < PR.KW ? 'pointer' : n ? (x > nx(n.s) + n.l * ed.sw - Math.min(8, n.l * ed.sw / 3) ? 'ew-resize' : 'grab') : 'crosshair'; return; }
  const pat = curPat(t), s = app.store, steps = pat.bars * 16;
  if (d.mode === 'key') { const m = pitchAt(y); if (m !== d.m) { app.engine.noteOff(t, d.m); app.engine.noteOn(t, m, 0.8); d.m = m; } return; }
  if (d.mode === 'band') {
    d.x1 = x; d.y1 = y; ed.sel.clear();
    const sa = stepAt(Math.min(d.x0, x)), sb = stepAt(Math.max(d.x0, x)), pa = pitchAt(Math.max(d.y0, y)), pb = pitchAt(Math.min(d.y0, y));
    for (const n of pat.notes) if (n.s + n.l > sa && n.s < sb && n.p >= pa && n.p <= pb) ed.sel.add(n);
    drawRoll(); return;
  }
  const dx = (x - d.x0) / ed.sw, dyRows = Math.round((d.y0 - y) / ed.rh);
  if (d.mode === 'move') {
    const ds = Math.round(dx / ed.snap) * ed.snap; if (!ds && !dyRows && !d.moved) return; d.moved = true;
    for (const [n, s0, p0, l0] of d.orig) { n.s = clamp(s0 + ds, 0, steps - Math.min(l0, steps)); let pp = clamp(p0 + dyRows, PR.LO, PR.HI); if (ed.scaleLock) pp = snapToScale(pp, s.p.key, s.p.scale); n.p = pp; }
    const lead = d.orig[0][0]; if (lead.p !== d.lastP) { d.lastP = lead.p; app.engine.preview(t, lead.p, 0.2, lead.v); }
  } else {
    for (const [n, , , l0] of d.orig) n.l = clamp(Math.round((l0 + dx) / ed.snap) * ed.snap, ed.snap, steps - n.s);
    d.moved = true;
  }
  drawRoll();
}
function rollUp(e, t) {
  const d = ed.drag; ed.drag = null; if (!d) return;
  if (d.mode === 'key') { app.engine.noteOff(t, d.m); return; }
  if (d.mode === 'band') { drawRoll(); return; }
  if (d.mode === 'resize' && d.orig.length) ed.lastLen = d.orig[0][0].l;
  if (d.moved || d.created) app.store.commit();
  drawRoll(); app.notesChanged?.();
}

export function editorKey(e) {
  const t = app.store.track; if (!t || !ed.cv || t.type !== 'synth') return false;
  const pat = curPat(t), s = app.store;
  if ((e.key === 'Delete' || e.key === 'Backspace') && ed.sel.size) { s.change(() => (pat.notes = pat.notes.filter(n => !ed.sel.has(n))), 'notes'); ed.sel.clear(); drawRoll(); return true; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') { ed.sel = new Set(pat.notes); drawRoll(); return true; }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') { duplicateSel(t); return true; }
  if (ed.sel.size && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
    const ns = [...ed.sel];
    s.change(() => ns.forEach(n => {
      if (e.key === 'ArrowUp') n.p = clamp(n.p + (e.shiftKey ? 12 : 1), PR.LO, PR.HI);
      if (e.key === 'ArrowDown') n.p = clamp(n.p - (e.shiftKey ? 12 : 1), PR.LO, PR.HI);
      if (e.key === 'ArrowLeft') n.s = Math.max(0, n.s - ed.snap);
      if (e.key === 'ArrowRight') n.s = Math.min(pat.bars * 16 - n.l, n.s + ed.snap);
    }), 'notes');
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') app.engine.preview(t, ns[0].p, 0.2);
    drawRoll(); return true;
  }
  return false;
}

// grabación desde el teclado (notas tocadas en directo)
export function recordedNote(t, midi, startStep, endStep) {
  const s = app.store, bar = Math.floor(startStep / 16), clip = clipAt(t, bar); if (!clip) return false;
  const pat = t.patterns[clip.pat], q = ed.snap, local = Math.round((startStep - clip.start * 16) / q) * q;
  if (local < 0 || local >= pat.bars * 16) return false;
  pat.notes.push({ p: midi, s: local, l: Math.max(q, Math.round((endStep - startStep) / q) * q), v: 0.8 });
  s.commit(); s.emit('notes'); drawRoll(); return true;
}

// ---------------- rejilla de batería / sampler ----------------
function gridToolbar(t, pat, bar) {
  const s = app.store;
  if (t.type === 'drums') {
    bar.append(h('select', { title: 'Kit', onchange: e => { s.change(() => (t.kit = e.target.value)); app.engine.preview(t, 0); } }, ...Object.entries(KITS).map(([id, k]) => h('option', { value: id, selected: id === t.kit }, k.name))));
    bar.append(h('button', { class: 'btn small', onclick: e => {
      const items = [{ header: 'Poner el ritmo de un estilo' }];
      const groups = {}; for (const [id, g] of Object.entries(GENRES)) (groups[g.group || 'Otros'] ||= []).push([id, g]);
      for (const [gname, list] of Object.entries(groups)) { items.push({ header: gname }); for (const [id, g] of list) for (const v of ['A', 'B', 'C']) if (v === 'A' || v === 'C') items.push({ icon: g.emoji, label: g.name + (v === 'C' ? ' · redoble' : ''), run: () => { const one = drumPattern(g.drums[v], { rolls: g.rolls && v !== 'B' }); s.change(() => { pat.notes = []; for (let b = 0; b < pat.bars; b++) one.forEach(n => pat.notes.push({ ...n, s: n.s + b * 16 })); t.kit = g.kit; }); renderEditor(); } }); }
      menu(e.currentTarget, items);
    } }, '🥁 Ritmos de estilos ▾'));
  } else {
    bar.append(h('select', { onchange: e => s.change(() => (t.audioId = e.target.value || null)) }, h('option', { value: '' }, '— Audio —'), ...s.p.assets.map(a => h('option', { value: a.id, selected: a.id === t.audioId }, a.name))));
    bar.append(h('select', { onchange: e => s.change(() => (t.slices = +e.target.value)) }, ...[4, 8, 16, 32].map(n => h('option', { value: n, selected: n === t.slices }, n + ' trozos'))));
    bar.append(h('button', { class: 'btn small', title: 'Coloca los trozos en orden, uno por paso', onclick: () => s.change(() => { pat.notes = []; const per = Math.max(1, Math.floor(pat.bars * 16 / t.slices)); for (let i = 0; i < t.slices && i * per < pat.bars * 16; i++) pat.notes.push({ p: i, s: i * per, l: per, v: 0.85 }); }) }, 'En orden'),
      h('button', { class: 'btn small', title: 'Reordena los trozos al azar (estilo remix)', onclick: () => s.change(() => { pat.notes = []; for (let st = 0; st < pat.bars * 16; st += Math.random() < 0.3 ? 1 : 2) pat.notes.push({ p: Math.floor(Math.random() * t.slices), s: st, l: 2, v: 0.8 }); }) }, '🎲 Al azar'));
  }
  bar.append(h('button', { class: 'btn small', onclick: () => s.change(() => pat.notes.forEach(n => (n.v = clamp(0.85 + (Math.random() - 0.5) * 0.3, 0.4, 1)))) }, 'Humanizar'),
    h('button', { class: 'btn small danger', onclick: () => s.change(() => (pat.notes = [])) }, 'Vaciar'));
}

function buildGrid(t) {
  const s = app.store, pat = curPat(t), steps = pat.bars * 16;
  const rows = t.type === 'drums' ? DRUM_ROWS.map((n, i) => [i, n]) : Array.from({ length: t.slices }, (_, i) => [i, 'Trozo ' + (i + 1)]);
  const wrap = h('div', { class: 'dgrid' }); ed.cells = [];
  if (t.type === 'sampler' && !t.audioId) wrap.append(h('p', { class: 'muted' }, 'Elige arriba el audio que quieres trocear (o impórtalo en «Cover y Remix»).'));
  for (const [ri, name] of rows) {
    const cellsBox = h('div', { class: 'cells' }), row = h('div', { class: 'drow' },
      h('div', { class: 'dname' }, h('button', { class: 'pv', onpointerdown: () => app.engine.noteOn(t, ri, 0.9) }, name),
        h('button', { class: 'rowmenu', title: 'Rellenar fila', onclick: e => rowMenu(e.currentTarget, t, pat, ri) }, '⋯')), cellsBox);
    for (let b = 0; b < steps / 4; b++) {
      const beat = h('div', { class: 'beat' });
      for (let k = 0; k < 4; k++) {
        const st = b * 4 + k, cell = h('button', { class: 'cell', style: { '--c': t.color }, 'aria-label': name + ' paso ' + (st + 1) });
        paintCell(cell, pat, ri, st);
        let lp = null;
        cell.addEventListener('pointerdown', e => {
          if (e.button === 2 || e.shiftKey) { accent(t, pat, ri, st, cell); return; }
          lp = setTimeout(() => { lp = 'done'; accent(t, pat, ri, st, cell); }, 450);
        });
        cell.addEventListener('pointerup', () => { if (lp === 'done') { lp = null; return; } clearTimeout(lp); lp = null; toggle(t, pat, ri, st, cell); });
        cell.addEventListener('pointerleave', () => { if (lp && lp !== 'done') { clearTimeout(lp); lp = null; } });
        cell.addEventListener('contextmenu', e => e.preventDefault());
        beat.append(cell); (ed.cells[st] ||= []).push(cell);
      }
      cellsBox.append(beat);
    }
    wrap.append(row);
  }
  wrap.append(h('p', { class: 'muted small', style: { marginTop: '14px' } }, 'Toca una casilla para poner o quitar un golpe. Mantén pulsado (o Mayús + clic) para hacerlo más suave. Cada grupo de 4 casillas es un pulso.'));
  body.append(wrap);
}
function paintCell(cell, pat, ri, st) {
  const n = pat.notes.find(x => x.p === ri && x.s === st), half = pat.notes.some(x => x.p === ri && x.s === st + 0.5);
  cell.classList.toggle('on', !!n); cell.classList.toggle('soft', !!n && n.v < 0.6); cell.classList.toggle('half', half);
}
function toggle(t, pat, ri, st, cell) {
  const s = app.store, i = pat.notes.findIndex(x => x.p === ri && x.s === st);
  s.change(() => { if (i >= 0) pat.notes.splice(i, 1); else pat.notes.push({ p: ri, s: st, l: 1, v: 0.85 }); }, 'notes');
  if (i < 0) app.engine.noteOn(t, ri, 0.85);
  paintCell(cell, pat, ri, st);
}
function accent(t, pat, ri, st, cell) {
  const s = app.store, n = pat.notes.find(x => x.p === ri && x.s === st);
  s.change(() => { if (n) n.v = n.v < 0.6 ? 0.85 : 0.45; else pat.notes.push({ p: ri, s: st, l: 1, v: 0.45 }); }, 'notes');
  app.engine.noteOn(t, ri, n ? n.v : 0.45); paintCell(cell, pat, ri, st);
}
function rowMenu(anchor, t, pat, ri) {
  const s = app.store, steps = pat.bars * 16;
  const fill = every => s.change(() => { pat.notes = pat.notes.filter(n => n.p !== ri); for (let st = 0; st < steps; st += every) pat.notes.push({ p: ri, s: st, l: 1, v: 0.85 }); }, 'notes');
  menu(anchor, [
    { label: 'Cada pulso (negras)', run: () => { fill(4); renderEditor(); } },
    { label: 'Cada corchea', run: () => { fill(2); renderEditor(); } },
    { label: 'Cada semicorchea', run: () => { fill(1); renderEditor(); } },
    { label: 'A contratiempo', run: () => { s.change(() => { pat.notes = pat.notes.filter(n => n.p !== ri); for (let st = 2; st < steps; st += 4) pat.notes.push({ p: ri, s: st, l: 1, v: 0.85 }); }); renderEditor(); } },
    { label: 'Redoble al final', run: () => { s.change(() => { for (let k = 0; k < 8; k++) pat.notes.push({ p: ri, s: steps - 4 + k * 0.5, l: 0.5, v: 0.4 + k * 0.07 }); }); renderEditor(); } },
    { label: 'Aleatorio', run: () => { s.change(() => { pat.notes = pat.notes.filter(n => n.p !== ri); for (let st = 0; st < steps; st++) if (Math.random() < 0.25) pat.notes.push({ p: ri, s: st, l: 1, v: 0.5 + Math.random() * 0.45 }); }); renderEditor(); } },
    '-', { label: 'Vaciar fila', run: () => { s.change(() => (pat.notes = pat.notes.filter(n => n.p !== ri))); renderEditor(); } },
  ]);
}

// ---------------- audio ----------------
function renderAudioEditor(t, bar) {
  const s = app.store, c = t.clips.find(x => x.id === s.ui.clip) || t.clips[0];
  if (!c) { body.append(h('div', { class: 'empty-hint' }, 'Esta pista de audio está vacía. Importa un archivo o graba con el micrófono.')); return; }
  const buf = s.assets.get(c.audioId), info = s.assetInfo(c.audioId);
  bar.append(h('span', { class: 'muted small' }, info?.name || ''), h('span', { class: 'grow' }),
    h('button', { class: 'btn small', onclick: () => buf && app.engine.auditionBuffer(buf, c.trimStart || 0) }, '▶ Escuchar'),
    h('button', { class: 'btn small', onclick: () => app.engine.stopAudition() }, '■'),
    h('button', { class: 'btn small primary', onclick: () => app.setView('audio', c.audioId) }, '🎛️ Herramientas de audio'));
  const cv = h('canvas', { class: 'wave-big' });
  const wrap = h('div', { class: 'audio-ed' }, cv,
    h('p', { class: 'muted small' }, 'La zona iluminada es la parte del audio que suena. Ajusta el recorte, la posición y los fundidos en el panel de la pista (vista «Canción»).'));
  body.append(wrap);
  requestAnimationFrame(() => {
    if (!buf) return; const dpr = devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext('2d'); g.scale(dpr, dpr); const pk = app.peaks(c.audioId, Math.floor(W));
    const a = (c.trimStart || 0) / buf.duration * W, z = (c.trimEnd > 0 ? c.trimEnd : buf.duration) / buf.duration * W;
    g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(a, 0, z - a, H);
    for (let x = 0; x < W; x++) { const v = Math.min(1, pk[x] * 1.3) * (H / 2 - 6); g.fillStyle = x >= a && x <= z ? t.color : '#3a3f4e'; g.fillRect(x, H / 2 - v, 1, Math.max(1, v * 2)); }
    g.fillStyle = '#8d93a5'; g.font = '600 11px JetBrains Mono, monospace';
    for (let sec = 0; sec < buf.duration; sec += buf.duration > 120 ? 30 : 10) { const x = sec / buf.duration * W; g.fillRect(x, H - 8, 1, 8); g.fillText(Math.floor(sec / 60) + ':' + String(Math.floor(sec % 60)).padStart(2, '0'), x + 3, H - 10); }
  });
}

export function tickEditor(step) {
  const t = app.store.track; if (!t || !t.patterns) return;
  const p = app.store.p, playing = app.engine.playing, bar = Math.floor(step / 16), clip = clipAt(t, bar);
  const local = playing && clip && clip.pat === t.curPat ? step - clip.start * 16 : null;
  if (ed.cv && (playing || ed.wasPlaying)) drawRoll(local);
  ed.wasPlaying = playing;
  if (ed.cells) {
    const cur = local == null ? -1 : Math.floor(local);
    if (ed.lastCol !== cur) { ed.cells[ed.lastCol]?.forEach(c => c.classList.remove('now')); ed.cells[cur]?.forEach(c => c.classList.add('now')); ed.lastCol = cur; }
  }
  void p; void barSec;
}
