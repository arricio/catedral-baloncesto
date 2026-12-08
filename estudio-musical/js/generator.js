// Asistente de composición: estilos, acordes, bajos, ritmos y melodías
import { SCALES, NOTE_NAMES, rng, uid } from './util.js';
import { newProject, newTrack, newPattern } from './state.js';

const DR = { k: 0, s: 1, c: 2, h: 3, o: 4, t: 5, y: 6, p: 7 };

export const GENRES = {
  pop: { name: 'Pop', group: 'Pop y urbana', emoji: '🎤', desc: 'Pegadizo y luminoso', bpm: 108, scale: 'major', kit: 'acustica', prog: [[0, 4, 5, 3], [0, 5, 3, 4], [5, 3, 0, 4]],
    ins: { chords: 'piano', bass: 'bass', lead: 'pluck', pad: 'strings' }, chordRh: 'x..x..x.x..x..x.', bassRh: 'x.x.x.x.x.x.x.x.',
    drums: { A: { k: 'x.....x.x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' }, B: { k: 'x.......x.......', s: '....x.......x...', h: 'x...x...x...x...' }, C: { k: 'x.....x.x.......', s: '....x.......xoxx', t: '..........x.x...', h: 'x.x.x.x.x.......' } } },
  reggaeton: { name: 'Reggaetón', group: 'Pop y urbana', emoji: '🔥', desc: 'Ritmo dembow', bpm: 94, scale: 'minor', kit: '808', prog: [[0, 5, 2, 6], [0, 3, 6, 5]],
    ins: { chords: 'pluck', bass: 'sub808', lead: 'lead', pad: 'pad' }, chordRh: 'x..x..x...x..x..', bassRh: 'x..x..x.x..x..x.',
    drums: { A: { k: 'x...x...x...x...', s: '...x..x....x..x.', h: 'x.x.x.x.x.x.x.x.', p: '..x.......x.....' }, B: { k: 'x...x...x...x...', s: '...x..x....x..x.' }, C: { k: 'x...x...x...x...', s: '...x..x....xxxxx', h: 'x.x.x.x.x.x.....' } } },
  trap: { name: 'Trap', group: 'Pop y urbana', emoji: '💎', desc: 'Graves 808 y charles rápidos', bpm: 140, scale: 'minor', kit: 'trap', prog: [[0, 3, 5, 4], [0, 5, 6, 4]],
    ins: { chords: 'pad', bass: 'sub808', lead: 'bells', pad: null }, chordRh: 'sustain', bassRh: 'x......x..x.....', bassHold: true, rolls: true,
    drums: { A: { k: 'x......x..x.....', s: '........x.......', h: 'xxxxxxxxxxxxxxxx', o: '..............x.' }, B: { k: 'x.........x.....', s: '........x.......', h: 'x.x.x.x.x.x.x.x.' }, C: { k: 'x......x..x.....', s: '........x...x.xx', h: 'xxxxxxxxxxxx....' } } },
  house: { name: 'House', group: 'Electrónica', emoji: '🪩', desc: 'Bombo a negras para bailar', bpm: 124, scale: 'minor', kit: '909', prog: [[0, 5, 3, 4], [0, 6, 5, 6]],
    ins: { chords: 'organ', bass: 'bass', lead: 'supersaw', pad: 'pad' }, chordRh: '..x..x....x..x..', bassRh: '..x...x...x...x.', bassOct: true,
    drums: { A: { k: 'x...x...x...x...', c: '....x.......x...', h: '.x.x.x.x.x.x.x.x', o: '..x...x...x...x.' }, B: { k: 'x...x...x...x...', h: '..x...x...x...x.' }, C: { k: 'x...x...x...x...', c: '....x.......x.xx', o: '..x...x...x.....', y: '..............x.' } } },
  techno: { name: 'Techno', group: 'Electrónica', emoji: '🤖', desc: 'Hipnótico y oscuro', bpm: 130, scale: 'phrygian', kit: '909', prog: [[0, 0, 5, 6], [0, 0, 1, 0]],
    ins: { chords: null, bass: 'acid', lead: 'pluck', pad: 'pad' }, chordRh: 'sustain', bassRh: 'xxxxxxxxxxxxxxxx', bassAcid: true,
    drums: { A: { k: 'x...x...x...x...', c: '....x.......x...', h: '..x...x...x...x.', p: 'x.xx.x.xx.x.x.xx' }, B: { k: 'x...x...x...x...', h: '..x...x...x...x.' }, C: { k: 'x...x...x...x...', c: '....x.......xxxx', h: '..x...x...x...x.' } } },
  lofi: { name: 'Lo-fi', group: 'Clásicos del groove', emoji: '☕', desc: 'Relajado, acordes de séptima', bpm: 80, swing: 0.3, scale: 'major', kit: 'lofi', sevenths: true, prog: [[1, 4, 0, 5], [3, 2, 1, 0]],
    ins: { chords: 'epiano', bass: 'bass', lead: 'flute', pad: null }, chordRh: 'x.....x.........', bassRh: 'x.......x.....x.',
    drums: { A: { k: 'x......x..x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' }, B: { k: 'x.........x.....', s: '....x.......x...', h: 'x...x...x...x...' }, C: { k: 'x......x..x.....', s: '....x.......x.o.', h: 'x.x.x.x.x.x.....' } } },
  hiphop: { name: 'Hip hop', group: 'Pop y urbana', emoji: '🎧', desc: 'Boom bap clásico', bpm: 90, swing: 0.18, scale: 'minor', kit: 'acustica', sevenths: true, prog: [[0, 3, 0, 4], [0, 5, 3, 4]],
    ins: { chords: 'epiano', bass: 'bass', lead: 'bells', pad: null }, chordRh: 'x.......x.......', bassRh: 'x......xx.x.....',
    drums: { A: { k: 'x......xx.x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' }, B: { k: 'x.........x.....', s: '....x.......x...', h: 'x...x...x...x...' }, C: { k: 'x......xx.x.....', s: '....x.......xoxx', h: 'x.x.x.x.x.x.....' } } },
  rnb: { name: 'R&B', group: 'Pop y urbana', emoji: '💜', desc: 'Suave y sensual', bpm: 76, swing: 0.12, scale: 'minor', kit: '808', sevenths: true, prog: [[0, 5, 3, 4], [3, 4, 0, 0]],
    ins: { chords: 'epiano', bass: 'sub808', lead: 'bells', pad: 'pad' }, chordRh: 'x.......x.......', bassRh: 'x......x..x.....', bassHold: true,
    drums: { A: { k: 'x......x..x.....', s: '....x.......x...', h: 'x.x.x.x.x.xxx.x.' }, B: { k: 'x.........x.....', s: '....x.......x...', h: 'x...x...x...x...' }, C: { k: 'x......x..x.....', s: '....x.......x.xx', h: 'x.x.x.x.x.x.....' } } },
  edm: { name: 'EDM', group: 'Electrónica', emoji: '🚀', desc: 'Electrónica de festival', bpm: 128, scale: 'minor', kit: '909', prog: [[0, 5, 2, 6], [5, 3, 0, 4]],
    ins: { chords: 'supersaw', bass: 'bass', lead: 'pluck', pad: 'pad' }, chordRh: '..x...x...x...x.', bassRh: '..x...x...x...x.', bassOct: true,
    drums: { A: { k: 'x...x...x...x...', c: '....x.......x...', o: '..x...x...x...x.', h: 'xxxxxxxxxxxxxxxx' }, B: { k: 'x...x...x...x...', o: '..x...x...x...x.' }, C: { k: 'x...x...x...x...', s: 'x.x.x.x.xxxxxxxx' } } },
  disco: { name: 'Disco', group: 'Electrónica', emoji: '✨', desc: 'Años 70, cuerdas y metales', bpm: 118, scale: 'dorian', kit: '909', prog: [[0, 3, 0, 3], [0, 6, 5, 6]],
    ins: { chords: 'strings', bass: 'bass', lead: 'brass', pad: null }, chordRh: '..x...x...x...x.', bassRh: 'x.x.x.x.x.x.x.x.', bassOct: true,
    drums: { A: { k: 'x...x...x...x...', s: '....x.......x...', o: '..x...x...x...x.', h: 'xxxxxxxxxxxxxxxx' }, B: { k: 'x...x...x...x...', h: 'x.x.x.x.x.x.x.x.' }, C: { k: 'x...x...x...x...', s: '....x.......xxxx', t: '........x.x.x...' } } },
  jazz: { name: 'Jazz', group: 'Clásicos del groove', emoji: '🎷', desc: 'Swing, séptimas y bajo andante', bpm: 120, swing: 0.35, scale: 'major', kit: 'acustica', sevenths: true, prog: [[1, 4, 0, 5], [0, 5, 1, 4]],
    ins: { chords: 'epiano', bass: 'bass', lead: 'brass', pad: null }, chordRh: '..x.......x.....', bassRh: 'x...x...x...x...', bassWalk: true,
    drums: { A: { k: 'o.......o.......', h: 'x...x.x.x...x.x.', p: '....x.......x...', s: '......o.......o.' }, B: { h: 'x...x.x.x...x.x.', p: '....x.......x...' }, C: { k: 'o.......o.......', h: 'x...x.x.x.......', s: '..........o.xoxx' } } },
  blues: { name: 'Blues', group: 'Clásicos del groove', emoji: '🎺', desc: 'Shuffle con alma', bpm: 92, swing: 0.33, scale: 'mixolydian', kit: 'acustica', sevenths: true, prog: [[0, 3, 0, 4], [0, 0, 3, 0]],
    ins: { chords: 'piano', bass: 'bass', lead: 'organ', pad: null }, chordRh: 'x.x.x.x.x.x.x.x.', bassRh: 'x.x.x.x.x.x.x.x.', bassOct: true,
    drums: { A: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' }, B: { k: 'x.......x.......', h: 'x.x.x.x.x.x.x.x.' }, C: { k: 'x.......x.......', s: '....x.......xoxx', t: '........x.x.....' } } },
  bossa: { name: 'Bossa nova', group: 'Latina y española', emoji: '🌴', desc: 'Brasil elegante', bpm: 128, scale: 'major', kit: 'latino', sevenths: true, prog: [[1, 4, 0, 0], [0, 5, 1, 4]],
    ins: { chords: 'guitar', bass: 'bass', lead: 'flute', pad: null }, chordRh: 'x..x..x...x..x..', bassRh: 'x.....x.x.....x.', bassFifth: true,
    drums: { A: { k: 'x..xx..xx..xx..x', p: 'x..x..x...x..x..', h: 'xoxoxoxoxoxoxoxo' }, B: { p: 'x..x..x...x..x..', h: 'x.x.x.x.x.x.x.x.' }, C: { k: 'x..xx..xx..xx..x', p: 'x..x..x...x..x..', t: '..........x.x.xx' } } },
  salsa: { name: 'Salsa', group: 'Latina y española', emoji: '🥁', desc: 'Clave, congas y montuno', bpm: 96, scale: 'minor', kit: 'latino', andaluza: true, prog: [[0, 3, 4, 0], [0, 4, 0, 4]],
    ins: { chords: 'piano', bass: 'bass', lead: 'brass', pad: null }, chordRh: 'x.xx.xx.x.xx.xx.', bassRh: '...x..x....x..x.', bassFifth: true,
    drums: { A: { p: 'x..x...x..x.x...', t: '......x.......x.', k: '...x.......x....', h: 'x.xxx.xxx.xxx.xx' }, B: { p: 'x..x...x..x.x...', t: '......x.......x.' }, C: { p: 'x..x...x..x.x...', t: '......x...xxxxxx', s: '............x.x.' } } },
  bachata: { name: 'Bachata', group: 'Latina y española', emoji: '🌹', desc: 'Guitarra romántica y bongós', bpm: 128, scale: 'minor', kit: 'latino', prog: [[0, 5, 2, 6], [0, 3, 4, 0]], andaluza: true,
    ins: { chords: 'guitar', bass: 'bass', lead: 'guitar', pad: null }, chordRh: 'arp', bassRh: 'x.....x.x.....x.',
    drums: { A: { t: 'x.xxx.xxx.xxx.xx', h: 'x.xxx.xxx.xxx.xx', k: 'x.......x.......' }, B: { h: 'x.xxx.xxx.xxx.xx', k: 'x.......x.......' }, C: { t: 'x.xxx.xxx.xxxxxx', h: 'x.xxx.xxx.......', k: 'x.......x.......' } } },
  cumbia: { name: 'Cumbia', group: 'Latina y española', emoji: '🪇', desc: 'Guacharaca y acordeón', bpm: 96, scale: 'minor', kit: 'latino', andaluza: true, prog: [[0, 3, 4, 0], [0, 6, 5, 4]],
    ins: { chords: 'organ', bass: 'bass', lead: 'flute', pad: null }, chordRh: '..x...x...x...x.', bassRh: 'x...x...x...x...', bassFifth: true,
    drums: { A: { h: 'x.xxx.xxx.xxx.xx', k: 'x.......x.......', s: '....x.......x...', t: '..x...x...x...x.' }, B: { h: 'x.xxx.xxx.xxx.xx', k: 'x.......x.......' }, C: { h: 'x.xxx.xxx.xxx.xx', s: '....x.......xxxx', t: '..x...x...x.....' } } },
  merengue: { name: 'Merengue', group: 'Latina y española', emoji: '🎉', desc: 'Rápido y festivo', bpm: 132, scale: 'major', kit: 'latino', prog: [[0, 4, 4, 0], [0, 3, 4, 0]],
    ins: { chords: 'piano', bass: 'bass', lead: 'brass', pad: null }, chordRh: 'x.x.x.x.x.x.x.x.', bassRh: '...x...x...x...x',
    drums: { A: { h: 'xxxxxxxxxxxxxxxx', k: 'x...x...x...x...', t: 'x..x.x.xx..x.xxx' }, B: { h: 'xxxxxxxxxxxxxxxx', k: 'x...x...x...x...' }, C: { h: 'xxxxxxxx........', k: 'x...x...x...x...', t: 'x..x.x.xxxxxxxxx' } } },
  reggae: { name: 'Reggae', group: 'Clásicos del groove', emoji: '🇯🇲', desc: 'One drop y contratiempo', bpm: 76, swing: 0.15, scale: 'minor', kit: 'acustica', prog: [[0, 3, 0, 4], [0, 6, 0, 6]],
    ins: { chords: 'guitar', bass: 'bass', lead: 'organ', pad: null }, chordRh: '..x...x...x...x.', bassRh: 'x.....x...x.....', stab: true,
    drums: { A: { k: '........x.......', p: '........x.......', h: 'x.x.x.x.x.x.x.x.' }, B: { k: '........x.......', h: 'x.x.x.x.x.x.x.x.' }, C: { k: '........x.......', s: '..........x.xxxx', h: 'x.x.x.x.x.......' } } },
  afrobeats: { name: 'Afrobeats', group: 'Pop y urbana', emoji: '🌍', desc: 'Groove africano moderno', bpm: 104, scale: 'minor', kit: '808', prog: [[0, 5, 3, 4], [0, 3, 0, 5]],
    ins: { chords: 'pluck', bass: 'sub808', lead: 'marimba', pad: 'pad' }, chordRh: 'x..x..x...x..x..', bassRh: 'x.....x...x.....',
    drums: { A: { k: 'x.....x...x.....', s: '...x..x....x..x.', h: 'x.xxx.xxx.xxx.xx', p: '......x.......x.' }, B: { k: 'x.....x...x.....', h: 'x.x.x.x.x.x.x.x.' }, C: { k: 'x.....x...x.....', s: '...x..x....xxxxx' } } },
  pasodoble: { name: 'Pasodoble', group: 'Latina y española', emoji: '🐂', desc: 'Banda, metales y platillo', bpm: 118, scale: 'minor', kit: 'acustica', andaluza: true, prog: [[0, 3, 4, 0], [0, 6, 5, 4], [0, 4, 4, 0]],
    ins: { chords: 'brass', bass: 'bass', lead: 'brass', pad: 'flute' }, chordRh: '....x.......x...', bassRh: 'x.......x.......', bassFifth: true, stab: true,
    drums: { A: { k: 'x.......x.......', s: '....x.......x.oo', y: '....x.......x...' }, B: { k: 'x.......x.......', s: '....x.......x...' }, C: { k: 'x.......x.......', s: '....x...xxxxxxxx', y: '....x...........' } } },
  ska: { name: 'Ska', group: 'Clásicos del groove', emoji: '🎺', desc: 'Contratiempo y metales', bpm: 160, scale: 'major', kit: 'acustica', prog: [[0, 3, 4, 0], [0, 5, 3, 4]],
    ins: { chords: 'guitar', bass: 'bass', lead: 'brass', pad: 'organ' }, chordRh: '..x...x...x...x.', stab: true, bassRh: 'x.x.x.x.x.x.x.x.', bassWalk: false, bassOct: true,
    drums: { A: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', o: '..x...x...x...x.' }, B: { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' }, C: { k: 'x.......x.......', s: '....x...x.xxxxxx', y: '..............x.' } } },
  trance: { name: 'Trance', group: 'Electrónica', emoji: '🌌', desc: 'Electrónica épica', bpm: 138, scale: 'minor', kit: '909', prog: [[0, 5, 2, 6], [5, 3, 0, 4]],
    ins: { chords: 'supersaw', bass: 'bass', lead: 'lead', pad: 'pad' }, chordRh: '..x...x...x...x.', bassRh: '.xxx.xxx.xxx.xxx',
    drums: { A: { k: 'x...x...x...x...', c: '....x.......x...', o: '..x...x...x...x.', h: 'xxxxxxxxxxxxxxxx' }, B: { k: 'x...x...x...x...', o: '..x...x...x...x.' }, C: { k: 'x...x...x...x...', s: 'x.x.x.x.xxxxxxxx' } } },
  dubstep: { name: 'Dubstep', group: 'Electrónica', emoji: '🔊', desc: 'Graves enormes a medio tiempo', bpm: 140, scale: 'minor', kit: '909', prog: [[0, 0, 5, 6], [0, 3, 5, 4]],
    ins: { chords: 'pad', bass: 'reese', lead: 'lead', pad: null }, chordRh: 'sustain', bassRh: 'x.....x.x...x.x.', bassHold: true,
    drums: { A: { k: 'x.........x.....', s: '........x.......', h: 'x.x.x.x.x.x.x.x.' }, B: { k: 'x...............', s: '........x.......', h: 'x...x...x...x...' }, C: { k: 'x.........x.....', s: '........x...xxxx' } } },
  balada: { name: 'Balada', group: 'Pop y urbana', emoji: '🌙', desc: 'Emotiva y lenta', bpm: 72, scale: 'major', kit: 'acustica', prog: [[0, 5, 3, 4], [0, 4, 5, 3]],
    ins: { chords: 'piano', bass: 'bass', lead: 'strings', pad: 'pad' }, chordRh: 'arp', bassRh: 'x.......x.......',
    drums: { A: { k: 'x.....x...x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' }, B: { k: 'x.........x.....', h: 'x...x...x...x...' }, C: { k: 'x.....x...x.....', s: '....x.......x...', t: '..........x.x.x.' } } },
  dnb: { name: 'Drum & Bass', group: 'Electrónica', emoji: '⚡', desc: 'Rápido y enérgico', bpm: 174, scale: 'minor', kit: '909', prog: [[0, 5, 3, 6], [0, 3, 5, 4]],
    ins: { chords: 'pad', bass: 'reese', lead: 'pluck', pad: null }, chordRh: 'sustain', bassRh: 'x.....x...x.....', bassHold: true,
    drums: { A: { k: 'x.........x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', p: '.......o.o......' }, B: { k: 'x.........x.....', h: 'x.x.x.x.x.x.x.x.' }, C: { k: 'x.........x.....', s: '....x.....xxxxxx' } } },
  rumba: { name: 'Rumba española', group: 'Latina y española', emoji: '💃', desc: 'Guitarra, cajón y palmas', bpm: 102, scale: 'minor', kit: 'flamenco', andaluza: true, prog: [[0, 6, 5, 4]],
    ins: { chords: 'guitar', bass: 'bass', lead: 'guitar', pad: null }, chordRh: 'x.xxx.x.x.xxx.x.', bassRh: 'x.....x.x.......',
    drums: { A: { k: 'x.....x.x.....x.', s: '....x..x....x..x', c: 'x..x..x...x.x...', p: 'xoxoxoxoxoxoxoxo' }, B: { k: 'x.......x.......', c: 'x..x..x...x.x...' }, C: { k: 'x.....x.x.....x.', s: '....x..x....xxxx', c: 'x..x..x...x.xxxx' } } },
  funk: { name: 'Funk', group: 'Clásicos del groove', emoji: '🕺', desc: 'Groove con mucho swing', bpm: 104, swing: 0.12, scale: 'dorian', kit: 'acustica', sevenths: true, prog: [[0, 3, 0, 3], [0, 0, 3, 4]],
    ins: { chords: 'epiano', bass: 'bass', lead: 'brass', pad: null }, chordRh: 'x.x...x...x.x...', bassRh: 'x..x..xx.x..x.x.', bassOct: true,
    drums: { A: { k: 'x..x..x...x.....', s: '....x..o.o..x..o', h: 'xxxxxxxxxxxxxxxx' }, B: { k: 'x.........x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' }, C: { k: 'x..x..x...x.....', s: '....x..o.oxxxxxx' } } },
};

export const PROGRESSIONS = [
  { name: 'I – V – vi – IV (pop)', deg: [0, 4, 5, 3] },
  { name: 'vi – IV – I – V (emotiva)', deg: [5, 3, 0, 4] },
  { name: 'I – vi – IV – V (años 50)', deg: [0, 5, 3, 4] },
  { name: 'I – IV – V – IV (rock)', deg: [0, 3, 4, 3] },
  { name: 'ii – V – I – vi (jazz, con séptimas)', deg: [1, 4, 0, 5], sev: true },
  { name: 'i – VI – III – VII (reggaetón / urbana)', deg: [0, 5, 2, 6], minor: true },
  { name: 'i – VII – VI – V (cadencia andaluza)', deg: [0, 6, 5, 4], minor: true, andaluza: true },
  { name: 'i – iv – v – i (menor clásica)', deg: [0, 3, 4, 0], minor: true },
];

// ---------- teoría ----------
function scale7(scale) { const iv = SCALES[scale]?.iv || SCALES.major.iv; return iv.length === 7 ? iv : (scale === 'pentaMinor' || scale === 'blues' ? SCALES.minor.iv : SCALES.major.iv); }
export function chordPcs(key, scale, deg, size = 3, andaluza = false) {
  const iv = scale7(scale), pcs = [];
  for (let i = 0; i < size; i++) { const d = deg + i * 2; pcs.push(key + iv[d % 7] + 12 * Math.floor(d / 7)); }
  if (andaluza && deg === 4 && pcs[1] - pcs[0] === 3) pcs[1] += 1; // V mayor
  return pcs; // semitonos absolutos desde la tónica (sin octava)
}
export function chordName(pcs) {
  const r = ((pcs[0] % 12) + 12) % 12, third = pcs[1] - pcs[0], fifth = pcs[2] - pcs[0];
  let q = third === 3 ? (fifth === 6 ? 'dim' : 'm') : '';
  if (pcs.length > 3) { const sev = pcs[3] - pcs[0]; q += sev === 11 ? 'maj7' : '7'; }
  return NOTE_NAMES[r] + q;
}
export function voice(pcs, prev, lo = 52, hi = 72) {
  let best = null, bestCost = Infinity;
  for (let inv = 0; inv < pcs.length; inv++) for (let oct = 3; oct <= 5; oct++) {
    const notes = pcs.map((pc, i) => 12 * oct + (((pc % 12) + 12) % 12) + (i < inv ? 12 : 0)).sort((a, b) => a - b);
    for (let i = 1; i < notes.length; i++) while (notes[i] <= notes[i - 1]) notes[i] += 12;
    if (notes[0] < lo || notes[notes.length - 1] > hi) continue;
    const c = prev ? notes.reduce((s, n, i) => s + Math.abs(n - (prev[i] ?? prev[prev.length - 1])), 0) : Math.abs(notes[0] - 60);
    if (c < bestCost) { bestCost = c; best = notes; }
  }
  return best || pcs.map(pc => 60 + (((pc % 12) + 12) % 12)).sort((a, b) => a - b);
}
function scaleNotes(key, scale, lo, hi) { const iv = SCALES[scale]?.iv || SCALES.major.iv, out = []; for (let m = lo; m <= hi; m++) if (iv.includes((((m - key) % 12) + 12) % 12)) out.push(m); return out; }
function nearestIdx(list, m) { let b = 0; for (let i = 0; i < list.length; i++) if (Math.abs(list[i] - m) < Math.abs(list[b] - m)) b = i; return b; }
const hits = str => [...str].map((c, i) => (c !== '.' ? { s: i, v: c === 'o' ? 0.45 : c === 'X' ? 1 : 0.85 } : null)).filter(Boolean);

// ---------- generadores por pista ----------
export function chordsFor(key, scale, degs, opts = {}) {
  const size = opts.sevenths ? 4 : 3;
  let prev = null;
  return degs.map(d => { const pcs = chordPcs(key, scale, d, size, opts.andaluza); const v = voice(pcs, prev); prev = v; return { pcs, notes: v, name: chordName(pcs) }; });
}

export function chordPattern(chords, rhythm, opts = {}) {
  const notes = [];
  chords.forEach((c, bar) => {
    const base = bar * 16;
    let vn = c.notes;
    if (opts.power) { const r = c.notes[0] - 12 >= 40 ? c.notes[0] - 12 : c.notes[0]; vn = [r, r + 7, r + 12]; }
    if (rhythm === 'sustain') vn.forEach(p => notes.push({ p, s: base, l: 16, v: 0.7 }));
    else if (rhythm === 'arp') {
      const seq = [vn[0], vn[1], vn[2], vn[vn.length - 1] + (vn.length > 3 ? 0 : 12), vn[2], vn[1], vn[0] + 12, vn[1]];
      seq.forEach((p, i) => notes.push({ p, s: base + i * 2, l: 3, v: i % 4 === 0 ? 0.8 : 0.62 }));
    } else {
      const hs = hits(rhythm);
      hs.forEach((h, i) => { const next = hs[i + 1]?.s ?? 16, l = Math.max(1, Math.min(next - h.s, 6) - (opts.stab ? 1 : 0)); vn.forEach(p => notes.push({ p, s: base + h.s, l, v: h.v * 0.85 })); });
    }
  });
  return notes;
}

export function bassPattern(chords, key, rhythm, opts = {}) {
  const notes = [], hs = rhythm === 'whole' ? [{ s: 0, v: 0.85 }] : hits(rhythm);
  chords.forEach((c, bar) => {
    let root = 36 + ((((c.pcs[0] % 12) + 12) % 12)); if (root > 45) root -= 12; if (opts.sub && root < 33) root += 12;
    hs.forEach((h, i) => {
      const next = hs[i + 1]?.s ?? 16; let p = root, l = opts.hold ? next - h.s : Math.max(1, Math.min(2, next - h.s));
      if (opts.oct && i % 2 === 1) p = root + 12;
      if (opts.acid) { const pat = [0, 0, 12, 0, 7, 0, 12, 10, 0, 0, 12, 0, 3, 0, 7, 12]; p = root + pat[h.s % 16]; l = 1; }
      if (opts.fifth && i % 2 === 1) p = root + 7;
      if (opts.walk) { const nx = chords[(bar + 1) % chords.length], nr = 36 + ((((nx.pcs[0] % 12) + 12) % 12)); const seq = [0, c.pcs[1] - c.pcs[0], c.pcs[2] - c.pcs[0]]; p = i < 3 ? root + seq[i] : (nr > 45 ? nr - 12 : nr) + (i % 2 ? -1 : 1); l = 4; }
      notes.push({ p, s: bar * 16 + h.s, l, v: h.v * (opts.acid && h.s % 4 ? 0.7 : 0.95) });
    });
  });
  return notes;
}

const RHYTHMS = [
  [[0, 3], [4, 2], [6, 2], [8, 4], [12, 4]],
  [[0, 2], [2, 2], [4, 4], [10, 2], [12, 4]],
  [[2, 2], [4, 2], [6, 4], [12, 2], [14, 2]],
  [[0, 6], [6, 2], [8, 6], [14, 2]],
  [[0, 2], [2, 2], [4, 2], [6, 2], [8, 3], [12, 4]],
  [[0, 4], [6, 2], [8, 2], [10, 6]],
  [[4, 2], [6, 2], [8, 2], [10, 2], [12, 4]],
  [[0, 1], [2, 1], [3, 3], [8, 2], [10, 2], [12, 3]],
];
export function melodyPattern(chords, key, scale, seed, opts = {}) {
  const r = rng(seed), lo = opts.lo ?? 64, hi = opts.hi ?? 84, sn = scaleNotes(key, scale, lo, hi);
  const notes = []; let idx = nearestIdx(sn, (lo + hi) / 2);
  const density = opts.density ?? 1;
  const bank = density < 0.8 ? [RHYTHMS[3], RHYTHMS[5], RHYTHMS[0]] : density > 1.2 ? [RHYTHMS[4], RHYTHMS[7], RHYTHMS[1]] : RHYTHMS;
  const motif = [r.pick(bank), r.pick(bank)];
  let motifIntervals = null;
  for (let bar = 0; bar < chords.length; bar++) {
    const rh = motif[bar % 2], c = chords[bar], ct = c.pcs.map(x => (((x % 12) + 12) % 12));
    const isLast = bar === chords.length - 1, repeat = bar >= 2 && motifIntervals && r.chance(0.7);
    rh.forEach(([s, l], i) => {
      let target;
      if (repeat && motifIntervals[bar % 2]?.[i] != null) {
        target = idx + motifIntervals[bar % 2][i];
        if (s % 8 === 0) { const cand = sn.map((m, j) => [m, j]).filter(([m]) => ct.includes(m % 12)); if (cand.length) target = cand.reduce((a, b) => (Math.abs(b[1] - target) < Math.abs(a[1] - target) ? b : a))[1]; }
      } else if (s % 8 === 0 || i === 0) {
        const cand = sn.map((m, j) => [m, j]).filter(([m]) => ct.includes(m % 12));
        const near = cand.filter(([, j]) => Math.abs(j - idx) <= 3);
        target = (near.length ? r.pick(near) : cand[nearestIdx(cand.map(x => x[0]), sn[idx])])[1];
      } else {
        const center = sn.length / 2, pull = idx > center + 3 ? -1 : idx < center - 3 ? 1 : 0;
        const stepI = r.pick([-2, -1, -1, 1, 1, 2, 0]) + (r.chance(0.4) ? pull : 0);
        target = idx + stepI;
      }
      if (isLast && i === rh.length - 1) { const roots = sn.map((m, j) => [m, j]).filter(([m]) => (m - key) % 12 === 0); if (roots.length) target = roots.reduce((a, b) => (Math.abs(b[1] - idx) < Math.abs(a[1] - idx) ? b : a))[1]; }
      target = Math.max(0, Math.min(sn.length - 1, target));
      if (bar < 2) { motifIntervals = motifIntervals || [[], []]; motifIntervals[bar][i] = target - idx; }
      idx = target;
      notes.push({ p: sn[idx], s: bar * 16 + s, l: isLast && i === rh.length - 1 ? 16 - s : l, v: s % 4 === 0 ? 0.85 : 0.7 });
    });
  }
  return notes;
}

export function drumPattern(def, opts = {}) {
  const notes = [];
  for (const [row, str] of Object.entries(def || {})) hits(str).forEach(h => notes.push({ p: DR[row], s: h.s, l: 1, v: h.v }));
  if (opts.rolls) { [13, 14, 15].forEach(s => notes.push({ p: 3, s: s + 0.5, l: 0.5, v: 0.5 })); }
  return notes;
}

// ---------- canción completa ----------
export const LENGTHS = {
  corta: [['Intro', 4], ['Estribillo', 8], ['Final', 4]],
  normal: [['Intro', 4], ['Estrofa', 8], ['Estribillo', 8], ['Estrofa', 8], ['Estribillo', 8], ['Final', 4]],
  larga: [['Intro', 4], ['Estrofa', 8], ['Estribillo', 8], ['Estrofa', 8], ['Estribillo', 8], ['Puente', 8], ['Estribillo', 8], ['Final', 4]],
};

export function generateSong({ genre = 'pop', key = 0, scale = null, bpm = null, length = 'normal', parts = { drums: true, bass: true, chords: true, lead: true, pad: true }, seed = Date.now(), structure = null }) {
  const g = GENRES[genre], r = rng(seed);
  scale = scale || g.scale;
  const p = newProject(g.name + ' en ' + NOTE_NAMES[key] + (scale === 'major' ? '' : 'm'));
  p.bpm = bpm || g.bpm; p.key = key; p.scale = scale; p.swing = g.swing || 0;
  const degs = r.pick(g.prog), chords = chordsFor(key, scale, degs, g), chordsB = chordsFor(key, scale, r.pick(g.prog), g);
  p.chords = chords.map(c => c.name);
  const secs = structure || LENGTHS[length] || LENGTHS.normal; let bar = 0;
  p.sections = secs.map(([name, len, block]) => { const s = { name, start: bar, bars: len }; if (block != null) s.block = block; bar += len; return s; });
  p.harm = { A: chords.map(c => c.pcs), B: chordsB.map(c => c.pcs) };
  p.bars = bar;
  let ti = 0;
  const add = (type, o) => { const t = newTrack(type, o, ti++); t.patterns = []; p.tracks.push(t); return t; };
  const pat = (t, notes, bars) => { const x = newPattern(t.patterns.length, bars); x.notes = notes; t.patterns.push(x); return t.patterns.length - 1; };
  const place = (t, pi, from, to, step) => { for (let b = from; b < to; b += step) t.clips.push({ id: uid(), start: b, pat: pi }); };

  if (parts.drums) {
    const d = add('drums', { name: 'Batería', kit: g.kit });
    const A = pat(d, drumPattern(g.drums.A, { rolls: g.rolls }), 1), B = pat(d, drumPattern(g.drums.B), 1), C = pat(d, drumPattern(g.drums.C, { rolls: g.rolls }), 1);
    const crash = pat(d, [...drumPattern(g.drums.A, { rolls: g.rolls }), { p: 6, s: 0, l: 1, v: 0.8 }], 1);
    for (const s of p.sections) {
      if (s.name === 'Intro' || s.name === 'Final') { if (s.name === 'Final') d.clips.push({ id: uid(), start: s.start, pat: crash }); continue; }
      const main = s.name === 'Estribillo' ? A : B;
      for (let b = s.start; b < s.start + s.bars; b++) d.clips.push({ id: uid(), start: b, pat: b === s.start && s.name === 'Estribillo' ? crash : b === s.start + s.bars - 1 ? C : main });
    }
    d.vol = 0.85;
  }
  if (parts.bass && g.ins.bass) {
    const b = add('synth', { name: 'Bajo', preset: g.ins.bass });
    const o = { hold: g.bassHold, oct: g.bassOct, acid: g.bassAcid, sub: g.ins.bass === 'sub808', fifth: g.bassFifth, walk: g.bassWalk };
    const A = pat(b, bassPattern(chords, key, g.bassRh, o), 4), W = pat(b, bassPattern(chords, key, 'whole', { hold: true }), 4), Bp = pat(b, bassPattern(chordsB, key, g.bassRh, o), 4);
    for (const s of p.sections) { if (s.name === 'Intro') continue; place(b, s.name === 'Final' ? W : s.name === 'Puente' ? Bp : A, s.start, s.start + s.bars, 4); }
    b.vol = 0.78; b.rev = 0;
  }
  if (parts.chords && g.ins.chords) {
    const c = add('synth', { name: 'Acordes', preset: g.ins.chords });
    const A = pat(c, chordPattern(chords, g.chordRh, g), 4), S = pat(c, chordPattern(chords, 'sustain', g), 4), Bp = pat(c, chordPattern(chordsB, g.chordRh, g), 4);
    for (const s of p.sections) place(c, s.name === 'Intro' || s.name === 'Final' ? S : s.name === 'Puente' ? Bp : A, s.start, s.start + s.bars, 4);
    c.vol = 0.66; c.rev = 0.18;
    if (g.ins.chords === 'eguitar') { c.vol = 0.6; c.pan = -0.25; }
  }
  if (parts.lead && g.ins.lead) {
    const l = add('synth', { name: 'Melodía', preset: g.ins.lead });
    const lo = g.ins.lead === 'guitar' ? 60 : 64, hi = lo + 19;
    const A = pat(l, melodyPattern(chords, key, scale, seed + 1, { lo, hi, density: g.bpm > 150 ? 0.7 : 1 }), 4);
    const V = pat(l, melodyPattern(chords, key, scale, seed + 7, { lo: lo - 3, hi: hi - 5, density: 0.7 }), 4);
    const Bp = pat(l, melodyPattern(chordsB, key, scale, seed + 13, { lo, hi, density: 1.2 }), 4);
    for (const s of p.sections) { if (s.name === 'Intro' || s.name === 'Final') continue; place(l, s.name === 'Estribillo' ? A : s.name === 'Puente' ? Bp : V, s.start, s.start + s.bars, 4); }
    l.vol = 0.72; l.rev = 0.2; l.dly = 0.14; l.pan = 0.1;
  }
  if (parts.pad && g.ins.pad) {
    const pd = add('synth', { name: 'Fondo', preset: g.ins.pad });
    const A = pat(pd, chordPattern(chords, 'sustain', g), 4), Bp = pat(pd, chordPattern(chordsB, 'sustain', g), 4);
    for (const s of p.sections) { if (s.name === 'Estrofa') continue; place(pd, s.name === 'Puente' ? Bp : A, s.start, s.start + s.bars, 4); }
    pd.vol = 0.55; pd.rev = 0.35; pd.pan = -0.1;
  }
  p.selTrack = p.tracks[0]?.id || null;
  return p;
}
