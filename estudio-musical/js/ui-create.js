// Vista «Crear»: describe tu canción y créala (con IA en la nube o sin conexión)
import { h, toast, uid, fmtTime, download, safeName, rng, deepClone } from './util.js';
import { DB, newProject } from './state.js';
import { GENRES } from './generator.js';
import { interpret, cloudSong, cloudCreate, localSong, friendlyError } from './ai.js';
import { VOICES, ARRANGE, singVoice, lineSyllables } from './singer.js';
import { localLyrics } from './lyrics.js';
import { menu, confirmBox, promptBox, modal } from './ui-common.js';

let app, root, listEl;
const jobs = new Map();
const urls = new Map();
const f = {
  mode: localStorage.getItem('acorde-modo') || 'simple', engine: localStorage.getItem('acorde-motor2') || 'local', voice: localStorage.getItem('acorde-voz') || 'auto', second: localStorage.getItem('acorde-voz2') || 'auto', arrange: localStorage.getItem('acorde-arreglo') || 'coros',
  prompt: '', title: '', lyrics: '', style: '', instrumental: false, duration: 90, versions: 1,
};
let songs = [];

export async function initCreate(a) { app = a; localStorage.removeItem('acorde-hf-token'); root = document.getElementById('view-create'); songs = await DB.listSongs().catch(() => []); for (const s of songs) if (s.status === 'gen') { s.status = 'err'; s.err = 'Se interrumpió al cerrar la aplicación.'; } }

const EXAMPLES = [
  'Una salsa alegre sobre bailar en la playa, con voz femenina y mucho metal',
  'Balada triste de piano sobre alguien que se fue, voz masculina',
  'Reggaetón para la fiesta del sábado, con energía',
  'Pasodoble de banda para las fiestas del pueblo',
  'Rumba española con guitarras y palmas sobre el verano',
  'Música electrónica épica para entrenar, instrumental',
  'Bachata romántica con guitarra, voz masculina',
  'Ska con trompetas, alegre y rápido',
];
const CHIPS = ['pop', 'reggaeton', 'salsa', 'bachata', 'merengue', 'cumbia', 'rumba', 'pasodoble', 'ska', 'edm', 'house', 'techno', 'trance', 'trap', 'hiphop', 'rnb', 'balada', 'jazz', 'blues', 'reggae', 'lofi', 'disco', 'funk', 'afrobeats', 'bossa', 'dnb', 'dubstep'];

