// La fenêtre « Versions » : garder l'état du tableau sous un nom, regarder une version, la restaurer. Restaurer garde d'abord l'état présent, et s'annule d'un geste.
import { h } from '../../kit/js/dom.js';
import { ModalBase } from '../../kit/js/modal-base.js';
import { Dialogs } from '../../kit/js/dialogs.js';
import { isOf, ownedBy, TABLES, unguarded } from '../core/rows.js';
import { isGuarded } from '../core/rights.js';
import { compare, pack, restore, unpack } from '../core/versions.js';
import { extentOf, toSvg } from '../core/svg.js';
import { measure } from './render.js';
import { ago, button, empty, grey, say } from './widgets.js';

const now = () => Math.floor(Date.now() / 1000);
export class VersionWindow {
  constructor(app) { this.app = app; }
  async open() {
    const { app } = this;
    if (!this.win) { this.win = ModalBase.create({ id: 'bp-versions', titleId: 'bp-versions-title', size: 'lg', boxClass: 'bp-insert-box' }); Object.assign(this, this.win.addButtons()); this.cancel.addEventListener('click', () => this.win.hide()); this.ok.addEventListener('click', () => this.restore()); }
    this.win.title.textContent = app.t('version.title');
    this.cancel.textContent = app.t('common.close');
    this.ok.textContent = app.t('version.restore');
    this.chosen = null;
    this.rows = null;
    this.typed = '';
    this.draw();
    this.win.show();
    await this.read();
  }
  get has() { return this.app.model.some(x => x.id === TABLES.versions); }
  async read() {
    const { app } = this;
    try {
      if (!this.has) await app.readModel(); // une autre personne a pu créer la table
      this.rows = this.has && app.board.id ? (await app.port.rows(TABLES.versions)).filter(r => isOf(r, app.board)).sort((a, b) => b.CreatedAt - a.CreatedAt || b.id - a.id) : [];
      this.failed = app.readOnly && !this.rows.length && isGuarded(app.model); // un lecteur d'un tableau aux droits réglés reçoit une liste vide, pas un refus
    } catch (error) { this.rows = []; this.failed = true; }
    if (this.win.isOpen()) this.draw();
  }
  draw() {
    const { app } = this;
    const { t } = app;
    const reason = app.readOnly ? t('state.readOnlyWhy') : null;
    const typing = this.input && this.input === document.activeElement; // la liste arrive pendant que l'on écrit : ni le nom ni le curseur ne se perdent
    this.input = h('input', { value: this.typed, class: 'bp-input', type: 'text', maxlength: 120, placeholder: t('version.name'), 'aria-label': t('version.name'), disabled: Boolean(reason), on: { input: () => { this.typed = this.input.value; }, keydown: e => { if (e.key === 'Enter') { e.preventDefault(); this.save(this.input.value); } } } });
    const head = h('div', { class: 'bp-row' }, this.input, button({ id: 'version-save', text: t('version.save'), icon: 'plus', reason, run: () => this.save(this.input.value) }));
    const list = this.rows?.map(r => h('button', { type: 'button', class: 'bp-tab bp-version', 'aria-pressed': String(r === this.chosen), on: { click: () => { this.chosen = r; this.draw(); } } }, h('span', null, h('b', null, r.Name || t('version.untitled')), h('small', null, [ago(r.CreatedAt, app.lang), r.Author, t('version.items', { n: r.Count || 0 })].filter(Boolean).join(' · ')))));
    const body = !this.rows ? h('div', { class: 'bp-wait' }, t('home.loading')) : this.rows.length ? h('div', { class: 'bp-insert' }, h('div', { class: 'bp-insert-side bp-version-list' }, list), h('div', { class: 'bp-insert-main' }, this.view())) : empty('timer', t(this.failed ? 'version.unreadable' : 'version.none'), t(this.failed ? 'version.unreadableWhy' : 'version.noneWhy'));
    this.win.body.replaceChildren(h('div', { class: 'bp-form' }, head, unguarded(app.model, TABLES.versions) && h('p', { class: 'bp-muted bp-exposed' }, t('version.exposed')), body));
    if (typing) this.input.focus();
    this.ok.hidden = !this.rows?.length;
    grey(this.ok, reason ?? (this.then ? null : t('version.choose')));
  }
  // La version choisie : son dessin, et ce que la restaurer changerait.
  view() {
    const { app, chosen: r } = this;
    const { t } = app;
    this.then = r ? unpack(r.Data) : null;
    if (!r) return empty('timer', t('version.choose'));
    if (!this.then) return empty('info', t('version.unreadable'), t('version.newer'));
    const { back, gone, changed } = compare(app.store.list(), this.then);
    const said = back + gone + changed ? [back && t('version.back', { n: back }), gone && t('version.gone', { n: gone }), changed && t('version.changed', { n: changed })].filter(Boolean).join(', ') : t('version.same');
    const mine = !app.readOnly;
    return [h('div', { class: 'bp-version-view' }, this.picture(this.then) ?? h('p', { class: 'bp-muted' }, t('version.empty'))), h('p', { class: 'bp-muted' }, said),
      h('div', { class: 'bp-row' }, button({ icon: 'edit', text: t('version.rename'), reason: mine ? null : t('state.readOnlyWhy'), run: () => this.rename(r) }), button({ icon: 'trash', text: t('do.delete'), reason: mine ? null : t('state.readOnlyWhy'), run: () => this.remove(r) }))];
  }
  picture(all) {
    const { app } = this;
    const list = all.map(el => app.workshop.shown(el));
    const map = new Map(list.map(el => [el.key, el]));
    const get = k => map.get(k);
    const shown = list.filter(el => !el.style.in);
    if (!extentOf(shown, get)) return null;
    const { svg } = toSvg([...shown].sort((a, b) => (b.type === 'frame') - (a.type === 'frame') || a.z - b.z), { get, measure, imageOf: el => app.sync.images.get(el.style.image), ratioOf: el => app.renderer.ratios.get(el.style.image), dataOf: el => app.cards.data(el.link, app.lang), cardOf: el => app.renderer.cardContent(el) });
    return h('img', { src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, alt: '', draggable: 'false' });
  }
  // Écrit une version ; faux si la personne ou Grist a refusé.
  async save(name, quiet = false) {
    const { app } = this;
    const { t } = app;
    if (this.busy) return false;
    if (!app.store.size) { say(t('version.nothing')); return false; }
    this.busy = true;
    try {
      if (!(await app.ensureTable(TABLES.versions, 'version.tableWhy'))) return false;
      await app.ensureBoard();
      const list = app.store.list();
      await app.port.apply([['AddRecord', TABLES.versions, null, { ...ownedBy(app.board), Name: name.trim() || t('version.untitled'), Author: app.me.name, CreatedAt: now(), Count: list.length, Data: pack(list) }]]);
      if (!quiet) { this.typed = ''; say(t('version.saved')); await this.read(); }
      return true;
    } catch (error) { app.failed(error, false); return false; } finally { this.busy = false; }
  }
  async restore() {
    const { app, chosen, then } = this;
    const { t } = app;
    if (!then || app.readOnly) return;
    const { back, gone, changed } = compare(app.store.list(), then);
    if (!(back + gone + changed)) { this.win.hide(); say(t('version.same')); return; }
    if (app.store.size && !(await this.save(t('version.before', { name: chosen.Name }), true))) return;
    if (app.editing) app.editor.stop();
    app.select([]);
    restore(app.store, then);
    this.win.hide();
    app.fit();
    say(t('version.restored', { name: chosen.Name }), { action: { label: t('tool.undo'), run: () => app.commands.undo() } });
  }
  async rename(r) {
    const { app } = this;
    const name = (await Dialogs.prompt({ title: app.t('version.rename'), label: app.t('version.name'), value: r.Name }))?.trim();
    if (name && name !== r.Name) await this.change(['UpdateRecord', TABLES.versions, r.id, { Name: name }]);
  }
  async remove(r) {
    const { t } = this.app;
    if (await Dialogs.confirm({ title: t('version.deleteTitle', { name: r.Name }), message: t('version.deleteWhy'), confirmLabel: t('do.delete'), danger: true })) await this.change(['RemoveRecord', TABLES.versions, r.id]);
  }
  async change(action) {
    const { id } = this.chosen;
    try { await this.app.port.apply([action]); } catch (error) { this.app.failed(error, false); }
    await this.read();
    this.chosen = this.rows.find(r => r.id === id) ?? null;
    this.draw();
  }
}
