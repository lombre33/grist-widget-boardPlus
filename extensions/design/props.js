// Le volet de droite : tous les réglages de ce qui est choisi, par sections. Il ne montre que ce qui a un sens pour ces éléments ; les gestes de base restent dans la barre au-dessus de la sélection.
import { h } from '../../kit/js/dom.js';
import { ColorDialog } from '../../kit/js/color-dialog.js';
import { Components } from '../../kit/js/composants.js';
import { canHoldText, isLocked } from '../../js/core/model.js';
import { FORMATS, SCREENS, TEXT_ROLES, cropOf, cssOf, filtersOf, formatOf, gapsOf, gradientOf, hexOr, isScreen, isSheet, leadingOf, marginOf, opacityOf, radiusOf, roleStyle, shadowOf, toMm } from '../../js/core/design.js';
import { stackStyle } from '../../js/core/stack.js';
import { componentsOf } from '../../js/core/components.js';
import { BINDABLE } from '../../js/core/uikit.js';
import { isOwnTable } from '../../js/core/cards.js';
import { BACK, FX, screensOf } from '../../js/core/proto.js';
import { sizeOf } from '../../js/core/textfit.js';
import { textBox } from '../../js/core/geometry.js';
import { measure } from '../../js/ui/render.js';
import { SWATCHES } from './looks.js';
import { check, colorRow, number, pick, prop, range, section, segment } from './controls.js';
import { icon } from '../../js/ui/icons.js';
import { openMenu } from '../../js/ui/menu.js';
import { button, empty, heading, refill, say } from '../../js/ui/widgets.js';

const LOOKS = { text: 'text', shape: 'shape', image: 'image', pen: 'pen', line: 'line', stack: 'stack', ui: 'widget', icon: 'star', note: 'note', card: 'row', activity: 'rapport', frame: 'frame' };
const ALIGN = [['left', 'alignLeft'], ['centerX', 'alignCenter'], ['right', 'alignRight'], ['top', 'alignTop'], ['centerY', 'alignMiddle'], ['bottom', 'alignBottom']];
const percent = v => `${Math.round(v * 100)} %`;
export class Props {
  constructor(app, design) {
    this.app = app;
    this.design = design;
    this.head = heading('', 2);
    this.close = h('span', null);
    this.sign = h('span', { class: 'bp-props-sign' });
    this.tab = 'style';
    this.tabs = h('div', { class: 'bp-tabs' });
    this.body = h('div', { class: 'bp-side-body', role: 'tabpanel' });
    this.node = h('aside', { class: 'bp-props', hidden: true }, h('div', { class: 'bp-side-head' }, this.sign, this.head, this.close), this.tabs, this.body);
    app.on('state', () => this.shown());
    app.on('language', () => this.render());
    app.on('selection', () => this.later());
    app.on('elements', () => this.later());
  }
  get open() { return this.wanted && this.app.mode === 'edit'; }
  shown() { this.node.hidden = !this.open; if (this.open) this.render(); }
  toggle(on) { this.wanted = on; this.shown(); }
  // Redessiné une fois par image, jamais sous les doigts : ni pendant un curseur tiré, ni pendant une frappe dans un de ses champs.
  later() { if (!this.open || this.frame) return; this.frame = requestAnimationFrame(() => { this.frame = 0; const at = document.activeElement; const typing = this.body.contains(at) && at.matches('textarea, input[type="number"]') && this.sig === this.signature(); if (this.open && !this.live && !typing) this.render(); }); }
  signature() { return `${this.tab} ${[...this.app.sel].join()}`; }
  render() {
    if (!this.open) return;
    const { app } = this;
    const { t } = app;
    const list = app.selected();
    this.sig = this.signature();
    this.node.setAttribute('aria-label', t('props.title'));
    this.close.replaceChildren(button({ id: 'props-close', icon: 'close', label: t('props.close'), run: () => app.openProps(false) }));
    this.head.textContent = !list.length ? t('props.title') : list.length > 1 ? t('props.many', { n: list.length }) : app.titleOf(list[0]);
    this.sign.replaceChildren(icon(list.length === 1 ? LOOKS[list[0].type] ?? 'blank' : list.length ? 'group' : 'settings', 16));
    const y = this.body.scrollTop;
    const reason = app.readOnly ? t('state.readOnlyWhy') : list.length && list.every(isLocked) ? t('why.locked') : null;
    const free = list.filter(el => !isLocked(el));
    const one = list.length === 1 ? list[0] : null;
    const kinds = !one || one.type === 'line' ? ['style', 'place'] : one.type === 'frame' ? ['style', 'place', 'code'] : ['style', 'place', 'click', 'code'];
    const now = kinds.includes(this.tab) ? this.tab : 'style';
    this.tabs.hidden = !list.length || Boolean(reason);
    refill(this.tabs, Components.tabs({ label: t('props.title'), active: now, tabs: kinds.map(id => ({ id, domId: `bp-props-${id}`, label: t(`props.tab.${id}`) })), onChoose: id => { this.tab = id; this.render(); this.body.scrollTop = 0; document.getElementById(`bp-props-${id}`)?.focus(); } }).element);
    refill(this.body, !list.length ? empty('settings', t('props.none'), t('props.noneWhy'), button({ text: t('studio.frames'), icon: 'frame', run: () => app.openStudio(true, 'frames') }))
      : reason ? [h('p', { class: 'bp-muted' }, reason), !app.readOnly && button({ text: t('do.unlock'), icon: 'unlock', run: () => app.commands.lock(false) }), one && this.inspect(one)] : this[`${now}Tab`](free, one));
    this.body.scrollTop = y;
  }
  styleTab(list, one) {
    const pictured = one && (one.type === 'image' || (isSheet(one) && one.style.image));
    return [one?.type === 'frame' && this.sheet(one), one?.type === 'ui' && this.ui(one), this.text(list), pictured && this.image(one), one?.type === 'stack' && this.stack(one), this.look(list)].filter(Boolean);
  }
  placeTab(list, one) { return [one && one.type !== 'line' && this.place(one), one?.type !== 'line' && this.arrange(list, one), one?.type !== 'frame' && this.build(list, one)].filter(Boolean); }
  clickTab(list, one) { return [this.proto(one)]; }
  codeTab(list, one) { return [this.inspect(one)]; }
  // Un réglage de tous les éléments choisis, en une étape d'annulation.
  style(list, style) { this.app.store.update(list.map(el => ({ key: el.key, style }))); }
  slide(id, label, value, bounds, list, write, show) {
    const { store } = this.app;
    return range(id, label, value, bounds, { start: () => { this.live = true; store.begin(); }, move: v => this.style(list, write(v)), end: () => { this.live = false; store.end(); this.later(); } }, show);
  }

