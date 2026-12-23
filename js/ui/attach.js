// « Joindre à une ligne » : le PDF de la sélection ou du tableau, rangé dans la cellule « Pièces jointes » d'une ligne. Dans la suite, c'est GFS qui le joint ; seule, l'app le dépose avec le jeton de Grist.
import { h } from '../../kit/js/dom.js';
import { ModalBase } from '../../kit/js/modal-base.js';
import { GfsLink } from '../../kit/js/gfs-link.js';
import { guessAll, isOwnTable, viewOf } from '../core/cards.js';
import { withFile } from '../grist/attachments.js';
import { button, empty, field, say, select } from './widgets.js';

const LIMIT = 100;
const holds = c => c.base === 'Attachments' && !c.isFormula;
// Les tables où l'on peut joindre un fichier.
export const filable = app => [...app.cards.tables.values()].filter(x => !isOwnTable(x.id) && x.columns.some(holds) && !app.lockOf(x.id));
export class AttachWindow {
  constructor(app) { this.app = app; }
  // `make` fabrique le PDF, au dernier moment : { blob, name }.
  async open(make, row = null) {
    const { app } = this;
    const { t } = app;
    if (app.readOnly) { say(t('state.readOnlyWhy')); return; }
    this.make = make;
    if (!this.win) { this.win = ModalBase.create({ id: 'bp-attach', titleId: 'bp-attach-title' }); Object.assign(this, this.win.addButtons()); this.cancel.addEventListener('click', () => this.win.hide()); this.ok.addEventListener('click', () => this.save()); }
    this.win.title.textContent = t('attach.title').replace('…', '');
    this.cancel.textContent = t('common.cancel');
    this.ok.textContent = t('attach.do');
    this.ok.disabled = true;
    this.win.body.replaceChildren(h('div', { class: 'bp-wait' }, t('home.loading')));
    this.win.show();
    await app.readModel().catch(() => {});
    this.why = GfsLink.hosted || await app.port.files.reachable() ? null : t('attach.host');
    const tables = filable(app);
    if (!tables.length) { this.ok.hidden = true; this.win.body.replaceChildren(empty('import', t('attach.none'), t('attach.noneWhy'), button({ text: t('card.refresh'), icon: 'refresh', run: () => this.open(make, row) }))); return; }
    this.ok.hidden = false;
    this.table = tables.find(x => x.id === (row?.table ?? this.table?.id)) ?? tables[0];
    this.row = row?.table === this.table.id ? row.row : null;
    this.draw();
  }
  async draw() {
    const { app, table } = this;
    const { t, cards, lang } = app;
    const columns = table.columns.filter(holds);
    if (!columns.some(c => c.id === this.column)) this.column = columns[0].id;
    const rows = await cards.read(table.id).catch(() => null);
    if (this.table !== table) return;
    const link = row => ({ kind: 'row', table: table.id, row: row.id, as: 'person', cols: guessAll(table, 'person') });
    const all = (rows ?? []).map(row => ({ id: row.id, title: viewOf(link(row), table, row, cards.refs, lang).title || `${table.id} ${row.id}` }));
    const list = h('div', { class: 'bp-rows' });
    const query = h('input', { class: 'bp-input', type: 'search', placeholder: t('insert.search'), 'aria-label': t('insert.search'), on: { input: () => fill() } });
    const ready = () => { this.ok.disabled = !this.row || Boolean(this.why) || Boolean(this.busy); this.ok.title = this.why ?? (this.row ? '' : t('attach.choose')); };
    const fill = () => {
      const q = query.value.trim().toLowerCase();
      const hits = all.filter(x => !q || x.title.toLowerCase().includes(q)).sort((a, b) => (b.id === this.row) - (a.id === this.row));
      list.replaceChildren(...hits.slice(0, LIMIT).map(x => { const box = h('input', { type: 'radio', name: 'bp-attach-row', checked: x.id === this.row, on: { change: () => { this.row = x.id; ready(); } } }); return h('label', { class: 'bp-row-line' }, box, h('span', { class: 'bp-row-title' }, x.title)); }),
        ...(hits.length ? hits.length > LIMIT ? [h('p', { class: 'bp-muted' }, t('insert.tooMany', { n: LIMIT }))] : [] : [h('p', { class: 'bp-muted' }, t(rows === null ? 'insert.unreadable' : q ? 'search.none' : 'insert.emptyTable'))]));
    };
    const pick = select(filable(app).map(x => ({ value: x.id, label: x.id })), table.id, id => { this.table = cards.tables.get(id); this.row = null; ready(); this.draw(); });
    const which = columns.length > 1 && field(t('attach.column'), select(columns.map(c => ({ value: c.id, label: c.label })), this.column, id => { this.column = id; }));
    this.win.body.replaceChildren(h('div', { class: 'bp-form' }, this.why && h('p', { class: 'bp-muted' }, this.why), field(t('insert.table'), pick), which, query, list));
    fill();
    ready();
  }
  async save() {
    const { app, table, column, row } = this;
    const { t } = app;
    if (this.busy || !row || this.why) return;
    this.busy = true;
    this.ok.disabled = true;
    try {
      const { blob, name } = await this.make();
      const file = new File([blob], name, { type: 'application/pdf' });
      if (GfsLink.hosted) {
        const { probleme, echecs } = await GfsLink.attach({ table: table.id, colonne: column, fichiers: [{ ligne: row, fichier: file, nom: name }] });
        if (probleme || echecs.length) { say(t(echecs[0]?.raison === 'trop-gros' ? 'attach.big' : 'attach.failed'), { bad: true }); return; }
      } else {
        const id = await app.port.files.upload(file, name);
        const now = (await app.port.rows(table.id)).find(r => r.id === row); // relue juste avant : ce qu'une autre personne vient de joindre reste
        await app.port.apply([['UpdateRecord', table.id, row, { [column]: withFile(now?.[column], id) }]]);
      }
      this.win.hide();
      say(t('attach.done', { name, table: table.id }));
      app.cards.refresh(true);
    } catch (error) {
      if (error.code !== 'GFS_ANNULE') say(error.code && error.code !== 'GFS_INCONNU' ? error.message : t('attach.failed'), { bad: true });
    } finally { this.busy = false; this.ok.disabled = false; }
  }
}
