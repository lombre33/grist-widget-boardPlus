// « Créer des événements » : les notes choisies, dans l'ordre de lecture, se suivent dans un agenda (celui de Calendar+ ou n'importe quelle table datée), et peuvent se changer en cartes reliées.
// Dans la suite, Board+ n'écrit pas dans Calendar+ : il lui demande de créer les événements (`GfsLink.demander`), dit ce qui part, puis ce qui a été créé ou refusé.
import { h } from '../../kit/js/dom.js';
import { GfsLink } from '../../kit/js/gfs-link.js';
import { ModalBase } from '../../kit/js/modal-base.js';
import { guessAll, isOwnTable, kindOf, noteToCard } from '../core/cards.js';
import { CALENDAR, EVENTS_MAX, eventsToAsk, later, nextHour, outcome, reconcile, unsure } from '../core/event-ask.js';
import { dateInput, eventRows, parseDate } from '../core/record.js';
import { readingOrder } from '../core/geometry.js';
import { button, empty, field, grey, say, select } from './widgets.js';

const AGENDAS = 'Calendrier_Agendas';
const LENGTHS = [5, 10, 15, 30, 45, 60, 90, 120, 240, 480];
const cardTable = (app, id) => app.cards.tables.get(id) ?? null;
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
// Cette table se remplit en le demandant à Calendar+ : dans la suite seulement ; app seule, Board+ y écrit.
export const asksFor = (app, id) => app.port.hosted && id === CALENDAR.table;
const openCalendar = app => button({ text: app.t('apps.openCalendar'), icon: 'open', run: () => GfsLink.openApp(CALENDAR.app).catch(error => { if (error.code !== 'GFS_ANNULE') say(error.message, { bad: true }); }) });
const bare = text => text.replace(/\s+/g, ' ').trim();
export class EventWindow {
  constructor(app) { this.app = app; this.minutes = 30; this.convert = true; }
  // `to` : la table, le début (sans fuseau) et le nom de l'agenda déjà choisis, quand des notes sont lâchées sur un jour. Une note sans clé n'est pas sur le tableau : rien à y changer.
  async open(notes, to = null) {
    const { app } = this;
    const { t } = app;
    if (app.readOnly) { say(t('state.readOnlyWhy')); return; }
    if (this.waiting) { this.win.show(); return; }
    this.notes = readingOrder(notes);
    this.refused = null;
    if (!this.win) { this.win = ModalBase.create({ id: 'bp-events', titleId: 'bp-events-title' }); Object.assign(this, this.win.addButtons()); this.cancel.addEventListener('click', () => this.win.hide()); this.ok.addEventListener('click', () => (this.asks ? this.ask() : this.create())); }
    await app.readModel();
    const tables = datedTables(app);
    this.pick(to?.table ?? [this.target, ...tables.map(x => x.id)].find(id => id && (asksFor(app, id) || (cardTable(app, id) && !app.lockOf(id)))) ?? (app.port.hosted ? CALENDAR.table : tables[0]?.id ?? null));
    await this.agendas();
    if (to) Object.assign(this, { when: to.when, agendaName: to.agenda ?? '', minutes: to.minutes });
    this.draw();
    this.win.show();
  }
  pick(id) { this.target = id; this.table = cardTable(this.app, id); this.asks = asksFor(this.app, id); this.cols = this.table ? guessAll(this.table, 'event') : {}; }
  async agendas() {
    [this.agendaCol, this.list] = await agendasOf(this.app, this.table);
    if (!this.list.some(r => r.id === this.agenda)) this.agenda = this.list[0]?.id ?? null;
    if (!this.list.some(r => r.Name === this.agendaName)) this.agendaName = '';
  }
  // Où vont les événements. Dans la suite, Calendar+ est proposé même s'il n'a encore rien écrit dans ce document.
  where(lock = null) {
    const { app } = this;
    const list = datedTables(app).map(x => ({ value: x.id, label: asksFor(app, x.id) ? 'Calendar+' : x.id }));
    if (app.port.hosted && !list.some(x => x.value === CALENDAR.table)) list.unshift({ value: CALENDAR.table, label: 'Calendar+' });
    return field(app.t('tasks.table'), select(list, this.target, async id => { this.pick(id); this.refused = null; await this.agendas(); this.draw(); }), lock);
  }
  lengths() { const { t } = this.app; return field(t('events.length'), select(LENGTHS.map(n => ({ value: String(n), label: t('events.minutes', { n }) })), String(this.minutes), v => { this.minutes = Number(v); this.preview(); })); }
  keep() { const box = h('input', { type: 'checkbox', checked: this.convert, on: { change: () => { this.convert = box.checked; } } }); return this.notes.some(n => n.key) && h('label', { class: 'bp-check' }, box, h('span', null, this.app.t('events.convert'))); }
  draw() {
    const { t } = this.app;
    const { table } = this;
    const n = this.notes.length;
    this.win.title.textContent = t('events.title', { n });
    this.cancel.textContent = t('common.cancel');
    this.ok.textContent = t('events.create', { n });
    this.lines = h('ul', { class: 'bp-task-list' });
    if (this.asks) { this.drawAsk(); return; }
    const lock = table && this.app.lockOf(table.id);
    if (!table) { grey(this.ok, t('events.none')); this.win.body.replaceChildren(empty('event', t('events.none'), t('events.noneWhy'))); return; }
    const column = table.columns.find(c => c.id === this.cols.start);
    const timed = column.base === 'DateTime';
    if (this.start === undefined) this.start = this.nextHour(column);
    const input = h('input', { class: 'bp-input', type: timed ? 'datetime-local' : 'date', on: { input: () => { this.start = parseDate(input.value, column); this.preview(); } } });
    input.value = dateInput(this.start, column);
    const parts = [this.where(lock)];
    if (lock) {
      grey(this.ok, lock);
      this.win.body.replaceChildren(h('div', { class: 'bp-form' }, parts, openCalendar(this.app)));
      return;
    }
    if (this.agendaCol) parts.push(field(t('events.agenda'), this.list.length ? select(this.list.map(r => ({ value: String(r.id), label: r.Name })), String(this.agenda), id => { this.agenda = Number(id); }) : h('p', { class: 'bp-muted' }, t('events.noAgenda'))));
    parts.push(field(t('events.start'), input));
    if (timed) parts.push(this.lengths());
    this.win.body.replaceChildren(h('div', { class: 'bp-form' }, parts, this.keep(), this.lines));
    this.preview();
  }
  nextHour(column) { return column.base === 'Date' ? parseDate(new Date().toISOString().slice(0, 10), column) : Math.ceil(Date.now() / 3600000) * 3600; }
  // Ce qui partira chez Calendar+ se lit avant de partir : combien, dans quel agenda, et chaque événement à son heure.
  drawAsk() {
    const { t } = this.app;
    this.when ??= nextHour();
    const input = h('input', { class: 'bp-input', type: 'datetime-local', on: { input: () => { this.when = input.value.slice(0, 16); this.preview(); } } });
    input.value = this.when;
    const names = [...new Set(this.list.map(r => r.Name))].filter(name => name.length <= 120);
    this.told = h('p', { class: 'bp-muted' });
    this.win.body.replaceChildren(h('div', { class: 'bp-form' }, this.refused && h('p', { role: 'alert' }, this.refused.text), this.told, this.where(),
      names.length > 0 && field(t('events.agenda'), select([{ value: '', label: t('events.mine') }, ...names.map(value => ({ value, label: value }))], this.agendaName, value => { this.agendaName = value; this.preview(); })),
      field(t('events.start'), input), this.lengths(), this.keep(), this.lines, this.refused && openCalendar(this.app)));
    this.preview();
  }
  previewAsk() {
    const { t } = this.app;
    const n = this.notes.length;
    const good = later(this.when, 0);
    grey(this.ok, this.waiting ? t('events.asking') : n > EVENTS_MAX ? t('events.tooMany', { max: EVENTS_MAX }) : good ? null : t('events.needStart'));
    this.told.textContent = this.waiting ? t('events.asking') : t(this.agendaName ? 'events.willAgenda' : 'events.will', { n, agenda: this.agendaName });
    const at = i => { const [day, hour] = later(this.when, i * this.minutes).split('T'); return good ? `${day.split('-').reverse().slice(0, 2).join('/')} ${hour}` : ''; };
    this.lines.replaceChildren(...this.notes.slice(0, 12).map((x, i) => h('li', null, h('b', null, at(i)), ` ${bare(x.text).slice(0, 80)}`, this.refused?.why.get(x) && h('div', null, this.refused.why.get(x)))), ...(n > 12 ? [h('li', null, t('events.more', { n: n - 12 }))] : []));
  }
  preview() {
    if (this.asks) { this.previewAsk(); return; }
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
  async rows() { return cardTable(this.app, CALENDAR.table) ? this.app.port.rows(CALENDAR.table) : []; }
  // Demander, attendre sans bloquer (la fenêtre se ferme, le résultat s'annonce), puis dire note par note. Les refusées restent des notes, dans la fenêtre, prêtes à être redemandées.
  async ask() {
    const { app } = this;
    const { t } = app;
    if (this.waiting) return;
    const board = app.board?.id;
    const notes = this.notes.map(n => (n.key ? app.store.get(n.key) : n)).filter(n => n?.text.trim());
    const events = eventsToAsk(notes, { start: this.when, minutes: this.minutes, agenda: this.agendaName });
    if (!events) { say(t('events.none'), { bad: true }); return; }
    this.waiting = true;
    this.refused = null;
    this.drawAsk();
    this.cancel.textContent = t('common.close');
    let results;
    let whole = null;
    try {
      const before = (await this.rows()).map(r => r.id);
      try { results = outcome(notes, await GfsLink.demander({ app: CALENDAR.app, action: 'evenement.creer', valeurs: { evenements: events } })); } catch (error) { whole = error; results = notes.map(note => ({ note, code: error.code ?? 'GFS_ECHEC', reason: '' })); }
      await app.readModel();
      const table = cardTable(app, CALENDAR.table);
      const cols = table ? guessAll(table, 'event') : {};
      if (table) results = reconcile(results, events, before, await this.rows(), cols.title);
      const made = results.filter(r => !r.code);
      const cards = table && this.convert && app.board?.id === board && !app.readOnly ? made.filter(r => r.row && r.note.key && app.store.has(r.note.key)) : [];
      if (cards.length) app.store.update(cards.map(({ note, row }) => noteToCard(app.store.get(note.key), { kind: 'row', table: CALENDAR.table, row, as: 'event', cols, name: bare(note.text) })));
      await app.cards.refresh(true);
      app.emit('selection');
      this.report(results, whole, made.length, events);
    } catch (error) { app.failed(error, false); this.win.hide(); } finally { this.waiting = false; if (this.win.isOpen()) this.draw(); }
  }
  report(results, whole, n, events) {
    const { t } = this.app;
    const no = results.filter(r => r.code);
    if (!no.length) { say(t('events.asked', { n })); this.when = undefined; this.win.hide(); return; }
    if (whole?.code === 'GFS_ANNULE' && !n) { say(t('events.nothing')); return; }
    const reasons = [...new Set(no.map(r => r.reason).filter(Boolean))];
    // Une version de Calendar+ qui ne sait pas encore recevoir : GFS le dit avec les mots du contrat, la personne a besoin de savoir quoi faire.
    const why = whole?.code === 'GFS_REFUSE' && /actions\.accepte/.test(whole.message) ? t('events.notYet') : whole?.message || (reasons.length === 1 ? reasons[0] : '');
    const doubt = no.some(r => unsure(r.code)) ? ` ${t('events.doubt')}` : '';
    const count = [n && t('events.made', { n }), t('events.refused', { n: no.length })].filter(Boolean).join(', ');
    this.notes = no.map(r => r.note);
    this.when = events[results.indexOf(no[0])].debut; // la première refusée garde son heure
    this.refused = { text: `${count}${why ? `${t('events.colon')}${why}` : '.'}${doubt}`, why: new Map(why ? [] : no.map(r => [r.note, r.reason])) };
    if (!this.win.isOpen()) say(this.refused.text, { bad: true, sticky: true });
  }
}
