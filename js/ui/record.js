// La fiche d'une ligne, ouverte depuis sa carte : ses champs se corrigent sans quitter le tableau. Seuls les champs changés sont écrits ; les autres restent à qui les modifie ailleurs.
import { h } from '../../kit/js/dom.js';
import { ModalBase } from '../../kit/js/modal-base.js';
import { cellText, dateText } from '../core/cards.js';
import { safeUrl } from '../core/clipboard.js';
import { changes, fieldsOf, toField } from '../core/record.js';
import { button, field, grey, isGrey, say, select } from './widgets.js';

export class RecordWindow {
  constructor(app) { this.app = app; }
  async open(el) {
    const { app } = this;
    const { t, cards } = app;
    if (!this.win) { this.win = ModalBase.create({ id: 'bp-record', titleId: 'bp-record-title' }); Object.assign(this, this.win.addButtons()); this.cancel.addEventListener('click', () => this.win.hide()); this.ok.addEventListener('click', () => this.save()); }
    this.link = el.link;
    this.win.title.textContent = app.titleOf(el);
    this.cancel.textContent = t('common.cancel');
    this.ok.textContent = t('record.save');
    grey(this.ok, t('record.same'));
    this.lock = app.lockOf(el.link.table);
    this.ok.hidden = app.readOnly || Boolean(this.lock);
    this.win.body.replaceChildren(h('div', { class: 'bp-wait' }, t('home.loading')));
    this.win.show();
    try { await cards.read(this.link.table); } catch (error) { app.failed(error, false); }
    if (this.win.isOpen() && this.link === el.link) this.draw();
  }
  draw() {
    const { app, link } = this;
    const { t, cards } = app;
    const table = cards.tables.get(link.table);
    const row = cards.rows.get(link.table)?.get(link.row);
    if (!table || !row) { this.ok.hidden = true; this.win.body.replaceChildren(h('p', { class: 'bp-muted' }, t('card.goneWhy'))); return; }
    this.before = row;
    this.fields = fieldsOf(link, table);
    this.inputs = {};
    this.win.body.replaceChildren(h('div', { class: 'bp-form' }, this.fields.map(f => this.field(f, row)), h('p', { class: 'bp-muted' }, this.lock ?? t('record.source', { table: table.id }))));
    this.win.body.querySelector('input:not([disabled]), select:not([disabled]), textarea:not([disabled])')?.focus();
  }
  field(f, row) {
    const { app } = this;
    const { t, cards, lang } = app;
    const { column: c, kind, locked } = f;
    const id = c.id;
    const set = value => { this.inputs[id] = value; grey(this.ok, Object.keys(changes(this.fields, this.before, this.inputs).values).length ? null : t('record.same')); };
    if (locked || app.readOnly || this.lock) {
      const text = c.base === 'Date' || c.base === 'DateTime' ? dateText(row[id], c, lang) : cellText(row[id], c, cards.refs);
      const url = safeUrl(text);
      return field(c.label, h('div', { class: 'bp-fixed' }, url ? h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, text) : text || '—'), locked === 'formula' ? t('card.formula') : app.readOnly || this.lock ? null : t('record.type'));
    }
    const now = toField(row[id], f);
    if (kind === 'bool') { const box = h('input', { type: 'checkbox', checked: now, on: { change: () => set(box.checked) } }); return h('label', { class: 'bp-check' }, box, h('span', null, c.label)); }
    if (kind === 'ref') {
      const options = [...(cards.refs.get(c.refTable)?.get(c.visible) ?? [])].filter(([, label]) => label).map(([value, label]) => ({ value: String(value), label })).sort((a, b) => a.label.localeCompare(b.label));
      return field(c.label, select([{ value: '', label: '—' }, ...options], now, set));
    }
    if (kind === 'choice' && c.choices.length) return field(c.label, select([...new Set(['', now, ...c.choices])].map(value => ({ value, label: value || '—' })), now, set));
    const long = kind === 'text' && now.length > 80;
    const input = h(long ? 'textarea' : 'input', { class: 'bp-input', ...(long ? { rows: 4 } : { type: { date: 'date', datetime: 'datetime-local' }[kind] ?? 'text' }), ...(kind === 'number' ? { inputmode: 'decimal' } : {}), on: { input: () => set(input.value), keydown: e => { if (e.key === 'Enter' && !long && !e.isComposing) { e.preventDefault(); this.save(); } } } });
    input.value = now;
    return field(c.label, input);
  }
  async save() {
    const { app, link } = this;
    if (this.busy || isGrey(this.ok)) return;
    const { values, bad } = changes(this.fields, this.before, this.inputs);
    if (bad.length) { say(app.t('record.bad', { field: this.fields.find(f => f.column.id === bad[0]).column.label }), { bad: true }); return; }
    if (!Object.keys(values).length) { this.win.hide(); return; }
    this.busy = true;
    try { await app.cards.write(link.table, link.row, values); this.win.hide(); say(app.t('record.done', { table: link.table })); } catch (error) { app.failed(error, false); } finally { this.busy = false; }
  }
}
export const recordButton = (app, el) => button({ id: 'record', icon: 'edit', text: app.t(app.readOnly || app.lockOf(el.link.table) ? 'do.open' : 'record.edit'), run: () => app.openCard(el) });