  // ---------- disposition ----------
  place(el) {
    const { t, store } = this.app;
    const { design } = this;
    const sheet = el.type === 'frame' ? null : design.sheetOf(el);
    const [ox, oy] = sheet ? [sheet.x, sheet.y] : [0, 0];
    const set = patch => store.set(el.key, patch);
    const move = (dx, dy) => { const keys = this.app.commands.moving([el.key]); store.update([...keys].map(k => this.app.commands.shifted(store.get(k), dx, dy))); };
    const sized = el.type !== 'stack';
    return section(t('props.place'), h('div', { class: 'bp-grid2' }, number('x', t('props.x'), Math.round((el.x - ox) * 100) / 100, v => move(v + ox - el.x, 0)), number('y', t('props.y'), Math.round((el.y - oy) * 100) / 100, v => move(0, v + oy - el.y)),
      sized && number('w', t('props.w'), el.w, v => set({ w: v }), { min: 8, short: t('props.short.w') }), sized && el.type !== 'text' && number('h', t('props.h'), el.h, v => set({ h: v }), { min: 8, short: t('props.short.h') }), !['frame', 'stack'].includes(el.type) && number('rot', t('props.rot'), el.rot, v => set({ rot: ((v % 360) + 360) % 360 }), { short: '°' })));
  }
  // Un seul élément s'aligne dans sa page ; plusieurs, entre eux.
  arrange(list, one) {
    const { app, design } = this;
    const { t } = app;
    if (one?.type === 'frame') return null;
    const reason = !one || design.sheetOf(one) ? null : t('why.noSheet2');
    return section(one ? t('props.alignIn') : t('arrange.align'), h('div', { class: 'bp-seg bp-seg6' }, ALIGN.map(([how, name]) => button({ id: `at-${how}`, icon: name, label: t(`arrange.${how}`), reason, run: () => (one ? design.alignIn(one, how) : app.commands.arrange(how)) }))));
  }
  sheet(el) {
    const { app } = this;
    const { t } = app;
    const kind = isSheet(el) ? el.style.kind : '';
    const now = !kind ? 'none' : formatOf(el) ? `${kind}:${formatOf(el)}` : `${kind}:free`;
    const row = (list, k) => Object.keys(list).map(id => ({ value: `${k}:${id}`, label: t(`format.${id}`) }));
    const options = [{ value: 'none', label: t('props.kindNone') }, ...row(FORMATS, 'design'), { value: 'design:free', label: `${t('format.free')} (${t('studio.designModels')})` }, ...row(SCREENS, 'screen'), { value: 'screen:free', label: `${t('format.free')} (${t('studio.screenModels')})` }];
    const choose = v => { const [k, id] = v.split(':'); const size = { ...(k === 'design' ? FORMATS : SCREENS)[id] }; app.store.set(el.key, { style: { kind: k === 'none' ? undefined : k }, ...(size.w ? { w: size.w, h: size.h } : {}) }); };
    const printed = kind === 'design' && FORMATS[formatOf(el)]?.mm;
    return section(t('props.sheet'), pick('format', t('props.format'), options, now, choose), printed && h('p', null, t('props.millimeters', { w: Math.round(toMm(el.w)), h: Math.round(toMm(el.h)) })),
      kind && this.slide('margin', t('props.margin'), marginOf(el), { min: 0, max: Math.round(Math.min(el.w, el.h) / 4), step: 1 }, [el], v => ({ margin: v || undefined })),
      kind && check('clip', t('props.clip'), el.style.clip !== false, on => this.style([el], { clip: on ? undefined : false })),
      isScreen(el) && app.playButton(el.key), kind === 'design' && button({ id: 'fuse', icon: 'row', text: t('props.fuse'), kind: 'wide', run: () => this.design.fuse(el.key) }),
      button({ id: 'export-frame', icon: 'export', text: t('props.exportFrame'), kind: 'wide', run: n => openMenu(n, ['png', 'jpg', 'pdf', 'svg'].map(f => ({ label: t(`export.${f}`), icon: 'export', run: () => app.files.export(f, [...app.commands.moving([el.key]), el.key]) }))) }));
  }