export function renderCreate() {
  root.innerHTML = '';
  const panel = h('div', { class: 'cpanel' });
  const seg = h('div', { class: 'seg wide' },
    h('button', { class: f.mode === 'simple' ? 'on' : '', onclick: () => { f.mode = 'simple'; localStorage.setItem('acorde-modo', 'simple'); renderCreate(); } }, 'Sencillo'),
    h('button', { class: f.mode === 'custom' ? 'on' : '', onclick: () => { f.mode = 'custom'; localStorage.setItem('acorde-modo', 'custom'); renderCreate(); } }, 'Personalizado'));
  panel.append(seg);

  const chips = target => h('div', { class: 'chips' }, ...CHIPS.map(id => h('button', { class: 'cchip', onclick: () => { const ta = panel.querySelector(target); const n = GENRES[id].name.toLowerCase(); ta.value = (ta.value.trim() ? ta.value.trim() + ', ' : '') + n; ta.dispatchEvent(new Event('input')); } }, GENRES[id].emoji + ' ' + GENRES[id].name)));
  if (f.mode === 'simple') {
    const ta = h('textarea', { id: 'cPrompt', rows: 5, maxlength: 400, placeholder: 'Describe la canción que quieres: estilo, tema, ambiente, voz…\nEj.: ' + EXAMPLES[Math.floor(Math.random() * EXAMPLES.length)], value: f.prompt, oninput: e => (f.prompt = e.target.value) });
    panel.append(h('label', { class: 'clabel' }, 'Describe tu canción'), ta,
      h('button', { class: 'linkbtn', onclick: () => { ta.value = f.prompt = EXAMPLES[Math.floor(Math.random() * EXAMPLES.length)]; } }, '🎲 Darme una idea'),
      chips('#cPrompt'));
  } else {
    const lyr = h('textarea', { id: 'cLyrics', rows: 10, placeholder: '[verse]\nEscribe aquí tu letra…\n\n[chorus]\nEl estribillo…', value: f.lyrics, oninput: e => (f.lyrics = e.target.value), disabled: f.instrumental });
    const sty = h('textarea', { id: 'cStyle', rows: 3, maxlength: 300, placeholder: 'Estilo de música: p. ej. salsa, alegre, trompetas, voz femenina', value: f.style, oninput: e => (f.style = e.target.value) });
    panel.append(
      h('label', { class: 'clabel' }, 'Título'), h('input', { type: 'text', value: f.title, placeholder: 'Ponle nombre (opcional)', oninput: e => (f.title = e.target.value) }),
      h('div', { class: 'clabel row' }, h('span', {}, 'Letra'), h('span', { class: 'grow' }),
        h('button', { class: 'linkbtn', disabled: f.instrumental, onclick: async e => { const b = e.currentTarget; b.textContent = 'Escribiendo…'; const r = await writeLyrics(f.style || f.title || 'una canción'); f.lyrics = r.lyrics; if (!f.title) f.title = r.title; renderCreate(); } }, '✨ Escribir letra por mí')),
      lyr,
      h('p', { class: 'hint' }, 'Usa [verse] para estrofas, [chorus] para el estribillo y [bridge] para el puente.'),
      h('label', { class: 'clabel' }, 'Estilo de música'), sty, chips('#cStyle'));
  }
  panel.append(h('div', { class: 'crow' },
    h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: f.instrumental, onchange: e => { f.instrumental = e.target.checked; if (f.mode === 'custom') renderCreate(); } }), h('span', {}), 'Instrumental (sin voz)'),
    h('label', { class: 'mini' }, 'Duración ', h('select', { onchange: e => (f.duration = +e.target.value) }, ...[[30, '30 s'], [60, '1 min'], [90, '1:30'], [120, '2 min'], [180, '3 min'], [240, '4 min']].map(([v, l]) => h('option', { value: v, selected: v === f.duration }, l))))));
  panel.append(h('div', { class: 'engine' },
    h('button', { class: 'eng' + (f.engine === 'local' ? ' on' : ''), onclick: () => { f.engine = 'local'; localStorage.setItem('acorde-motor2', 'local'); renderCreate(); } }, h('b', {}, '🎤 Cantantes Acorde'), h('small', {}, 'Gratis · sin conexión · 8 voces')),
    h('button', { class: 'eng' + (f.engine === 'cloud' ? ' on' : ''), onclick: () => { f.engine = 'cloud'; localStorage.setItem('acorde-motor2', 'cloud'); renderCreate(); } }, h('b', {}, '☁️ Voz IA en la nube'), h('small', {}, 'Gratis · más realista · con internet'))));
  if (f.engine === 'local' && !f.instrumental) panel.append(voicePicker());
  panel.append(h('div', { class: 'crow' }, h('label', { class: 'mini' }, 'Versiones ', h('select', { onchange: e => (f.versions = +e.target.value) }, ...[1, 2].map(n => h('option', { value: n, selected: n === f.versions }, n))))));
  panel.append(h('button', { class: 'btn primary big create-btn', onclick: () => create() }, '🎵 Crear'));

  listEl = h('div', { class: 'songs' });
  const side = h('div', { class: 'cside' }, h('div', { class: 'shead' }, h('h2', {}, 'Mis canciones'), h('span', { class: 'muted small' }, songs.length ? songs.length + (songs.length === 1 ? ' canción' : ' canciones') : '')), listEl);
  root.append(h('div', { class: 'create' }, panel, side));
  renderList();
}

const blobUrl = (k, b) => { if (!urls.has(k)) urls.set(k, URL.createObjectURL(b)); return urls.get(k); };
const singers = s => { if (!s.voices || s.instrumental) return ''; const v = s.voices, n = k => VOICES[k]?.name || k; return v.arrange === 'duo' ? n(v.main) + ' y ' + n(v.second) : n(v.main) + (v.arrange === 'coros' ? ' + coros' : v.arrange === 'coro' ? ' + coro' : ''); };

