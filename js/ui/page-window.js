// « Image d'une page remplie » : Publipostage+ remplit un de ses documents avec une ligne choisie et en rend l'image, qui se pose sur le tableau. Dans la suite seulement : c'est elle qui fait travailler
// l'autre app, sans l'ouvrir. On ne lui donne que le numéro du document, la table et la ligne ; elle lit elle-même les données.
import { h } from '../../kit/js/dom.js';
import { ModalBase } from '../../kit/js/modal-base.js';
import { guess, isOwnTable, viewOf } from '../core/cards.js';
import { fillPage, originOf } from './page-live.js';
import { empty, field, grey, say, select } from './widgets.js';

const MOST = 500;
export class PageWindow {
  constructor(app) { this.app = app; }
  async open(el) {
    const { app } = this;
    const { t } = app;
    if (!this.win) { this.win = ModalBase.create({ id: 'bp-page', titleId: 'bp-page-title' }); Object.assign(this, this.win.addButtons()); this.cancel.addEventListener('click', () => this.win.hide()); this.ok.addEventListener('click', () => this.make()); }
    this.el = el;
    this.win.title.textContent = t('apps.page');
    this.cancel.textContent = t('common.cancel');
    this.ok.textContent = t('insert.place');
    this.list = [...app.cards.tables.values()].filter(x => !isOwnTable(x.id) && x.columns.length);
    this.table = this.list.find(x => x.id === this.table?.id) ?? this.list[0] ?? null;
    this.win.show();
    await this.draw();
  }
  async draw() {
    const { t, cards, lang } = this.app;
    const { table } = this;
    this.row = null;
    grey(this.ok, t(table ? 'home.loading' : 'insert.noTable'));
    if (!table) { this.win.body.replaceChildren(empty('row', t('insert.noTable'), t('insert.noTableWhy'))); return; }
    const tables = select(this.list.map(x => ({ value: x.id, label: x.id })), table.id, id => { this.table = cards.tables.get(id); this.draw(); });
    this.win.body.replaceChildren(h('div', { class: 'bp-form' }, field(t('insert.table'), tables, t('apps.pageWhy')), h('div', { class: 'bp-wait' }, t('home.loading'))));
    const rows = await cards.read(table.id).catch(() => null);
    if (this.table !== table || !this.win.isOpen()) return;
    const cols = { title: guess(table, 'title') };
    const names = (rows ?? []).slice(0, MOST).map(r => ({ value: String(r.id), label: viewOf({ as: 'row', cols }, table, r, cards.refs, lang).title || `#${r.id}` }));
    this.row = names[0]?.value ?? null;
    grey(this.ok, this.row ? null : t(rows ? 'insert.emptyTable' : 'insert.unreadable'));
    this.win.body.querySelector('.bp-wait').replaceWith(names.length ? field(t('card.row'), select(names, this.row, id => { this.row = id; })) : h('p', { class: 'bp-muted' }, t(rows ? 'insert.emptyTable' : 'insert.unreadable')));
  }
  async make() {
    const { app, el, table, row } = this;
    const { t } = app;
    if (this.busy || !row) return;
    this.busy = true;
    grey(this.ok, t('apps.pageMaking'));
    this.ok.textContent = t('apps.pageMaking');
    try {
      const { fichier, nom } = await fillPage({ app: el.link.app, id: el.link.id, table: table.id, row });
      const origin = originOf(app, el, table.id, row);
      this.win.hide();
      app.select([]);
      await app.files.addImages([new File([fichier], nom || `${app.titleOf(el)}.png`, { type: 'image/png' })], { x: el.x + el.w + 250, y: el.y + el.h / 2 }, origin);
    } catch (error) { if (error.code !== 'GFS_ANNULE') say(t('apps.pageFailed', { why: error.message }), { bad: true, sticky: true }); } finally { this.busy = false; grey(this.ok, null); this.ok.textContent = t('insert.place'); }
  }
}
