// Le volet de gauche, « Design et maquettes » : cadres à format, modèles, textes, formes et icônes, éléments d'interface, composants, calques et marque.
import { h } from '../../kit/js/dom.js';
import { ColorDialog } from '../../kit/js/color-dialog.js';
import { Dialogs } from '../../kit/js/dialogs.js';
import { FONTS, FORMATS, SCREENS, TEXT_ROLES, isSheet } from '../core/design.js';
import { SHAPES, isLocked, normalize, same } from '../core/model.js';
import { componentsOf, unitsOf } from '../core/components.js';
import { GLYPHS } from '../core/glyphs.js';
import { UI_KINDS } from '../core/uikit.js';
import { BRAND } from '../core/rows.js';
import { templatesOf } from '../core/templates.js';
import { inFrame } from '../core/geometry.js';
import { toSvg } from '../core/svg.js';
import { templateCards } from './home.js';
import { icon, svg } from './icons.js';
import { measure } from './render.js';
import { colorRow, section } from './controls.js';
import { shapeIcon } from './styles.js';
import { button, empty, field, refill, say, select } from './widgets.js';

const TABS = [['frames', 'frame'], ['models', 'presentation'], ['items', 'shape'], ['ui', 'widget'], ['components', 'component'], ['layers', 'layers'], ['brand', 'fill']];
const LIVE = ['components', 'layers', 'brand']; // les onglets qui montrent le tableau : redessinés quand il change
const draw = (list, frame = null) => { const map = new Map(list.map(el => [el.key, el])); return h('img', { src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(toSvg(list, { get: k => map.get(k), measure, imageOf: () => null, cardOf: () => ({ kind: '', title: '', lines: [] }), padding: 2, background: null, frame }).svg)}`, alt: '', draggable: 'false' }); };

export class Studio {
  constructor(app) {
    this.app = app;
    this.tab = 'frames';
    this.query = '';
    this.scope = null;
    this.head = h('h2');
    this.close = h('span');
    this.tabs = h('div', { class: 'bp-drawer-tabs', role: 'tablist' });
    this.body = h('div', { class: 'bp-drawer-body' });
    this.node = h('aside', { class: 'bp-drawer bp-studio bp-float-bar', hidden: true }, h('div', { class: 'bp-drawer-head' }, this.head, this.close), this.tabs, this.body);
    app.on('state', () => this.shown());
    app.on('language', () => { this.pictures = null; this.render(); });
    app.on('elements', () => this.later());
    app.on('selection', () => this.later());
  }
  get open() { return this.wanted && this.app.mode === 'edit'; }
  shown() { this.node.hidden = !this.open; if (this.open) this.render(); }
  toggle(on, tab = null) { this.wanted = on; if (tab) this.tab = tab; this.shown(); if (on) this.tabs.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true }); }
  later() { if (!this.open || !LIVE.includes(this.tab) || this.frame) return; this.frame = requestAnimationFrame(() => { this.frame = 0; if (this.open && !this.app.gesture && !this.body.querySelector('select:focus')) this.fill(); }); }
  render() {
    if (!this.open) return;
    const { t } = this.app;
    this.node.setAttribute('aria-label', t('tool.studio'));
    this.close.replaceChildren(button({ id: 'studio-close', icon: 'close', label: t('studio.close'), run: () => this.app.openStudio(false) }));
    refill(this.tabs, TABS.map(([id, name]) => { const b = button({ id: `tab-${id}`, icon: name, label: t(`studio.${id}`), run: () => { this.tab = id; this.render(); this.body.scrollTop = 0; } }); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(id === this.tab)); return b; }));
    this.head.textContent = t(`studio.${this.tab}`);
    this.fill();
  }
  fill() {
    const y = this.body.scrollTop;
    refill(this.body, this[this.tab]());
    this.body.scrollTop = y;
  }
  // Une vignette à cliquer, grisée avec sa raison en lecture seule.
  item(label, view, run, small = null, reason = this.app.readOnly ? this.app.t('state.readOnlyWhy') : null) {
    return h('button', { type: 'button', class: 'bp-item', title: reason ?? label, 'aria-disabled': reason ? 'true' : null, on: { click: () => (reason ? say(reason) : run()) } }, h('span', { class: 'bp-item-view' }, view), h('span', null, label), small && h('small', null, small));
  }

  frames() {
    const { app } = this;
    const { t, design } = app;
    const view = ({ w, h: tall }) => { const k = 34 / Math.max(w, tall); const n = h('span', { class: 'bp-format' }); Object.assign(n.style, { width: `${Math.max(8, w * k)}px`, height: `${Math.max(8, tall * k)}px` }); return n; };
    const list = (all, kind) => h('div', { class: 'bp-tiles2' }, Object.entries(all).map(([id, f]) => this.item(t(`format.${id}`), view(f), () => design.addSheet(kind, id), f.mm ? `${f.mm[0]} × ${f.mm[1]} mm` : `${f.w} × ${f.h}`)));
    return [section(t('studio.design'), list(FORMATS, 'design')), section(t('studio.screens'), list(SCREENS, 'screen'), app.playButton())];
  }
  models() {
    const { app } = this;
    const { t } = app;
    const reason = app.readOnly ? t('state.readOnlyWhy') : null;
    const pick = id => (reason ? say(reason) : app.design.addTemplate(id));
    const cards = kind => h('div', { class: 'bp-tpls' }, templateCards(t, pick, reason, templatesOf(kind)));
    return [section(t('studio.designModels'), cards('design')), section(t('studio.screenModels'), cards('screen'))];
  }
  items() {
    const { app } = this;
    const { t, design } = app;
    const reason = app.readOnly ? t('state.readOnlyWhy') : null;
    const act = run => () => (reason ? say(reason) : run());
    const roles = Object.keys(TEXT_ROLES).map(r => h('button', { type: 'button', class: `bp-role bp-role-${r}`, 'aria-disabled': reason ? 'true' : null, on: { click: act(() => design.addRole(r)) } }, t(`role.${r}`)));
    const tile = (label, child, run) => h('button', { type: 'button', class: 'bp-tile', title: label, 'aria-label': label, 'aria-disabled': reason ? 'true' : null, on: { click: act(run) } }, child);
    const icons = h('div', { class: 'bp-tiles' });
    const show = () => {
      const fold = x => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const q = fold(this.query.trim());
      const names = Object.keys(GLYPHS).filter(n => fold(t(`icon.${n}`)).includes(q));
      icons.replaceChildren(...(names.length ? names.map(n => tile(t(`icon.${n}`), svg('svg', { viewBox: '0 0 24 24', width: 20, height: 20, class: 'bp-icon', 'aria-hidden': 'true' }, svg('path', { d: GLYPHS[n] })), () => design.addIcon(n))) : [h('p', { class: 'bp-muted' }, t('search.none'))]));
    };
    show();
    const search = h('input', { class: 'bp-input', type: 'search', placeholder: t('studio.iconSearch'), 'aria-label': t('studio.iconSearch'), value: this.query, on: { input: e => { this.query = e.target.value; show(); } } });
    return [section(t('studio.texts'), roles), section(t('studio.shapes'), h('div', { class: 'bp-tiles' }, SHAPES.map(s => tile(t(`shape.${s}`), shapeIcon(s), () => design.addShape(s))))),
      section(t('studio.icons'), search, icons)];
  }
  ui() {
    const { app } = this;
    const { t } = app;
    this.pictures ??= new Map(Object.entries(UI_KINDS).map(([id, size]) => [id, draw([normalize({ type: 'ui', x: 0, y: 0, ...size, text: t(`uitext.${id}`), style: { ui: id } })])]));
    return [section(null, h('p', null, t('studio.uiWhy')), h('div', { class: 'bp-tiles2' }, Object.keys(UI_KINDS).map(id => this.item(t(`ui.${id}`), this.pictures.get(id), () => app.design.addUi(id)))))];
  }
  components() {
    const { app } = this;
    const { t, design } = app;
    const make = button({ id: 'comp-make', icon: 'component', text: t('comp.make'), reason: design.whyNot('component'), kind: 'wide', run: () => design.makeComponent() });
    const all = app.store.list();
    const list = componentsOf(all);
    if (!list.length) return [empty('component', t('comp.none'), t('comp.howTo'), make)];
    return [section(null, h('p', null, t('comp.why')), make, h('div', { class: 'bp-tiles2' }, list.map(c => this.item(c.name || t('comp.untitled'), draw(c.parts), () => design.placeComponent(c.id), t('comp.copies', { n: unitsOf(c.id, all).size })))))];
  }

  // Les calques d'un cadre (ou de tout le tableau), du plus haut au plus bas ; une pile montre ce qu'elle contient en retrait.
  layers() {
    const { app } = this;
    const { t, design, store } = app;
    const frames = store.frames();
    if (this.scope && !store.has(this.scope)) this.scope = null;
    const chosen = design.sheetOf(app.selected()[0]);
    if (chosen && app.selected()[0].key !== this.seen) this.scope = chosen.key;
    this.seen = app.selected()[0]?.key;
    const scope = this.scope ? store.get(this.scope) : null;
    const inside = store.list().filter(el => (scope ? el.key !== scope.key && inFrame(scope, el, k => store.get(k)) : el.type !== 'frame')).reverse();
    const keys = new Set(inside.map(el => el.key));
    const kids = parent => inside.filter(el => (keys.has(el.style.in) ? el.style.in : null) === parent);
    const rows = [];
    const walk = (parent, depth) => { const level = kids(parent); level.forEach((el, i) => { rows.push(this.layer(el, depth, level[i - 1], level[i + 1])); if (el.type === 'stack' && depth < 8) walk(el.key, depth + 1); }); };
    walk(null, 0);
    const pick = select([{ value: '', label: t('layer.board') }, ...frames.map(f => ({ value: f.key, label: f.text || t('el.frame') }))], this.scope ?? '', v => { this.scope = v || null; this.fill(); });
    return [field(t('layer.scope'), pick), rows.length ? h('div', { class: 'bp-layers' }, rows.slice(0, 400)) : empty('layers', t('layer.none'), null, button({ text: t('studio.items'), icon: 'shape', run: () => { this.tab = 'items'; this.render(); } }))];
  }
  layer(el, depth, above, below) {
    const { app } = this;
    const { t, design } = app;
    const locked = app.readOnly ? t('state.readOnlyWhy') : isLocked(el) ? t('why.locked') : null;
    const look = { text: 'text', shape: 'shape', image: 'image', pen: 'pen', line: 'line', stack: 'stack', ui: 'widget', icon: 'star', note: 'note', card: 'row', activity: 'rapport' }[el.type] ?? 'blank';
    const small = (id, name, label, run, reason = locked) => button({ id: `${id}-${el.key}`, icon: name, label, reason, size: 15, run });
    const eye = small('hide', el.style.hidden ? 'eyeOff' : 'eye', t(el.style.hidden ? 'layer.show' : 'layer.hide'), () => design.hide(el));
    if (el.style.hidden) eye.dataset.keep = '';
    const row = h('div', { class: `bp-layer${depth ? ` bp-layer-${Math.min(3, depth)}` : ''}`, dataset: { on: String(app.sel.has(el.key)), hidden: String(Boolean(el.style.hidden)) } },
      h('button', { type: 'button', class: 'bp-layer-name', dataset: { id: `layer-${el.key}` }, title: app.titleOf(el), on: { click: e => (e.shiftKey ? app.toggle(el.key) : app.select([el.key])), dblclick: () => { if (!locked) design.rename(el); } } }, icon(look, 15), h('span', null, app.titleOf(el))),
      small('name', 'edit', t('layer.rename'), () => design.rename(el)), small('up', 'up', t('layer.up'), () => design.swap(el, above), locked ?? (above ? null : t('layer.first'))), small('down', 'down', t('layer.down'), () => design.swap(el, below), locked ?? (below ? null : t('layer.last'))), eye);
    return row;
  }

  // La marque se modifie ici, puis s'enregistre d'un bouton : elle change pour tout le document, pas seulement pour ce tableau.
  brand() {
    const { app } = this;
    const { t, brand: store } = app;
    this.draft ??= structuredClone(store.value);
    const { draft } = this;
    const reason = app.readOnly ? t('state.readOnlyWhy') : null;
    const change = patch => { Object.assign(draft, patch); this.fill(); };
    const add = () => ColorDialog.open({ initial: draft.colors[draft.colors.length - 1], onApply: ({ color }) => { if (!draft.colors.includes(color)) change({ colors: [...draft.colors, color] }); } });
    const fonts = (key, label) => field(label, select(Object.keys(FONTS).map(f => ({ value: f, label: t(`font.${f}`) })), draft[key], v => change({ [key]: v })));
    const sheet = this.app.design.current();
    const changed = !same(draft, store.value);
    return [section(null, h('p', null, t('brand.why'))),
      section(t('brand.colors'), h('div', { class: 'bp-colors' }, draft.colors.map(c => colorRow(c, t('brand.remove', { color: c }), false, () => change({ colors: draft.colors.filter(x => x !== c) }), icon('close', 12)))),
        button({ id: 'brand-add', icon: 'plus', text: t('brand.add'), kind: 'wide', reason: reason ?? (draft.colors.length >= 12 ? t('brand.full') : null), run: add })),
      section(null, fonts('heading', t('brand.heading')), fonts('body', t('brand.body')),
        button({ id: 'brand-save', icon: 'check', text: t('brand.save'), kind: 'primary', reason: reason ?? (changed ? null : t('brand.same')), run: () => this.saveBrand() }),
        button({ id: 'brand-apply', icon: 'text', text: t('brand.apply'), kind: 'wide', reason: reason ?? (sheet ? null : t('brand.pickFrame')), run: () => app.design.applyBrand(isSheet(sheet) ? sheet : null) }))];
  }
  async saveBrand() {
    const { app } = this;
    const { t } = app;
    if (this.busy) return;
    this.busy = true;
    try {
      if (!app.brand.exists(app.model)) {
        if (!(await Dialogs.confirm({ title: t('brand.save'), message: t('brand.table', { table: BRAND.id }), confirmLabel: t('tables.ok') }))) return;
        await app.brand.create();
        await app.readModel();
      }
      await app.brand.save(structuredClone(this.draft));
      say(t('brand.saved'));
      app.emit('selection');
      this.render();
    } catch (error) { app.failed(error, false); } finally { this.busy = false; }
  }
}
