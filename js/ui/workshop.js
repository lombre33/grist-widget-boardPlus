// Animer un atelier : voter, chronométrer, réagir, appeler tout le monde au même endroit. Les réglages sont dans la ligne du tableau, donc les mêmes pour tous.
import { h } from '../../kit/js/dom.js';
import { Dialogs } from '../../kit/js/dialogs.js';
import { ModalBase } from '../../kit/js/modal-base.js';
import { GfsLink } from '../../kit/js/gfs-link.js';
import { newKey } from '../core/model.js';
import { ownedBy, TABLES } from '../core/rows.js';
import { born, veil, veils } from '../core/session.js';
import { icon } from './icons.js';
import { button, say } from './widgets.js';
import { closeFloating, openMenu, openPanel } from './menu.js';

export const EMOJIS = Object.freeze(['👍', '❤️', '🎉', '😂', '🤔', '👏', '🔥', '👀']);
const now = () => Math.floor(Date.now() / 1000);
const clock = s => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;

export class Workshop {
  constructor(app) {
    this.app = app;
    this.pill = null;
    this.own = { id: null, keys: new Set() }; // ce que j'ai écrit pendant la séance privée en cours : gardé chez moi, jamais dans le document
    app.store.born = el => this.born(el);
    setInterval(() => this.tick(), 500);
  }
  get settings() { return this.app.board?.settings ?? {}; }
  get voting() { return Boolean(this.settings.vote?.open) && this.app.mode === 'edit'; }
  get voter() { const { me, live } = this.app; return me.email || me.name || live.client; }
  countOf(key) { return this.app.sync.votes.filter(v => v.Element === key).length; }
  mineOf(key) { return this.app.sync.votes.some(v => v.Element === key && v.Voter === this.voter); }
  get left() { const { max } = this.settings.vote ?? {}; return max ? max - this.app.sync.votes.filter(v => v.Voter === this.voter).length : Infinity; }

  async toggle(key) {
    const { app } = this;
    const { t } = app;
    if (!this.voting) { say(t('vote.closed')); return; }
    if (app.readOnly) { say(t('state.readOnlyWhy')); return; }
    if (this.busy) return;
    this.busy = true;
    try {
      const mine = app.sync.votes.find(v => v.Element === key && v.Voter === this.voter);
      if (!mine && this.left <= 0) { say(t('vote.noneLeft')); return; }
      if (mine) app.sync.votes = app.sync.votes.filter(v => v !== mine); else app.sync.votes = [...app.sync.votes, { id: 0, Element: key, Voter: this.voter }];
      app.renderer.draw(key);
      app.emit('votes');
      await app.sync.write([mine ? ['RemoveRecord', TABLES.votes, mine.id] : ['AddRecord', TABLES.votes, null, { ...ownedBy(app.board), Element: key, Voter: this.voter }]]);
      app.live.announce();
    } catch (error) { app.failed(error); } finally { this.busy = false; }
  }
  async save(patch, actions = []) {
    const { app } = this;
    try { await app.ensureBoard(); if (actions.length) await app.sync.write(actions); await app.sync.saveSettings(patch); app.live.announce(); } catch (error) { app.failed(error); }
  }
  async startVote() {
    const { t } = this.app;
    const max = await Dialogs.choose({ title: t('vote.start'), message: t('vote.how'), choices: [{ value: '3', label: t('vote.max', { n: 3 }), primary: true }, { value: '5', label: t('vote.max', { n: 5 }) }, { value: '0', label: t('vote.free') }] });
    if (max === null) return;
    const old = this.app.sync.votes.map(v => v.id).filter(Boolean);
    this.app.select([]);
    await this.save({ vote: { open: true, max: Number(max) } }, old.length ? [['BulkRemoveRecord', TABLES.votes, old]] : []);
  }
  async endVote() { await this.save({ vote: { ...this.settings.vote, open: false } }); this.results(); }
  results() {
    const { app } = this;
    const { t } = app;
    const rows = app.store.list().map(el => ({ el, n: this.countOf(el.key) })).filter(r => r.n).sort((a, b) => b.n - a.n);
    if (!this.window) { this.window = ModalBase.create({ id: 'bp-votes', titleId: 'bp-votes-title' }); this.window.buttons = this.window.addButtons('pp-modal-danger'); }
    const { window: win } = this;
    win.title.textContent = t('vote.results');
    const top = rows[0]?.n ?? 1;
    win.body.replaceChildren(rows.length ? h('ol', { class: 'bp-results' }, rows.map(({ el, n }) => h('li', null, h('button', { type: 'button', on: { click: () => { win.hide(); app.map.reveal(el.key); app.select([el.key]); app.fit([el]); } } }, h('span', { class: 'bp-results-text' }, app.titleOf(el)), h('span', { class: 'bp-results-bar', vars: { '--part': n / top } }), h('b', null, String(n)))))) : h('p', { class: 'bp-muted' }, t('vote.none')));
    win.buttons.first.textContent = t('vote.clear');
    win.buttons.first.hidden = !rows.length || app.readOnly;
    win.buttons.first.onclick = () => { win.hide(); this.save({ vote: null }, [['BulkRemoveRecord', TABLES.votes, app.sync.votes.map(v => v.id)]]); };
    win.buttons.cancel.hidden = true;
    win.buttons.ok.textContent = t('common.close');
    win.buttons.ok.onclick = () => win.hide();
    win.show(win.buttons.ok);
  }

