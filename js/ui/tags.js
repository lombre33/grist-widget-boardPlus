// Étiqueter : le volet qui pose des étiquettes et des icônes sur la sélection, ce qui s'en voit sur chaque élément, et le filtre qui estompe le reste sur cet écran.
import { h } from '../../kit/js/dom.js';
import { colorFor } from '../core/palette.js';
import { glyph } from '../core/glyphs.js';
import { canTag, chipsOf, countsOf, dims, MARKS, marked, marksAt, marksOf, TAG_MAX, tagged, tagsOf } from '../core/tags.js';
import { icon, svg } from './icons.js';
import { button, say } from './widgets.js';
import { closeFloating, openMenu, openPanel, refit } from './menu.js';

export const markNode = (name, t) => { const m = MARKS[name]; return h('span', { class: 'bp-mark', dataset: { color: m.color }, title: t(`mark.${name}`) }, m.sign ?? svg('svg', { viewBox: '0 0 24 24', width: 12, height: 12, 'aria-hidden': 'true' }, svg('path', { d: glyph(m.glyph) }))); };
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export class Tagging {
  constructor(app, measure) { this.app = app; this.measure = measure; this.filter = new Set(); }
  // Ce que les étiquettes de cet élément ajoutent à son dessin.
  badge(n, el) {
    const { t } = this.app;
    n.classList.toggle('bp-dim', dims(el, this.filter, k => this.app.workshop.shown(this.app.store.get(k))));
    const tags = canTag(el) && tagsOf(el).length > 0;
    n.classList.toggle('bp-tagged', tags);
    if (!canTag(el)) return;
    if (tags) { const { chips, rest } = chipsOf(el, this.measure); n.append(h('span', { class: 'bp-tags', title: tagsOf(el).join(', ') }, chips.map(c => { const chip = h('span', { class: 'bp-tag', dataset: { color: c.color } }, c.text); chip.style.width = `${c.w}px`; return chip; }), rest > 0 && h('b', null, `+${rest}`))); }
    const marks = marksOf(el);
    if (marks.length) { const row = h('span', { class: 'bp-marks' }, marks.map(m => markNode(m, t))); row.style.left = `${marksAt(el)}px`; n.append(row); }
  }
  #apply(keys, change) { const { store } = this.app; store.update(keys.map(k => store.get(k)).filter(Boolean).map(el => ({ key: el.key, ...change(el) }))); }

  // Le volet, ouvert depuis la barre de la sélection, le clic droit ou la touche #.
  open(anchor) {
    const { app } = this;
    const { t, store } = app;
    if (!app.canEdit()) { say(t('state.readOnlyWhy')); return; }
    const keys = app.commands.free.filter(canTag).map(el => el.key);
    if (!keys.length) { say(t('tags.pick')); return; }
    const now = () => keys.map(k => store.get(k)).filter(Boolean);
    const box = h('div', { class: 'bp-search-list bp-tag-list', role: 'group', 'aria-label': t('tags.title') });
    const tiles = h('div', { class: 'bp-tiles bp-mark-tiles', role: 'group', 'aria-label': t('tags.marks') });
    const every = has => { const list = now(); return list.length > 0 && list.every(has); };
    const hasTag = name => every(el => tagsOf(el).some(x => fold(x) === fold(name)));
    const flip = name => { const on = !hasTag(name); this.#apply(keys, el => tagged(el, name, on)); };
    const drawTags = () => {
      const typed = input.value.trim();
      const known = countsOf(store.list().filter(canTag)).filter(x => x.kind === 'tag' && fold(x.label).includes(fold(typed)));
      box.replaceChildren(...known.map(x => h('button', { type: 'button', class: 'bp-menu-item', role: 'menuitemcheckbox', 'aria-checked': String(hasTag(x.label)), on: { click: () => { flip(x.label); drawTags(); } } }, icon(hasTag(x.label) ? 'check' : 'blank', 16), h('span', { class: 'bp-tag', dataset: { color: colorFor(x.label.toLocaleLowerCase()) } }, x.label), h('small', { class: 'bp-tag-n' }, String(x.n)))),
        ...(typed && !known.some(x => fold(x.label) === fold(typed)) ? [h('button', { type: 'button', class: 'bp-menu-item', on: { click: create } }, icon('plus', 16), h('span', { class: 'bp-menu-label' }, t('tags.create', { name: typed })))] : !known.length ? [h('p', { class: 'bp-muted' }, t('tags.none'))] : []));
      refit();
    };
    const create = () => { const name = input.value.trim(); if (!name) return; if (!hasTag(name)) this.#apply(keys, el => tagged(el, name, true)); input.value = ''; drawTags(); input.focus(); };
    const drawMarks = () => tiles.replaceChildren(...Object.keys(MARKS).map(m => { const on = every(el => marksOf(el).includes(m)); return h('button', { type: 'button', class: 'bp-tile', title: t(`mark.${m}`), 'aria-label': t(`mark.${m}`), 'aria-pressed': String(on), on: { click: () => { this.#apply(keys, el => marked(el, m, !on)); drawMarks(); } } }, markNode(m, t)); }));
    const input = h('input', { class: 'bp-input', type: 'text', maxlength: TAG_MAX, placeholder: t('tags.search'), 'aria-label': t('tags.search'), on: { input: drawTags, keydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); create(); } } } });
    drawTags();
    drawMarks();
    if (openPanel(anchor, t('tags.title'), [h('div', { class: 'bp-menu-title' }, t('tags.title')), input, box, h('div', { class: 'bp-menu-title' }, t('tags.marks')), tiles], { focus: false })) input.focus();
  }

  // ---------- filtrer ----------
  counts() { const { store, workshop } = this.app; return countsOf(store.list().map(el => workshop.shown(el))); }
  set(filter) { this.filter = filter; this.app.renderer.update(null); this.app.zoombar.render(); }
  label(x) { return x.kind === 'mark' ? this.app.t(`mark.${x.label}`) : x.label; }
  // Le bouton près du zoom : là dès que quelque chose est étiqueté ; allumé, il dit ce qui est filtré.
  button() {
    const { t } = this.app;
    const counts = this.counts();
    for (const key of this.filter) if (!counts.some(x => x.key === key)) { this.filter = new Set([...this.filter].filter(k => counts.some(x => x.key === k))); queueMicrotask(() => this.app.renderer.update(null)); break; }
    if (!counts.length) return null;
    const on = counts.filter(x => this.filter.has(x.key));
    return button({ id: 'filter', icon: 'filter', ...(on.length ? { text: on.length > 1 ? String(on.length) : this.label(on[0]).slice(0, 14) } : {}), label: t('tags.filter'), active: on.length > 0, menu: true, run: n => openMenu(n, this.menu(counts), { label: t('tags.filter') }) });
  }
  menu(counts) {
    const { app } = this;
    const { t } = app;
    const toggle = key => { const next = new Set(this.filter); if (next.has(key)) next.delete(key); else next.add(key); this.set(next); };
    const some = this.filter.size > 0;
    const titles = { tag: 'tags.title', mark: 'tags.marks', who: 'tags.people' };
    return [...['tag', 'mark', 'who'].flatMap(kind => { const list = counts.filter(x => x.kind === kind); return list.length ? [{ title: t(titles[kind]) }, ...list.slice(0, 14).map(x => ({ label: this.label(x), hint: String(x.n), checked: this.filter.has(x.key), run: () => toggle(x.key) }))] : []; }), null,
      { label: t('tags.select'), icon: 'select', reason: some ? undefined : t('tags.pickFilter'), run: () => app.select(app.store.seen().filter(el => !['frame', 'line'].includes(el.type) && !dims(app.workshop.shown(el), this.filter, () => null)).map(el => el.key)) },
      { label: t('tags.clear'), icon: 'close', reason: some ? undefined : t('tags.pickFilter'), run: () => { closeFloating(); this.set(new Set()); } }];
  }
}
