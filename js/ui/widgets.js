// Les petites pièces de l'interface : boutons, messages qui passent, pastilles de couleur, dates. Un bouton indisponible reste visible, grisé, et dit pourquoi (règle 17 : jamais d'impasse).
import { h } from '../../kit/js/dom.js';
import { icon } from './icons.js';

let tray = null;
// Un message en bas de l'écran. `action` : { label, run } ; `sticky` : il reste jusqu'à ce qu'on le ferme.
export function say(text, { action = null, sticky = false, bad = false, closeLabel = '×' } = {}) {
  if (!tray || !tray.isConnected) { tray = h('div', { class: 'bp-toasts', role: 'status', 'aria-live': 'polite' }); (document.querySelector('.bp-app') ?? document.body).append(tray); }
  const node = h('div', { class: `bp-toast${bad ? ' bp-toast-bad' : ''}` }, h('span', null, text));
  const close = () => node.remove();
  if (action) node.append(h('button', { type: 'button', class: 'bp-toast-act', on: { click: () => { close(); action.run(); } } }, action.label));
  node.append(h('button', { type: 'button', class: 'bp-toast-close', 'aria-label': closeLabel, on: { click: close } }, icon('close', 12)));
  while (tray.children.length > 2) tray.firstChild.remove();
  tray.append(node);
  if (!sticky) setTimeout(close, action ? 9000 : 4500);
  return close;
}

// options : { id, icon, text, label (info-bulle et nom lu), key (raccourci), active, reason (grisé, et pourquoi), kind ('primary' | 'danger' | ''), menu, run }
export function button({ id, icon: name, text, label, key, active, reason, kind = '', menu = false, run, dot = null, size = 18 }) {
  const title = reason || (label ? `${label}${key ? ` (${key})` : ''}` : null);
  return h('button', {
    type: 'button', class: `bp-btn${text ? '' : ' bp-btn-icon'}${kind ? ` bp-btn-${kind}` : ''}`, title, 'aria-label': text ? null : label, 'aria-disabled': reason ? 'true' : null,
    'aria-pressed': active === undefined ? null : String(Boolean(active)), 'aria-haspopup': menu ? 'true' : null, dataset: id ? { id } : {},
    on: { click: event => { if (reason) say(reason); else run?.(event.currentTarget); } },
  }, name && icon(name, size), dot && h('span', { class: 'bp-dot', dataset: { color: dot } }), text && h('span', { class: 'bp-btn-text' }, text), menu && text && icon('down', 12));
}
export const divider = () => h('span', { class: 'bp-divider', role: 'separator' });
// Redessine une barre sans perdre le focus du clavier.
export function refill(node, ...children) {
  const id = node.contains(document.activeElement) ? document.activeElement.dataset.id : null;
  node.replaceChildren(...children.flat().filter(Boolean));
  if (id) node.querySelector(`[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
}
export const initials = name => String(name || '?').trim().split(/[\s@._-]+/).slice(0, 2).map(w => [...w][0] ?? '').join('').toUpperCase() || '?';
export function ago(seconds, lang) {
  if (!seconds) return '';
  const d = seconds - Date.now() / 1000;
  const f = new Intl.RelativeTimeFormat(lang, { numeric: 'auto' });
  for (const [unit, n] of [['day', 86400], ['hour', 3600], ['minute', 60]]) {
    if (unit === 'day' && Math.abs(d) > 30 * n) return new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(new Date(seconds * 1000));
    if (Math.abs(d) >= n) return f.format(Math.trunc(d / n), unit);
  }
  return f.format(0, 'second');
}
// Un vide qui dit quoi faire : une phrase et des boutons.
export const empty = (name, title, text, ...buttons) => h('div', { class: 'bp-empty-state' }, icon(name, 28), h('h2', null, title), text && h('p', null, text), h('div', { class: 'bp-row' }, buttons));
export function field(label, control, hint) { return h('label', { class: 'bp-field' }, h('span', null, label), control, hint && h('small', null, hint)); }
// options : [{ value, label }]
export const select = (options, value, onChange, attrs = {}) => { const s = h('select', { class: 'bp-input', ...attrs, on: { change: () => onChange?.(s.value) } }, options.map(o => h('option', { value: o.value, disabled: Boolean(o.disabled) }, o.label))); s.value = value ?? ''; return s; };
