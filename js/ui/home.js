// L'accueil : les tableaux du document, un tableau vide ou un modèle de départ.
import { h } from '../../kit/js/dom.js';
import { TEMPLATES, fromTemplate, templatesOf } from '../core/templates.js';
import { isSheet } from '../core/design.js';
import { extentOf, toSvg } from '../core/svg.js';
import { Store } from '../core/store.js';
import { drawMini } from './mini.js';
import { measure } from './render.js';
import { icon } from './icons.js';
import { ago, button, empty, grey, heading } from './widgets.js';
import { openMenu } from './menu.js';

// L'aperçu d'un modèle : le vrai modèle, dessiné par l'export.
export function preview(id, t) {
  const list = fromTemplate(id, t);
  const map = new Map(list.map(el => [el.key, el]));
  const get = k => map.get(k);
  if (!extentOf(list, get)) return null;
  const frames = list.filter(el => el.type === 'frame');
  const { svg } = toSvg(list, { frame: isSheet(frames[0]) && frames[0].style.kind === 'design' ? frames[0] : null, get, measure, imageOf: () => null, cardOf: () => ({ kind: '', title: '', lines: [] }) });
  return h('img', { src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, alt: '', draggable: 'false' });
}
export const templateCards = (t, pick, reason = null, list = TEMPLATES, explain = undefined) => list.map(({ id }) => grey(h('button', { type: 'button', class: 'bp-tpl', on: { click: () => pick(id) } }, h('span', { class: 'bp-tpl-view' }, preview(id, t)), h('b', null, t(`tpl.${id}`)), h('small', null, t(`tpl.${id}.why`))), reason, explain));
// Les modèles rangés par usage : un tableau, un design, une maquette.
export const templateGroups = (app, pick, reason = null) => [['board', 'home.templates'], ['design', 'home.designs'], ['screen', 'home.screens']].map(([kind, title]) => {
  // Les designs et les maquettes appartiennent à l'extension : sans elle, on les voit, et leur clic l'explique.
  const off = kind === 'board' || reason ? null : app.design.reason;
  return h('section', null, heading(app.t(title), 2), off && h('p', { class: 'bp-muted' }, off), h('div', { class: 'bp-tpls' }, templateCards(app.t, pick, reason ?? off, templatesOf(kind), off ? () => app.design.explain() : undefined)));
});

const THUMB = [560, 240];
// Le tableau en petit. Un tableau vide garde l'icône.
function thumbnail(canvas, elements) {
  const store = new Store();
  store.load(elements);
  const list = store.seen();
  const get = k => store.get(k);
  const box = extentOf(list, get);
  if (!box) return;
  const k = Math.min(THUMB[0] / Math.max(box.w, 600), THUMB[1] / Math.max(box.h, 300)) * 0.9;
  const g = canvas.getContext('2d');
  g.setTransform(k, 0, 0, k, THUMB[0] / 2 - (box.x + box.w / 2) * k, THUMB[1] / 2 - (box.y + box.h / 2) * k);
  drawMini(g, list, get, k / 2, getComputedStyle(canvas).backgroundColor);
  canvas.parentNode.classList.add('bp-drawn');
}