  // ---------- apparence ----------
  colors(id, label, now, list, write, { none = null } = {}) {
    const { app } = this;
    const { t } = app;
    const known = [...new Set([...app.brand.value.colors, ...SWATCHES])];
    const all = now && !known.includes(now) ? [now, ...known] : known;
    const custom = () => ColorDialog.open({ initial: now ?? undefined, onApply: ({ color }) => this.style(list, write(color)) });
    return h('div', { class: 'bp-prop', dataset: { prop: id } }, h('span', null, label), h('div', { class: 'bp-colors' }, none && colorRow(null, none, !now, () => this.style(list, write(undefined)), icon('close', 12)), all.map(c => colorRow(c, c, c === now, () => this.style(list, write(c)))), colorRow(null, t('props.custom'), false, custom, icon('plus', 14))));
  }
  look(list) {
    const { t } = this.app;
    const [el] = list;
    const only = (...types) => list.every(o => types.includes(o.type));
    const sheets = list.every(isSheet);
    if (only('frame') && !sheets) return null;
    const g = list.length === 1 || only('shape') ? gradientOf(el) : null;
    const boxed = only('shape', 'stack') || sheets;
    const paint = hexOr(el.style.paint);
    const alone = sheets ? '#ffffff' : null;
    return section(t('props.look'),
      !only('image', 'card', 'text') && this.colors('paint', t('props.paint'), paint ?? alone, list.filter(o => !['image', 'card'].includes(o.type)), c => ({ paint: c }), { none: sheets ? null : t('props.none2') }), // une page sans couleur est blanche : la pastille blanche suffit
      boxed && check('gradient', t('props.gradient'), Boolean(g), on => this.style(list, on ? { fill: 'gradient' } : { fill: only('shape') ? 'solid' : undefined })),
      g && this.colors('paint2', t('props.paint2'), g.to, list, c => ({ paint2: c })), g && this.slide('angle', t('props.angle'), g.angle, { min: 0, max: 360, step: 5 }, list, v => ({ angle: v }), v => `${v}°`),
      !sheets && this.slide('opacity', t('props.opacity'), opacityOf(el), { min: 0.05, max: 1, step: 0.05 }, list, v => ({ opacity: v === 1 ? undefined : v }), percent),
      (only('shape', 'image', 'stack') || sheets) && this.slide('radius', t('props.radius'), Math.round(radiusOf(el, el.type === 'image' ? 4 : 0)), { min: 0, max: Math.round(Math.min(el.w, el.h) / 2), step: 1 }, list, v => ({ radius: v })),
      only('shape', 'stack', 'icon') && this.slide('border', t('props.border'), el.style.width ?? { shape: 2, icon: 1.8 }[el.type] ?? 0, { min: el.type === 'icon' ? 0.5 : 0, max: el.type === 'icon' ? 4 : 20, step: el.type === 'icon' ? 0.1 : 1 }, list, v => ({ width: v })),
      !sheets && !only('line', 'pen') && segment('shadow', t('props.shadow'), ['none', 'soft', 'strong'].map(v => ({ value: v, label: t(`shadow.${v}`) })), shadowOf(el) ?? 'none', v => this.style(list, { shadow: v === 'none' ? undefined : v })));
  }

