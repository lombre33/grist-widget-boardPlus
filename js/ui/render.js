// Les éléments à l'écran : un nœud par élément, mis à jour seulement quand il change. Tout texte est posé par textContent, jamais comme du HTML.
import { h } from '../../kit/js/dom.js';
import { icon, hasIcon, svg } from './icons.js';
import { boxOf, intersects, linePath, penPath, textBox } from '../core/geometry.js';
import { capPath, tipAt, tipsOf } from '../core/route.js';
import { sizeOf } from '../core/textfit.js';
import { clipPolygon, cssFilter, fontStack, gradientLine, gradientOf, hexOr, imagePlace, imageRadius, inkOf, isSheet, leadingOf, opacityOf, outline, radiusOf, shadowOf, sheetOf } from '../core/design.js';
import { glyph } from '../core/glyphs.js';
import { uiParts } from '../core/uikit.js';
import { isLinked, linkTitle } from './links.js';
import { richNodes } from './rich.js';
import { canHoldLink, isKnown } from '../core/model.js';
import { boxLines, hasBoxes, heldBy, isShutOn, sidesOf, tucked, unitOf } from '../core/branch.js';
import { canPicture, pageOf, SITES, videoOf } from '../core/video.js';
import { isCalendar } from '../core/calendar.js';
import { isTable } from '../core/table.js';
import { isKanban } from '../core/kanban.js';
import { cardLines } from '../core/cards.js';
import { colorFor, initials } from '../core/palette.js';
import { canAssign, whoBadge } from './who.js';
import { chartContent, fileContent } from './apps.js';
import { isReport } from '../core/report.js';
import { staleBadge } from './page-live.js';

const pen = document.createElement('canvas').getContext('2d');
export function measure(text, size, bold, font) { pen.font = `${bold ? 700 : 400} ${size}px ${fontStack(font)}`; return pen.measureText(text).width; }
// La largeur où un trait se laisse attraper : plus large que lui, à sa mesure quand il est très fin ou très gros.
const halo = width => width + (width < 1 ? width * 7 : Math.max(14, width));
const CULL = 250; // au-delà, les éléments hors de l'écran ne sont pas dessinés

export class Renderer {
  constructor(app, world) {
    this.app = app;
    this.world = world;
    this.nodes = new Map();
    this.editing = null;
    this.sheets = [];
    this.ratios = new Map(); // clé d'image -> largeur sur hauteur, connue une fois l'image affichée
    app.store.on(({ keys }) => this.update(keys));
  }
  node(key) { return this.nodes.get(key) ?? null; }

