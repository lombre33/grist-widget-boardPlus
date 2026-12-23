// Les petites pièces de l'interface : boutons, messages qui passent, pastilles de couleur, dates. Le bouton, le grisé, l'écran vide et le titre sont ceux du kit (kit/css/composants.css) ;
// les classes bp- ne règlent que la place. Un bouton indisponible reste visible, grisé, et dit pourquoi (règle 17 : jamais d'impasse).
import { Components } from '../../kit/js/composants.js';
import { h } from '../../kit/js/dom.js';
import { Grey } from '../../kit/js/grey.js';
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

// Le grisé du kit : bord en pointillé, raison en infobulle ; le clic explique (`explain`, à défaut un message en bas de l'écran). `reason` vide : l'élément redevient normal.
export const grey = (element, reason, explain = say) => Grey.set(element, reason, { explain: why => explain(why) });
export const isGrey = Grey.is;
// options : { id, icon, text, label (info-bulle et nom lu), key (raccourci), active, reason (grisé, et pourquoi), explain (ce que fait alors le clic), menu, run,
//   kind : 'primary' (le bleu plein, un seul par écran), 'quiet' (sans bord : d'office pour une icône seule ou un menu), 'wide', 'chip', 'name', 'go' (la couleur de la carte qui le porte) }
export function button({ id, icon: name, text, label, key, active, reason, explain, kind = '', menu = false, run, dot = null, size = 18 }) {
  const look = kind === 'primary' ? ' gf-btn-primary' : !text || menu || kind === 'quiet' ? ' gf-btn-quiet' : '';
  const own = ['wide', 'chip', 'name', 'go'].includes(kind) ? ` bp-btn-${kind}` : '';
  const node = h('button', {
    type: 'button', class: `gf-btn${look} bp-btn${text ? '' : ' bp-btn-icon'}${own}`, title: label ? `${label}${key ? ` (${key})` : ''}` : null, 'aria-label': text ? null : label,
    'aria-pressed': active === undefined ? null : String(Boolean(active)), 'aria-haspopup': menu ? 'true' : null, dataset: { ...(id ? { id } : {}), ...(key ? { key } : {}) },
    on: { click: event => run?.(event.currentTarget) },
  }, name && icon(name, size), dot && h('span', { class: 'bp-dot', dataset: { color: dot } }), text && h('span', { class: 'bp-btn-text' }, text), menu && text && icon('down', 12));
  return grey(node, reason, explain);
}
// L'attente d'une liste : ce qui se lit, des lignes grises à la place de celles qui viennent, et, si elle dure, pourquoi (la phrase n'apparaît qu'après quelques secondes, css/panels.css).
export const waiting = (text, slow = null) => h('div', { class: 'bp-wait bp-wait-list', role: 'status' }, h('p', null, text), slow && h('p', { class: 'bp-wait-slow' }, slow), ...[72, 54, 63, 40].map(n => h('span', { class: 'bp-wait-line', dataset: { n }, 'aria-hidden': 'true' })));
export const divider = () => h('span', { class: 'bp-divider', role: 'separator' });
// Redessine une barre sans perdre le focus du clavier.
export function refill(node, ...children) {
  const id = node.contains(document.activeElement) ? document.activeElement.dataset.id : null;
  node.replaceChildren(...children.flat().filter(Boolean));
  if (id) node.querySelector(`[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
}
export { initials } from '../core/palette.js';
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
// Une barre : ses boutons n'ont pas de bord, sauf le bleu plein.
export function bar(node, ...children) {
  refill(node, ...children);
  for (const b of node.querySelectorAll('.gf-btn:not(.gf-btn-primary)')) b.classList.add('gf-btn-quiet');
}
// Un vide qui dit quoi faire : l'écran vide du kit, avec un ou plusieurs boutons.
export const empty = (name, title, text, ...buttons) => Components.emptyState({ icon: icon(name, 32), title, text, action: buttons.some(Boolean) ? h('div', { class: 'bp-row' }, buttons) : null });
export const heading = (text, level = 3) => Components.sectionTitle(text, { level });
export function field(label, control, hint) { return h('label', { class: 'bp-field' }, h('span', null, label), control, hint && h('small', null, hint)); }
// options : [{ value, label }]
export const select = (options, value, onChange, attrs = {}) => { const s = h('select', { class: 'bp-input', ...attrs, on: { change: () => onChange?.(s.value) } }, options.map(o => h('option', { value: o.value, disabled: Boolean(o.disabled) }, o.label))); s.value = value ?? ''; return s; };
