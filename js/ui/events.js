// « Créer des événements » : les notes choisies, dans l'ordre de lecture, se suivent dans un agenda (celui de Calendar+ ou n'importe quelle table datée), et peuvent se changer en cartes reliées.
import { h } from '../../kit/js/dom.js';
import { GfsLink } from '../../kit/js/gfs-link.js';
import { ModalBase } from '../../kit/js/modal-base.js';
import { guessAll, isOwnTable, kindOf, noteToCard } from '../core/cards.js';
import { dateInput, eventRows, parseDate } from '../core/record.js';
import { readingOrder } from '../core/geometry.js';
import { button, empty, field, grey, say, select } from './widgets.js';

const AGENDAS = 'Calendrier_Agendas';
const LENGTHS = [5, 10, 15, 30, 45, 60, 90, 120, 240, 480];
// Les tables où l'on peut écrire un titre et un début : celle de Calendar+ d'abord.
export function datedTables({ cards }) {
  const usable = x => { const c = guessAll(x, 'event'); return !isOwnTable(x.id) && [c.title, c.start].every(id => id && !x.columns.find(y => y.id === id).isFormula); };
  const rank = x => (x.id === 'Calendrier_Events' ? 0 : kindOf(x, cards.tuesday) === 'event' ? 1 : 2);
  return [...cards.tables.values()].filter(usable).sort((a, b) => rank(a) - rank(b));
}
// Calendar+ range chaque événement dans un agenda : sans lui, l'événement n'apparaîtrait dans aucun. Rend [la colonne ou null, les agendas].
export async function agendasOf({ cards, port }, table) {
  const column = table?.columns.find(c => c.refTable === AGENDAS && c.base === 'Ref') ?? null;
  return [column, column && cards.tables.has(AGENDAS) ? (await port.rows(AGENDAS)).filter(r => r.Name) : []];
}
export class EventWindow {
  constructor(app) { this.app = app; this.minutes = 30; this.convert = true; }
  async open(notes) {
    const { app } = this;
    const { t } = app;
    if (app.readOnly) { say(t('state.readOnlyWhy')); return; }
    this.notes = readingOrder(notes);
    if (!this.win) { this.win = ModalBase.create({ id: 'bp-events', titleId: 'bp-events-title' }); Object.assign(this, this.win.addButtons()); this.cancel.addEventListener('click', () => this.win.hide()); this.ok.addEventListener('click', () => this.create()); }
    await app.readModel();
    this.win.title.textContent = t('events.title', { n: notes.length });
    this.cancel.textContent = t('common.cancel');
    this.ok.textContent = t('events.create', { n: notes.length });
    const tables = datedTables(app);
    this.pick(tables.find(x => x.id === this.table?.id) ?? tables.find(x => !app.lockOf(x.id)) ?? tables[0] ?? null);
    await this.agendas();
    this.draw();
    this.win.show();
  }
  pick(table) { this.table = table; this.cols = table ? guessAll(table, 'event') : {}; }
  async agendas() {
    [this.agendaCol, this.list] = await agendasOf(this.app, this.table);
    if (!this.list.some(r => r.id === this.agenda)) this.agenda = this.list[0]?.id ?? null;
  }
  draw() {
    const { t, cards, lang } = this.app;
    const { table } = this;
    const lock = table && this.app.lockOf(table.id);
    if (!table) { grey(this.ok, t('events.none')); this.win.body.replaceChildren(empty('event', t('events.none'), t('events.noneWhy'))); return; }
    const column = table.columns.find(c => c.id === this.cols.start);
    const timed = column.base === 'DateTime';
    if (this.start === undefined) this.start = this.nextHour(column);
    const input = h('input', { class: 'bp-input', type: timed ? 'datetime-local' : 'date', on: { input: () => { this.start = parseDate(input.value, column); this.preview(); } } });
    input.value = dateInput(this.start, column);
    const parts = [field(t('tasks.table'), select(datedTables(this.app).map(x => ({ value: x.id, label: x.id })), table.id, async id => { this.pick(cards.tables.get(id)); await this.agendas(); this.draw(); }), lock)];
    if (lock) {
      grey(this.ok, lock);
      this.win.body.replaceChildren(h('div', { class: 'bp-form' }, parts, button({ text: t('apps.openCalendar'), icon: 'open', run: () => GfsLink.openApp('calendrier').catch(error => { if (error.code !== 'GFS_ANNULE') say(error.message, { bad: true }); }) })));
      return;
    }
    if (this.agendaCol) parts.push(field(t('events.agenda'), this.list.length ? select(this.list.map(r => ({ value: String(r.id), label: r.Name })), String(this.agenda), id => { this.agenda = Number(id); }) : h('p', { class: 'bp-muted' }, t('events.noAgenda'))));
    parts.push(field(t('events.start'), input));
    if (timed) parts.push(field(t('events.length'), select(LENGTHS.map(n => ({ value: String(n), label: t('events.minutes', { n }) })), String(this.minutes), v => { this.minutes = Number(v); this.preview(); })));
    const box = h('input', { type: 'checkbox', checked: this.convert, on: { change: () => { this.convert = box.checked; } } });
    this.lines = h('ul', { class: 'bp-task-list' });
    this.win.body.replaceChildren(h('div', { class: 'bp-form' }, parts, h('label', { class: 'bp-check' }, box, h('span', null, t('events.convert'))), this.lines));
    this.lang = lang;
    this.preview();
  }
  nextHour(column) { return column.base === 'Date' ? parseDate(new Date().toISOString().slice(0, 10), column) : Math.ceil(Date.now() / 3600000) * 3600; }
  preview() {
    const column = this.table.columns.find(c => c.id === this.cols.start);
    const timed = column.base === 'DateTime';
    grey(this.ok, !Number.isFinite(this.start) ? this.app.t('events.needStart') : this.agendaCol && !this.agenda ? this.app.t('events.noAgenda') : null);
    const when = i => (Number.isFinite(this.start) ? dateInput(this.start + i * (timed ? this.minutes * 60 : 86400), column) : '');
    this.lines.replaceChildren(...this.notes.slice(0, 12).map((n, i) => h('li', null, h('b', null, timed ? when(i).slice(11) : when(i).split('-').reverse().join('/')), ` ${n.text.replace(/\s+/g, ' ').slice(0, 80)}`)), ...(this.notes.length > 12 ? [h('li', null, '…')] : []));
  }
  async create() {
    const { app, table, cols } = this;
    const { t } = app;
    if (this.busy || !table) return;
    this.busy = true;
    try {
      const notes = this.notes.map(n => app.store.get(n.key)).filter(n => n?.text.trim());
      const action = eventRows(notes, table, cols, { start: this.start, minutes: this.minutes, extra: this.agendaCol ? { [this.agendaCol.id]: this.agenda } : {} });
      if (!action || !notes.length) { say(t('events.none'), { bad: true }); return; }
      const [ids] = await app.port.apply([action]);
      this.win.hide();
      if (this.convert) app.store.update(notes.map((n, i) => noteToCard(n, { kind: 'row', table: table.id, row: ids[i], as: 'event', cols, name: n.text.replace(/\s+/g, ' ').trim() })));
      await app.cards.refresh(true);
      app.emit('selection');
      say(t('events.done', { n: notes.length, table: table.id }));
      this.start = undefined;
    } catch (error) { app.failed(error, false); } finally { this.busy = false; }
  }
}