  // ---------- écrire en privé, sans nom ----------
  born(el) {
    const { settings } = this;
    const made = born(el, settings);
    if (made.style.veil) { if (this.own.id !== made.style.veil) this.own = { id: made.style.veil, keys: new Set() }; this.own.keys.add(el.key); this.remember(); }
    return made;
  }
  remember() { this.saving ??= setTimeout(() => { this.saving = null; Promise.resolve(GfsLink.storageSet('boardplus_mine', JSON.stringify({ id: this.own.id, keys: [...this.own.keys] }))).catch(() => {}); }, 300); }
  // Page rechargée en pleine séance : on retrouve les siens.
  async recall() {
    const id = this.settings.private?.id;
    if (!id || this.own.id === id) return;
    this.own = { id, keys: new Set() };
    try { const kept = JSON.parse(await GfsLink.storageGet('boardplus_mine')); if (kept?.id === id) for (const k of kept.keys) this.own.keys.add(k); } catch (error) { /* sans stockage, les siens restent cachés jusqu'à la fin de la séance */ }
    if (this.own.keys.size) this.app.redrawTexts();
  }
  veils(el) { return veils(el, this.settings, this.own.keys); }
  // Un élément tel que cette personne peut le lire.
  shown(el) { return this.veils(el) ? veil(el) : el; }
  async setPrivate(on) { this.app.select([]); await this.save({ private: on ? { id: newKey() } : null }); say(this.app.t(on ? 'private.on' : 'private.off')); }
  async setAnonymous(on) { await this.save({ anonymous: on || null }); say(this.app.t(on ? 'private.noName' : 'private.names')); }

