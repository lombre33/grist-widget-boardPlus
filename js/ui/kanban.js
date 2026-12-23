// Le kanban posé sur le tableau : les lignes d'une table de Grist, une colonne par statut. Une carte glissée dans une autre colonne change de statut dans Grist ; une note lâchée devient une ligne.
import { h } from '../../kit/js/dom.js';
import { Dialogs } from '../../kit/js/dialogs.js';
import { taskRows } from '../core/cards.js';
import { isKanban, kanbanView, laneChange, lanesColumns, roomIn, shownIn } from '../core/kanban.js';
import { button, divider, grey, say } from './widgets.js';
import { carry, fits, Light, pour, under, whyNot, writeRow } from './land.js';
import { icon } from './icons.js';
import { openMenu } from './menu.js';

export class Kanbans {
  constructor(app) { this.app = app; this.lamp = new Light(); }
  table(el) { return this.app.cards.tables.get(el.link.table) ?? null; }
  by(el) { return this.table(el)?.columns.find(c => c.id === el.link.by) ?? null; }
  rows(el) { return [...(this.app.cards.rows.get(el.link.table)?.values() ?? [])]; }
  view(el) { const { cards, lang, t } = this.app; return { ...kanbanView(el.link, this.table(el), this.rows(el), cards.refs, lang), title: el.link.name || el.link.table, none: t('insert.by.none'), untitled: t('card.untitled') }; }
  // Pourquoi aucune carte ne change de colonne ; null : on peut.
  why(el) { const { app } = this; const by = this.by(el); return whyNot(app, el.link.table) ?? (!by ? app.t('kanban.noColumn') : by.isFormula ? app.t('card.formula') : null); }

  // ---------- montrer ----------
  content(el) {
    const { t, cards } = this.app;
    const view = this.view(el);
    const gone = cards.loaded(el.link) && !cards.rows.has(el.link.table);
    return { icon: 'kanban', kind: t('kanban.of', { column: this.by(el)?.label ?? el.link.by }), title: view.title, lines: view.lanes.map(l => `${l.label || view.none} (${l.cards.length}) : ${l.cards.slice(0, 12).map(c => c.title).join(', ')}`), missing: gone || (cards.tables.has(el.link.table) && !this.by(el)), kanban: view };
  }
  paint(n, el) {
    const { t, cards, readOnly } = this.app;
    const { missing, kind, kanban: view } = this.content(el);
    const loading = !cards.loaded(el.link);
    const why = missing || readOnly ? null : this.why(el);
    const room = roomIn(el);
    const card = c => h('div', { class: 'bp-kan-card', dataset: { act: 'kan-card', row: c.row }, title: c.title || t('card.untitled') }, h('b', null, c.title || t('card.untitled')), (c.person || c.dates) && h('span', { class: 'bp-kan-meta' }, c.person && h('span', null, c.person), c.dates && h('span', { class: c.late ? 'bp-late' : null }, c.dates)));
    const lane = l => {
      const { shown, rest } = shownIn(l.cards, room);
      const name = h('span', { class: `bp-kan-name${l.fill ? ' bp-pill bp-pill-colored' : ''}` }, l.label || view.none);
      if (l.fill) { name.style.background = l.fill; name.style.color = l.ink ?? '#000000'; }
      return h('div', { class: 'bp-kan-lane', dataset: { lane: String(l.value) } }, h('div', { class: 'bp-kan-head' }, name, h('span', { class: 'bp-kan-n' }, String(l.cards.length))), shown.map(card), rest > 0 && h('button', { type: 'button', tabindex: -1, class: 'bp-kan-rest', dataset: { act: 'kan-rest' } }, t('kanban.rest', { n: rest })),
        h('span', { class: 'bp-kan-space' }), grey(h('button', { type: 'button', tabindex: -1, class: 'gf-btn gf-btn-sm gf-btn-quiet bp-kan-add', dataset: { act: 'kan-add' } }, icon('plus', 13), h('span', null, t('kanban.add'))), this.why(el)));
    };
    n.classList.add('bp-kanban');
    n.classList.toggle('bp-missing', missing);
    n.replaceChildren(h('div', { class: 'bp-tab-top' }, icon('kanban', 14), h('b', null, view.title), h('span', { class: 'bp-card-kind' }, missing ? t(cards.rows.has(el.link.table) ? 'kanban.noColumn' : 'card.goneWhy') : loading ? t('home.loading') : [kind, view.more && t('kanban.more', { n: view.more })].filter(Boolean).join(' · ')), why && h('span', { class: 'bp-tab-lock', title: why }, icon('lock', 13)), !missing && h('span', { class: 'bp-card-live', title: t('card.live') })),
      h('div', { class: 'bp-kan-lanes' }, missing || loading ? [] : view.lanes.map(lane)));
    n.setAttribute('aria-label', `${kind}, ${[view.title, ...this.content(el).lines].join(', ')}`);
  }