// ---------- selector de cantantes ----------
let demoSrc = null;
async function demoVoice(k) {
  const ctx = await app.engine.ensure(); try { demoSrc?.stop(); } catch (e) { /* */ }
  const V = VOICES[k], c = Math.round((V.lo + V.hi) / 2), sylL = lineSyllables('hola, así canto yo, la la la'), steps = [0, 0, 4, 2, 4, 2, 2, 7, 4, 2];
  const notes = [c - 3, c - 1, c, c + 2, c, c - 1, c + 4, c + 2, c, c - 3];
  let t = 0.15; const ev = sylL.map((syl, i) => { const d = i === sylL.length - 1 ? 0.9 : 0.24 + (steps[i] === 4 ? 0.12 : 0); const e = { t0: t, t1: t + d, midi: notes[i % notes.length], syl }; t += d + 0.02; return e; });
  const data = singVoice(ev, { voice: k, sr: ctx.sampleRate, dur: t + 0.4, seed: 7 });
  const b = ctx.createBuffer(1, data.length, ctx.sampleRate); b.copyToChannel(data, 0);
  const src = ctx.createBufferSource(), g = ctx.createGain(); g.gain.value = 0.7; src.buffer = b; src.connect(g).connect(ctx.destination); src.start(); demoSrc = src;
}
function voicePicker() {
  const chip = (k, slot) => {
    const on = (slot === 2 ? f.second : f.voice) === k;
    return h('button', { class: 'vchip' + (on ? ' on' : ''), title: k === 'auto' ? 'La app elige según el estilo' : VOICES[k].desc + ' · pulsa para oírla', onclick: () => {
      if (slot === 2) { f.second = k; localStorage.setItem('acorde-voz2', k); } else { f.voice = k; localStorage.setItem('acorde-voz', k); }
      renderCreate(); if (k !== 'auto') demoVoice(k);
    } }, k === 'auto' ? '✨ Automático' : h('span', {}, h('b', {}, VOICES[k].name), h('small', {}, VOICES[k].desc)));
  };
  const group = (slot) => h('div', { class: 'vgroups' },
    h('div', { class: 'vg' }, h('span', { class: 'vgh' }, '👩 Mujeres'), ...Object.keys(VOICES).filter(k => VOICES[k].g === 'f').map(k => chip(k, slot))),
    h('div', { class: 'vg' }, h('span', { class: 'vgh' }, '👨 Hombres'), ...Object.keys(VOICES).filter(k => VOICES[k].g === 'm').map(k => chip(k, slot))));
  return h('div', { class: 'voices' },
    h('div', { class: 'clabel row' }, h('span', {}, f.arrange === 'duo' ? 'Primera voz' : 'Cantante'), h('span', { class: 'grow' }), chip('auto', 1)),
    group(1),
    h('label', { class: 'mini' }, 'Arreglo de voces ', h('select', { onchange: e => { f.arrange = e.target.value; localStorage.setItem('acorde-arreglo', f.arrange); renderCreate(); } }, ...Object.entries(ARRANGE).map(([k, l]) => h('option', { value: k, selected: k === f.arrange }, l)))),
    f.arrange === 'duo' ? h('div', {}, h('div', { class: 'clabel row' }, h('span', {}, 'Segunda voz'), h('span', { class: 'grow' }), chip('auto', 2)), group(2)) : null);
}

async function writeLyrics(prompt) {
  return localLyrics(prompt, Date.now());
}

function renderList() {
  if (!listEl) return; listEl.innerHTML = '';
  if (!songs.length) listEl.append(h('div', { class: 'empty-songs' }, h('div', { class: 'big-em' }, '🎶'), h('b', {}, 'Aún no has creado canciones'), h('p', { class: 'muted' }, 'Describe una canción a la izquierda y pulsa «Crear». Aquí aparecerán todas, listas para escuchar y descargar.')));
  for (const s of songs) listEl.append(songCard(s));
}

