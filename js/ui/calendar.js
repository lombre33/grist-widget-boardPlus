// Le cadre « calendrier » sur le tableau : un mois d'une table d'événements. Une note lâchée sur un jour y devient un événement ; un événement se glisse d'un jour à l'autre, ou se pose en carte sur le tableau.
import { h } from '../../kit/js/dom.js';
import { Dialogs } from '../../kit/js/dialogs.js';
import { libelleJour } from '../../kit/js/calendrier/noyau/format.js';
import { dateInput } from '../core/record.js';
import { fitting, gridOf, isCalendar, monthView, movedTo, rowsOnDay, SIZE, today, turned } from '../core/calendar.js';
import { guessAll, noteToCard } from '../core/cards.js';
import { isLocked, normalize } from '../core/model.js';
import { agendasOf, asksFor, datedTables } from './events.js';
import { button, empty, field, grey, say, select } from './widgets.js';
import { icon } from './icons.js';
import { openMenu } from './menu.js';

const SLOP = 4;
export class Calendars {
  constructor(app) { this.app = app; }
  view(el) { const { cards, lang } = this.app; return monthView(el.link, cards.tables.get(el.link.table), [...(cards.rows.get(el.link.table)?.values() ?? [])], cards.refs, lang); }

  // ---------- montrer ----------
  content(el) {
    const { t, cards } = this.app;
    const missing = cards.loaded(el.link) && !cards.rows.has(el.link.table);
    const view = this.view(el);
    const events = view.weeks.flat().filter(d => d.inside).flatMap(d => d.events.map(e => `${d.number} : ${e.title}`));
    return { icon: 'agenda', kind: t('calendar.of', { table: el.link.agenda?.name || el.link.table }), title: view.title, lines: events.slice(0, 40), missing, month: view };
  }
  paint(n, el) {
    const { t, readOnly } = this.app;
    const c = this.content(el);
    const { room } = gridOf(el, c.month.weeks.length);
    const nav = (act, name, label) => grey(h('button', { type: 'button', tabindex: -1, class: 'gf-btn gf-btn-sm gf-btn-quiet bp-btn-icon bp-cal-nav', dataset: { act }, title: t(label), 'aria-label': t(label) }, icon(name, 14)), readOnly ? t('state.readOnlyWhy') : null);
    const chip = e => h('div', { class: 'bp-cal-event', dataset: { act: 'event', row: e.row, color: e.color, ...(e.repeats ? { repeats: '1' } : {}) }, title: [e.time, e.title || t('card.untitled')].filter(Boolean).join(' ') }, e.time && !e.more ? h('b', null, e.time) : null, ` ${e.title || t('card.untitled')}`);
    const cell = d => {
      const { shown, rest } = fitting(d.events, room);
      return h('div', { class: `bp-cal-day${d.inside ? '' : ' bp-cal-out'}${d.today ? ' bp-cal-today' : ''}`, dataset: { day: d.day } }, h('span', { class: 'bp-cal-number' }, String(d.number)), shown.map(chip), rest > 0 && h('div', { class: 'bp-cal-rest', dataset: { act: 'rest' }, title: t('calendar.rest', { n: d.events.length }) }, `+${rest}`));
    };
    n.classList.add('bp-calendar');
    n.classList.toggle('bp-missing', c.missing);
    n.replaceChildren(h('div', { class: 'bp-cal-head' }, h('b', null, c.title), h('span', { class: 'bp-card-kind' }, c.missing ? t('card.goneWhy') : c.kind), nav('month-back', 'left', 'calendar.back'), nav('month-now', 'event', 'calendar.now'), nav('month-next', 'right', 'calendar.next')),
      h('div', { class: 'bp-cal-names' }, c.month.names.map(name => h('span', null, name))), h('div', { class: 'bp-cal-weeks' }, c.month.weeks.map(w => h('div', { class: 'bp-cal-week' }, w.map(cell)))));
    n.setAttribute('aria-label', `${c.kind}, ${[c.title, ...c.lines].join(', ')}`);

  }