export class Home {
  constructor(app) {
    this.app = app;
    this.node = h('main', { class: 'bp-home', hidden: true });
    this.query = '';
    app.on('state', () => this.render());
    app.on('language', () => this.render());
  }
  // Les vignettes arrivent après la liste : la lecture des éléments ne la retarde pas, et son échec laisse l'icône.
  async paint(grid, boards) {
    if (this.looks?.of !== boards) {
      this.looks = { of: boards, lists: null };
      try { this.looks.lists = await this.app.listing.contents(boards); } catch (error) { return; }
    }
    if (!this.looks.lists || !grid.isConnected) return;
    for (const canvas of grid.querySelectorAll('canvas')) thumbnail(canvas, this.looks.lists.get(Number(canvas.dataset.board)) ?? []);
  }
  render() {
    const { app } = this;
    this.node.hidden = app.mode !== 'home';
    if (this.node.hidden) return;
    const { t } = app;
    const reason = app.readOnly ? t('state.readOnlyWhy') : null;
    const start = id => (reason ? app.say(reason) : app.newBoard(id));
    this.node.replaceChildren(h('div', { class: 'bp-home-in' },
      h('div', { class: 'bp-home-head' }, h('h1', null, 'Board+'), h('p', null, t('home.sub')), app.port.demo && h('span', { class: 'bp-demo', title: t('demo.why') }, t('demo.label'))),
      this.body(t, reason, start),
      templateGroups(app, start, reason)));
  }
  body(t, reason, start) {
    const { app } = this;
    if (app.failure) return empty('info', t(app.failure.denied ? 'home.denied' : 'home.failed'), t(app.failure.denied ? 'home.deniedWhy' : 'home.failedWhy'), button({ text: t('home.retry'), icon: 'refresh', kind: 'primary', run: () => app.reload() }));
    if (!app.boards) return h('div', { class: 'bp-wait', role: 'status' }, t('home.loading'));
    const create = button({ id: 'new', icon: 'plus', text: t('home.new'), kind: 'primary', reason, run: () => start(null) });
    if (!app.boards.length) return empty('frame', t('home.empty'), t(reason ? 'home.emptyReader' : 'home.emptyWhy'), create, button({ icon: 'import', text: t('board.import'), reason, run: () => app.files.pick() }));
    const grid = h('div', { class: 'bp-boards' });
    const fill = () => {
      const q = this.query.trim().toLowerCase();
      const list = app.boards.filter(b => b.name.toLowerCase().includes(q));
      grid.replaceChildren(...(list.length ? list.map(b => this.card(b, t, reason)) : [h('p', { class: 'bp-muted' }, t('home.none', { q: this.query }))]));
    };
    fill();
    requestAnimationFrame(() => this.paint(grid, app.boards));
    const search = h('input', { class: 'bp-input bp-home-search', type: 'search', placeholder: t('home.search'), 'aria-label': t('home.search'), value: this.query, on: { input: e => { this.query = e.target.value; fill(); this.paint(grid, app.boards); } } });
    return h('section', null, h('div', { class: 'bp-row bp-home-bar' }, heading(t('home.boards'), 2), h('span', { class: 'bp-space' }), app.boards.length > 6 && search, button({ icon: 'import', text: t('board.import'), reason, run: () => app.files.pick() }), create), grid);
  }
  card(b, t, reason) {
    const { app } = this;
    const reader = app.reads(b);
    const own = reason ?? (reader ? t('state.readOnlyWhy') : null);
    const more = button({ icon: 'more', label: t('home.more', { name: b.name }), menu: true, run: n => openMenu(n, [
      { label: t('board.rename'), icon: 'edit', reason: own ?? undefined, run: () => app.renameBoard(b) }, { label: t('board.duplicate'), icon: 'copy', reason: reason ?? undefined, run: () => app.duplicateBoard(b) }, null,
      { label: t('board.delete'), icon: 'trash', danger: true, reason: own ?? undefined, run: () => app.deleteBoard(b) }]) });
    return h('div', { class: 'bp-board' }, h('button', { type: 'button', class: 'bp-board-open', on: { click: () => app.openBoard(b) } }, h('span', { class: 'bp-board-view' }, h('canvas', { width: THUMB[0], height: THUMB[1], 'aria-hidden': 'true', dataset: { board: b.id } }), h('span', { class: 'bp-board-icon' }, icon('tableau', 22))), h('span', { class: 'bp-board-text' }, h('b', null, b.name || t('board.untitled')), h('small', null, [reader && t('state.readOnly'), ago(b.modifiedAt, app.lang), b.modifiedBy].filter(Boolean).join(' · ')))), more);
  }
}
