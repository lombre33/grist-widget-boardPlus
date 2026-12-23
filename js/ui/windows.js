// Les petites fenêtres : raccourcis, recherche dans le tableau, fiche d'une ligne, choix d'un statut, modèles.
import { h } from '../../kit/js/dom.js';
import { ModalBase } from '../../kit/js/modal-base.js';
import { GfsLink } from '../../kit/js/gfs-link.js';
import { cellText, dateText } from '../core/cards.js';
import { safeUrl } from '../core/clipboard.js';
import { videoOf } from '../core/video.js';
import { fromTemplate } from '../core/templates.js';
import { button, say } from './widgets.js';
import { closeFloating, openMenu, openPanel } from './menu.js';
import { templateCards } from './home.js';

const windows = new Map();
// Une fenêtre par usage, avec un seul bouton « Fermer ».
function reader(id, size, t) {
  if (!windows.has(id)) { const win = ModalBase.create({ id: `bp-${id}`, titleId: `bp-${id}-title`, size }); win.close = h('button', { type: 'button', on: { click: () => win.hide() } }); win.extra = h('span', { class: 'bp-row' }); win.actions.append(win.extra, h('span', { class: 'pp-modal-spacer' }), win.close); windows.set(id, win); }
  const win = windows.get(id);
  win.close.textContent = t('common.close');
  win.extra.replaceChildren();
  return win;
}
export function help({ t }) {
  const win = reader('help', 'lg', t);
  win.title.textContent = t('top.help');
  const rows = (title, list) => h('section', null, h('h3', null, t(title)), h('dl', { class: 'bp-keys' }, list.map(([keys, label]) => h('div', null, h('dt', null, h('kbd', null, keys)), h('dd', null, t(label))))));
  win.body.replaceChildren(h('div', { class: 'bp-help' },
    rows('bar.tools', [['V', 'tool.select'], ['H', 'tool.hand'], ['N', 'tool.note'], ['T', 'tool.text'], ['R', 'tool.shape'], ['L', 'tool.line'], ['F', 'tool.frame'], ['P', 'tool.pen'], ['M', 'tool.marker'], ['E', 'tool.eraser'], ['C', 'tool.comment'], ['I', 'tool.insert'], ['Q', 'activity.add']]),
    rows('help.edit', [[t('key.dbl'), 'help.dbl'], ['Tab', 'help.tab'], [t('key.arrows'), 'help.sprout'], ['Alt + ↔', 'help.alt'], [t('key.duplicate'), 'do.duplicate'], [t('key.undo'), 'tool.undo'], [t('key.redo'), 'tool.redo'], [t('key.group'), 'do.group'], [t('key.lock'), 'do.lock'], ['[  ]', 'help.stack'], [t('key.paste'), 'help.paste']]),
    rows('help.move', [[t('key.space'), 'help.pan'], [t('key.wheel'), 'help.wheel'], [t('key.fit'), 'zoom.fit'], [t('key.fitSelection'), 'zoom.selection'], [t('key.search'), 'top.search'], ['?', 'top.help']])));
  win.show(win.close);
}
export function pickTemplate(app) {
  const win = reader('templates', 'lg', app.t);
  win.title.textContent = app.t('board.templates');
  win.body.replaceChildren(h('div', { class: 'bp-tpls' }, templateCards(app.t, id => { win.hide(); const list = fromTemplate(id, app.t); app.commands.drop(list, app.commands.beside(list)); app.fit(app.selected()); })));
  win.show();
}
export function search(app, anchor) {
  const { t } = app;
  const list = h('div', { class: 'bp-search-list', role: 'listbox' });
  let found = [];
  const go = el => { closeFloating(false); app.select([el.key]); app.fit([el]); app.stage.focus({ preventScroll: true }); };
  const fill = () => {
    const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const q = fold(input.value.trim());
    found = q ? app.store.list().filter(el => fold(`${app.titleOf(el)} ${el.text}`).includes(q)).slice(0, 30) : [];
    list.replaceChildren(...found.map(el => h('button', { type: 'button', class: 'bp-menu-item', on: { click: () => go(el) } }, h('span', { class: 'bp-dot', dataset: { color: el.color } }), h('span', { class: 'bp-menu-label' }, app.titleOf(el)))), ...(q && !found.length ? [h('p', { class: 'bp-muted' }, t('search.none'))] : []));
  };
  const input = h('input', { class: 'bp-input', type: 'search', placeholder: t('top.search'), 'aria-label': t('top.search'), on: { input: fill, keydown: e => { if (e.key === 'Enter' && found[0]) { e.preventDefault(); go(found[0]); } else if (e.key === 'ArrowDown') { e.preventDefault(); list.querySelector('button')?.focus(); } } } });
  openPanel(anchor, t('top.search'), [input, list]);
}