  update(keys) {
    const { store } = this.app;
    if (!keys) { this.world.replaceChildren(); this.nodes.clear(); keys = store.list().map(el => el.key); }
    const dirty = new Set(keys);
    for (const el of store.list()) if (el.type === 'line' && (dirty.has(el.from) || dirty.has(el.to))) dirty.add(el.key);
    this.sheets = store.frames().filter(isSheet);
    const now = JSON.stringify(this.sheets.map(s => [s.key, s.x, s.y, s.w, s.h, s.style.clip]));
    const moved = now !== this.sheetSig;
    this.sheetSig = now;
    for (const key of dirty) this.draw(key);
    if (moved) for (const el of store.list()) if (!dirty.has(el.key) && this.nodes.has(el.key)) this.place(this.nodes.get(el.key), el);
    this.order();
    this.cull();
  }
  // L'ordre d'empilement est celui de la liste ; l'ordre du document reste stable (déplacer un nœud lui ferait perdre le focus).
  // Un trait qui part d'une tête de branche se dessine juste sous elle : son bouton − ou + reste visible et cliquable.
  order() {
    this.folds();
    const list = this.app.store.list();
    const { kids } = this.app.store.kin;
    const rank = new Map(list.map((el, i) => [el.key, 2 * i + 2]));
    for (const el of list) {
      const n = this.nodes.get(el.key);
      const heads = el.type === 'line' ? [el.from, el.to].filter(k => kids.has(k)).map(k => rank.get(k) - 1) : [];
      const z = String(Math.min(rank.get(el.key), ...heads));
      if (n && n.dataset.z !== z) { n.dataset.z = z; n.style.zIndex = z; }
    }
  }
  // Ce qui est replié ne s'affiche pas ; une tête de branche porte un bouton − ou + par côté où elle a des enfants, un cadre en porte un.
  folds() { for (const [key, n] of this.nodes) this.fold(key, n); }
  fold(key, n) {
    const { store, t } = this.app;
    const { hidden, kin } = store;
    n.classList.toggle('bp-folded', hidden.has(key));
    n.classList.toggle('bp-ghost', store.seeing && store.away.has(key));
    const el = store.get(key);
    const frame = el?.type === 'frame';
    const wanted = new Map(!el ? [] : (frame ? ['title'] : sidesOf(kin, key)).map(side => [side, side]));
    for (const b of n.querySelectorAll(':scope > .bp-fold')) if (!wanted.has(b.dataset.side)) b.remove();
    if (!wanted.size) return;
    const state = store.folded(el);
    const unit = frame ? 1 : unitOf(el);
    for (const side of wanted.keys()) {
      const on = isShutOn(state, side);
      const count = !on ? 0 : frame ? heldBy(el, store.list()).filter(k => store.get(k).type !== 'line').length : tucked(kin, key, side).size;
      const quiet = !on && !frame && !kin.mind.has(key);
      const sig = `${on}${count}${quiet}${unit}${wanted.size}${this.app.lang}`;
      const old = n.querySelector(`:scope > .bp-fold-${side}`);
      if (old?.dataset.sig === sig) continue;
      const name = t(on ? 'map.unfold' : 'map.fold') + (wanted.size > 1 ? ` ${t(`map.side.${side}`)}` : '');
      const b = h('button', { type: 'button', tabindex: -1, class: `bp-fold bp-fold-${side}${quiet ? ' bp-fold-quiet' : ''}${quiet || count && !frame && !kin.mind.has(key) ? ' bp-fold-aside' : ''}${on ? ' bp-fold-on' : ''}`, dataset: { sig, side }, 'aria-expanded': String(!on), title: name, 'aria-label': name }, icon(on ? 'plus' : 'minus', 12), count ? h('span', null, String(count)) : null);
      if (old) old.replaceWith(b); else n.append(b);
      b.style.setProperty('--unit', String(unit));
    }
  }
  // Ce que le bouton − ou + prend dehors, de ce côté, en pixels d'écran (0 : pas de bouton) : les poignées du bord se posent après lui.
  foldReach(el, side) {
    const { store, camera } = this.app;
    if (el.type === 'frame' || !sidesOf(store.kin, el.key).includes(side)) return 0;
    const digits = isShutOn(store.folded(el), side) ? String(tucked(store.kin, el.key, side).size).length : 0;
    const unit = unitOf(el);
    const scale = Math.max(unit, Math.min(camera.inverse, 2 * unit));
    return (8 * unit + ('ew'.includes(side) && digits ? 22 + 7 * digits : 20) * scale) * camera.z;
  }
  cull() {
    const list = this.app.store.list();
    const all = list.length <= CULL;
    const v = this.app.camera.view();
    const near = { x: v.x - v.w / 2, y: v.y - v.h / 2, w: v.w * 2, h: v.h * 2 };
    for (const el of list) {
      const n = this.nodes.get(el.key);
      if (n) n.classList.toggle('bp-off', !all && el.type !== 'line' && el.key !== this.editing && !intersects(near, boxOf(el)));
    }
  }

