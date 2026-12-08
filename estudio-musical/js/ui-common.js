// Componentes de interfaz reutilizables
import { h, clamp } from './util.js';
import { SYNTHS } from './instruments.js';

export function knob({ label, value, min = 0, max = 1, def = null, fmt = v => Math.round(v * 100), color = 'var(--accent)', onInput, onChange }) {
  const el = h('div', { class: 'knob', title: label + ' (arrastra arriba/abajo, doble clic para restablecer)' });
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 44 44');
  const mk = (t, a) => { const e = document.createElementNS(ns, t); for (const k in a) e.setAttribute(k, a[k]); svg.append(e); return e; };
  const arc = (a0, a1) => { const r = 17, c = 22, p = a => [c + r * Math.cos(a), c + r * Math.sin(a)]; const [x0, y0] = p(a0), [x1, y1] = p(a1); return `M${x0} ${y0} A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1} ${y1}`; };
  const A0 = Math.PI * 0.75, A1 = Math.PI * 2.25;
  mk('path', { d: arc(A0, A1), stroke: '#2a2e3b', 'stroke-width': 4, fill: 'none', 'stroke-linecap': 'round' });
  const val = mk('path', { stroke: color, 'stroke-width': 4, fill: 'none', 'stroke-linecap': 'round' });
  mk('circle', { cx: 22, cy: 22, r: 12, fill: '#1f2330', stroke: '#363b4b' });
  const dot = mk('line', { x1: 22, y1: 22, x2: 22, y2: 13, stroke: '#fff', 'stroke-width': 2.2, 'stroke-linecap': 'round' });
  const kv = h('span', { class: 'kv' });
  let v = value;
  const draw = () => {
    const t = (v - min) / (max - min), a = A0 + t * (A1 - A0);
    const bip = min < 0 && max > 0, z = A0 + ((0 - min) / (max - min)) * (A1 - A0);
    val.setAttribute('d', t <= 0.001 && !bip ? '' : bip ? (a > z ? arc(z, a) : arc(a, z)) : arc(A0, a));
    dot.setAttribute('transform', `rotate(${(a - Math.PI * 1.5) * 180 / Math.PI} 22 22)`);
    kv.textContent = fmt(v);
  };
  const set = (nv, fire) => { v = clamp(nv, min, max); draw(); if (fire) onInput?.(v); };
  svg.addEventListener('pointerdown', e => {
    e.preventDefault(); svg.setPointerCapture(e.pointerId); const y0 = e.clientY, v0 = v;
    const mv = ev => set(v0 + (y0 - ev.clientY) / (ev.shiftKey ? 600 : 150) * (max - min), true);
    const up = () => { svg.removeEventListener('pointermove', mv); svg.removeEventListener('pointerup', up); onChange?.(v); };
    svg.addEventListener('pointermove', mv); svg.addEventListener('pointerup', up);
  });
  svg.addEventListener('dblclick', () => { if (def != null) { set(def, true); onChange?.(v); } });
  svg.addEventListener('wheel', e => { e.preventDefault(); set(v - Math.sign(e.deltaY) * (max - min) / 50, true); clearTimeout(svg._t); svg._t = setTimeout(() => onChange?.(v), 300); }, { passive: false });
  el.append(svg, h('span', { class: 'kl' }, label), kv); draw();
  el.setValue = nv => { v = nv; draw(); };
  return el;
}

export function modal(content, { wide = false, onClose, dismiss = true } = {}) {
  const box = h('div', { class: 'modal' + (wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true' });
  const back = h('div', { class: 'modal-back' }, box);
  const close = () => { back.remove(); document.removeEventListener('keydown', esc, true); onClose?.(); };
  const esc = e => { if (e.key === 'Escape' && dismiss) { e.stopPropagation(); close(); } };
  if (dismiss) back.addEventListener('pointerdown', e => { if (e.target === back) close(); });
  document.addEventListener('keydown', esc, true);
  box.append(...(typeof content === 'function' ? content(close) : content));
  document.getElementById('modals').append(back);
  setTimeout(() => box.querySelector('[autofocus]')?.focus(), 30);
  return { close, box };
}

export function confirmBox(title, text, okLabel = 'Aceptar', danger = false) {
  return new Promise(res => {
    modal(close => [
      h('h2', {}, title), h('p', { class: 'sub' }, text),
      h('div', { class: 'actions' },
        h('button', { class: 'btn ghost', onclick: () => { close(); res(false); } }, 'Cancelar'),
        h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), autofocus: true, onclick: () => { close(); res(true); } }, okLabel)),
    ], { onClose: () => res(false) });
  });
}