  // ---------- texte ----------
  text(all) {
    const { app } = this;
    const { t } = app;
    const list = all.filter(el => canHoldText(el) && !['frame', 'line'].includes(el.type));
    if (!list.length) return null;
    const [el] = list;
    const font = [prop(t('props.font'), app.fonts.select(el.style.font ?? 'system', v => this.style(list, { font: v === 'system' ? undefined : v }), { dataset: { id: 'font' } })), app.fonts.offer()];
    if (list.every(o => o.type === 'ui')) return section(t('props.text'), font);
    const texts = list.filter(o => o.type !== 'ui');
    return section(t('props.text'), texts.every(o => o.type === 'text') && pick('role', t('props.role'), [{ value: '', label: t('props.free') }, ...Object.keys(TEXT_ROLES).map(r => ({ value: r, label: t(`role.${r}`) }))], Object.hasOwn(TEXT_ROLES, el.style.role) ? el.style.role : '', v => this.style(texts, v ? { bold: undefined, ...roleStyle(v, app.brand.value) } : { role: undefined })), font,
      h('div', { class: 'bp-grid2' }, number('size', t('props.size'), Math.round(sizeOf(el, textBox(el), measure) * 10) / 10, v => this.style(texts, { size: v }), { min: 6, max: 400, short: t('props.short.size') }), number('leading', t('props.leading'), leadingOf(el), v => this.style(texts, { leading: v }), { min: 0.8, max: 3, step: 0.05, short: t('props.short.leading') })),
      this.colors('ink', t('props.ink'), hexOr(el.style.ink), texts, c => ({ ink: c }), { none: t('props.none2') }), texts.length === 1 && button({ id: 'variable', icon: 'row', text: t('props.variable'), kind: 'wide', menu: true, run: n => this.variable(n, texts[0]) }));
  }
  // Une variable `#Table.Colonne`, au bout du texte (la même écriture que dans Publipostage+).
  variable(anchor, el) {
    const { app } = this;
    const { t } = app;
    const tables = [...app.cards.tables.values()].filter(x => !isOwnTable(x.id) && x.columns.length);
    if (!tables.length) { say(t('insert.noTable')); return; }
    const put = (table, col) => { const now = app.store.get(el.key); if (now) app.store.set(el.key, { text: `${now.text}${now.text && !/\s$/.test(now.text) ? ' ' : ''}#${table.id}.${col.id}` }); };
    const columns = x => openMenu(anchor, [{ title: x.id }, ...x.columns.map(c => ({ label: c.label, hint: `#${x.id}.${c.id}`, icon: 'row', run: () => put(x, c) }))]);
    if (tables.length === 1) columns(tables[0]); else openMenu(anchor, [{ title: t('props.dataTable') }, ...tables.map(x => ({ label: x.id, icon: 'grille', run: () => columns(x) }))]);
  }