  // ---------- les gestes ----------
  // Le bouton d'un mois répond au premier clic, même sous la bordure de la sélection.
  turn(el, act) {
    if (!this.app.canEdit()) { say(this.app.t('state.readOnlyWhy')); return; }
    const { month, ...link } = el.link;
    this.app.store.set(el.key, { link: act === 'month-now' ? link : turned(el.link, act === 'month-next' ? 1 : -1) });
  }
  // Le jour d'un calendrier sous le pointeur, en ignorant ce que l'on tient.
  dayAt(e, held = new Set()) {
    for (const top of document.elementsFromPoint(e.clientX, e.clientY)) {
      const n = top.closest?.('.bp-node');
      if (!n || held.has(n.dataset.key)) continue;
      const node = top.closest('.bp-cal-day');
      return node ? { node, day: node.dataset.day, el: this.app.store.get(n.dataset.key) } : null; // un autre élément est posé devant
    }
    return null;
  }
  light(spot, why = el => this.why(el)) {
    if (this.lit === spot?.node) return;
    this.lit?.classList.remove('bp-cal-over', 'bp-cal-no');
    this.lit = spot?.node ?? null;
    this.lit?.classList.add(why(spot.el) ? 'bp-cal-no' : 'bp-cal-over');
  }
  // Pourquoi rien ne s'écrit dans la table de ce calendrier ; null : on peut.
  why(el) { const { app } = this; return app.readOnly ? app.t('state.readOnlyWhy') : !app.cards.tables.has(el.link.table) ? app.t('card.goneWhy') : app.lockOf(el.link.table); }
  // Pourquoi aucun événement ne s'y ajoute : dans la suite, Calendar+ les crée à la demande de Board+ ; changer un jour, lui, reste à faire chez Calendar+.
  whyAdd(el) { const { app } = this; return !app.readOnly && app.cards.tables.has(el.link.table) && asksFor(app, el.link.table) ? null : this.why(el); }
  // Ce qui, dans un déplacement, peut entrer dans un calendrier : des notes écrites, ou les cartes d'événements de sa table.
  #fits(list, cal) {
    const free = list.filter(el => el && !isLocked(el));
    if (free.length && free.every(el => ['note', 'text', 'shape'].includes(el.type) && el.text.trim())) return 'notes';
    return free.length === 1 && free[0].link?.kind === 'row' && free[0].link.table === cal.link.table ? 'card' : null;
  }
  over(e, list) { const spot = this.dayAt(e, new Set(list.map(el => el.key))); const good = spot && this.#fits(list, spot.el); this.light(good ? spot : null, good === 'notes' ? el => this.whyAdd(el) : undefined); return good ? spot : null; }
  // Le geste se termine sur un jour : les éléments reprennent leur place, et l'événement s'écrit. Vrai : c'est fait, le déplacement n'a pas lieu.
  drop(e, list) {
    const spot = this.over(e, list);
    this.light(null);
    if (!spot) return false;
    const { app } = this;
    app.store.cancel();
    const card = this.#fits(list, spot.el) === 'card';
    const why = card ? this.why(spot.el) : this.whyAdd(spot.el);
    if (why) say(why, { bad: true });
    else if (card) this.move(spot.el, list[0].link.row, null, spot.day);
    else this.create(spot.el, spot.day, list);
    return true;
  }
  // Des notes deviennent des événements. Une note reliée, commentée, votée ou confiée garde sa place en carte d'événement : ce qui y tient n'est pas perdu. Les autres sont dans le calendrier, elles quittent le tableau.
  async create(cal, day, notes) {
    const { app } = this;
    const { t, store, cards, sync } = app;
    const table = cards.tables.get(cal.link.table);
    if (this.busy || !table) return;
    if (asksFor(app, table.id)) { await app.makeEvents(notes, { table: table.id, when: `${day}T09:00`, minutes: 60, agenda: cal.link.agenda?.name }); return; }
    this.busy = true;
    try {
      const [column, list] = cal.link.agenda ? [null, []] : await agendasOf(app, table);
      const action = rowsOnDay(notes, cal.link, table, day, column && list[0] ? { [column.id]: list[0].id } : {});
      if (!action || (column && !list.length)) { say(t(action ? 'events.noAgenda' : 'calendar.cannot'), { bad: true }); return; }
      const [ids] = await app.port.apply([action]);
      const here = notes.map((n, i) => ({ el: store.get(n.key), row: ids[i] })).filter(x => x.el);
      const lines = store.list().filter(el => el.type === 'line');
      const tied = ({ el }) => el.style.who || el.group || lines.some(l => l.from === el.key || l.to === el.key) || sync.votes.some(v => v.Element === el.key) || sync.comments.some(c => c.Element === el.key);
      const gone = here.filter(x => !tied(x)).map(x => x.el);
      store.run(s => {
        s.update(here.filter(tied).map(({ el, row }) => noteToCard(el, { kind: 'row', table: table.id, row, as: 'event', cols: cal.link.cols, name: el.text.replace(/\s+/g, ' ').trim() })));
        if (gone.length) s.remove(gone.map(el => el.key));
      });
      app.select([cal.key]);
      await cards.refresh(true);
      const undo = async () => { try { await app.port.apply([['BulkRemoveRecord', table.id, ids]]); store.run(s => { s.addAll(gone.filter(el => !s.has(el.key)), { back: true }); s.update(here.filter(tied).map(({ el }) => el).filter(el => s.has(el.key))); }); await cards.refresh(true); } catch (error) { app.failed(error, false); } };
      say(t('calendar.done', { n: notes.length, day: libelleJour(day, app.lang) }), { action: { label: t('tool.undo'), run: undo } });
    } catch (error) { app.failed(error, false); } finally { this.busy = false; }
  }
  // Un événement change de jour. `from` : le jour saisi, null pour le premier jour de l'événement.
  async move(cal, rowId, from, to) {
    const { app } = this;
    const { t, cards } = app;
    const table = cards.tables.get(cal.link.table);
    const row = cards.rows.get(cal.link.table)?.get(rowId);
    if (!table || !row) return;
    const first = from ?? dateInput(row[cal.link.cols.start], table.columns.find(c => c.id === cal.link.cols.start)).slice(0, 10);
    if (!first) { say(t('calendar.noDate')); return; }
    const plan = movedTo(row, table, cal.link.cols, first, to);
    if (!plan) return;
    if (plan.fixed) { say(t(plan.fixed === 'repeat' ? 'calendar.repeats' : 'card.formula'), { bad: true }); return; }
    const before = Object.fromEntries(Object.keys(plan.values).map(id => [id, row[id]]));
    const write = async values => { try { await cards.write(table.id, rowId, values); return true; } catch (error) { app.failed(error, false); return false; } };
    if (await write(plan.values)) say(t('calendar.moved', { day: libelleJour(to, app.lang) }), { action: { label: t('tool.undo'), run: () => write(before) } });
  }
  record(cal, rowId) { return this.app.openCard({ type: 'card', style: {}, text: '', link: { kind: 'row', table: cal.link.table, row: rowId, as: 'event', cols: cal.link.cols } }); }
  // Tenir un événement : un clic ouvre sa fiche ; lâché sur un autre jour il s'y déplace ; lâché hors du calendrier il se pose en carte.
  hold(e, cal, node) {
    const { app } = this;
    const rowId = Number(node.dataset.row);
    const from = node.closest('.bp-cal-day').dataset.day;
    const start = { x: e.clientX, y: e.clientY };
    let ghost = null;
    const end = () => { ghost?.remove(); ghost = null; this.light(null); };
    return { quiet: true, stop: end, move: ev => {
      if (!ghost && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < SLOP) return;
      if (!ghost) { if (!app.canEdit()) return; ghost = node.cloneNode(true); ghost.classList.add('bp-cal-ghost'); app.root.append(ghost); }
      ghost.style.transform = `translate(${ev.clientX + 8}px, ${ev.clientY + 6}px)`;
      const spot = this.dayAt(ev);
      this.light(spot?.el.link.table === cal.link.table ? spot : null);
    }, up: ev => {
      const moved = Boolean(ghost);
      end();
      if (!moved) { this.record(cal, rowId); return; }
      const spot = this.dayAt(ev);
      if (spot?.el.link.table === cal.link.table) { const why = this.why(cal); if (why) say(why, { bad: true }); else this.move(cal, rowId, from, spot.day); return; }
      if (document.elementsFromPoint(ev.clientX, ev.clientY).some(n => n.closest?.('.bp-ui, .bp-float-bar') || n.closest?.('.bp-node')?.dataset.key === cal.key)) return;
      app.commands.drop([normalize({ type: 'card', w: 260, h: 124, by: app.me.name, link: { kind: 'row', table: cal.link.table, row: rowId, as: 'event', cols: cal.link.cols, name: node.title } })], app.camera.toWorld(ev.clientX, ev.clientY));
      app.cards.refresh(true);
    } };
  }
  // « +3 » : tous les événements de ce jour.
  rest(el, node) {
    const day = this.view(el).weeks.flat().find(d => d.day === node.closest('.bp-cal-day').dataset.day);
    openMenu(node, [{ title: libelleJour(day.day, this.app.lang) }, ...day.events.map(e => ({ label: [e.time, e.title || this.app.t('card.untitled')].filter(Boolean).join(' '), icon: 'event', run: () => this.record(el, e.row) }))]);
  }
  // Un double clic sur un jour, ou le bouton « Ajouter un événement » : un titre, et l'événement s'écrit.
  async add(el, day = null) {
    const { app } = this;
    const { t } = app;
    const why = this.whyAdd(el);
    if (why) { say(why, { bad: true }); return; }
    const month = this.view(el).weeks.flat();
    const at = day ?? month.find(d => d.today)?.day ?? month.find(d => d.inside).day;
    const title = (await Dialogs.prompt({ title: t('calendar.add'), label: t('calendar.addLabel', { day: libelleJour(at, app.lang) }), value: '' }))?.trim();
    if (title) await this.create(el, at, [{ key: '', type: 'note', x: 0, y: 0, w: 170, h: 170, text: title, style: {} }]);
  }
  buttons(el) {
    const { app } = this;
    const { t } = app;
    return [button({ id: 'cal-back', icon: 'left', label: t('calendar.back'), run: () => this.turn(app.store.get(el.key), 'month-back') }), button({ id: 'cal-now', text: t('calendar.today'), run: () => this.turn(app.store.get(el.key), 'month-now') }), button({ id: 'cal-next', icon: 'right', label: t('calendar.next'), run: () => this.turn(app.store.get(el.key), 'month-next') }),
      button({ id: 'cal-add', icon: 'plus', text: t('calendar.add'), reason: this.whyAdd(el), run: () => this.add(app.store.get(el.key)) })];
  }
}

