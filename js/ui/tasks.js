// « Créer des tâches » : les notes choisies deviennent des lignes de la table des tâches (celle de Tuesday, ou n'importe laquelle), et peuvent se changer en cartes reliées à ces lignes.
import { h } from '../../kit/js/dom.js';
import { ModalBase } from '../../kit/js/modal-base.js';
import { Dialogs } from '../../kit/js/dialogs.js';
import { columnsFor, guessAll, isOwnTable, kindOf, noteToCard, taskRows } from '../core/cards.js';
import { field, grey, say, select } from './widgets.js';

const NEW = ' new';
export class TaskWindow {
  constructor(app) { this.app = app; }
  async open(notes) {
    const { app } = this;
    const { t } = app;
    if (app.readOnly) { say(t('state.readOnlyWhy')); return; }
    this.notes = notes;
    if (!this.win) { this.win = ModalBase.create({ id: 'bp-tasks', titleId: 'bp-tasks-title' }); Object.assign(this, this.win.addButtons()); this.cancel.addEventListener('click', () => this.win.hide()); this.ok.addEventListener('click', () => this.create()); }
    await app.readModel();
    this.win.title.textContent = t('tasks.title', { n: notes.length });
    this.cancel.textContent = t('common.cancel');
    const tables = this.tables();
    this.table = tables.find(x => x.id === this.table?.id) ?? tables[0] ?? null;
    this.convert = this.convert ?? true;
    this.status = this.person = null;
    this.guess();
    this.draw();
    this.win.show();
  }
  tables() {
    const { cards } = this.app;
    const list = [...cards.tables.values()].filter(x => !isOwnTable(x.id) && !this.app.lockOf(x.id) && columnsFor(x, 'title').some(c => !c.isFormula));
    const rank = x => (cards.tuesday.has(x.id) ? 0 : kindOf(x, cards.tuesday) === 'task' ? 1 : 2);
    return list.sort((a, b) => rank(a) - rank(b));
  }
  guess() { this.cols = !this.table ? {} : { ...(this.app.cards.tuesday.get(this.table.id)?.cols ?? guessAll(this.table, 'task')) }; }
  draw() {
    const { t, cards } = this.app;
    const { table } = this;
    this.ok.textContent = t('tasks.create', { n: this.notes.length });
    grey(this.ok, table && !this.cols.title ? t('tasks.noColumn') : null);
    const name = x => (cards.tuesday.get(x.id)?.name ? `${cards.tuesday.get(x.id).name} (${x.id})` : x.id);
    const tables = select([...this.tables().map(x => ({ value: x.id, label: name(x) })), { value: NEW, label: t('tasks.newTable') }], table?.id ?? NEW, id => { this.table = cards.tables.get(id) ?? null; this.guess(); this.draw(); });
    const parts = [field(t('tasks.table'), tables, table ? null : t('tasks.newTableWhy'))];
    if (table) {
      const free = columnsFor(table, 'title').filter(c => !c.isFormula);
      parts.push(field(t('tasks.column'), select(free.map(c => ({ value: c.id, label: c.label })), this.cols.title, id => { this.cols.title = id; this.draw(); })));
      const status = table.columns.find(c => c.id === this.cols.status && !c.isFormula);
      if (status?.choices.length) { this.status ??= status.choices[0]; parts.push(field(status.label, select([{ value: '', label: '—' }, ...status.choices.map(c => ({ value: c, label: c }))], this.status, v => { this.status = v; }))); }
      const person = table.columns.find(c => c.id === this.cols.person && !c.isFormula);
      const people = person && this.people(person);
      if (people?.length) parts.push(field(person.label, select([{ value: '', label: this.notes.some(n => n.style.who) ? t('tasks.asNotes') : '—' }, ...people], '', v => { this.person = v === '' ? null : person.base.startsWith('Ref') ? Number(v) : v; })));
    }
    const box = h('input', { type: 'checkbox', checked: this.convert, on: { change: () => { this.convert = box.checked; } } });
    parts.push(h('label', { class: 'bp-check' }, box, h('span', null, t('tasks.convert'))), h('ul', { class: 'bp-task-list' }, this.notes.slice(0, 8).map(n => h('li', null, n.text.replace(/\s+/g, ' ').slice(0, 90))), this.notes.length > 8 && h('li', null, '…')));
    this.win.body.replaceChildren(h('div', { class: 'bp-form' }, parts));
  }
  people(col) {
    const { cards } = this.app;
    if (col.choices.length) return col.choices.map(c => ({ value: c, label: c }));
    if (!col.refTable || !col.visible) return [];
    const known = cards.refs.get(col.refTable)?.get(col.visible);
    if (!known) { cards.read(this.table.id).then(() => { if (this.win.isOpen() && cards.refs.get(col.refTable)?.has(col.visible)) this.draw(); }).catch(() => {}); return []; }
    return [...known].filter(([, label]) => label).map(([id, label]) => ({ value: id, label })).sort((a, b) => a.label.localeCompare(b.label));
  }
  async makeTable() {
    const { app } = this;
    const { t } = app;
    let id = 'Tasks';
    for (let n = 2; app.cards.tables.has(id); n++) id = `Tasks${n}`;
    if (!(await Dialogs.confirm({ title: t('tasks.newTable'), message: t('tasks.consent', { table: id }), confirmLabel: t('tasks.make') }))) return false;
    const choices = [1, 2, 3].map(n => t(`tasks.status.${n}`));
    await app.port.apply([['AddTable', id, [{ id: 'Title', type: 'Text' }, { id: 'Status', type: 'Choice', widgetOptions: JSON.stringify({ choices }) }, { id: 'Assignee', type: 'Text' }, { id: 'Due', type: 'Date' }].map(c => ({ ...c, label: c.id, isFormula: false }))]]);
    await app.readModel();
    this.table = app.cards.tables.get(id);
    this.guess();
    [this.status] = choices;
    return true;
  }
  async create() {
    const { app } = this;
    const { t } = app;
    if (this.busy) return;
    this.busy = true;
    try {
      if (!this.table && !(await this.makeTable())) return;
      const notes = this.notes.map(n => app.store.get(n.key)).filter(n => n?.text.trim());
      const action = taskRows(notes, this.table, this.cols, { status: this.status || null, person: this.person, refs: app.cards.refs });
      if (!action) { say(t('tasks.noColumn'), { bad: true }); return; }
      const [ids] = await app.port.apply([action]);
      this.win.hide();
      const { cols } = this;
      if (this.convert) app.store.update(notes.map((n, i) => noteToCard(n, { kind: 'row', table: this.table.id, row: ids[i], as: 'task', cols, name: n.text.replace(/\s+/g, ' ').trim() })));
      await app.cards.refresh(true);
      app.emit('selection');
      say(t('tasks.done', { n: notes.length, table: this.table.id }));
    } catch (error) { app.failed(error, false); } finally { this.busy = false; }
  }
}
