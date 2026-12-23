// Le studio, « Design et maquettes » : une bande d'onglets et son volet, collés au bord gauche à la place des outils. Modèles, formats, éléments, textes, interface, composants, calques et marque.
import { h } from '../../kit/js/dom.js';
import { ColorDialog } from '../../kit/js/color-dialog.js';
import { Dialogs } from '../../kit/js/dialogs.js';
import { FORMATS, SCREENS, TEXT_ROLES, fontStack, isSheet } from '../../js/core/design.js';
import { SHAPES, isLocked, normalize, same } from '../../js/core/model.js';
import { componentsOf, unitsOf } from '../../js/core/components.js';
import { GLYPHS } from '../../js/core/glyphs.js';
import { UI_KINDS } from '../../js/core/uikit.js';
import { BRAND } from '../../js/core/rows.js';
import { templatesOf } from '../../js/core/templates.js';
import { inFrame, shapePath } from '../../js/core/geometry.js';
import { isFree } from '../../js/core/fonts.js';
import { toSvg } from '../../js/core/svg.js';
import { preview } from '../../js/ui/home.js';
import { icon, svg } from '../../js/ui/icons.js';
import { measure } from '../../js/ui/render.js';
import { colorRow, section } from './controls.js';
import { GROUNDS, PAIRS, PALETTES } from './looks.js';
import { button, divider, empty, field, refill, say, select } from '../../js/ui/widgets.js';

