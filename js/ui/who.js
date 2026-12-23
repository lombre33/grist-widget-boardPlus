// À qui est confié un élément : une pastille avec ses initiales, et le panneau qui choisit la personne (présentes, déjà nommées, tables de personnes, annuaire de la suite, ou un nom libre).
import { h } from '../../kit/js/dom.js';
import { GfsLink } from '../../kit/js/gfs-link.js';
import { colorFor } from '../core/palette.js';
import { guessAll, kindOf, viewOf } from '../core/cards.js';
import { button, say } from './widgets.js';
import { closeFloating, openPanel, refit } from './menu.js';

const MOST = 12;
export const canAssign = el => ['note', 'shape', 'text', 'image'].includes(el.type);
export const whoOf = el => (typeof el.style.who?.name === 'string' && el.style.who.name ? el.style.who : null);
export const whoBadge = (el, faces) => { const who = whoOf(el); return who && h('span', { class: 'bp-avatar bp-who', dataset: { color: colorFor(who.name) }, title: who.name }, faces.inside(who)); };

// Les personnes déjà connues, sans rien lire de plus : soi, les présents, celles qui ont déjà quelque chose sur ce tableau.
export function near(app) {
  const all = [app.me, ...app.live.peers, ...app.store.list().map(whoOf)].filter(p => p?.name).map(({ name, email }) => ({ name, ...(email ? { email } : {}) }));
  return [...new Map(all.reverse().map(p => [p.name.toLowerCase(), p])).values()].reverse();
}
export async function fromTables(app) {
  const { cards } = app;
  const out = [];
  for (const table of [...cards.tables.values()].filter(x => kindOf(x, cards.tuesday) === 'person').slice(0, 3)) {
    const cols = guessAll(table, 'person');
    try { for (const row of await cards.read(table.id)) { const v = viewOf({ kind: 'row', table: table.id, row: row.id, as: 'person', cols }, table, row, cards.refs, app.lang); if (v.title) out.push({ name: v.title, ...(v.email ? { email: v.email } : {}) }); } } catch (error) { /* une table illisible : les autres suffisent */ }
  }
  return out;
}
export function assign(app, anchor) {
  const { t } = app;
  if (!app.canEdit()) { say(t('state.readOnlyWhy')); return; }
  const list = app.selected().filter(canAssign);
  const keys = new Set(list.map(el => el.key));
  const set = who => { closeFloating(); app.commands.style({ who }, el => keys.has(el.key)); app.emit('selection'); };
  let people = near(app);
  const box = h('div', { class: 'bp-search-list', role: 'listbox' });
  const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const found = () => { const q = fold(input.value.trim()); return people.filter(p => fold(`${p.name} ${p.email ?? ''}`).includes(q)).slice(0, MOST); };
  const fill = () => {
    const typed = input.value.trim();
    const hits = found();
    box.replaceChildren(...hits.map(p => h('button', { type: 'button', role: 'option', class: 'bp-menu-item', on: { click: () => set(p) } }, h('span', { class: 'bp-avatar', dataset: { color: colorFor(p.name) } }, app.faces.inside(p)), h('span', { class: 'bp-menu-label' }, p.name, p.email && h('small', null, p.email)))),
      ...(typed && !hits.some(p => fold(p.name) === fold(typed)) ? [h('button', { type: 'button', class: 'bp-menu-item', on: { click: () => set({ name: typed.slice(0, 120) }) } }, h('span', { class: 'bp-menu-label' }, t('who.free', { name: typed })))] : []));
  };
  const input = h('input', { class: 'bp-input', type: 'search', placeholder: t('who.search'), 'aria-label': t('who.search'), on: { input: fill, keydown: e => { if (e.key === 'Enter') { e.preventDefault(); const [first] = found(); if (first) set(first); else if (input.value.trim()) set({ name: input.value.trim().slice(0, 120) }); } else if (e.key === 'ArrowDown') { e.preventDefault(); box.querySelector('button')?.focus(); } } } });
  const directory = async () => { closeFloating(); try { const p = await GfsLink.choosePerson({ titre: t('do.assign') }); if (p) set({ name: p.nom, ...(p.email ? { email: p.email } : {}) }); } catch (error) { if (error.code !== 'GFS_ANNULE') say(error.message, { bad: true }); } };
  fill();
  openPanel(anchor, t('do.assign'), [input, box, h('div', { class: 'bp-row' }, GfsLink.hosted && button({ text: t('insert.directory'), icon: 'person', run: directory }), list.some(whoOf) && button({ text: t('who.nobody'), icon: 'close', run: () => set(undefined) }))]);
  input.focus();
  fromTables(app).then(more => { if (!more.length || !box.isConnected) return; people = [...new Map([...more, ...people].map(p => [p.name.toLowerCase(), p])).values()]; people.sort((a, b) => a.name.localeCompare(b.name)); fill(); refit(); });
}
