// Vista «Cover y Remix»: biblioteca de audio y herramientas de procesado
import { h, toast, NOTE_NAMES, SCALES, fmtTime, uid, clamp } from './util.js';
import { progressBox, modal, menu, confirmBox } from './ui-common.js';
import { tempoPitch, separate, analyze, extractMelody, reverseBuffer, normalizeBuffer } from './dsp.js';
import { newTrack, newPattern } from './state.js';
import { GENRES, drumPattern, bassPattern, chordsFor } from './generator.js';
import { SYNTHS } from './instruments.js';
import { barSec } from './engine.js';

let app, root, focusId = null;
export function initAudio(a) { app = a; root = document.getElementById('view-audio'); }
export function focusAsset(id) { focusId = id; }

const KIND = { import: 'Importado', vocals: 'Voz separada', inst: 'Instrumental', stretch: 'Tempo/tono', rec: 'Grabación', rev: 'Invertido', norm: 'Normalizado' };

export function renderAudio() {
  const s = app.store, p = s.p; root.innerHTML = '';
  const page = h('div', { class: 'page' },
    h('h2', {}, 'Cover y Remix'),
    h('p', { class: 'lead' }, 'Trae una canción (MP3, WAV, M4A, OGG o incluso un vídeo) y transfórmala: separa la voz del instrumental, cambia el tempo o el tono, saca la melodía en notas para tocarla con otro instrumento, trocéala para remezclar o graba tu propia voz encima.'));
  const drop = h('div', { class: 'drop', tabindex: 0, onclick: () => app.pickAudioFile(id => { focusId = id; renderAudio(); }), onkeydown: e => e.key === 'Enter' && drop.click() },
    h('b', {}, '📂 Arrastra aquí una canción o pulsa para elegirla'), h('span', { class: 'muted' }, 'El archivo se queda en tu dispositivo.'));
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', async e => { e.preventDefault(); drop.classList.remove('over'); for (const f of e.dataTransfer.files) { const id = await app.importFile(f); if (id) focusId = id; } renderAudio(); });
  page.append(drop);

  page.append(h('div', { class: 'section-title' }, 'Asistentes en un paso'));
  page.append(h('div', { class: 'cards' },
    wizard('🎤', 'Cover cantado (karaoke)', 'Quita la voz original, deja el instrumental en una pista y prepara una pista para grabar tu voz.', () => coverVocal()),
    wizard('🎹', 'Cover instrumental', 'Saca la melodía de la canción y créala como notas tocadas con el instrumento que elijas.', () => coverInstrumental()),
    wizard('🎛️', 'Remix', 'Ajusta la canción a otro tempo y estilo, y añade batería y bajo nuevos encima.', () => remixWizard()),
    wizard('✂️', 'Trocear (sampler)', 'Divide la canción en trozos y reordénalos con la rejilla para crear algo nuevo.', () => sliceWizard())));

  page.append(h('div', { class: 'section-title' }, 'Biblioteca de audio de este proyecto'));
  const lib = h('div', { class: 'lib' });
  if (!p.assets.length) lib.append(h('p', { class: 'muted' }, 'Aún no hay audios. Importa una canción o graba con el micrófono (botón ⏺).'));
  for (const a of [...p.assets].reverse()) lib.append(assetRow(a));
  page.append(lib);
  root.append(page);
  if (focusId) setTimeout(() => root.querySelector(`[data-asset="${focusId}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50);
}

function wizard(icon, title, text, run) {
  return h('div', { class: 'tool' }, h('h3', {}, h('span', { class: 'ico' }, icon), title), h('p', {}, text), h('div', {}, h('button', { class: 'btn primary small', onclick: run }, 'Empezar')));
}

function assetRow(a) {
  const s = app.store, buf = s.assets.get(a.id), cv = h('canvas');
  let playing = false;
  const playBtn = h('button', { class: 'play', title: 'Escuchar', 'aria-label': 'Escuchar ' + a.name, html: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg>' });
  playBtn.onclick = async () => {
    if (playing) { app.engine.stopAudition(); return; }
    if (!buf) return; const src = await app.engine.auditionBuffer(buf); playing = true;
    playBtn.innerHTML = '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12"/></svg>';
    src.onended = () => { playing = false; playBtn.innerHTML = '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg>'; };
  };
  const meta = [KIND[a.kind] || a.kind, fmtTime(a.dur || buf?.duration || 0)];
  if (a.bpm) meta.push(a.bpm + ' BPM'); if (a.key != null) meta.push('Tono: ' + NOTE_NAMES[a.key] + (a.scale === 'minor' ? ' menor' : ' mayor'));
  const row = h('div', { class: 'asset' + (focusId === a.id ? ' sel' : ''), 'data-asset': a.id }, playBtn,
    h('div', { style: { minWidth: 0 } }, h('div', { class: 'aname' }, a.name), h('div', { class: 'ameta' }, ...meta.map(m => h('span', {}, m))), cv),
    h('div', { class: 'row tight' },
      h('button', { class: 'btn small primary', onclick: () => { app.placeAudio(a.id); toast('Añadido a la canción como pista de audio.'); } }, '+ A la canción'),
      h('button', { class: 'btn small', onclick: e => toolsMenu(e.currentTarget, a) }, 'Herramientas ▾')));
  requestAnimationFrame(() => {
    if (!buf) return; const W = cv.clientWidth, H = 30, dpr = devicePixelRatio || 1; cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext('2d'); g.scale(dpr, dpr); g.fillStyle = '#ff9c7c'; const pk = app.peaks(a.id, Math.max(1, Math.floor(W)));
    for (let x = 0; x < W; x++) { const v = Math.min(1, pk[x] * 1.3) * (H / 2); g.fillRect(x, H / 2 - v, 1, Math.max(1, v * 2)); }
  });
  return row;
}

function toolsMenu(anchor, a) {
  menu(anchor, [
    { header: 'Analizar' }, { icon: '🔍', label: 'Detectar tempo (BPM) y tonalidad', run: () => doAnalyze(a) },
    { header: 'Transformar' },
    { icon: '🎤', label: 'Separar voz e instrumental', run: () => doSeparate(a) },
    { icon: '⏩', label: 'Cambiar tempo y tono…', run: () => tempoDialog(a) },
    { icon: '🎼', label: 'Sacar la melodía en notas', run: () => melodyDialog(a) },
    { icon: '✂️', label: 'Trocear en un sampler', run: () => makeSampler(a.id) },
    { icon: '↩️', label: 'Invertir (al revés)', run: () => quick(a, reverseBuffer, 'rev', ' (al revés)') },
    { icon: '📢', label: 'Normalizar volumen', run: () => quick(a, normalizeBuffer, 'norm', ' (normalizado)') },
    '-',
    { icon: '🎚️', label: 'Usar su tempo y tonalidad en el proyecto', disabled: !a.bpm, run: () => { app.store.change(p => { p.bpm = Math.round(a.bpm); if (a.key != null) { p.key = a.key; p.scale = a.scale; } }); app.refreshTransport(); toast('Proyecto ajustado a ' + Math.round(a.bpm) + ' BPM.'); } },
    { icon: '🗑️', label: 'Quitar de la biblioteca', run: async () => { if (await confirmBox('¿Quitar «' + a.name + '»?', 'Las pistas que lo usen se quedarán sin sonido.', 'Quitar', true)) app.store.change(p => (p.assets = p.assets.filter(x => x !== a))); } },
  ]);
}

async function withProgress(title, text, fn) {
  const pb = progressBox(title, text);
  try { return await fn(f => pb.set(f), pb); } catch (e) { console.error(e); toast(e.message || 'No se pudo procesar el audio.', 'error'); return null; } finally { pb.close(); }
}

async function quick(a, fn, kind, suffix) {
  const buf = app.store.assets.get(a.id); if (!buf) return;
  const id = await app.store.addAsset(fn(buf), a.name + suffix, kind, { bpm: a.bpm, key: a.key, scale: a.scale });
  focusId = id; renderAudio();
}

export async function doAnalyze(a, silent) {
  const buf = app.store.assets.get(a.id); if (!buf) return null;
  const r = await withProgress('Analizando «' + a.name + '»', 'Buscando el pulso y la tonalidad…', set => analyze(buf, set));
  if (!r) return null;
  app.store.change(() => Object.assign(a, { bpm: r.bpm, offset: r.offset, key: r.key, scale: r.scale }), 'assets');
  if (!silent) { toast(`Tempo: ${r.bpm} BPM · Tonalidad: ${NOTE_NAMES[r.key]} ${r.scale === 'minor' ? 'menor' : 'mayor'}`); renderAudio(); }
  return r;
}

export async function doSeparate(a, silent) {
  const buf = app.store.assets.get(a.id); if (!buf) return null;
  if (buf.numberOfChannels < 2) { toast('Este audio es mono: para separar la voz hace falta un archivo estéreo.', 'error'); return null; }
  const r = await withProgress('Separando voz e instrumental', 'Analizando la imagen estéreo de «' + a.name + '». Puede tardar un poco con canciones largas.', set => separate(buf, 0.7, set));
  if (!r) return null;
  const meta = { bpm: a.bpm, offset: a.offset, key: a.key, scale: a.scale };
  const inst = await app.store.addAsset(r.inst, a.name + ' · instrumental', 'inst', meta);
  const voc = await app.store.addAsset(r.vocals, a.name + ' · voz', 'vocals', meta);
  focusId = inst; if (!silent) { renderAudio(); toast('Listo: se han creado «instrumental» y «voz». La separación funciona mejor cuando la voz está en el centro de la mezcla.'); }
  return { inst, voc };
}

function tempoDialog(a) {
  const buf = app.store.assets.get(a.id), p = app.store.p; if (!buf) return;
  let speed = 1, semis = 0;
  const bpmInfo = h('span', { class: 'muted small' }), sp = h('input', { type: 'range', min: 0.5, max: 2, step: 0.01, value: 1, style: { width: '100%' } }), spL = h('b', {}, '100%');
  const se = h('input', { type: 'range', min: -12, max: 12, step: 1, value: 0, style: { width: '100%' } }), seL = h('b', {}, '0');
  const upd = () => { speed = +sp.value; semis = +se.value; spL.textContent = Math.round(speed * 100) + '%'; seL.textContent = (semis > 0 ? '+' : '') + semis + ' semitonos'; bpmInfo.textContent = a.bpm ? `${a.bpm} BPM → ${(a.bpm * speed).toFixed(1)} BPM` : 'Analiza el audio para ver su tempo en BPM.'; };
  sp.oninput = se.oninput = upd; upd();
  modal(close => [h('h2', {}, 'Cambiar tempo y tono'), h('p', { class: 'sub' }, 'Cambia la velocidad sin que la voz suene aguda, o sube y baja el tono sin cambiar la velocidad.'),
    h('div', { class: 'field' }, h('span', {}, 'Velocidad'), sp, h('div', { class: 'row' }, spL, bpmInfo)),
    a.bpm ? h('button', { class: 'btn small', style: { marginTop: '6px' }, onclick: () => { sp.value = clamp(p.bpm / a.bpm, 0.5, 2); upd(); } }, `Ajustar al tempo del proyecto (${p.bpm} BPM)`) : null,
    h('div', { class: 'field', style: { marginTop: '14px' } }, h('span', {}, 'Tono'), se, seL),
    h('div', { class: 'actions' }, h('button', { class: 'btn ghost', onclick: close }, 'Cancelar'),
      h('button', { class: 'btn primary', onclick: async () => {
        close(); const r = await withProgress('Cambiando tempo y tono', '', set => tempoPitch(buf, speed, semis, set)); if (!r) return;
        const id = await app.store.addAsset(r, a.name + ` (${Math.round(speed * 100)}%${semis ? (semis > 0 ? ' +' : ' ') + semis + 'st' : ''})`, 'stretch',
          { bpm: a.bpm ? Math.round(a.bpm * speed * 10) / 10 : undefined, offset: a.offset != null ? a.offset / speed : undefined, key: a.key != null ? (a.key + semis + 120) % 12 : undefined, scale: a.scale });
        focusId = id; renderAudio(); toast('Versión nueva creada en la biblioteca.');
      } }, 'Aplicar'))]);
}

function instrumentSelect(def) { return h('select', {}, ...Object.entries(SYNTHS).map(([id, x]) => h('option', { value: id, selected: id === def }, x.name))); }

function melodyDialog(a, after) {
  const sel = instrumentSelect('lead'), useVoc = h('input', { type: 'checkbox', checked: a.kind !== 'vocals' });
  modal(close => [h('h2', {}, 'Sacar la melodía en notas'), h('p', { class: 'sub' }, 'Acorde escucha el audio, detecta la nota principal en cada momento y la escribe en un piano roll. Funciona mejor con voces o instrumentos solistas.'),
    h('label', { class: 'field' }, h('span', {}, 'Instrumento para tocarla'), sel),
    a.kind !== 'vocals' ? h('label', { class: 'check', style: { marginTop: '12px' } }, useVoc, 'Separar primero la voz (más preciso en canciones completas)') : null,
    h('div', { class: 'actions' }, h('button', { class: 'btn ghost', onclick: close }, 'Cancelar'),
      h('button', { class: 'btn primary', onclick: async () => { close(); const r = await melodyToTrack(a, sel.value, a.kind !== 'vocals' && useVoc.checked); after?.(r); } }, 'Sacar melodía'))]);
}

async function melodyToTrack(a, preset, sepFirst) {
  const s = app.store; let src = a;
  if (!a.bpm) await doAnalyze(a, true);
  if (sepFirst) { const r = await doSeparate(a, true); if (r) src = s.assetInfo(r.voc); }
  const buf = s.assets.get(src.id); if (!buf) return null;
  const notes = await withProgress('Sacando la melodía', 'Detectando notas en «' + src.name + '»…', set => extractMelody(buf, { threshold: 0.15 }, set));
  if (!notes || !notes.length) { toast('No se encontró una melodía clara en este audio.', 'error'); return null; }
  const p = s.p, sd = 60 / p.bpm / 4, off = a.offset || 0;
  const t = newTrack('synth', { name: 'Melodía · ' + SYNTHS[preset].name, preset }, p.tracks.length);
  const totalSteps = Math.ceil((buf.duration) / sd), bars = Math.max(1, Math.ceil(totalSteps / 16)), patBars = Math.min(8, bars);
  t.patterns = [];
  // un patrón por cada bloque de 8 compases
  for (let b0 = 0; b0 < bars; b0 += patBars) {
    const pt = newPattern(t.patterns.length, patBars);
    for (const n of notes) {
      const st = Math.round((n.t - off) / sd * 2) / 2, len = Math.max(0.5, Math.round(n.d / sd * 2) / 2);
      if (st < b0 * 16 || st >= (b0 + patBars) * 16) continue;
      let m = n.midi; while (m < 48) m += 12; while (m > 96) m -= 12;
      pt.notes.push({ p: m, s: st - b0 * 16, l: Math.min(len, (b0 + patBars) * 16 - st), v: n.v });
    }
    t.patterns.push(pt); t.clips.push({ id: uid(), start: b0, pat: t.patterns.length - 1 });
  }
  t.curPat = 0; t.rev = 0.2;
  s.change(pp => { pp.tracks.push(t); pp.selTrack = t.id; pp.bars = Math.max(pp.bars, bars); });
  toast(notes.length + ' notas creadas en la pista «' + t.name + '». Cambia el instrumento cuando quieras.');
  return t;
}

export function makeSampler(audioId) {
  const s = app.store, a = s.assetInfo(audioId);
  const t = newTrack('sampler', { name: 'Sampler · ' + (a?.name || '').slice(0, 20), audioId, slices: 16 }, s.p.tracks.length);
  const pat = t.patterns[0]; pat.bars = 2;
  for (let i = 0; i < 16; i++) pat.notes.push({ p: i, s: i * 2, l: 2, v: 0.85 });
  t.clips.push({ id: uid(), start: 0, pat: 0 });
  s.change(p => { p.tracks.push(t); p.selTrack = t.id; });
  app.setView('editor'); toast('Sampler creado: cada fila es un trozo. Cámbialos de sitio para remezclar.');
}

// ---------- asistentes ----------
function chooseAsset(title, text, onPick, extra = []) {
  const s = app.store, list = s.p.assets.filter(a => s.assets.has(a.id) && a.kind !== 'vocals');
  modal(close => [h('h2', {}, title), h('p', { class: 'sub' }, text),
    list.length ? h('div', { class: 'plist' }, ...list.map(a => h('div', { class: 'pitem' }, h('div', { class: 'pn' }, h('b', {}, a.name), h('small', {}, fmtTime(a.dur || 0) + (a.bpm ? ' · ' + a.bpm + ' BPM' : ''))),
      h('button', { class: 'btn primary small', onclick: () => { close(); onPick(a); } }, 'Usar esta')))) : h('p', { class: 'muted' }, 'Todavía no has importado ninguna canción.'),
    ...extra,
    h('div', { class: 'actions' }, h('button', { class: 'btn ghost', onclick: close }, 'Cancelar'),
      h('button', { class: 'btn', onclick: () => { close(); app.pickAudioFile(id => onPick(app.store.assetInfo(id))); } }, '📂 Importar otra'))]);
}

function coverVocal() {
  chooseAsset('Cover cantado', 'Elige la canción original. Se quitará la voz, se ajustará el proyecto a su tempo y se creará una pista «Mi voz» lista para grabar.', async a => {
    const r0 = a.bpm ? a : await doAnalyze(a, true); if (!r0) return;
    const r = await doSeparate(a, true); if (!r) return;
    const s = app.store;
    s.change(p => { p.bpm = Math.round(a.bpm); p.key = a.key ?? p.key; p.scale = a.scale ?? p.scale; });
    app.placeAudio(r.inst, null, { name: 'Instrumental', alignBeat: true });
    const v = newTrack('audio', { name: 'Mi voz' }, s.p.tracks.length); v.rev = 0.22; v.dly = 0.08;
    const g = newTrack('audio', { name: 'Voz original (guía)' }, s.p.tracks.length + 1); g.vol = 0.35; g.mute = true;
    s.change(p => { p.tracks.push(g, v); p.selTrack = v.id; });
    app.placeAudio(r.voc, g.id, { alignBeat: true });
    s.change(p => (p.selTrack = v.id)); app.setView('song'); app.refreshTransport();
    modal(close => [h('h2', {}, '🎤 ¡Listo para cantar!'), h('ol', { class: 'steps' },
      h('li', {}, 'Ponte ', h('b', {}, 'auriculares'), ' (para que el micrófono no capte la música).'),
      h('li', {}, 'La pista ', h('b', {}, '«Voz original (guía)»'), ' está silenciada: quita la M si quieres oírla de referencia.'),
      h('li', {}, 'Coloca el cursor donde quieras empezar y pulsa ', h('b', {}, '⏺ Grabar'), '. Tendrás un compás de cuenta atrás.'),
      h('li', {}, 'Pulsa ', h('b', {}, '⏺'), ' otra vez para terminar. Tu toma aparece en «Mi voz».')),
      h('p', { class: 'muted small' }, `Tempo ${s.p.bpm} BPM · Tonalidad ${NOTE_NAMES[s.p.key]} ${SCALES[s.p.scale]?.name.toLowerCase() || ''}.`),
      h('div', { class: 'actions' }, h('button', { class: 'btn primary', onclick: close }, 'Entendido'))]);
  });
}

function coverInstrumental() {
  chooseAsset('Cover instrumental', 'Elige la canción. Se sacará su melodía y podrás tocarla con cualquier instrumento, sobre el instrumental original o sobre una base nueva.', a => {
    melodyDialog(a, async t => {
      if (!t) return; const s = app.store;
      s.change(p => { if (a.bpm) p.bpm = Math.round(a.bpm); if (a.key != null) { p.key = a.key; p.scale = a.scale; } });
      app.setView('song'); app.refreshTransport();
    });
  });
}

function remixWizard() {
  const gsel = h('select', {}, ...Object.entries(GENRES).map(([id, g]) => h('option', { value: id, selected: id === 'house' }, g.emoji + ' ' + g.name + ' (' + g.bpm + ' BPM)')));
  const keepVoc = h('input', { type: 'checkbox' });
  chooseAsset('Remix', 'Elige la canción que quieres remezclar y el estilo nuevo.', async a => {
    const s = app.store, gid = gsel.value, g = GENRES[gid];
    if (!a.bpm) { if (!(await doAnalyze(a, true))) return; }
    let srcId = a.id;
    if (keepVoc.checked) { const r = await doSeparate(a, true); if (r) srcId = r.voc; }
    const buf = s.assets.get(srcId), speed = g.bpm / a.bpm;
    const st = await withProgress('Ajustando al tempo de ' + g.name, `${a.bpm} → ${g.bpm} BPM`, set => tempoPitch(buf, speed, 0, set)); if (!st) return;
    const nid = await s.addAsset(st, a.name + ' · remix ' + g.name, 'stretch', { bpm: g.bpm, offset: (a.offset || 0) / speed, key: a.key, scale: a.scale });
    const key = a.key ?? 0, scale = a.scale || g.scale, bars = Math.ceil(st.duration / (60 / g.bpm * 4));
    s.change(p => { p.bpm = g.bpm; p.key = key; p.scale = scale; p.swing = g.swing || 0; p.bars = Math.max(p.bars, bars); });
    app.placeAudio(nid, null, { name: keepVoc.checked ? 'Voz (remix)' : 'Original (remix)', alignBeat: true });
    const d = newTrack('drums', { name: 'Batería ' + g.name, kit: g.kit }, s.p.tracks.length);
    d.patterns[0].notes = drumPattern(g.drums.A, { rolls: g.rolls }); d.patterns.push({ ...newPattern(1, 1), notes: drumPattern(g.drums.C, { rolls: g.rolls }) });
    for (let b = 0; b < bars; b++) d.clips.push({ id: uid(), start: b, pat: b % 8 === 7 ? 1 : 0 });
    const ch = chordsFor(key, scale, [0, 0, 0, 0], {});
    const bs = newTrack('synth', { name: 'Bajo ' + g.name, preset: g.ins.bass || 'bass', bars: 4 }, s.p.tracks.length + 1);
    bs.patterns[0].notes = bassPattern(ch, key, g.bassRh, { oct: g.bassOct, hold: g.bassHold, acid: g.bassAcid }); bs.vol = 0.6;
    for (let b = 0; b < bars; b += 4) bs.clips.push({ id: uid(), start: b, pat: 0 });
    s.change(p => { p.tracks.push(d, bs); p.selTrack = d.id; });
    app.setView('song'); app.refreshTransport();
    toast('Remix preparado a ' + g.bpm + ' BPM. El bajo toca la tónica: cámbialo en el Editor para seguir los acordes.');
  }, [h('label', { class: 'field', style: { marginTop: '12px' } }, h('span', {}, 'Estilo del remix'), gsel), h('label', { class: 'check', style: { marginTop: '10px' } }, keepVoc, 'Quedarme solo con la voz (acapella) sobre la base nueva')]);
}

function sliceWizard() { chooseAsset('Trocear en sampler', 'Elige el audio que quieres convertir en trozos tocables.', a => makeSampler(a.id)); }

export { barSec };