export function promptBox(title, value = '', okLabel = 'Guardar') {
  return new Promise(res => {
    const inp = h('input', { type: 'text', value, autofocus: true, style: { width: '100%' } });
    let done = false;
    const m = modal(close => [h('h2', {}, title), inp, h('div', { class: 'actions' },
      h('button', { class: 'btn ghost', onclick: () => close() }, 'Cancelar'),
      h('button', { class: 'btn primary', onclick: () => { done = true; close(); res(inp.value.trim()); } }, okLabel))], { onClose: () => { if (!done) res(null); } });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { done = true; m.close(); res(inp.value.trim()); } });
    setTimeout(() => inp.select(), 40);
  });
}

// diálogo de progreso para procesos largos
export function progressBox(title, text = '') {
  const bar = h('i'), txt = h('p', { class: 'sub' }, text);
  const m = modal([h('h2', {}, title), txt, h('div', { class: 'progress' }, bar), h('p', { class: 'muted small' }, 'Todo se procesa en tu dispositivo; no se sube nada a internet.')], { dismiss: false });
  return { set: f => (bar.style.width = Math.round(f * 100) + '%'), text: t => (txt.textContent = t), close: m.close };
}

let openMenu = null;
export function menu(anchor, items) {
  openMenu?.remove();
  const m = h('div', { class: 'menu', role: 'menu' });
  for (const it of items) {
    if (it === '-') m.append(h('hr'));
    else if (it.header) m.append(h('div', { class: 'mh' }, it.header));
    else m.append(h('button', { role: 'menuitem', disabled: it.disabled, onclick: () => { m.remove(); openMenu = null; it.run(); } }, it.icon ? h('span', {}, it.icon) : null, it.label));
  }
  document.body.append(m); openMenu = m;
  const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: anchor.x, bottom: anchor.y, top: anchor.y };
  const mw = m.offsetWidth, mh = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(innerWidth - mw - 8, r.left)) + 'px';
  m.style.top = (r.bottom + mh + 8 > innerHeight ? Math.max(8, r.top - mh - 4) : r.bottom + 4) + 'px';
  setTimeout(() => {
    const off = e => { if (!m.contains(e.target)) { m.remove(); openMenu = null; document.removeEventListener('pointerdown', off, true); } };
    document.addEventListener('pointerdown', off, true);
  });
  return m;
}

export function instrumentPicker(cur, onPick) {
  const box = h('div', { class: 'instr-list' }); let cat = '';
  for (const [id, s] of Object.entries(SYNTHS)) {
    if (s.cat !== cat) { cat = s.cat; box.append(h('div', { class: 'cat' }, cat)); }
    box.append(h('button', { class: id === cur ? 'on' : '', onclick: () => onPick(id) }, s.name));
  }
  return box;
}

export const TYPE_ICON = {
  synth: '<svg viewBox="0 0 24 24"><path d="M2 5h20v14H2zm2 2v10h2.5v-4H6V7zm4 0v6h-.5v4h3v-4H10V7zm4 0v6h-.5v4h3v-4H16V7zm4 0v6h-.5v4H20V7z"/></svg>',
  drums: '<svg viewBox="0 0 24 24"><path d="M12 4C6.5 4 3 5.8 3 8v8c0 2.2 3.5 4 9 4s9-1.8 9-4V8c0-2.2-3.5-4-9-4zm0 2c4.4 0 7 1.3 7 2s-2.6 2-7 2-7-1.3-7-2 2.6-2 7-2z"/></svg>',
  sampler: '<svg viewBox="0 0 24 24"><path d="M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z"/></svg>',
  audio: '<svg viewBox="0 0 24 24"><path d="M3 10h2v4H3zm4-4h2v12H7zm4-4h2v20h-2zm4 6h2v8h-2zm4-2h2v12h-2z"/></svg>',
};
export function typeIcon(t) { const s = h('span', { class: 'tico', html: TYPE_ICON[t] }); return s; }
