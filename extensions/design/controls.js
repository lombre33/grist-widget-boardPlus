// Les contrôles des volets : une section, un nombre, un curseur qui montre son effet pendant qu'on le tire, un choix en ligne, un interrupteur, des pastilles de couleur.
import { h } from '../../kit/js/dom.js';
import { button, heading, select } from '../../js/ui/widgets.js';

export const section = (title, ...children) => h('section', { class: 'bp-section' }, title && heading(title), children);
export const prop = (label, control) => h('label', { class: 'bp-prop' }, h('span', null, label), control);
// Un nombre, son nom dans le champ : pris à la sortie ou sur Entrée ; une saisie vide ou hors bornes revient à ce qu'elle était.
export function number(id, label, value, run, { min = -1e6, max = 1e6, step = 1, short = label } = {}) {
  const input = h('input', { type: 'number', step, min, max, value: value ?? '', 'aria-label': label, dataset: { id }, on: { change: () => { const v = Number(input.value); if (input.value === '' || !Number.isFinite(v)) { input.value = value ?? ''; return; } const kept = Math.min(max, Math.max(min, v)); input.value = kept; run(kept); } } });
  return h('label', { class: 'bp-num', title: label }, h('span', { 'aria-hidden': 'true' }, short), input);
}
// Un curseur : { start, move, end } encadrent le geste, une seule étape d'annulation. `show` écrit la valeur.
export function range(id, label, value, { min, max, step }, { start, move, end }, show = v => String(v)) {
  const out = h('output', null, show(value));
  let live = false;
  const fill = v => input.style.setProperty('--at', `${max > min ? Math.round((v - min) / (max - min) * 100) : 0}%`);
  const stop = () => { if (live) { live = false; end(); } };
  const input = h('input', { class: 'bp-range', type: 'range', min, max, step, value, 'aria-label': label, dataset: { id }, on: { input: () => { if (!live) { live = true; start(); } const v = Number(input.value); out.textContent = show(v); fill(v); move(v); }, change: stop, blur: stop } });
  fill(value);
  return h('div', { class: 'bp-prop' }, h('span', { class: 'bp-prop-line' }, label, out), input);
}
export const pick = (id, label, options, value, run) => prop(label, select(options, value, run, { dataset: { id } }));
// options : [{ value, label, icon }]
export const segment = (id, label, options, value, run) => h('div', { class: 'bp-prop' }, h('span', null, label), h('div', { class: 'bp-seg', role: 'group', 'aria-label': label }, options.map(o => button({ id: `${id}-${o.value}`, icon: o.icon, text: o.icon ? null : o.label, label: o.label, active: o.value === value, run: () => run(o.value) }))));
export const check = (id, label, on, run) => { const box = h('input', { class: 'bp-switch', type: 'checkbox', role: 'switch', checked: Boolean(on), dataset: { id }, on: { change: () => run(box.checked) } }); return h('label', { class: 'bp-prop-line' }, label, box); };
// Une pastille d'une couleur libre.
export function colorRow(color, label, on, run, child = null) {
  const b = h('button', { type: 'button', class: 'bp-color', title: label, 'aria-label': label, 'aria-pressed': String(Boolean(on)), dataset: { id: `color-${label}` }, on: { click: run } }, child);
  if (color) b.style.background = color;
  return b;
}