const TABS = [['models', 'presentation'], ['frames', 'frame'], ['items', 'shape'], ['text', 'text'], ['ui', 'widget'], ['components', 'component'], ['layers', 'layers'], ['brand', 'fill']];
const LIVE = ['components', 'layers', 'brand', 'items']; // les onglets qui montrent le tableau : redessinés quand il change
const fold = x => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const glyph = name => svg('svg', { viewBox: '0 0 24 24', width: 24, height: 24, class: 'bp-icon', 'aria-hidden': 'true' }, svg('path', { d: GLYPHS[name] }));
const solid = kind => svg('svg', { viewBox: '0 0 40 32', width: 40, height: 32, class: 'bp-solid-shape', 'aria-hidden': 'true' }, svg('path', { d: shapePath(kind, 40, 32) }));
const painted = ({ paint, paint2, angle }) => (paint2 ? `linear-gradient(${angle}deg, ${paint}, ${paint2})` : paint);
const draw = (list, frame = null) => { const map = new Map(list.map(el => [el.key, el])); return h('img', { src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(toSvg(list, { get: k => map.get(k), measure, imageOf: () => null, cardOf: () => ({ kind: '', title: '', lines: [] }), padding: 2, background: null, frame }).svg)}`, alt: '', draggable: 'false' }); };

export class Studio {
  constructor(app, design) {
    this.app = app;
    this.design = design;
    this.tab = 'models';
    this.kind = 'all';
    this.query = '';
    this.scope = null;
    this.folded = false;
    this.head = h('h2');
    this.close = h('span');
    this.rail = h('div', { class: 'bp-rail', role: 'toolbar', 'aria-orientation': 'vertical' });
    this.body = h('div', { class: 'bp-side-body' });
    this.panel = h('div', { class: 'bp-side' }, h('div', { class: 'bp-side-head' }, this.head, this.close), this.body);
    this.node = h('aside', { class: 'bp-studio', hidden: true }, this.rail, this.panel);
    app.on('state', () => this.shown());
    app.on('language', () => { this.pictures = null; this.previews = null; this.render(); });
    app.on('elements', () => this.later());
    app.on('selection', () => this.later());
    app.on('history', () => this.history());
  }
  get open() { return this.wanted && this.app.mode === 'edit'; }
  shown() { this.node.hidden = !this.open; if (this.open) this.render(); }
  toggle(on, tab = null) { this.wanted = on; if (tab) { this.tab = tab; this.folded = false; } this.shown(); if (on) this.rail.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true }); }
  // Un second clic sur l'onglet ouvert replie le volet : la page prend la place.
  choose(id) { const same = this.tab === id; const open = () => { this.folded = same && !this.folded; this.tab = id; this.render(); this.body.scrollTop = 0; }; if (same || this.folded) this.design.shift(open); else open(); }
  later() { if (!this.open || !LIVE.includes(this.tab) || this.frame) return; this.frame = requestAnimationFrame(() => { this.frame = 0; if (this.open && !this.app.gesture && !this.body.querySelector('select:focus, input:focus')) this.fill(); }); }
  render() {
    if (!this.open) return;
    const { t } = this.app;
    this.node.setAttribute('aria-label', t('tool.studio'));
    this.rail.setAttribute('aria-label', t('tool.studio'));
    this.panel.hidden = this.folded;
    this.close.replaceChildren(button({ id: 'studio-fold', icon: 'left', label: t('studio.fold'), run: () => this.choose(this.tab) }));
    this.railed();
    this.head.textContent = t(`studio.${this.tab}`);
    this.fill();
  }
  railed() {
    const { app } = this;
    const { t } = app;
    const reason = app.readOnly ? t('state.readOnlyWhy') : null;
    const tab = ([id, name]) => button({ id: `tab-${id}`, icon: name, text: t(`studio.${id}`), label: t(`studio.${id}`), active: id === this.tab && !this.folded, size: 20, run: () => this.choose(id) });
    refill(this.rail, button({ id: 'studio-close', icon: 'close', text: t('studio.quit'), label: t('studio.close'), size: 20, run: () => app.openStudio(false) }), divider(), TABS.map(tab), h('span', { class: 'bp-space' }),
      h('div', { class: 'bp-rail-pair' }, button({ id: 'rail-undo', icon: 'undo', label: t('tool.undo'), key: t('key.undo'), reason: reason ?? (app.store.canUndo ? null : t('why.undo')), run: () => app.commands.undo() }),
        button({ id: 'rail-redo', icon: 'redo', label: t('tool.redo'), key: t('key.redo'), reason: reason ?? (app.store.canRedo ? null : t('why.redo')), run: () => app.commands.redo() })));
  }
  history() { const now = `${this.app.store.canUndo}${this.app.store.canRedo}`; if (now !== this.past && this.open) { this.past = now; this.railed(); } }
  fill() {
    const y = this.body.scrollTop;
    refill(this.body, this[this.tab]());
    this.body.scrollTop = y;
  }
  get reason() { return this.app.readOnly ? this.app.t('state.readOnlyWhy') : null; }
  // Une tuile à cliquer, grisée avec sa raison en lecture seule.
  tile(cls, label, run, children, { named = false, reason = this.reason } = {}) {
    return h('button', { type: 'button', class: cls, title: reason ?? label, 'aria-label': named ? null : label, 'aria-disabled': reason ? 'true' : null, on: { click: () => (reason ? say(reason) : run()) } }, children);
  }
  item(label, view, run, small = null) { return this.tile('bp-item', label, run, [h('span', { class: 'bp-item-view' }, view), h('span', { class: 'bp-item-name' }, label), small && h('small', null, small)], { named: true }); }

  models() {
    const { t } = this.app;
    const chip = id => button({ id: `kind-${id}`, text: t(`studio.${{ all: 'all', design: 'designModels', screen: 'screenModels' }[id]}`), kind: 'chip', active: this.kind === id, run: () => { this.kind = id; this.fill(); } });
    const list = (this.kind === 'all' ? ['design', 'screen'] : [this.kind]).flatMap(templatesOf);
    this.previews ??= new Map();
    const view = id => { if (!this.previews.has(id)) this.previews.set(id, preview(id, t)); return this.previews.get(id); };
    return [h('div', { class: 'bp-chips' }, ['all', 'design', 'screen'].map(chip)),
      h('div', { class: 'bp-wall' }, list.map(({ id }) => { const b = this.tile('bp-model', t(`tpl.${id}`), () => this.design.addTemplate(id), [h('span', { class: 'bp-model-view' }, view(id)), h('span', { class: 'bp-item-name' }, t(`tpl.${id}`))], { named: true }); if (!this.reason) b.title = t(`tpl.${id}.why`); return b; }))];
  }
  frames() {
    const { app, design } = this;
    const { t } = app;
    const view = ({ w, h: tall }) => { const k = 58 / Math.max(w, tall); const n = h('span', { class: 'bp-format' }); Object.assign(n.style, { width: `${Math.max(14, w * k)}px`, height: `${Math.max(14, tall * k)}px` }); return n; };
    const list = (all, kind, keep = () => true) => h('div', { class: 'bp-tiles3' }, Object.entries(all).filter(([, f]) => keep(f)).map(([id, f]) => this.item(t(`format.${id}`), view(f), () => design.addSheet(kind, id), f.mm ? `${f.mm[0]} × ${f.mm[1]} mm` : `${f.w} × ${f.h}`)));
    return [section(t('studio.print'), list(FORMATS, 'design', f => f.mm)), section(t('studio.publish'), list(FORMATS, 'design', f => !f.mm)), section(t('studio.screens'), list(SCREENS, 'screen'), app.playButton())];
  }
  items() {
    const { app, design } = this;
    const { t } = app;
    const tool = (id, name, run) => this.tile('bp-draw', t(name), run, [icon(id, 22), h('span', null, t(name))], { named: true });
    const found = h('div', { class: 'bp-found' });
    const show = () => {
      const q = fold(this.query.trim());
      const of = (names, key) => names.filter(n => fold(t(`${key}.${n}`)).includes(q));
      const [shapes, icons] = [of(SHAPES, 'shape'), of(Object.keys(GLYPHS), 'icon')];
      const shapeWall = shapes.length > 0 && section(t('studio.shapes'), h('div', { class: 'bp-grid5' }, shapes.map(s => this.tile('bp-tile', t(`shape.${s}`), () => design.addShape(s), solid(s)))));
      const iconWall = icons.length > 0 && section(t('studio.icons'), h('div', { class: 'bp-grid6' }, icons.map(n => this.tile('bp-tile', t(`icon.${n}`), () => design.addIcon(n), glyph(n)))));
      found.replaceChildren(...[!q && section(t('studio.draw'), h('div', { class: 'bp-draws' }, ['note', 'line', 'pen', 'marker'].map(id => tool(id, `tool.${id}`, () => app.setTool(id))), tool('image', 'insert.image', () => app.files.pick('image')), tool('insert', 'tool.insert', () => app.insert()))), shapeWall, !q && this.grounds(), iconWall,
        q && !shapeWall && !iconWall && h('p', { class: 'bp-muted' }, t('search.none'))].filter(Boolean));
    };
    show();
    return [h('input', { class: 'bp-input bp-find', type: 'search', placeholder: t('studio.search'), 'aria-label': t('studio.search'), value: this.query, dataset: { id: 'find' }, on: { input: e => { this.query = e.target.value; show(); } } }), found];
  }
  // Les fonds se posent sur la page en cours.
  grounds() {
    const { t } = this.app;
    const sheet = this.design.current();
    const reason = this.reason ?? (sheet ? null : t('brand.pickFrame'));
    return section(t('look.grounds'), h('div', { class: 'bp-grid6' }, GROUNDS.map(g => { const b = this.tile('bp-ground', g.paint2 ? `${g.paint} → ${g.paint2}` : g.paint, () => this.design.ground(g), null, { reason }); b.style.background = painted(g); return b; })));
  }
  text() {
    const { design } = this;
    const { t, fonts } = this.app;
    const roles = Object.keys(TEXT_ROLES).map(r => this.tile(`bp-role bp-role-${r}`, t(`role.${r}`), () => design.addRole(r), t(`role.${r}`), { named: true }));
    fonts.see(PAIRS.flatMap(p => [{ style: p.title }, { style: p.sub }]));
    const pairs = PAIRS.map(p => {
      const [title, sub] = t(`pair.${p.id}`).split('\n');
      const line = (text, look, size) => { const n = h('span', null, text); Object.assign(n.style, { fontFamily: fontStack(look.font), fontSize: `${size}px`, fontWeight: look.bold ? '700' : '400', fontStyle: look.italic ? 'italic' : 'normal' }); return n; };
      return this.tile('bp-pair', title, () => design.addPair(p), [line(title, p.title, Math.max(17, p.title.size * 0.3)), line(sub, p.sub, 11.5)], { named: true, reason: this.reason ?? (isFree(p.title.font) ? fonts.reason : null) });
    });
    return [section(t('studio.texts'), roles), section(t('pair.title'), h('p', null, t('pair.why')), h('div', { class: 'bp-tiles2' }, pairs), fonts.offer())];
  }
  ui() {
    const { app } = this;
    const { t } = app;
    this.pictures ??= new Map(Object.entries(UI_KINDS).map(([id, size]) => [id, draw([normalize({ type: 'ui', x: 0, y: 0, ...size, text: t(`uitext.${id}`), style: { ui: id } })])]));
    return [section(null, h('p', null, t('studio.uiWhy')), h('div', { class: 'bp-tiles2' }, Object.keys(UI_KINDS).map(id => this.item(t(`ui.${id}`), this.pictures.get(id), () => this.design.addUi(id)))))];
  }
  components() {
    const { app, design } = this;
    const { t } = app;
    const make = button({ id: 'comp-make', icon: 'component', text: t('comp.make'), reason: design.whyNot('component'), kind: 'wide', run: () => design.makeComponent() });
    const all = app.store.list();
    const list = componentsOf(all);
    if (!list.length) return [empty('component', t('comp.none'), t('comp.howTo'), make)];
    return [section(null, h('p', null, t('comp.why')), make, h('div', { class: 'bp-tiles2' }, list.map(c => this.item(c.name || t('comp.untitled'), draw(c.parts), () => design.placeComponent(c.id), t('comp.copies', { n: unitsOf(c.id, all).size })))))];
  }

  // Les calques d'un cadre (ou de tout le tableau), du plus haut au plus bas ; une pile montre ce qu'elle contient en retrait.
  layers() {
    const { app, design } = this;
    const { t, store } = app;
    const frames = store.frames();
    if (this.scope && !store.has(this.scope)) this.scope = null;
    const chosen = design.sheetOf(app.selected()[0]);
    if (chosen && app.selected()[0].key !== this.seen) this.scope = chosen.key;
    this.seen = app.selected()[0]?.key;
    const scope = this.scope ? store.get(this.scope) : null;
    const inside = store.list().filter(el => (scope ? el.key !== scope.key && inFrame(scope, el, k => store.get(k)) : el.type !== 'frame')).reverse();
    const keys = new Set(inside.map(el => el.key));
    const kids = parent => inside.filter(el => (keys.has(el.style.pile) ? el.style.pile : null) === parent);
    const rows = [];
    const walk = (parent, depth) => { const level = kids(parent); level.forEach((el, i) => { rows.push(this.layer(el, depth, level[i - 1], level[i + 1])); if (el.type === 'stack' && depth < 8) walk(el.key, depth + 1); }); };
    walk(null, 0);
    const pick = select([{ value: '', label: t('layer.board') }, ...frames.map(f => ({ value: f.key, label: f.text || t('el.frame') }))], this.scope ?? '', v => { this.scope = v || null; this.fill(); });
    return [field(t('layer.scope'), pick), rows.length ? h('div', { class: 'bp-layers' }, rows.slice(0, 400)) : empty('layers', t('layer.none'), null, button({ text: t('studio.items'), icon: 'shape', run: () => { this.choose('items'); } }))];
  }
  layer(el, depth, above, below) {
    const { app, design } = this;
    const { t } = app;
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
    const fonts = (key, label) => field(label, app.fonts.select(draft[key], v => change({ [key]: v })));
    const sheet = this.design.current();
    const changed = !same(draft, store.value);
    return [section(null, h('p', null, t('brand.why'))),
      section(t('brand.colors'), h('div', { class: 'bp-colors' }, draft.colors.map(c => colorRow(c, t('brand.remove', { color: c }), false, () => change({ colors: draft.colors.filter(x => x !== c) }), icon('close', 12)))),
        button({ id: 'brand-add', icon: 'plus', text: t('brand.add'), kind: 'wide', reason: reason ?? (draft.colors.length >= 12 ? t('brand.full') : null), run: add })),
      section(t('look.palettes'), h('div', { class: 'bp-tiles2' }, PALETTES.map(p => this.tile('bp-palette', t(`look.${p.id}`), () => change({ colors: [...p.colors] }), [h('span', { class: 'bp-palette-colors' }, p.colors.map(c => { const n = h('i'); n.style.background = c; return n; })), h('span', { class: 'bp-item-name' }, t(`look.${p.id}`))], { named: true })))),
      section(t('brand.fonts'), fonts('heading', t('brand.heading')), fonts('body', t('brand.body')), app.fonts.offer(),
        button({ id: 'brand-save', icon: 'check', text: t('brand.save'), kind: 'primary', reason: reason ?? (changed ? null : t('brand.same')), run: () => this.saveBrand() }),
        button({ id: 'brand-apply', icon: 'text', text: t('brand.apply'), kind: 'wide', reason: reason ?? (sheet ? null : t('brand.pickFrame')), run: () => this.design.applyBrand(isSheet(sheet) ? sheet : null) }))];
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