  draw(key) {
    const el = this.app.workshop.shown(this.app.store.get(key));
    let n = this.nodes.get(key);
    if (!el) { n?.remove(); this.nodes.delete(key); return; }
    if (!n || n.dataset.type !== el.type) {
      const fresh = h('div', { class: 'bp-node', tabindex: 0, role: 'group', dataset: { key, type: el.type } });
      if (n) n.replaceWith(fresh); else this.world.append(fresh);
      n = fresh;
      this.nodes.set(key, n);
    }
    n.className = `bp-node bp-${!isKnown(el) ? 'unknown' : ['icon', 'stack', 'ui'].includes(el.type) ? `el-${el.type}` : el.type}`;
    n.classList.toggle('bp-editing', this.editing === key);
    n.classList.toggle('bp-locked', Boolean(el.style.locked));
    n.classList.toggle('bp-selected', this.app.sel.has(key));
    n.classList.toggle('bp-veiled', this.app.workshop.veils(el));
    n.dataset.color = el.color;
    this.look(n, el);
    this.place(n, el);
    if (el.type === 'line') { this.line(n, el); this.fold(key, n); this.app.tagging?.badge(n, el); return; }
    const tall = el.type === 'frame' && el.style.fold && !this.app.store.folded(el) ? el.style.tall ?? 300 : el.h; // déplié pour cet écran seulement
    Object.assign(n.style, { width: `${el.w}px`, height: `${tall}px`, transform: `translate(${el.x}px, ${el.y}px)${el.rot ? ` rotate(${el.rot}deg)` : ''}` });
    if (this.editing === key) { const field = n.querySelector('.bp-text'); if (field) this.type(field, el); return; } // le titre d'une carte n'est pas un bloc de texte : rien à remettre à sa taille
    const paint = { note: this.note, text: this.textual, shape: this.shape, frame: this.frame, pen: this.pen, image: this.image, card: this.card, activity: this.activity, icon: this.icon, stack: this.stack, ui: this.ui }[el.type] ?? this.unknown;
    paint.call(this, n, el);
    this.badge(n, el);
    this.fold(key, n);
  }

