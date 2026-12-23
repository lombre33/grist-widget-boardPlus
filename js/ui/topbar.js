// La barre du haut : revenir aux tableaux, le nom du tableau, l'état de l'enregistrement, les personnes présentes, l'atelier et la présentation.
import { slidePanel } from './slides.js';
import { h } from '../../kit/js/dom.js';
import { I18n } from '../../kit/js/i18n.js';
import { Theme } from '../../kit/js/theme.js';
import { GfsLink } from '../../kit/js/gfs-link.js';
import { icon } from './icons.js';
import { bar, button, divider } from './widgets.js';
import { openMenu } from './menu.js';
import { RightsWindow } from './rights.js';

export class TopBar {
  constructor(app) {
    this.app = app;
    this.left = h('div', { class: 'bp-top-left' });
    this.right = h('div', { class: 'bp-top-right' });
    this.save = h('button', { type: 'button', class: 'gf-btn gf-btn-quiet bp-save', on: { click: () => app.saveNow() } });
    this.node = h('header', { class: 'bp-top' }, this.left, this.right);
    for (const type of ['state', 'language', 'board', 'peers', 'extras']) app.on(type, () => this.render());
    app.on('save', () => this.saveState());
  }
  saveState() {
    const { app } = this;
    const state = app.saveStatus();
    this.save.dataset.state = state;
    this.save.hidden = state === 'readonly'; // le bouton « Lecture seule » le dit déjà, et propose de réessayer
    this.save.title = app.t(`save.${state}.why`);
    this.save.replaceChildren(icon({ saved: 'check', error: 'info', readonly: 'lock' }[state] ?? 'refresh', 14), h('span', null, app.t(`save.${state}`)));
  }
  render() {
    const { app } = this;
    const { t } = app;
    this.node.hidden = app.mode !== 'edit';
    if (this.node.hidden) return;
    this.saveState();
    const due = app.comments.due().length;
    bar(this.left, button({ id: 'home', icon: 'grid', label: t('top.home'), run: () => app.goHome() }), divider(),
      button({ id: 'name', text: app.board?.name || t('board.untitled'), label: t('top.boardMenu'), menu: true, kind: 'name', run: n => openMenu(n, this.boardMenu(), { label: t('top.boardMenu') }) }), this.save,
      app.readOnly && button({ id: 'retry', icon: 'lock', text: t('state.readOnly'), label: t('state.readOnlyWhy'), run: n => openMenu(n, [{ title: t('state.readOnlyWhy') }, { label: t('state.retry'), icon: 'refresh', run: () => app.retryWrite() }]) }),
      app.port.demo && h('span', { class: 'bp-demo', title: t('demo.why') }, t('demo.label')));
    bar(this.right, this.people(), app.workshop.timerView(),
      button({ id: 'workshop', icon: 'vote', text: t('top.workshop'), menu: true, active: app.workshop.voting, run: n => openMenu(n, app.workshop.menu(), { label: t('top.workshop') }) }),
      button({ id: 'react', icon: 'smile', label: t('top.react'), menu: true, run: n => app.workshop.reactions(n) }),
      button({ id: 'comments', icon: 'comment', ...(due ? { text: String(due) } : {}), label: due ? t('cite.count', { n: due }) : t('top.comments'), active: due > 0, menu: true, run: n => openMenu(n, app.comments.menu(), { label: t('top.comments') }) }),
      button({ id: 'search', icon: 'search', label: t('top.search'), key: t('key.search'), run: () => app.search() }), divider(),
      button({ id: 'present', icon: 'play', text: t('top.present'), kind: 'primary', run: () => app.presenter.start() }));
  }
  people() {
    const { app } = this;
    const list = app.live.peers;
    if (!list.length) return null;
    return h('div', { class: 'bp-people' }, list.slice(0, 4).map(p => h('button', { type: 'button', class: `bp-avatar${app.following === p.client ? ' bp-avatar-on' : ''}`, dataset: { color: p.color, id: `peer-${p.client}` }, title: app.t(app.following === p.client ? 'people.unfollow' : 'people.follow', { name: p.name }), on: { click: () => app.follow(app.following === p.client ? null : p.client) } }, app.faces.inside(p))),
      list.length > 4 && button({ id: 'peers', text: `+${list.length - 4}`, label: app.t('people.all'), run: n => openMenu(n, list.map(p => ({ label: p.name, icon: 'person', run: () => app.follow(p.client) }))) }));
  }
  boardMenu() {
    const { app } = this;
    const { t } = app;
    const locked = app.readOnly ? t('state.readOnlyWhy') : undefined;
    const back = app.board?.settings?.background ?? 'dots';
    return [
      { label: t('board.rename'), icon: 'edit', reason: locked, run: () => app.renameBoard() }, { label: t('board.duplicate'), icon: 'copy', reason: locked, run: () => app.duplicateBoard(app.board) }, { label: t('board.templates'), icon: 'frame', reason: locked, run: () => app.pickTemplate() }, { label: t('version.title'), icon: 'timer', run: () => app.versions() }, { label: t('rights.title'), icon: 'lock', reason: RightsWindow.reason(app), run: () => app.boardRights() }, null,
      { label: t('slides.open'), icon: 'rows', run: () => slidePanel(app, this.left.querySelector('[data-id="name"]')) }, { label: t('board.export'), icon: 'export', run: () => app.exportMenu() }, { label: t('board.import'), icon: 'import', reason: locked, run: () => app.files.pick() }, { label: t('foreign.title'), icon: 'help', run: () => app.files.exchange.guide() }, null,
      { title: t('board.background') }, { reason: locked, pick: b => app.setBackground(b.dataset.background), node: () => h('div', { class: 'bp-menu-tiles bp-menu-tiles-3', role: 'group', 'aria-label': t('board.background') }, ['dots', 'grid', 'none'].map(b => h('button', { type: 'button', class: 'bp-tile bp-tile-text', role: 'menuitemradio', 'aria-checked': String(back === b), dataset: { background: b } }, t(`background.${b}`)))) }, null,
      { label: t('board.snap'), checked: app.options.snap, run: () => app.setOptions({ snap: !app.options.snap }) }, { label: t('board.map'), checked: app.options.map, run: () => app.setOptions({ map: !app.options.map }) },
      !GfsLink.hosted && !app.port.demo ? { label: t('board.pin'), hint: t('board.pinHint'), checked: app.port.setting('board_open') === app.board?.id && Boolean(app.board?.id), reason: locked, run: () => app.pinBoard() } : undefined, null,
      { label: t('top.display'), icon: 'settings', run: () => openMenu(this.node.querySelector('[data-id="name"]'), this.display()) }, { label: t('top.help'), icon: 'help', key: '?', run: () => app.help() }, null,
      { label: t('board.delete'), icon: 'trash', danger: true, reason: locked, run: () => app.deleteBoard(app.board) },
    ];
  }
  display() {
    const { t } = this.app;
    const lang = GfsLink.hosted ? [] : [null, { title: t('display.language') }, ...[['fr', 'Français'], ['en', 'English']].map(([code, label]) => ({ label, checked: I18n.language === code, run: () => { I18n.store(code); I18n.setLanguage(code); } }))];
    return [{ title: t('display.theme') }, ...['system', 'light', 'dark'].map(m => ({ label: t(`theme.${m}`), checked: Theme.choice === m, run: () => Theme.set(m) })), ...lang];
  }
}