  // ---------- élément d'interface ----------
  ui(el) {
    const { app } = this;
    const { t, store } = app;
    const kind = el.style.ui;
    const area = h('textarea', { class: 'bp-input', rows: Math.min(7, Math.max(2, el.text.split('\n').length)), dataset: { id: 'ui-text' }, on: { change: () => store.set(el.key, { text: area.value }) } });
    area.value = el.text;
    const tables = [...app.cards.tables.values()].filter(x => !isOwnTable(x.id) && x.columns.length);
    const link = el.link?.kind === 'data' ? el.link : null;
    const table = link && app.cards.tables.get(link.table);
    const bind = async (id, cols) => { store.set(el.key, { link: id ? { kind: 'data', table: id, cols } : null }); await app.cards.refresh(true); };
    const first = id => app.cards.tables.get(id).columns.slice(0, Math.min(BINDABLE[kind], 4)).map(c => c.id);
    const ids = [...new Set([link?.table, ...tables.map(x => x.id)].filter(Boolean))];
    return section(null, prop(t('props.uiText'), area), ['check', 'toggle'].includes(kind) && check('on', t('props.on'), el.style.on !== false, on => this.style([el], { on: on ? undefined : false })), (kind ?? 'button') === 'button' && check('plain', t('props.plain'), el.style.look === 'plain', on => this.style([el], { look: on ? 'plain' : undefined })),
      BINDABLE[kind] && section(t('props.data'), h('p', null, t('props.dataWhy')), pick('data-table', t('props.dataTable'), [{ value: '', label: t('props.dataNone') }, ...ids.map(id => ({ value: id, label: id }))], link?.table ?? '', id => bind(id, id ? first(id) : [])),
        table && Array.from({ length: BINDABLE[kind] }, (_, i) => pick(`data-${i}`, t('props.dataCol', { n: i + 1 }), [{ value: '', label: t('props.dataEmpty') }, ...table.columns.map(c => ({ value: c.id, label: c.label }))], link.cols?.[i] ?? '', id => { const cols = Array.from({ length: BINDABLE[kind] }, (__, j) => (j === i ? id : link.cols?.[j] ?? '')).filter(Boolean); bind(cols.length ? link.table : null, cols); }))));
  }

  // ---------- image ----------
  image(el) {
    const { app } = this;
    const { t } = app;
    const crop = cropOf(el);
    const f = filtersOf(el);
    const cut = (id, key, label, bounds, show) => this.slide(id, label, crop[key], bounds, [el], v => ({ crop: { ...cropOf(app.store.get(el.key)), [key]: v } }), show);
    const light = (key, label, low, high, rest) => this.slide(key, label, f[key], { min: low, max: high, step: 0.05 }, [el], v => ({ [key]: v === rest ? undefined : v }), percent);
    const sheet = el.type === 'image' ? this.design.sheetOf(el) : null;
    return section(t('props.image'), el.type === 'image' && segment('mask', t('props.mask'), ['none', 'circle'].map(v => ({ value: v, label: t(`mask.${v}`) })), el.style.mask === 'circle' ? 'circle' : 'none', v => this.style([el], { mask: v === 'none' ? undefined : v })),
      cut('zoom', 'z', t('props.zoom'), { min: 1, max: 4, step: 0.05 }, percent), cut('cropX', 'x', t('props.cropX'), { min: 0, max: 1, step: 0.01 }, percent), cut('cropY', 'y', t('props.cropY'), { min: 0, max: 1, step: 0.01 }, percent), light('bright', t('props.bright'), 0.2, 2, 1), light('contrast', t('props.contrast'), 0.2, 2, 1), light('gray', t('props.gray'), 0, 1, 0),
      el.type === 'image' ? button({ id: 'to-back', icon: 'back', text: t('props.toBack'), kind: 'wide', reason: sheet ? null : t('why.noSheet'), run: () => this.design.toBack(el) }) : button({ id: 'drop-back', icon: 'trash', text: t('props.dropBack'), kind: 'wide', run: () => this.style([el], { image: undefined, crop: undefined, bright: undefined, contrast: undefined, gray: undefined }) }));
  }