// ---------- cartes ----------
function statusItems(app, el) {
  const table = app.cards.tables.get(el.link.table);
  const col = table?.columns.find(c => c.id === el.link.cols?.status);
  if (!col) return null;
  const now = app.cards.view(el.link, app.lang).status?.label;
  const reason = app.readOnly ? app.t('state.readOnlyWhy') : col.isFormula ? app.t('card.formula') : undefined;
  const choices = col.choices.length ? col.choices : [...new Set([...(app.cards.rows.get(table.id)?.values() ?? [])].map(r => r[col.id]).filter(v => typeof v === 'string' && v))];
  return choices.map(c => ({ label: c, checked: c === now, reason, run: async () => { try { await app.cards.write(table.id, el.link.row, { [col.id]: c }); } catch (error) { app.failed(error, false); } } }));
}
export function statusMenu(app, key) {
  const el = app.store.get(key);
  const items = statusItems(app, el);
  if (!items?.length) { say(app.t('card.noStatus')); return; }
  openMenu(app.renderer.node(key).querySelector('.bp-pill') ?? app.renderer.node(key), [{ title: app.t('card.status') }, ...items]);
}
export async function openCard(app, el) {
  const { t } = app;
  const link = el.link ?? {};
  if (videoOf(el)) { app.video.play(el); return; }
  if (link.kind === 'url') { const url = safeUrl(link.url); if (url) window.open(url, '_blank', 'noopener,noreferrer'); else say(t('card.badUrl'), { bad: true }); return; }
  if (link.kind === 'file') {
    if (!GfsLink.hosted) { say(t('card.fileAlone')); return; }
    try { await GfsLink.openFile({ app: link.app, id: link.id, type: link.type }); } catch (error) {
      if (error.code === 'GFS_INTROUVABLE') { app.goneFiles.add(`${link.app}/${link.id}`); app.renderer.draw(el.key); say(t('card.goneWhy'), { bad: true }); } else if (error.code !== 'GFS_ANNULE') say(error.message, { bad: true });
    }
    return;
  }
  rowWindow(app, el);
}
function rowWindow(app, el) {
  const { t, cards, lang } = app;
  const link = el.link ?? {};
  const win = reader('row', 'md', t);
  const table = cards.tables.get(link.table);
  const row = cards.rows.get(link.table)?.get(link.row);
  const pairs = link.kind === 'person' ? [[t('person.role'), link.role], [t('person.email'), link.email], [t('person.phone'), link.phone]]
    : table && row ? table.columns.map(c => [c.label, c.base === 'Date' || c.base === 'DateTime' ? dateText(row[c.id], c, lang) : cellText(row[c.id], c, cards.refs)]) : [];
  win.title.textContent = app.titleOf(el);
  const value = v => { const url = safeUrl(v) ?? (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? `mailto:${v}` : null); return url ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, v) : v; };
  const shown = pairs.filter(([, v]) => v);
  win.body.replaceChildren(shown.length ? h('dl', { class: 'bp-fields' }, shown.map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, value(v))))) : h('p', { class: 'bp-muted' }, t('card.goneWhy')));
  if (link.kind === 'row') win.extra.append(button({ icon: 'refresh', text: t('card.refresh'), run: async () => { await cards.refresh(true); if (win.isOpen()) rowWindow(app, app.store.get(el.key) ?? el); } }));
  win.show(win.close);
}
