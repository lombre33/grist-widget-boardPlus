// Les commentaires : des fils accrochés à un élément ou à un point du tableau, avec réponses, « résolu » et suppression de ses propres messages.
import { h } from '../../kit/js/dom.js';
import { ownedBy, TABLES } from '../core/rows.js';
import { newKey } from '../core/model.js';
import { cornerOf } from './overlay.js';
import { ago, button, initials, say } from './widgets.js';
import { closeFloating, openPanel, refit } from './menu.js';

export class Comments {
  constructor(app) { this.app = app; this.showDone = false; this.current = null; }
  get rows() { return this.app.sync.comments; }
  threads() {
    return this.rows.filter(r => !r.ReplyTo).map(row => {
      const el = row.Element && this.app.store.get(row.Element);
      const at = el && el.type !== 'line' ? cornerOf(el) : { x: row.X || 0, y: row.Y || 0 };
      return { row, at, count: 1 + this.rows.filter(r => r.ReplyTo === row.Key).length };
    });
  }
  // Le fil d'un élément replié ne flotte pas dans le vide : il revient avec lui, et la liste y mène toujours.
  visiblePins() { const { hidden } = this.app.store; return this.app.mode === 'edit' ? this.threads().filter(c => (this.showDone || !c.row.Resolved) && !hidden.has(c.row.Element)) : []; }
  menu() {
    const { t } = this.app;
    const list = this.threads().filter(c => this.showDone || !c.row.Resolved);
    return [{ label: t('comment.new'), icon: 'comment', key: 'C', reason: this.app.readOnly ? t('state.readOnlyWhy') : undefined, run: () => this.app.setTool('comment') }, { label: t('comment.showDone'), checked: this.showDone, run: () => { this.showDone = !this.showDone; this.app.overlay.drawPins(); } }, null,
      ...(list.length ? list.slice(-12).reverse().map(c => ({ label: c.row.Text.slice(0, 60), hint: c.row.Author, icon: c.row.Resolved ? 'check' : 'comment', run: () => { if (c.row.Element) this.app.map.reveal(c.row.Element); const now = this.threads().find(x => x.row.Key === c.row.Key) ?? c; this.app.camera.centerOn(now.at); setTimeout(() => this.open(c.row.Key), 320); } })) : [{ title: t('comment.none') }])];
  }
  spot(at) { const p = this.app.camera.toScreen(at); const r = this.app.camera.rect; return { x: r.left + p.x + 18, y: r.top + p.y - 10 }; }
  // Un nouveau fil, à un point du tableau (et accroché à l'élément `key` s'il y en a un).
  compose(point, key = null) {
    const { app } = this;
    if (app.readOnly) { say(app.t('state.readOnlyWhy')); return; }
    app.setTool('select');
    this.current = null;
    openPanel(this.spot(point), app.t('comment.new'), this.form(app.t('comment.write'), async text => {
      closeFloating();
      const row = { Key: newKey(), ReplyTo: '', Element: key ?? '', X: Math.round(point.x), Y: Math.round(point.y) };
      await this.send(row, text);
    }));
  }
  open(key) {
    this.current = key;
    const c = this.threads().find(x => x.row.Key === key);
    if (!c) return;
    this.body = h('div', { class: 'bp-thread' });
    this.fill();
    if (!openPanel(this.spot(c.at), this.app.t('comment.thread'), this.body, { focus: false })) return;
    this.body.querySelector('textarea')?.focus();
  }
  fill() {
    const { app } = this;
    const { t } = app;
    const root = this.rows.find(r => r.Key === this.current);
    if (!root) { closeFloating(); return; }
    const list = [root, ...this.rows.filter(r => r.ReplyTo === root.Key)];
    const reason = app.readOnly ? t('state.readOnlyWhy') : null;
    this.body.replaceChildren(h('div', { class: 'bp-row' }, h('b', null, t('comment.thread')), h('span', { class: 'bp-space' }),
      button({ icon: 'check', label: t(root.Resolved ? 'comment.reopen' : 'comment.resolve'), active: Boolean(root.Resolved), reason, run: () => this.write([['UpdateRecord', TABLES.comments, root.id, { Resolved: !root.Resolved }]]).then(() => { if (!root.Resolved) closeFloating(); }) }),
      button({ icon: 'close', label: t('common.close'), run: () => closeFloating() })),
    h('div', { class: 'bp-messages' }, list.map(r => h('div', { class: 'bp-message' }, h('span', { class: 'bp-avatar' }, initials(r.Author)), h('div', null, h('div', { class: 'bp-message-head' }, h('b', null, r.Author || t('people.someone')), h('small', null, ago(r.CreatedAt, app.lang)), r.Author === app.me.name && !reason && button({ icon: 'trash', size: 13, label: t('comment.delete'), run: () => this.remove(r) })), h('p', null, r.Text))))),
    !reason && this.form(t('comment.reply'), async text => { await this.send({ Key: newKey(), ReplyTo: root.Key, Element: root.Element, X: root.X, Y: root.Y }, text); if (this.body.isConnected) { this.fill(); this.body.querySelector('textarea')?.focus(); refit(); } }));
  }
  form(placeholder, send) {
    const { t } = this.app;
    const area = h('textarea', { class: 'bp-input', rows: 2, placeholder, 'aria-label': placeholder, maxlength: 4000 });
    const go = () => { const text = area.value.trim(); if (!text) { area.focus(); return; } area.value = ''; send(text); };
    area.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); go(); } });
    return h('div', { class: 'bp-compose' }, area, button({ text: t('comment.send'), kind: 'primary', run: go }));
  }
  async write(actions) { const { app } = this; try { await app.ensureBoard(); await app.sync.write(typeof actions === 'function' ? actions() : actions); app.live.announce(); } catch (error) { app.failed(error); } }
  send(row, text) { const { app } = this; return this.write(() => [['AddRecord', TABLES.comments, null, { ...row, ...ownedBy(app.board), Text: text, Author: app.me.name, CreatedAt: Math.floor(Date.now() / 1000), Resolved: false }]]); }
  async remove(r) {
    const ids = r.ReplyTo ? [r.id] : [r.id, ...this.rows.filter(x => x.ReplyTo === r.Key).map(x => x.id)];
    await this.write([['BulkRemoveRecord', TABLES.comments, ids]]);
    if (this.body?.isConnected) this.fill();
  }
}