  // ---------- piles et composants ----------
  stack(el) {
    const { t } = this.app;
    const { design } = this;
    const s = stackStyle(el);
    return section(t('props.stack'), h('p', null, t('stack.why')), segment('dir', t('stack.dir'), [{ value: 'col', label: t('stack.col'), icon: 'spreadY' }, { value: 'row', label: t('stack.row'), icon: 'spreadX' }], s.dir, v => this.style([el], { dir: v })),
      this.slide('gap', t('stack.gap'), s.gap, { min: 0, max: 80, step: 1 }, [el], v => ({ gap: v })), this.slide('pad', t('stack.pad'), s.pad, { min: 0, max: 80, step: 1 }, [el], v => ({ pad: v })),
      pick('align', t('stack.align'), ['start', 'center', 'end', 'stretch'].map(v => ({ value: v, label: t(`stack.${v}`) })), s.align, v => this.style([el], { align: v })), button({ id: 'unstack', icon: 'stack', text: t('stack.undo'), kind: 'wide', run: () => design.unstack(el.key) }));
  }
  build(list, one) {
    const { app } = this;
    const { t, store } = app;
    const { design } = this;
    const [first] = list;
    const id = first.style.master ?? first.style.use;
    const together = id && list.every(el => (el.style.master ?? el.style.use) === id && el.style.unit === first.style.unit);
    const make = [one?.type !== 'stack' && button({ id: 'stack', icon: 'stack', text: t('stack.make'), kind: 'wide', reason: design.whyNot('stack'), run: () => design.makeStack() })];
    if (!together) return section(t('props.component'), make, button({ id: 'component', icon: 'component', text: t('comp.make'), kind: 'wide', reason: design.whyNot('component'), run: () => design.makeComponent() }));
    const known = componentsOf(store.list()).find(c => c.id === id);
    const master = Boolean(first.style.master);
    const name = known?.name || t('comp.untitled');
    return section(t('props.component'), h('p', null, t(master ? 'comp.master' : known ? 'comp.copy' : 'comp.orphan', { name })), make, master && button({ id: 'comp-place', icon: 'plus', text: t('comp.place'), kind: 'wide', run: () => design.placeComponent(id) }),
      !master && known && button({ id: 'comp-go', icon: 'component', text: t('comp.goMaster'), kind: 'wide', run: () => design.goMaster(id) }), !master && known && button({ id: 'comp-reset', icon: 'undo', text: t('comp.reset'), kind: 'wide', run: () => design.reset(first) }), button({ id: 'comp-detach', icon: 'link', text: t('comp.detach'), kind: 'wide', run: () => design.detach(first) }));
  }

  // ---------- prototype ----------
  proto(el) {
    const { app } = this;
    const { t, store } = app;
    const own = this.design.sheetOf(el);
    const screens = screensOf(store.list());
    if (!screens.length && !el.style.go) return empty('play', t('proto.noScreens'), t('proto.howTo'), button({ id: 'add-screen', text: t('proto.addScreen'), icon: 'frame', run: () => app.openStudio(true, 'frames') }));
    const go = el.style.go ?? null;
    const lost = go?.to && go.to !== BACK && !screens.some(s => s.key === go.to);
    const set = next => store.set(el.key, { style: { go: next } });
    return section(null, h('p', null, t('proto.howTo')), pick('go', t('proto.to'), [{ value: '', label: t('proto.none') }, { value: BACK, label: t('proto.back') }, ...(lost ? [{ value: go.to, label: t('proto.gone') }] : []), ...screens.filter(s => s.key !== own?.key).map(s => ({ value: s.key, label: s.text || t('el.frame') }))], go?.to ?? '', to => set(to ? { to, fx: go?.fx ?? 'slide' } : undefined)),
      go && segment('fx', t('proto.fx'), FX.map(v => ({ value: v, label: t({ none: 'proto.now', fade: 'proto.fade', slide: 'proto.slide' }[v]) })), FX.includes(go.fx) ? go.fx : 'none', fx => set({ ...go, fx })), own && isScreen(own) && app.playButton(own.key));
  }

  // ---------- inspecter ----------
  inspect(el) {
    const { app } = this;
    const { t } = app;
    const sheet = el.type === 'frame' ? null : this.design.sheetOf(el);
    const css = cssOf(el, sheet);
    const code = h('textarea', { class: 'bp-input bp-code', readonly: true, rows: Math.min(10, css.split('\n').length), 'aria-label': t('props.css'), dataset: { id: 'css' } });
    code.value = css;
    const copy = async () => { try { await navigator.clipboard.writeText(css); say(t('props.copied')); } catch (error) { code.focus(); code.select(); say(t('props.copyBy')); } };
    return section(null, sheet && h('p', null, t('props.gaps', gapsOf(el, sheet))), code, button({ id: 'copy-css', icon: 'copy', text: t('props.copyCss'), kind: 'wide', run: copy }));
  }
}