export function coverArt(cv, seed, emoji) {
  const r = rng(seed), size = cv.width, g = cv.getContext('2d');
  const hue = r() * 360, h2 = hue + 40 + r() * 120;
  const gr = g.createLinearGradient(0, 0, size, size); gr.addColorStop(0, `hsl(${hue},75%,55%)`); gr.addColorStop(1, `hsl(${h2},70%,25%)`);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  for (let i = 0; i < 6; i++) { g.globalAlpha = 0.18 + r() * 0.2; g.fillStyle = `hsl(${hue + r() * 180},90%,${50 + r() * 30}%)`; g.beginPath(); g.arc(r() * size, r() * size, size * (0.1 + r() * 0.4), 0, 7); g.fill(); }
  g.globalAlpha = 0.35; g.strokeStyle = '#fff'; g.lineWidth = size / 60;
  g.beginPath(); for (let x = 0; x <= size; x += 2) { const y = size * 0.72 + Math.sin(x / size * 9 + seed) * size * 0.06 * Math.sin(x / size * 3); x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
  g.globalAlpha = 1; g.font = `${size * 0.36}px system-ui, "Apple Color Emoji", "Segoe UI Emoji"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji || '🎵', size / 2, size * 0.42);
}

function songCard(s) {
  const cv = s.cover ? h('img', { class: 'cover', src: blobUrl(s.id + ':c', s.cover), alt: '' }) : h('canvas', { width: 160, height: 160, class: 'cover' }); if (!s.cover) coverArt(cv, s.seed, GENRES[s.genre]?.emoji);
  const job = jobs.get(s.id);
  const status = h('div', { class: 'sstatus' });
  if (s.status === 'gen') {
    const bar = h('i', { style: { width: Math.round((job?.p || 0.02) * 100) + '%' } });
    status.append(h('div', { class: 'progress small' }, bar), h('span', { class: 'muted small', 'data-jt': s.id }, job?.t || 'Creando…'), h('button', { class: 'linkbtn', onclick: () => job?.ctrl.abort() }, 'Cancelar'));
  } else if (s.status === 'err') {
    status.append(h('span', { class: 'err small' }, '⚠️ ' + (s.err || 'No se pudo crear')), h('div', { class: 'row tight' },
      h('button', { class: 'btn small', onclick: () => run(s, 'cloud') }, 'Reintentar'),
      h('button', { class: 'btn small', onclick: () => run(s, 'local') }, '⚡ Hacerla sin conexión')));
  }
  const ready = s.status === 'ok';
  const card = h('div', { class: 'scard' + (app.player?.cur === s.id ? ' cur' : ''), 'data-song': s.id },
    h('div', { class: 'cwrap', onclick: () => ready && app.player.play(s) }, cv, ready ? h('span', { class: 'pbtn', html: '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg>' }) : null),
    h('div', { class: 'sinfo' },
      h('div', { class: 'stitle' }, s.title || 'Sin título', s.instrumental ? h('span', { class: 'tag' }, 'instrumental') : h('span', { class: 'tag ai' }, 'con voz')),
      h('div', { class: 'sstyle' }, [GENRES[s.genre]?.name, singers(s), (s.prompt || s.tags || '').slice(0, 90)].filter(Boolean).join(' · ')),
      ready ? h('div', { class: 'smeta' }, fmtTime(s.dur || 0) + ' · ' + new Date(s.created).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })) : null,
      status),
    h('div', { class: 'sacts' },
      h('button', { class: 'ibtn' + (s.fav ? ' fav' : ''), title: 'Me gusta', onclick: async () => { s.fav = !s.fav; await DB.putSong(s); renderList(); } }, s.fav ? '♥' : '♡'),
      ready ? h('button', { class: 'ibtn', title: 'Descargar', onclick: () => download(s.blob, safeName(s.title) + (s.blob.type.includes('mpeg') ? '.mp3' : '.wav')), html: '<svg viewBox="0 0 24 24"><path d="M12 3v11m0 0-4-4m4 4 4-4M4 17v3h16v-3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' }) : null,
      h('button', { class: 'ibtn', title: 'Más', onclick: e => songMenu(e.currentTarget, s) }, '⋯')));
  return card;
}

function songMenu(anchor, s) {
  const ready = s.status === 'ok';
  menu(anchor, [
    { icon: '🎛️', label: 'Abrir en el estudio (editar, remix, cover)', disabled: !ready, run: () => openInStudio(s) },
    { icon: '📝', label: 'Ver letra y estilo', run: () => modal(close => [h('button', { class: 'ibtn close', onclick: close }, '×'), h('h2', {}, s.title), h('p', { class: 'sub' }, s.tags || ''), h('pre', { class: 'lyrics' }, s.lyrics || '(instrumental)'),
      h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => { close(); reuse(s); } }, 'Usar como base'), h('button', { class: 'btn primary', onclick: close }, 'Cerrar'))]) },
    { icon: '🔁', label: 'Crear otra versión', run: () => { const n = newSongFrom(s); run(n, s.engine); } },
    { icon: '✏️', label: 'Renombrar', run: async () => { const n = await promptBox('Título de la canción', s.title); if (n) { s.title = n; await DB.putSong(s); renderList(); } } },
    '-',
    { icon: '🗑️', label: 'Borrar', run: async () => { if (await confirmBox('¿Borrar «' + s.title + '»?', 'Se eliminará de tu biblioteca.', 'Borrar', true)) { await DB.deleteSong(s.id); songs = songs.filter(x => x !== s); if (app.player.cur === s.id) app.player.close(); renderList(); } } },
  ]);
}

function reuse(s) {
  f.mode = 'custom'; f.title = s.title; f.lyrics = s.lyrics || ''; f.style = s.styleText || s.prompt || ''; f.instrumental = !!s.instrumental; renderCreate();
}
function newSongFrom(s) {
  const n = { ...s, id: uid(), seed: (Math.random() * 1e9) | 0, created: Date.now(), status: 'gen', blob: null, err: null, fav: false, title: s.title };
  songs.unshift(n); return n;
}

async function create() {
  const simple = f.mode === 'simple', text = simple ? f.prompt.trim() : (f.style.trim() || f.title.trim());
  if (!text && !(f.lyrics.trim())) { toast('Describe la canción o escribe una letra para empezar.'); return; }
  const it = interpret(text + ' ' + (simple ? '' : f.lyrics.slice(0, 200)), { instrumental: f.instrumental });
  let title = simple ? '' : f.title.trim(), lyrics = simple ? '' : f.lyrics.trim();
  const engine = f.engine;
  if (!f.instrumental && !lyrics && !(engine === 'cloud' && simple)) { const r = await writeLyrics(text); lyrics = r.lyrics; title = title || r.title; }
  if (!title) title = localLyrics(text, Date.now()).title;
  for (let v = 0; v < f.versions; v++) {
    const s = { id: uid(), title: f.versions > 1 ? title + ' (v' + (v + 1) + ')' : title, prompt: text, styleText: simple ? '' : f.style, tags: it.tags, genre: it.genre, bpm: it.bpm, lyrics: f.instrumental ? '' : lyrics, instrumental: f.instrumental, simple: simple && engine === 'cloud', voice: f.voice, second: f.second, arrange: f.arrange, duration: f.duration, seed: (Math.random() * 1e9) | 0, created: Date.now(), status: 'gen', engine };
    songs.unshift(s); run(s, engine);
  }
  renderList();
  if (innerWidth < 900) listEl?.scrollIntoView({ behavior: 'smooth' });
}

async function run(s, engine) {
  s.engine = engine; s.status = 'gen'; s.err = null;
  const ctrl = new AbortController(), job = { p: 0.02, t: engine === 'cloud' ? 'Conectando con la IA…' : 'Componiendo…', ctrl };
  jobs.set(s.id, job); await DB.putSong(stripForDb(s)); renderList();
  const upd = (p, t) => { job.p = p; if (t) job.t = t; const card = listEl?.querySelector(`[data-song="${s.id}"]`); if (card) { const i = card.querySelector('.progress i'); if (i) i.style.width = Math.round(p * 100) + '%'; const tt = card.querySelector('[data-jt]'); if (tt) tt.textContent = job.t; } };
  try {
    if (engine === 'cloud' && s.simple) {
      const r = await cloudCreate({ description: s.prompt, instrumental: s.instrumental, duration: s.duration, onProgress: upd, signal: ctrl.signal });
      s.blob = r.blob; s.dur = await durationOf(r.blob); if (r.cover) s.cover = r.cover;
      if (r.title) s.title = r.title; if (r.lyrics) s.lyrics = r.lyrics; if (r.tags) s.tags = r.tags;
    } else if (engine === 'cloud') {
      s.blob = await cloudSong({ tags: [s.styleText, s.tags].filter(Boolean).join(', ') + (s.instrumental ? ', instrumental' : ''), lyrics: s.instrumental ? '[Instrumental]' : s.lyrics, duration: s.duration, onProgress: upd, signal: ctrl.signal });
      s.dur = await durationOf(s.blob);
    } else {
      const auto = v => (v && v !== 'auto' ? v : null);
      const r = await localSong({ prompt: [s.prompt, s.styleText].filter(Boolean).join(' '), seed: s.seed, lyrics: s.lyrics, instrumental: s.instrumental, duration: s.duration, voice: auto(s.voice), second: auto(s.second), arrange: s.arrange, onProgress: upd });
      s.blob = r.blob; s.dur = r.duration; s.project = r.project; s.genre = r.genre; s.vocal = r.vocal || null; s.voices = r.voices || null;
    }
    s.status = 'ok';
    toast('🎵 «' + s.title + '» está lista');
  } catch (e) {
    console.error(e); s.status = 'err'; s.err = ctrl.signal.aborted ? 'Cancelada.' : (engine === 'cloud' ? friendlyError(e) : (e.message || 'Error'));
  } finally { jobs.delete(s.id); await DB.putSong(s).catch(e => console.warn(e)); renderList(); }
}
const stripForDb = s => ({ ...s });
async function durationOf(blob) { try { const ctx = await app.engine.ensure(); const b = await ctx.decodeAudioData(await blob.arrayBuffer()); return b.duration; } catch (e) { return 0; } }

async function openInStudio(s) {
  if (s.project) { const p = deepClone(s.project); p.id = uid(); p.name = s.title; await app.openProject(p, true);
    if (s.vocal) { const ctx = await app.engine.ensure(), vb = await ctx.decodeAudioData(await s.vocal.arrayBuffer()); const id = await app.store.addAsset(vb, 'Voces · ' + s.title, 'rec', {}); app.placeAudio(id, null, { name: 'Voces', start: 0 }); }
    app.setView('song'); toast('Abierta en el estudio: cambia lo que quieras.'); return; }
  const p = newProject(s.title); p.bpm = s.bpm || 110;
  await app.openProject(p, true);
  const ctx = await app.engine.ensure(), buf = await ctx.decodeAudioData(await s.blob.arrayBuffer());
  const id = await app.store.addAsset(buf, s.title, 'import', { bpm: s.bpm });
  app.placeAudio(id, null, { name: s.title, start: 0 });
  app.setView('audio', id);
  toast('Canción abierta en «Cover y Remix»: separa la voz, cambia el tono, trocéala o graba encima.');
}

// ---------------- reproductor inferior ----------------
export function makePlayer(el) {
  const audio = new Audio(); audio.preload = 'auto';
  const P = { cur: null, el, audio };
  const cv = h('canvas', { width: 96, height: 96, class: 'pcover' });
  const title = h('b', {}), sub = h('small', { class: 'muted' });
  const playB = h('button', { class: 'tbtn play', 'aria-label': 'Reproducir o pausar' });
  const seek = h('input', { type: 'range', min: 0, max: 1000, value: 0, class: 'pseek', 'aria-label': 'Posición' });
  const tcur = h('span', { class: 'ptime' }, '0:00'), tdur = h('span', { class: 'ptime' }, '0:00');
  const setIcon = () => (playB.innerHTML = audio.paused ? '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg>' : '<svg viewBox="0 0 24 24"><path d="M6 4h4.5v16H6zM13.5 4H18v16h-4.5z"/></svg>');
  playB.onclick = () => (audio.paused ? audio.play() : audio.pause());
  audio.onplay = audio.onpause = setIcon;
  audio.ontimeupdate = () => { if (!seek.matches(':active')) seek.value = audio.duration ? (audio.currentTime / audio.duration) * 1000 : 0; tcur.textContent = fmtTime(audio.currentTime); };
  audio.onloadedmetadata = () => (tdur.textContent = fmtTime(audio.duration));
  audio.onended = () => { const i = songs.findIndex(x => x.id === P.cur), nx = songs.slice(i + 1).find(x => x.status === 'ok'); if (nx) P.play(nx); };
  seek.oninput = () => { if (audio.duration) audio.currentTime = seek.value / 1000 * audio.duration; };
  el.append(h('div', { class: 'pinner' }, cv, h('div', { class: 'pmeta' }, title, sub), h('div', { class: 'pctrl' }, playB, h('div', { class: 'pbar' }, tcur, seek, tdur)),
    h('button', { class: 'ibtn', title: 'Cerrar', onclick: () => P.close() }, '×')));
  setIcon();
  P.play = s => {
    if (!s.blob) return; app.engine.stop(true);
    if (!urls.has(s.id)) urls.set(s.id, URL.createObjectURL(s.blob));
    if (P.cur !== s.id) { audio.src = urls.get(s.id); P.cur = s.id; if (s.cover) { const im = new Image(); im.onload = () => cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); im.src = blobUrl(s.id + ':c', s.cover); } else coverArt(cv, s.seed, GENRES[s.genre]?.emoji); title.textContent = s.title; sub.textContent = GENRES[s.genre]?.name || ''; }
    audio.play().catch(() => {}); el.classList.add('on'); document.body.classList.add('has-player');
    listEl?.querySelectorAll('.scard').forEach(c => c.classList.toggle('cur', c.dataset.song === s.id));
  };
  P.pause = () => audio.pause();
  P.close = () => { audio.pause(); el.classList.remove('on'); document.body.classList.remove('has-player'); P.cur = null; };
  return P;
}
