// Les onglets « Table » et « Kanban » de la fenêtre « Insérer » : une table de Grist, ses colonnes, et elle se pose vivante sur le tableau.
import { h } from '../../kit/js/dom.js';
import { guessAll, isOwnTable, kindOf } from '../core/cards.js';
import { kanbanCard, lanesColumns } from '../core/kanban.js';
import { blankTable, columnsOf, LIVE, liveCard } from '../core/table.js';
import { button, empty, field, grey, select } from './widgets.js';

const listed = app => [...app.cards.tables.values()].filter(x => !isOwnTable(x.id) && columnsOf(x).length);
const again = (win, source) => button({ text: win.app.t('card.refresh'), icon: 'refresh', run: async () => { await win.app.readModel(); win.show(source); } });
const drop = (win, el) => { win.win.hide(); win.app.commands.drop([el], win.at ?? undefined); win.app.cards.refresh(true); };
export const placeFree = (app, at = null) => { const [el] = app.commands.drop([blankTable(4, 3, { by: app.me.name })], at ?? undefined); if (el) app.tables.enter(app.store.get(el.key)); };

export function tableTab(win) {
  const { app } = win;
  const { t } = app;
  const free = button({ text: t('table.placeFree'), icon: 'table', run: () => { win.win.hide(); placeFree(app, win.at); } });
  const tables = listed(app);
  if (!tables.length) { win.main.replaceChildren(empty('table', t('insert.noTable'), t('insert.noTableWhy'), again(win, 'grid'), free)); return; }
  const table = tables.find(x => x.id === win.tableOf.grid) ?? tables[0];
  win.tableOf.grid = table.id;
  const chosen = new Set(columnsOf(table).slice(0, LIVE.most).map(c => c.id));
  const place = button({ text: t('insert.place'), kind: 'primary', run: () => drop(win, liveCard(table, columnsOf(table).filter(c => chosen.has(c.id)).map(c => c.id), app.me.name)) });
  const boxes = columnsOf(table).map(c => { const box = h('input', { type: 'checkbox', checked: chosen.has(c.id), on: { change: () => { if (box.checked) chosen.add(c.id); else chosen.delete(c.id); grey(place, chosen.size ? null : t('table.lastColumn')); } } }); return h('label', { class: 'bp-check' }, box, h('span', null, c.label)); });
  win.main.replaceChildren(h('div', { class: 'bp-form' }, h('p', { class: 'bp-muted' }, t('table.why')), field(t('insert.table'), select(tables.map(x => ({ value: x.id, label: x.id })), table.id, id => { win.tableOf.grid = id; tableTab(win); }), app.lockOf(table.id)),
    h('fieldset', { class: 'bp-tab-pick' }, h('legend', null, t('table.columns')), boxes), h('div', { class: 'bp-row' }, place, free)));
}
export function kanbanTab(win) {
  const { app } = win;
  const { t, cards } = app;
  const rank = x => (kindOf(x, cards.tuesday) === 'task' ? 0 : 1);
  const tables = listed(app).filter(x => lanesColumns(x).length).sort((a, b) => rank(a) - rank(b));
  if (!tables.length) { win.main.replaceChildren(empty('kanban', t('kanban.none'), t('kanban.noneWhy'), again(win, 'kanban'))); return; }
  const table = tables.find(x => x.id === win.tableOf.kanban) ?? tables[0];
  win.tableOf.kanban = table.id;
  const cols = cards.tuesday.get(table.id)?.cols ?? guessAll(table, 'task');
  const lanes = lanesColumns(table);
  let by = (lanes.find(c => c.id === cols.status) ?? lanes[0]).id;
  const place = () => { const c = lanes.find(x => x.id === by); drop(win, kanbanCard(table, cols, by, c.choices.length || 4, app.me.name)); };
  win.main.replaceChildren(h('div', { class: 'bp-form' }, h('p', { class: 'bp-muted' }, t('kanban.why')), field(t('insert.table'), select(tables.map(x => ({ value: x.id, label: x.id })), table.id, id => { win.tableOf.kanban = id; kanbanTab(win); }), app.lockOf(table.id)),
    field(t('kanban.by'), select(lanes.map(c => ({ value: c.id, label: c.label })), by, v => { by = v; })), button({ text: t('insert.place'), kind: 'primary', run: place })));
}
