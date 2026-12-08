// Vista «Componer con estilo»: crea canciones completas a partir de un estilo
import { h, NOTE_NAMES, SCALES, toast } from './util.js';
import { GENRES, generateSong } from './generator.js';
import { confirmBox } from './ui-common.js';
import { SYNTHS } from './instruments.js';

let app, root;
const st = { genre: 'pop', key: null, scale: null, bpm: null, length: 'normal', parts: { drums: true, bass: true, chords: true, lead: true, pad: true } };
export function initAssist(a) { app = a; root = document.getElementById('view-assist'); }

export function selectGenre(id) { st.genre = id; st.bpm = null; st.scale = null; }

export function renderAssist() {
  root.innerHTML = '';
  const g = GENRES[st.genre];
  const page = h('div', { class: 'page' },
    h('h2', {}, 'Componer con estilo'),
    h('p', { class: 'lead' }, 'Elige un estilo y Acorde crea una canción completa —batería, bajo, acordes, melodía y fondo— organizada en intro, estrofas y estribillos. Después puedes cambiar cualquier nota, instrumento o sección.'));
  const groups = {};
  for (const [id, x] of Object.entries(GENRES)) (groups[x.group || 'Otros'] ||= []).push([id, x]);
  const ORDER = ['Pop y urbana', 'Latina y española', 'Electrónica', 'Clásicos del groove'];
  for (const [name, list] of Object.entries(groups).sort((a, b) => ORDER.indexOf(a[0]) - ORDER.indexOf(b[0]))) {
    page.append(h('div', { class: 'section-title' }, name));
    page.append(h('div', { class: 'genres' }, ...list.map(([id, x]) => h('button', { class: 'genre' + (id === st.genre ? ' on' : ''), onclick: () => { selectGenre(id); renderAssist(); } },
      h('span', { class: 'em' }, x.emoji), h('b', {}, x.name), h('small', {}, x.desc + ' · ' + x.bpm + ' BPM')))));
  }
  const bpm = st.bpm ?? g.bpm, scale = st.scale ?? g.scale, key = st.key ?? app.store.p.key;
  const bpmLbl = h('b', {}, bpm + ' BPM');
  const opts = h('div', { class: 'opts' },
    h('label', { class: 'field' }, h('span', {}, 'Tonalidad'), h('select', { onchange: e => (st.key = +e.target.value) }, ...NOTE_NAMES.map((n, i) => h('option', { value: i, selected: i === key }, n)))),
    h('label', { class: 'field' }, h('span', {}, 'Escala'), h('select', { onchange: e => (st.scale = e.target.value) }, ...Object.entries(SCALES).filter(([k]) => k !== 'chromatic').map(([k, v]) => h('option', { value: k, selected: k === scale }, v.name)))),
    h('label', { class: 'field' }, h('span', {}, 'Tempo'), h('div', { class: 'row' }, h('input', { type: 'range', min: 50, max: 200, value: bpm, style: { flex: 1 }, oninput: e => { st.bpm = +e.target.value; bpmLbl.textContent = st.bpm + ' BPM'; } }), bpmLbl)),
    h('label', { class: 'field' }, h('span', {}, 'Duración'), h('select', { onchange: e => (st.length = e.target.value) },
      ...[['corta', 'Corta (≈16 compases)'], ['normal', 'Normal (≈40 compases)'], ['larga', 'Larga, con puente (≈56)']].map(([v, l]) => h('option', { value: v, selected: v === st.length }, l)))));
  const names = { drums: 'Batería', bass: 'Bajo · ' + (SYNTHS[g.ins.bass]?.name || ''), chords: 'Acordes · ' + (SYNTHS[g.ins.chords]?.name || '—'), lead: 'Melodía · ' + (SYNTHS[g.ins.lead]?.name || ''), pad: 'Fondo · ' + (SYNTHS[g.ins.pad]?.name || '—') };
  const checks = h('div', { class: 'checks' }, ...Object.keys(st.parts).filter(k => k === 'drums' || g.ins[k]).map(k => h('label', { class: 'check' },
    h('input', { type: 'checkbox', checked: st.parts[k], onchange: e => (st.parts[k] = e.target.checked) }), names[k])));
  page.append(h('div', { class: 'section-title' }, 'Ajustes de «' + g.name + '»'), opts,
    h('div', { class: 'section-title' }, 'Partes que se crean'), checks,
    h('div', { class: 'row', style: { marginTop: '22px' } },
      h('button', { class: 'btn primary big', onclick: () => create(false) }, '✨ Crear canción de ' + g.name),
      h('button', { class: 'btn big', title: 'Estilo, tonalidad y tempo al azar', onclick: () => surprise() }, '🎲 Sorpréndeme')),
    h('p', { class: 'muted small', style: { marginTop: '10px' } }, 'Cada vez que pulses se crea una canción distinta. La canción nueva se abre como proyecto aparte: no perderás lo que tenías.'));
  root.append(page);
}

async function create(fromSurprise) {
  const g = GENRES[st.genre], p = generateSong({ genre: st.genre, key: st.key ?? app.store.p.key, scale: st.scale ?? g.scale, bpm: st.bpm ?? g.bpm, length: st.length, parts: st.parts, seed: (Math.random() * 1e9) | 0 });
  if (app.store.p.tracks.length && !(await app.store.save().then(() => true))) return;
  await app.openProject(p, true);
  app.setView('song');
  toast((fromSurprise ? '🎲 ' : '✨ ') + 'Canción creada: ' + p.name + ' · acordes ' + (p.chords || []).join(' – ') + '. Pulsa ▶ para escucharla.');
}
function surprise() {
  const ids = Object.keys(GENRES); selectGenre(ids[Math.floor(Math.random() * ids.length)]);
  st.key = Math.floor(Math.random() * 12); create(true);
}
export { confirmBox };
