// Les commentaires : des fils accrochés à un élément ou à un point du tableau, avec réponses, « résolu » et suppression de ses propres messages.
import { h } from '../../kit/js/dom.js';
import { ownedBy, TABLES } from '../core/rows.js';
import { newKey } from '../core/model.js';
import { cornerOf } from './overlay.js';
import { ago, button, initials, say } from './widgets.js';
import { cites, fold, mark, partsOf, plain, typing, waiting } from '../core/mentions.js';
import { colorFor } from '../core/palette.js';
import { peopleOf, near } from './who.js';
import { closeFloating, openPanel, refit } from './menu.js';

export class Comments {
  constructor(app) { this.app = app; this.showDone = false; this.current = null; this.told = new Set(); app.on('extras', () => this.watch()); app.on('board', () => { this.told = new Set(); }); }
  get rows() { return this.app.sync.comments; }
  threads() {
    return this.rows.filter(r => !r.ReplyTo).map(row => {
      const el = row.Element && this.app.store.get(row.Element);
      const at = el && el.type !== 'line' ? cornerOf(el) : { x: row.X || 0, y: row.Y || 0 };
      return { row, at, count: 1 + this.rows.filter(r => r.ReplyTo === row.Key).length };
    });
  }
  // Les messages où l'on est cité et auxquels on n'a pas répondu : comptés sur le bouton, en tête de la liste, et annoncés une fois.
  due() { return this.app.readOnly && !this.app.me.name ? [] : waiting(this.rows, this.app.me.name); }
  watch() {
    const { app } = this;
    if (app.mode !== 'edit' || app.workshop.settings.anonymous) return;
    const fresh = this.due().filter(r => !this.told.has(r.id));
    for (const r of fresh) this.told.add(r.id);
    const last = fresh.at(-1);
    const root = last?.ReplyTo || last?.Key;
    if (last && this.current !== root) say(app.t('cite.new', { who: last.Author || app.t('people.someone') }), { action: { label: app.t('cite.open'), run: () => this.visit(root) } });
  }
  // Aller au fil, là où il est accroché.
  visit(key) {
    const { app } = this;
    const c = this.threads().find(x => x.row.Key === key);
    if (!c) return;
    if (c.row.Element) app.map.reveal(c.row.Element);
    const now = this.threads().find(x => x.row.Key === key);
    app.camera.centerOn(now.at);
    setTimeout(() => this.open(key), 320);
  }
  // Le fil d'un élément replié ne flotte pas dans le vide : il revient avec lui, et la liste y mène toujours.
  visiblePins() { const { hidden } = this.app.store; return this.app.mode === 'edit' ? this.threads().filter(c => (this.showDone || !c.row.Resolved) && !hidden.has(c.row.Element)) : []; }
  menu() {
    const { t } = this.app;
    const list = this.threads().filter(c => this.showDone || !c.row.Resolved);
    const due = this.due();
    return [{ label: t('comment.new'), icon: 'comment', key: 'C', reason: this.app.readOnly ? t('state.readOnlyWhy') : undefined, run: () => this.app.setTool('comment') }, { label: t('comment.showDone'), checked: this.showDone, run: () => { this.showDone = !this.showDone; this.app.overlay.drawPins(); } }, null,
      ...(due.length ? [{ title: t('cite.title') }, ...due.slice(-6).reverse().map(r => ({ label: plain(r.Text).slice(0, 60), hint: r.Author, icon: 'person', run: () => this.visit(r.ReplyTo || r.Key) })), null] : []),
      ...(list.length ? list.slice(-12).reverse().map(c => ({ label: plain(c.row.Text).slice(0, 60), hint: c.row.Author, icon: c.row.Resolved ? 'check' : 'comment', run: () => this.visit(c.row.Key) })) : [{ title: t('comment.none') }])];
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
    h('div', { class: 'bp-messages' }, list.map(r => h('div', { class: 'bp-message' }, h('span', { class: 'bp-avatar' }, initials(r.Author)), h('div', null, h('div', { class: 'bp-message-head' }, h('b', null, r.Author || t('people.someone')), h('small', null, ago(r.CreatedAt, app.lang)), r.Author === app.me.name && !reason && button({ icon: 'trash', size: 13, label: t('comment.delete'), run: () => this.remove(r) })), h('p', null, partsOf(r.Text).map(p => (p.who ? h('span', { class: `bp-cite${cites(`@[${p.who}]`, app.me.name) ? ' bp-cite-me' : ''}` }, `@${p.who}`) : p))))))),
    !reason && this.form(t('comment.reply'), async text => { await this.send({ Key: newKey(), ReplyTo: root.Key, Element: root.Element, X: root.X, Y: root.Y }, text); if (this.body.isConnected) { this.fill(); this.body.querySelector('textarea')?.focus(); refit(); } }));
  }
  // Écrire : Entrée envoie, « @ » ouvre la liste des personnes sous le texte.
  form(placeholder, send) {
    const { app } = this;
    const { t } = app;
    const area = h('textarea', { class: 'bp-input', rows: 2, placeholder, 'aria-label': placeholder, maxlength: 4000, 'aria-autocomplete': 'list' });
    const list = h('div', { class: 'bp-search-list bp-cite-list', role: 'listbox', 'aria-label': t('cite.list'), hidden: true });
    const picked = new Set();
    let people = [...new Map([...(this.known ?? []), ...near(app)].map(p => [fold(p.name), p])).values()].filter(p => fold(p.name) !== fold(app.me.name));
    let asked = false;
    let on = 0;
    const close = () => { if (list.hidden) return; list.hidden = true; refit(); };
    const cite = name => { const at = typing(area.value, area.selectionStart); if (!at) return; picked.add(name); area.setRangeText(`@${name} `, at.from, area.selectionStart, 'end'); close(); area.focus(); };
    let shut = false; // fermée par Échap : la liste des personnes, qui arrive parfois après, ne la rouvre pas
    const fill = () => {
      const at = typing(area.value, area.selectionStart);
      const q = fold(at?.query);
      const hits = at ? people.filter(p => fold(p.name).split(/\s+/).some(w => w.startsWith(q)) || fold(p.name).startsWith(q)).slice(0, 6) : [];
      const typed = at?.query.trim();
      const free = typed && !/\s\S+\s/.test(`${typed} `) && !hits.some(p => fold(p.name) === fold(typed));
      if (at && !asked) { asked = true; peopleOf(app).then(more => { this.known = more; people = [...new Map([...more, ...people].map(p => [fold(p.name), p])).values()].filter(p => fold(p.name) !== fold(app.me.name)); if (list.isConnected && document.activeElement === area && !shut) fill(); }).catch(error => console.warn(`[board] personnes à citer : ${error.message}`)); }
      if (!hits.length && !free) { close(); return; }
      on = 0;
      const row = (name, ...inside) => h('button', { type: 'button', role: 'option', tabindex: -1, class: 'bp-menu-item', on: { pointerdown: e => e.preventDefault(), click: () => cite(name) } }, inside);
      list.replaceChildren(...hits.map(p => row(p.name, h('span', { class: 'bp-avatar', dataset: { color: colorFor(p.name) } }, app.faces.inside(p)), h('span', { class: 'bp-menu-label' }, p.name))), ...(free ? [row(typed, h('span', { class: 'bp-menu-label' }, t('cite.free', { name: typed })))] : []));
      list.hidden = false;
      show();
      refit();
    };
    const show = () => [...list.children].forEach((n, i) => { n.setAttribute('aria-selected', String(i === on)); if (i === on) n.scrollIntoView({ block: 'nearest' }); });
    const go = () => { const text = mark(area.value.trim(), picked); if (!text) { area.focus(); return; } area.value = ''; picked.clear(); close(); send(text); };
    area.addEventListener('input', () => { shut = false; fill(); });
    area.addEventListener('keydown', e => {
      if (!list.hidden && !e.isComposing) {
        const n = list.children.length;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); on = (on + (e.key === 'ArrowDown' ? 1 : n - 1)) % n; show(); return; }
        if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); list.children[on]?.click(); return; }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut = true; close(); return; }
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); go(); }
    });
    return h('div', { class: 'bp-compose' }, area, list, h('div', { class: 'bp-row' }, h('small', { class: 'bp-muted' }, t('cite.hint')), h('span', { class: 'bp-space' }), button({ text: t('comment.send'), run: go })));
  }
  async write(actions) { const { app } = this; try { await app.ensureBoard(); await app.sync.write(typeof actions === 'function' ? actions() : actions); app.live.announce(); } catch (error) { app.failed(error); } }
  send(row, text) { const { app } = this; return this.write(() => [['AddRecord', TABLES.comments, null, { ...row, ...ownedBy(app.board), Text: text, Author: app.me.name, CreatedAt: Math.floor(Date.now() / 1000), Resolved: false }]]); }
  async remove(r) {
    const ids = r.ReplyTo ? [r.id] : [r.id, ...this.rows.filter(x => x.ReplyTo === r.Key).map(x => x.id)];
    await this.write([['BulkRemoveRecord', TABLES.comments, ids]]);
    if (this.body?.isConnected) this.fill();
  }
}
