// « Une page par ligne » : un cadre à variables rempli avec les lignes cochées d'une table, en un seul PDF ou en cadres posés sur le tableau.
import { h } from '../../kit/js/dom.js';
import { ModalBase } from '../../kit/js/modal-base.js';
import { cellText, isOwnTable } from '../../js/core/cards.js';
import { cloneAll } from '../../js/core/model.js';
import { fillAll, strays, variablesOf } from '../../js/core/merge.js';
import { spread } from '../../js/core/design.js';
import { button, empty, field, say, select } from '../../js/ui/widgets.js';

const SHOWN = 500;
const FRAMES = 50; // au-delà, un tableau se lit mal : le PDF, lui, prend toutes les lignes
export class FuseWindow {
  constructor(app) { this.app = app; this.chosen = new Set(); }
  open(key) {
    const { app } = this;
    const { t } = app;
    if (!this.win) {
      this.win = ModalBase.create({ id: 'bp-fuse', titleId: 'bp-fuse-title', size: 'md' });
      this.stop = h('button', { type: 'button', on: { click: () => this.win.hide() } });
      this.actions = h('span', { class: 'bp-row' });
      this.win.actions.append(this.stop, h('span', { class: 'pp-modal-spacer' }), this.actions);
    }
    this.sheet = app.store.get(key);
    this.list = app.files.inside(this.sheet);
    this.win.title.textContent = t('fuse.title');
    this.stop.textContent = t('common.close');
    this.table = null;
    this.chosen.clear();
    const variables = variablesOf(this.list);
    this.actions.replaceChildren();
    if (!variables.length) { this.win.body.replaceChildren(empty('row', t('fuse.title'), t('fuse.noVariables'), button({ text: t('common.close'), run: () => this.win.hide() }))); this.win.show(); return; }
    const tables = [...app.cards.tables.values()].filter(x => !isOwnTable(x.id) && x.columns.length);
    if (!tables.length) { this.win.body.replaceChildren(empty('row', t('insert.noTable'), t('insert.noTableWhy'), button({ text: t('card.refresh'), icon: 'refresh', run: async () => { await app.readModel(); this.open(key); } }))); this.win.show(); return; }
    const count = x => variables.filter(v => v.table === x.id).length;
    this.tables = tables.sort((a, b) => count(b) - count(a));
    this.win.show();
    this.choose(this.tables[0].id);
  }
  async choose(id) {
    const { app } = this;
    const { t } = app;
    this.table = app.cards.tables.get(id);
    this.chosen.clear();
    this.rows = null;
    this.draw();
    let rows = null;
    try { rows = await app.cards.read(id); } catch (error) { say(t('insert.unreadable'), { bad: true }); }
    if (this.table?.id !== id) return;
    this.rows = rows ?? [];
    for (const r of this.rows) this.chosen.add(r.id);
    this.draw();
  }
  // Le nom d'une ligne : ses deux premières colonnes remplies.
  nameOf(row) { return this.table.columns.map(c => cellText(row[c.id], c, this.app.cards.refs)).filter(Boolean).slice(0, 2).join(' · ') || `${this.table.id} ${row.id}`; }
  draw() {
    const { app, rows } = this;
    const { t } = app;
    const lost = strays(this.list, this.table);
    const pick = select(this.tables.map(x => ({ value: x.id, label: x.id })), this.table.id, id => this.choose(id));
    const line = row => { const box = h('input', { type: 'checkbox', checked: this.chosen.has(row.id), on: { change: () => { if (box.checked) this.chosen.add(row.id); else this.chosen.delete(row.id); every.checked = this.chosen.size === rows.length; this.foot(); } } }); return h('label', { class: 'bp-row-line' }, box, h('span', { class: 'bp-row-title' }, this.nameOf(row))); };
    const every = h('input', { type: 'checkbox', checked: Boolean(rows?.length) && this.chosen.size === rows.length, on: { change: () => { this.chosen = new Set(every.checked ? rows.map(r => r.id) : []); this.draw(); } } });
    this.win.body.replaceChildren(h('div', { class: 'bp-fuse' }, h('p', { class: 'bp-muted' }, t('fuse.why')), field(t('fuse.table'), pick), lost.length > 0 && h('p', { class: 'bp-late' }, t('fuse.strays', { names: lost.join(', ') })),
      rows === null ? h('div', { class: 'bp-wait' }, t('home.loading')) : !rows.length ? h('p', { class: 'bp-muted' }, t('fuse.empty')) : [h('label', { class: 'bp-row-line' }, every, h('b', null, t('fuse.all'))), h('div', { class: 'bp-rows' }, rows.slice(0, SHOWN).map(line)), rows.length > SHOWN && h('p', { class: 'bp-muted' }, t('fuse.limit', { n: SHOWN }))]));
    this.foot();
  }
  foot() {
    const { t, readOnly } = this.app;
    const n = this.chosen.size;
    const none = n ? null : t('fuse.pick');
    const pdf = button({ id: 'fuse-pdf', icon: 'document', text: t('fuse.pdf', { n }), reason: none, run: () => this.pdf() });
    pdf.classList.add('pp-modal-primary');
    this.actions.replaceChildren(button({ id: 'fuse-frames', icon: 'frame', text: t('fuse.frames', { n }), reason: readOnly ? t('state.readOnlyWhy') : none ?? (n > FRAMES ? t('fuse.tooMany', { n: FRAMES }) : null), run: () => this.frames() }), pdf);
  }
  picked() { return this.rows.filter(r => this.chosen.has(r.id)); }
  filled(row) { return fillAll(this.list, this.table, row, this.app.cards.refs, this.app.lang); }
  async pdf() {
    const { app } = this;
    if (this.busy) return;
    this.busy = true;
    const rows = this.picked();
    const wait = h('p', { class: 'bp-muted', role: 'status' });
    this.actions.replaceChildren(wait);
    try {
      await app.files.fused(this.sheet, rows.map(r => () => this.filled(r)), n => { wait.textContent = app.t('fuse.working', { n, total: rows.length }); });
      this.win.hide();
    } catch (error) { say(app.t('export.failed'), { bad: true }); this.foot(); } finally { this.busy = false; }
  }
  // Un cadre par ligne, en grille à droite du cadre de départ.
  frames() {
    const { app } = this;
    const { store, commands } = app;
    const rows = this.picked();
    const places = spread(this.sheet, rows.length, app.store.frames());
    const copies = rows.flatMap((row, i) => cloneAll(this.filled(row).map(el => (el.key === this.sheet.key ? { ...el, text: this.nameOf(row) } : el)), { dx: places[i].x - this.sheet.x, dy: places[i].y - this.sheet.y, zFrom: store.topZ() + i * this.list.length, uses: commands.uses, endpoint: commands.endpoint }));
    store.addAll(copies);
    this.win.hide();
    app.select(copies.filter(el => el.type === 'frame').map(el => el.key));
    app.fit(app.selected());
  }
}