  // ---------- minuteur ----------
  startTimer(minutes) { return this.save({ timer: { end: now() + minutes * 60, total: minutes * 60 } }); }
  timerView() {
    const { timer } = this.settings;
    this.pill = null;
    if (!timer) return null;
    this.pill = button({ id: 'timer', icon: 'timer', text: clock(Math.max(0, timer.end - now())), label: this.app.t('timer.label'), run: n => openMenu(n, this.timerMenu()) });
    this.pill.classList.add('bp-timer');
    return this.pill;
  }
  tick() {
    const { timer } = this.settings;
    if (!timer || !this.pill) return;
    const left = Math.max(0, timer.end - now());
    this.pill.querySelector('.bp-btn-text').textContent = clock(left);
    this.pill.classList.toggle('bp-timer-over', left === 0);
    if (left === 0 && this.rung !== timer.end) { this.rung = timer.end; if (now() - timer.end < 20) say(this.app.t('timer.over')); }
  }
  timerMenu() {
    const { t, readOnly } = this.app;
    const reason = readOnly ? t('state.readOnlyWhy') : undefined;
    const { timer } = this.settings;
    return [{ title: t('timer.label') }, ...(timer ? [{ label: t('timer.more'), icon: 'plus', reason, run: () => this.save({ timer: { ...timer, end: Math.max(now(), timer.end) + 60 } }) }, { label: t('timer.stop'), icon: 'close', reason, run: () => this.save({ timer: null }) }] : [{ reason, pick: b => this.startTimer(Number(b.dataset.minutes)), node: () => h('div', { class: 'bp-menu-tiles', role: 'group', 'aria-label': t('timer.label') }, [1, 3, 5, 10, 15].map(n => h('button', { type: 'button', class: 'bp-tile bp-tile-text', role: 'menuitem', title: t('timer.minutes', { n }), 'aria-label': t('timer.minutes', { n }), dataset: { minutes: n } }, t('activity.min', { n })))) }])];
  }
  menu() {
    const { app } = this;
    const { t } = app;
    const reason = app.readOnly ? t('state.readOnlyWhy') : undefined;
    return [{ label: t('activity.add'), icon: 'rapport', key: 'Q', hint: t('activity.addHint'), reason, run: () => app.activities.create() }, null, { title: t('vote.title') }, this.voting ? { label: t('vote.end'), icon: 'check', reason, run: () => this.endVote() } : { label: t('vote.start'), icon: 'vote', reason, run: () => this.startVote() },
      { label: t('vote.results'), icon: 'rapport', reason: app.sync.votes.length ? undefined : t('vote.none'), run: () => this.results() }, null,
      { title: t('private.title') }, { label: t(this.settings.private ? 'private.reveal' : 'private.start'), icon: this.settings.private ? 'eye' : 'lock', hint: t(this.settings.private ? 'private.revealHint' : 'private.hint'), reason, run: () => this.setPrivate(!this.settings.private) },
      { label: t('private.anonymous'), icon: 'person', checked: Boolean(this.settings.anonymous), hint: t('private.anonymousHint'), reason, run: () => this.setAnonymous(!this.settings.anonymous) }, null, ...this.timerMenu(), null,
      { label: t('call.do'), icon: 'call', hint: t('call.hint'), reason: app.live.peers.length ? undefined : t('call.alone'), run: () => this.call() },
      { label: t('draw.do'), icon: 'dice', hint: t('draw.hint'), reason: reason ?? (app.live.peers.length ? undefined : t('call.alone')), run: () => app.activities.drawPerson() }];
  }

  // ---------- réactions, rassemblement ----------
  reactions(anchor) {
    openPanel(anchor, this.app.t('top.react'), h('div', { class: 'bp-tiles bp-emojis' }, EMOJIS.map(e => h('button', { type: 'button', class: 'bp-tile', 'aria-label': e, on: { click: () => { closeFloating(); this.react(e); } } }, e))));
  }
  react(emoji) {
    const { camera } = this.app;
    const at = this.app.lastCursor ?? camera.center;
    this.mine = { id: `${Date.now()}`, emoji, x: Math.round(at.x), y: Math.round(at.y) };
    this.app.overlay.burst(emoji, at);
    setTimeout(() => { this.mine = null; }, 5000);
  }
  call() { this.calling = { id: `${Date.now()}`, view: this.app.viewState() }; say(this.app.t('call.done')); setTimeout(() => { this.calling = null; }, 8000); }
  // Ce que les autres viennent d'envoyer, joué une fois.
  hear(peers) {
    this.heard ??= new Set();
    const first = (kind, p, x) => { const id = `${kind}${p.client}${x.id}`; if (this.heard.has(id)) return false; this.heard.add(id); return true; };
    for (const p of peers) {
      if (p.react && first('r', p, p.react)) this.app.overlay.burst(EMOJIS.includes(p.react.emoji) ? p.react.emoji : '👍', p.react);
      if (p.call && first('c', p, p.call)) say(this.app.t('call.from', { name: p.name }), { action: { label: this.app.t('call.go'), run: () => this.app.lookAt(p.call.view) } });
    }
  }
  // Le bandeau du vote, sous la barre du haut.
  banner() {
    const { t } = this.app;
    const reason = this.app.readOnly ? t('state.readOnlyWhy') : null;
    if (!this.voting) return this.settings.private && this.app.mode === 'edit' ? [icon('lock', 16), h('span', null, t('private.going')), button({ id: 'reveal', text: t('private.reveal'), reason, run: () => this.setPrivate(false) })] : [];
    const { max } = this.settings.vote;
    return [icon('vote', 16), h('span', null, max ? t('vote.left', { n: Math.max(0, this.left) }) : t('vote.going')), button({ id: 'endvote', text: t('vote.end'), reason, run: () => this.endVote() })];
  }
}