  // ---------- les gestes ----------
  press(e, el, act, node) {
    if (!isKanban(el) || !act?.startsWith('kan-')) return null;
    if (act === 'kan-card') return this.hold(e, el, node);
    const value = this.valueOf(el, node.closest('.bp-kan-lane'));
    if (act === 'kan-rest') { this.rest(el, value, node); return true; }
    this.add(el, value);
    return true;
  }
  valueOf(el, lane) { return this.view(el).lanes.find(l => String(l.value) === lane.dataset.lane)?.value ?? ''; }
  labelOf(el, value) { const view = this.view(el); return view.lanes.find(l => l.value === value)?.label || view.none; }
  link(el, row, name = '') { return { kind: 'row', table: el.link.table, row, as: 'task', cols: el.link.cols, ...(name ? { name } : {}) }; }
  record(el, row) { return this.app.openCard({ type: 'card', style: {}, text: '', link: this.link(el, row) }); }
  hold(e, el, node) {
    const row = Number(node.dataset.row);
    const lane = ev => { const spot = under(this.app, ev, '.bp-kan-lane'); return spot?.el.link.table === el.link.table && spot.el.link.by === el.link.by ? spot : null; };
    return carry(this.app, e, node, { host: el, end: () => this.lamp.off(), click: () => this.record(el, row), link: this.link(el, row, node.title),
      over: ev => { const spot = lane(ev); if (spot) this.lamp.on(spot.node, Boolean(this.why(spot.el))); else this.lamp.off(); },
      drop: ev => { const spot = lane(ev); if (!spot) return false; this.move(spot.el, [row], this.valueOf(spot.el, spot.node)); return true; } });
  }
  // Des cartes changent de colonne : la valeur s'écrit dans Grist, et se défait d'un clic.
  async move(el, ids, value) {
    const { app } = this;
    const why = this.why(el);
    if (why) { say(why, { bad: true }); return; }
    const by = this.by(el);
    const known = app.cards.rows.get(el.link.table);
    const list = ids.filter(id => known?.get(id) && laneChange(known.get(id), by, value));
    if (!list.length) return;
    const done = app.t('kanban.moved', { n: list.length, lane: this.labelOf(el, value) });
    if (list.length === 1) { await writeRow(app, el.link.table, list[0], { [by.id]: value }, done); return; }
    const before = list.map(id => known.get(id)[by.id] ?? null);
    const write = async values => { try { await app.port.apply([['BulkUpdateRecord', el.link.table, list, { [by.id]: values }]]); await app.cards.refresh(true); return true; } catch (error) { app.failed(error, false); return false; } };
    if (await write(list.map(() => value))) say(done, { action: { label: app.t('tool.undo'), run: () => write(before) } });
  }
  over(e, list) {
    const spot = under(this.app, e, '.bp-kan-lane', new Set(list.map(el => el.key)));
    const kind = spot && fits(list, spot.el.link.table);
    if (kind) this.lamp.on(spot.node, Boolean(this.why(spot.el))); else this.lamp.off();
    return kind ? { ...spot, kind } : null;
  }
  drop(e, list) {
    const spot = this.over(e, list);
    this.lamp.off();
    if (!spot) return false;
    this.app.store.cancel();
    const value = this.valueOf(spot.el, spot.node);
    const why = this.why(spot.el);
    if (why) say(why, { bad: true });
    else if (spot.kind === 'cards') this.move(spot.el, list.map(el => el.link.row), value);
    else this.take(spot.el, value, list);
    return true;
  }
  async take(el, value, notes) {
    const { app } = this;
    const table = this.table(el);
    const { cols, by } = el.link;
    const action = taskRows(notes, table, cols, { refs: app.cards.refs });
    if (!action) { say(app.t('table.noTitle'), { bad: true }); return; }
    action[3][by] = notes.map(() => value);
    try { await pour(app, { host: el, notes, table, action, as: 'task', cols, done: app.t('kanban.took', { n: notes.length, lane: this.labelOf(el, value) }) }); } catch (error) { app.failed(error, false); }
  }
  // Un titre, et la ligne s'ajoute dans la colonne.
  async add(el, value = this.view(el).lanes[0]?.value ?? '') {
    const { app } = this;
    const why = this.why(el);
    if (why) { say(why, { bad: true }); return; }
    const title = (await Dialogs.prompt({ title: app.t('kanban.add'), label: app.t('kanban.addLabel', { lane: this.labelOf(el, value) }), value: '' }))?.trim();
    if (title) await this.take(el, value, [{ key: '', type: 'note', text: title, style: {} }]);
  }
  rest(el, value, node) { const lane = this.view(el).lanes.find(l => l.value === value); openMenu(node, [{ title: this.labelOf(el, value) }, ...lane.cards.map(c => ({ label: c.title || this.app.t('card.untitled'), hint: c.person || undefined, icon: 'task', run: () => this.record(el, c.row) }))]); }
  buttons(el) {
    const { app } = this;
    const { t, store } = app;
    const table = this.table(el);
    const list = table ? lanesColumns(table) : [];
    return [button({ id: 'kan-add', icon: 'plus', text: t('kanban.add'), reason: this.why(el), run: () => this.add(store.get(el.key)) }),
      button({ id: 'kan-by', icon: 'kanban', text: t('kanban.by'), menu: true, reason: list.length ? null : t(table ? 'kanban.noChoice' : 'card.goneWhy'), run: n => openMenu(n, [{ title: t('kanban.by') }, ...list.map(c => ({ label: c.label, checked: c.id === el.link.by, run: () => store.set(el.key, { link: { ...store.get(el.key).link, by: c.id } }) }))]) }), divider()];
  }
}