  // Ce que le style libre change à l'allure : couleurs choisies, opacité, ombre. Chaque valeur est relue par js/core/design.js.
  look(n, el) {
    const paint = hexOr(el.style.paint);
    for (const v of ['--c-soft', '--c-strong', '--c-line']) if (paint) n.style.setProperty(v, paint); else n.style.removeProperty(v);
    n.style.opacity = opacityOf(el) < 1 ? String(opacityOf(el)) : '';
    const shade = shadowOf(el);
    if (shade) n.classList.add(`bp-shade-${shade}`);
  }
  // Sur un cadre à format : la feuille reste claire même en thème sombre, et ce qui dépasse est coupé.
  place(n, el) {
    const sheet = el.type === 'frame' ? (isSheet(el) ? el : null) : sheetOf(el, this.sheets);
    n.classList.toggle('bp-on-sheet', Boolean(sheet));
    const clip = el.type === 'frame' || this.editing === el.key ? null : clipPolygon(el, sheet);
    n.style.clipPath = clip ? `polygon(${clip.map(([x, y]) => `${x}px ${y}px`).join(', ')})` : '';
  }
  // Le bloc de texte d'un élément : sa taille, sa place, son alignement.
  type(node, el) {
    const box = textBox(el);
    const size = sizeOf(el, box, measure);
    const s = el.style;
    Object.assign(node.style, { fontSize: `${size}px`, lineHeight: String(leadingOf(el)), fontFamily: s.font ? fontStack(s.font) : '', textAlign: s.align ?? (['text', 'ui'].includes(el.type) ? 'left' : 'center'), fontWeight: s.bold ? '700' : '400', fontStyle: s.italic ? 'italic' : 'normal', textDecoration: s.strike ? 'line-through' : 'none' });
    if (el.type !== 'frame') Object.assign(node.parentElement.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px`, color: el.type === 'ui' ? '' : inkOf(el) ?? '' });
    return node;
  }
  // Une ligne « [ ] » se montre en case ; en écrivant, le texte redevient tel qu'il est. Le texte d'une ligne en est toujours la fin : quelques mots mis en forme y gardent leur place.
  boxes(text, spans) {
    let at = 0;
    return boxLines(text).flatMap((l, i) => {
      const end = at + text.split('\n')[i].length;
      const words = richNodes(text, spans, end - l.text.length, end);
      at = end + 1;
      return [i ? '\n' : '', ...(l.box ? [l.lead, h('button', { type: 'button', tabindex: -1, class: 'bp-tick', dataset: { line: i }, role: 'checkbox', 'aria-checked': String(l.on), 'aria-label': l.text }, l.on ? '☑' : '☐'), l.on ? h('s', null, ' ', words) : ' ', ...(l.on ? [] : words)] : words)];
    });
  }
  textIn(el) { const t = h('div', { class: 'bp-text' }, hasBoxes(el.text) ? this.boxes(el.text, el.style.spans) : richNodes(el.text, el.style.spans)); const wrap = h('div', { class: 'bp-textbox' }, t); this.type(t, el); return wrap; }
  label(n, word, text) { n.setAttribute('aria-label', text ? `${word} : ${text}` : word); }

  note(n, el) { n.replaceChildren(this.textIn(el), ...(el.by && el.h >= 110 ? [h('span', { class: 'bp-by' }, el.by)] : [])); this.label(n, this.app.t('el.note'), el.text); }
  textual(n, el) { n.replaceChildren(this.textIn(el)); n.classList.toggle('bp-empty', !el.text); this.label(n, this.app.t('el.text'), el.text); }
  shape(n, el) {
    const path = svg('path', { d: outline(el), 'fill-rule': 'evenodd', class: `bp-shape-path bp-fill-${['none', 'soft', 'solid', 'gradient'].includes(el.style.fill) ? el.style.fill : 'paper'}`, 'stroke-width': el.style.width ?? 2, 'stroke-dasharray': this.dash(el), 'stroke-linejoin': 'round' });
    const shades = this.gradient(el, path);
    if (el.style.width === 0) path.style.stroke = 'none';
    n.classList.toggle('bp-solid', el.style.fill === 'solid');
    n.replaceChildren(svg('svg', { class: 'bp-svg', width: el.w, height: el.h, 'aria-hidden': 'true' }, shades, path), this.textIn(el));
    this.label(n, this.app.t(`shape.${el.style.shape ?? 'rect'}`), el.text);
  }
  // Pose le dégradé d'un élément sur un tracé, et rend sa déclaration.
  gradient(el, path) {
    const g = gradientOf(el);
    if (!g) return null;
    const id = `bp-grad-${el.key.replace(/\W/g, '_')}`;
    path.style.fill = `url(#${id})`;
    path.style.stroke = `url(#${id})`;
    const stop = (offset, color) => { const s = svg('stop', { offset }); s.style.stopColor = color; return s; };
    return svg('linearGradient', { id, gradientUnits: 'userSpaceOnUse', ...gradientLine(el.w, el.h, g.angle) }, stop(0, g.from), stop(1, g.to));
  }
  // Le fond d'une boîte (cadre à format, pile) : couleur, dégradé, arrondi.
  back(n, el) {
    const g = gradientOf(el);
    Object.assign(n.style, { background: g ? `linear-gradient(${g.angle}deg, ${g.from}, ${g.to})` : hexOr(el.style.paint) ?? '', borderRadius: el.style.radius ? `${radiusOf(el)}px` : '' });
  }
  dash(el) { const w = el.style.width ?? 2; return el.style.dash ? `${w * 3} ${w * 2.5}` : null; }
  icon(n, el) {
    n.replaceChildren(svg('svg', { class: 'bp-svg bp-glyph', viewBox: '0 0 24 24', preserveAspectRatio: 'none', width: el.w, height: el.h, 'aria-hidden': 'true' }, svg('path', { d: glyph(el.style.icon), 'stroke-width': el.style.width ?? 1.8 })));
    this.label(n, this.app.t('el.icon'), el.text);
  }
  stack(n, el) {
    this.back(n, el);
    n.classList.toggle('bp-bare', !gradientOf(el) && !hexOr(el.style.paint) && !el.style.width);
    n.style.boxShadow = el.style.width ? `inset 0 0 0 ${Number(el.style.width) || 1}px var(--c-line)` : '';
    n.replaceChildren();
    this.label(n, this.app.t('el.stack'), el.style.name);
  }
  ui(n, el) {
    const own = c => (c?.startsWith('#') ? c : `var(--u-${c})`);
    const parts = uiParts(el, measure, this.app.cards.data(el.link, this.app.lang)).map(p => {
      const s = p.k === 'box' ? svg('rect', { x: p.x, y: p.y, width: p.w, height: p.h, rx: p.r }) : p.k === 'path' ? svg('path', { d: p.d, transform: `translate(${p.x} ${p.y}) scale(${p.size / 24})`, class: 'bp-ui-mark' }) : svg('text', { x: p.x, y: p.y, 'font-size': p.size, 'text-anchor': p.anchor, 'font-weight': p.bold ? 700 : 400 });
      if (p.k === 'text') { s.textContent = p.value; s.style.fontFamily = fontStack(el.style.font); }
      s.style.fill = p.fill ? own(p.fill) : 'none';
      if (p.line) s.style.stroke = own(p.line);
      return s;
    });
    n.replaceChildren(svg('svg', { class: 'bp-svg', width: el.w, height: el.h, 'aria-hidden': 'true' }, ...parts), this.textIn(el));
    this.label(n, this.app.t(`ui.${el.style.ui ?? 'button'}`), el.text);
  }
  // L'image d'un élément, recadrée dans sa boîte. Sa vraie proportion n'est connue qu'une fois chargée.
  picture(el, data) {
    const img = h('img', { src: data, alt: el.type === 'image' ? el.text : '', draggable: 'false' });
    const box = h('div', { class: 'bp-picture' }, img);
    const fit = () => {
      if (img.naturalWidth) this.ratios.set(el.style.image, img.naturalWidth / img.naturalHeight);
      const p = imagePlace(el, this.ratios.get(el.style.image));
      Object.assign(img.style, { left: `${p.x}px`, top: `${p.y}px`, width: `${p.w}px`, height: `${p.h}px`, filter: cssFilter(el) });
    };
    box.style.borderRadius = `${imageRadius(el)}px`;
    fit();
    if (!this.ratios.has(el.style.image)) img.addEventListener('load', fit, { once: true });
    return box;
  }
  frame(n, el) {
    const sheet = isSheet(el);
    n.classList.toggle('bp-sheet', sheet);
    if (sheet) this.back(n, el); else Object.assign(n.style, { background: '', borderRadius: '' });
    const data = sheet && el.style.image ? this.app.sync.images.get(el.style.image) : null;
    n.replaceChildren(...(data ? [this.picture(el, data)] : []), h('div', { class: 'bp-text bp-frame-title', dataset: { part: 'title' } }, el.text || this.app.t('el.frame')));
    this.label(n, this.app.t('el.frame'), el.text);
  }
  pen(n, el) {
    const d = penPath(el);
    const width = el.style.width ?? 3;
    n.replaceChildren(svg('svg', { class: 'bp-svg', width: el.w, height: el.h, 'aria-hidden': 'true' }, svg('path', { d, class: 'bp-hit', 'stroke-width': halo(width) }), svg('path', { d, class: `bp-ink${el.style.marker ? ' bp-ink-marker' : ''}`, 'stroke-width': width })));
    this.label(n, this.app.t('el.pen'), '');
  }
  image(n, el) {
    const data = this.app.sync.images.get(el.style.image);
    n.replaceChildren(data ? this.picture(el, data) : h('div', { class: 'bp-image-wait' }, icon('image', 28), this.app.t(data === null ? 'image.missing' : 'image.loading')));
    this.label(n, this.app.t('el.image'), el.text);
  }
  activity(n, el) { if (!this.app.activities.painter.paint(n, el)) this.unknown(n, el); if (n === this.nodes.get(el.key)) this.app.player?.follows(el); }
  unknown(n, el) { n.replaceChildren(h('div', { class: 'bp-unknown-text' }, icon('info'), this.app.t('el.unknown'))); this.label(n, this.app.t('el.unknown'), el.type); }

  line(n, el) {
    const p = linePath(el, k => this.app.store.get(k));
    const width = el.style.width ?? 2;
    n.style.transform = 'none';
    const cap = (kind, at, dir) => { const c = capPath(kind, at, dir, width); return c && svg('path', { d: c.d, class: `bp-cap${c.fill === 'open' ? ' bp-cap-open' : c.fill ? ' bp-cap-fill' : ''}`, 'stroke-width': width }); };
    const drawing = svg('svg', { class: 'bp-svg', width: 1, height: 1, 'aria-hidden': 'true' }, svg('path', { d: p.d, class: 'bp-hit', 'stroke-width': halo(width) }), svg('path', { d: p.d, class: 'bp-line-path', 'stroke-width': width, 'stroke-dasharray': this.dash(el) }), cap(el.style.start ?? 'none', p.start, p.dirStart), cap(el.style.end ?? 'arrow', p.end, p.dirEnd));
    if (this.editing === el.key) { n.querySelector('.bp-svg').replaceWith(drawing); return; }
    const label = el.text ? h('div', { class: 'bp-text bp-line-label' }, el.text) : null;
    if (label) label.style.transform = `translate(${p.mid.x}px, ${p.mid.y}px) translate(-50%, -50%)`;
    // Le texte d'un bout : une cardinalité, un rôle.
    const tips = tipsOf(el).map(({ end, text }) => { const w = Math.ceil(measure(text, 11, false)) + 6; const q = tipAt(p[end], end === 'start' ? p.dirStart : p.dirEnd, w, 14, width); const tip = h('div', { class: 'bp-endtext' }, text); tip.style.transform = `translate(${q.x}px, ${q.y}px) translate(-50%, -50%)`; return tip; });
    n.replaceChildren(...[drawing, label, ...tips].filter(Boolean));
    this.label(n, this.app.t('el.line'), [el.text, ...tipsOf(el).map(x => x.text)].filter(Boolean).join(', '));
  }

  // ---------- cartes ----------
  card(n, el) {
    if (isCalendar(el)) { this.app.calendars.paint(n, el); return; }
    if (isReport(el.link)) { this.app.reports.paint(n, el); return; }
    if (isTable(el)) { this.app.tables.paint(n, el); return; }
    if (isKanban(el)) { this.app.kanbans.paint(n, el); return; }
    const c = this.cardContent(el);
    const page = this.app.pages.poster(n, el); // déjà chargé, il ne bouge pas : un cadre déplacé dans la page se recharge
    for (const x of [...n.childNodes]) if (x !== page) x.remove();
    const parts = [h('div', { class: 'bp-card-head' }, icon(c.icon, 14), h('span', { class: 'bp-card-kind' }, c.kind), c.live && h('span', { class: 'bp-card-live', title: this.app.t('card.live') })), ...(c.page ? [page ?? this.app.pages.make(el)] : c.poster || c.picture ? [h('div', { class: 'bp-poster' }, c.picture ? h('img', { src: c.picture, alt: '', draggable: 'false' }) : c.video && this.app.thumbs.image(c.video), c.poster && h('button', { type: 'button', tabindex: -1, class: 'bp-play', dataset: { act: 'play' }, title: this.app.t('video.play') }, icon('play', 22)))] : []), h('div', { class: 'bp-card-title' }, c.title), ...(c.body ? [c.body] : [])];
    n.classList.toggle('bp-with-face', Boolean(c.face));
    if (c.face) parts.unshift(h('span', { class: 'bp-avatar bp-face', dataset: { color: colorFor(c.title) } }, c.face.photo ? h('img', { src: c.face.photo, alt: '', draggable: 'false' }) : initials(c.title)));
    const at = parts.indexOf(page);
    if (at < 0) n.replaceChildren(...parts); else { page.before(...parts.slice(0, at)); page.after(...parts.slice(at + 1)); }
    n.classList.toggle('bp-video', Boolean(c.poster || c.page || c.picture));
    n.classList.toggle('bp-chart', el.link?.kind === 'chart');
    n.classList.toggle('bp-missing', Boolean(c.missing));
    this.label(n, c.kind, [c.title, ...c.lines].join(', '));
  }
  cardContent(el) {
    const { t, cards, lang } = this.app;
    const link = el.link ?? {};
    const picture = canPicture(el) && el.h >= 140 ? this.app.sync?.images.get(el.style.image) : null;
    const video = videoOf(el);
    if (video) return { picture, video, icon: 'play', kind: t(video.list ? 'video.list' : 'video.kind', { site: SITES[video.site] }), title: el.text || (video.list ? this.app.thumbs.list(video)?.title || t('video.listUntitled') : t('video.untitled')), lines: [link.url], poster: el.h >= 140, body: el.h >= 140 ? null : h('div', { class: 'bp-card-sub' }, link.url) };
    if (link.kind === 'url') { let host = ''; try { host = new URL(link.url).hostname || link.url; } catch (error) { host = String(link.url ?? ''); } return { icon: 'link', kind: t('card.url'), title: el.text || host, lines: [link.url], page: Boolean(pageOf(el)), picture, body: h('div', { class: 'bp-card-sub' }, link.url) }; }
    if (isCalendar(el)) return this.app.calendars.content(el);
    if (isTable(el)) return this.app.tables.content(el);
    if (isKanban(el)) return this.app.kanbans.content(el);
    if (link.kind === 'file') return fileContent(this.app, el);
    if (isReport(link)) return this.app.reports.card(el);
    if (link.kind === 'chart') return chartContent(this.app, el);
    if (link.kind === 'person') return { icon: 'person', kind: t('kind.person'), title: link.name ?? '', face: { photo: this.app.faces.of(link) }, lines: [link.role, link.email, link.phone].filter(Boolean), body: h('div', { class: 'bp-card-sub' }, [link.role, link.email, link.phone].filter(Boolean).join(' · ')) };
    const v = cards.view(link, lang);
    const kind = `${t(`kind.${v.as}`)} · ${link.table}`;
    if (v.missing) return { icon: 'row', kind, title: v.title || t('card.row'), lines: [], missing: cards.loaded(link), body: h('div', { class: 'bp-card-sub' }, t(cards.loaded(link) ? 'card.gone' : 'image.loading')) };
    const face = v.as === 'person' ? { photo: this.app.faces.photo(v.photo) } : null;
    return { icon: v.as, kind, live: true, face, title: v.title || t('card.untitled'), lines: cardLines(v), body: this.rowBody(v) };
  }
  rowBody(v) {
    const status = v.status && h('button', { type: 'button', class: 'bp-pill', tabindex: -1, dataset: { act: 'status' }, title: this.app.t('card.status') }, v.status.label || '—');
    if (status && v.status.fill) { status.style.background = v.status.fill; status.style.color = v.status.text ?? '#000000'; status.classList.add('bp-pill-colored'); }
    const bits = [v.person && [icon('person', 12), v.person], v.dates && [icon('event', 12), v.dates], v.place && [v.place], v.role && [v.role], v.email && [v.email], v.phone && [v.phone]].filter(Boolean);
    return h('div', { class: 'bp-card-meta' }, status, bits.map(b => h('span', { class: `bp-card-bit${v.late && b[1] === v.dates ? ' bp-late' : ''}` }, b)), (v.lines ?? []).map(([k, val]) => h('span', { class: 'bp-card-bit' }, h('b', null, k), ` ${val}`)));
  }

  badge(n, el) {
    this.app.tagging?.badge(n, el);
    const who = canAssign(el) && whoBadge(el, this.app.faces);
    if (who) n.append(who);
    if (isLinked(el) && canHoldLink(el)) n.append(h('button', { type: 'button', tabindex: -1, class: 'bp-link', dataset: { act: 'link' }, title: linkTitle(this.app, el) }, icon(el.link.kind === 'url' ? 'link' : 'target', 12)));
    const old = el.type === 'image' && staleBadge(this.app, el);
    if (old) n.append(old);
    const total = this.app.workshop?.countOf(el.key) ?? 0;
    if (!total && !this.app.workshop?.voting) return;
    if (!['note', 'card', 'image', 'shape'].includes(el.type)) return;
    const mine = this.app.workshop.mineOf(el.key);
    n.append(h('button', { type: 'button', tabindex: -1, class: `bp-votes${mine ? ' bp-votes-mine' : ''}`, dataset: { act: 'vote' }, title: this.app.t('vote.on') }, icon('vote', 12), String(total)));
  }
  select(keys) { for (const [key, n] of this.nodes) n.classList.toggle('bp-selected', keys.has(key)); }
}