// L'onglet « Calendrier » de la fenêtre « Insérer » : une table datée, un agenda s'il y en a plusieurs.
export async function calendarTab(win) {
  const { app } = win;
  const { t, cards } = app;
  const tables = datedTables(app);
  if (!tables.length) { win.main.replaceChildren(empty('agenda', t('events.none'), t('events.noneWhy'), button({ text: t('card.refresh'), icon: 'refresh', run: async () => { await app.readModel(); win.show('calendar'); } }))); return; }
  const table = tables.find(x => x.id === win.tableOf.calendar) ?? tables[0];
  win.tableOf.calendar = table.id;
  const [column, agendas] = await agendasOf(app, table).catch(() => [null, []]);
  if (win.source !== 'calendar') return;
  let agenda = '';
  const which = column && agendas.length ? select([{ value: '', label: t('calendar.all') }, ...agendas.map(a => ({ value: String(a.id), label: a.Name }))], '', v => { agenda = v; }) : null;
  const place = () => {
    const one = agendas.find(a => String(a.id) === agenda);
    win.win.hide();
    app.commands.drop([normalize({ type: 'card', w: SIZE.w, h: SIZE.h, by: app.me.name, link: { kind: 'calendar', table: table.id, cols: guessAll(table, 'event'), month: today().slice(0, 7), ...(one ? { agenda: { column: column.id, id: one.id, name: one.Name } } : {}) } })], win.at ?? undefined);
    cards.refresh(true);
  };
  const lock = app.lockOf(table.id);
  win.main.replaceChildren(h('div', { class: 'bp-form' }, h('p', { class: 'bp-muted' }, t('calendar.why')), field(t('insert.table'), select(tables.map(x => ({ value: x.id, label: x.id })), table.id, id => { win.tableOf.calendar = id; calendarTab(win); }), lock), which && field(t('events.agenda'), which), button({ text: t('insert.place'), kind: 'primary', run: place })));
}
