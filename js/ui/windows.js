// Les petites fenêtres : raccourcis, recherche dans le tableau, fiche d'une ligne, choix d'un statut, modèles.
import { h } from '../../kit/js/dom.js';
import { ModalBase } from '../../kit/js/modal-base.js';
import { GfsLink } from '../../kit/js/gfs-link.js';
import { safeUrl } from '../core/clipboard.js';
import { isCalendar } from '../core/calendar.js';
import { isTable } from '../core/table.js';
import { isKanban } from '../core/kanban.js';
import { videoOf } from '../core/video.js';
import { RecordWindow } from './record.js';
import { jump } from './links.js';
import { heading, say } from './widgets.js';
import { closeFloating, openMenu, openPanel } from './menu.js';
import { templateGroups } from './home.js';

const windows = new Map();
// Une fenêtre par usage, avec un seul bouton « Fermer ».
export function reader(id, size, t) {
  if (!windows.has(id)) { const win = ModalBase.create({ id: `bp-${id}`, titleId: `bp-${id}-title`, size }); win.close = h('button', { type: 'button', on: { click: () => win.hide() } }); win.extra = h('span', { class: 'bp-row' }); win.actions.append(win.extra, h('span', { class: 'pp-modal-spacer' }), win.close); windows.set(id, win); }
  const win = windows.get(id);
  win.close.textContent = t('common.close');
  win.extra.replaceChildren();
  return win;
}
export function help({ t }) {
  const win = reader('help', 'lg', t);
  win.title.textContent = t('top.help');
  const rows = (title, list) => h('section', null, heading(t(title)), h('dl', { class: 'bp-keys' }, list.map(([keys, label]) => h('div', null, h('dt', null, h('kbd', null, keys)), h('dd', null, t(label))))));
  win.body.replaceChildren(h('div', { class: 'bp-help' },
    rows('bar.tools', [['V', 'tool.select'], ['H', 'tool.hand'], ['N', 'tool.note'], ['T', 'tool.text'], ['R', 'tool.shape'], ['O', 'shape.ellipse'], ['L', 'tool.line'], ['F', 'tool.frame'], ['P', 'tool.pen'], ['M', 'tool.marker'], ['E', 'tool.eraser'], ['C', 'tool.comment'], ['Q', 'activity.add'], ['A', 'add.title'], ['D', 'map.new'], ['K', 'add.link'], ['U', 'insert.image'], ['W', 'board.templates'], ['J', 'insert.task'], ['I', 'tool.insert'], ['S', 'tool.studio']]),
    rows('help.edit', [[t('key.dbl'), 'help.dbl'], [t('key.lookCopy'), 'look.copy'], [t('key.lookPaste'), 'look.paste'], ['G', 'add.table'], ['#', 'tags.do'], ['Tab', 'help.tab'], [t('key.arrows'), 'help.sprout'], ['Alt + ↔', 'help.alt'], [t('key.duplicate'), 'do.duplicate'], [t('key.undo'), 'tool.undo'], [t('key.redo'), 'tool.redo'], [t('key.group'), 'do.group'], [t('key.stack'), 'help.stack2'], [t('key.lock'), 'do.lock'], [t('key.hide'), 'help.hide'], ['[  ]', 'help.stack'], [t('key.paste'), 'help.paste']]),
    rows('help.map', [['Tab', 'map.child'], [t('key.enter'), 'map.sibling'], ['F2', 'help.write'], ['−  +', 'help.fold'], ['[ ]', 'help.boxes'], ['-', 'help.bullets']]),
    rows('help.move', [[t('key.space'), 'help.pan'], [t('key.wheel'), 'help.wheel'], [t('key.fit'), 'zoom.fit'], [t('key.fitSelection'), 'zoom.selection'], [t('key.search'), 'top.search'], ['?', 'top.help']])));
  win.show(win.close);
}
export function pickTemplate(app, at = null) {
  const win = reader('templates', 'lg', app.t);
  win.title.textContent = app.t('board.templates');
  const pick = id => { win.hide(); app.commands.addTemplate(id, at); };
  win.body.replaceChildren(h('div', { class: 'bp-groups' }, templateGroups(app, pick)));
  win.show();
}
export function search(app, anchor) {
  const { t } = app;
  const list = h('div', { class: 'bp-search-list', role: 'listbox' });
  let found = [];
  const go = el => { closeFloating(false); app.map.reveal(el.key); app.select([el.key]); app.fit([el]); app.stage.focus({ preventScroll: true }); };
  const fill = () => {
    const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const q = fold(input.value.trim());
    found = q ? app.store.list().map(el => app.workshop.shown(el)).filter(el => fold(`${app.titleOf(el)} ${el.text} ${el.style.who?.name ?? ''}`).includes(q)).slice(0, 30) : [];
    list.replaceChildren(...found.map(el => h('button', { type: 'button', class: 'bp-menu-item', on: { click: () => go(el) } }, h('span', { class: 'bp-dot', dataset: { color: el.color } }), h('span', { class: 'bp-menu-label' }, app.titleOf(el), app.store.away.has(el.key) && h('small', null, t('hide.mark'))))), ...(q && !found.length ? [h('p', { class: 'bp-muted' }, t('search.none'))] : []));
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
  const reason = app.readOnly ? app.t('state.readOnlyWhy') : app.lockOf(table.id) ?? (col.isFormula ? app.t('card.formula') : undefined);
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
  if (isCalendar(el)) { app.calendars.add(el); return; }
  if (isTable(el)) { app.tables.enter(el); return; }
  if (isKanban(el)) { app.kanbans.add(el); return; }
  if (link.kind === 'board') { jump(app, el); return; }
  if (videoOf(el)) { app.video.play(el); return; }
  if (link.kind === 'url') { const url = safeUrl(link.url); if (url) window.open(url, '_blank', 'noopener,noreferrer'); else say(t('card.badUrl'), { bad: true }); return; }
  if (['file', 'chart', 'report'].includes(link.kind)) { // un graphique s'ouvre dans son rapport
    if (!GfsLink.hosted) { say(t('card.fileAlone')); return; }
    try { await GfsLink.openFile({ app: link.app, id: link.id, type: link.type ?? 'rapport' }); } catch (error) {
      if (error.code === 'GFS_INTROUVABLE') { app.goneFiles.add(`${link.app}/${link.id}`); app.renderer.draw(el.key); say(t('card.goneWhy'), { bad: true }); } else if (error.code !== 'GFS_ANNULE') say(error.message, { bad: true });
    }
    return;
  }
  if (link.kind === 'row') { app.recordWindow ??= new RecordWindow(app); app.recordWindow.open(el); return; }
  personWindow(app, el);
}
function personWindow(app, el) {
  const { t } = app;
  const link = el.link ?? {};
  const win = reader('row', 'md', t);
  win.title.textContent = app.titleOf(el);
  const value = v => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? h('a', { href: `mailto:${v}`, target: '_blank', rel: 'noopener noreferrer' }, v) : v);
  const shown = [[t('person.role'), link.role], [t('person.email'), link.email], [t('person.phone'), link.phone]].filter(([, v]) => v);
  win.body.replaceChildren(shown.length ? h('dl', { class: 'bp-fields' }, shown.map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, value(v))))) : h('p', { class: 'bp-muted' }, t('card.goneWhy')));
  win.show(win.close);
}
