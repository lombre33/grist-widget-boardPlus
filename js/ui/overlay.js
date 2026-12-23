// Ce qui se dessine par-dessus le tableau, à l'échelle de l'écran : le cadre de sélection et ses poignées, les repères d'alignement, le lasso, les curseurs des autres.
import { h } from '../../kit/js/dom.js';
import { icon, svg } from './icons.js';
import { VIA_MAX, viaOf } from '../core/route.js';
import { boxOf, center, frameOf, lineEnds, linePath, rotate, union, SIDES } from '../core/geometry.js';
import { extentOf } from '../core/svg.js';
import { isShutOn, unitOf } from '../core/branch.js';
import { PALETTE } from '../core/palette.js';
import { isLocked } from '../core/model.js';
import { isScreen, isSheet, marginBox } from '../core/design.js';
import { goOf } from '../core/proto.js';

const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const place = (n, p) => { n.style.transform = `translate(${p.x}px, ${p.y}px)`; return n; };

export class Overlay {
  constructor(app, root) {
    this.app = app;
    this.frame = h('div', { class: 'bp-sel', hidden: true });
    this.guides = h('div', { class: 'bp-guides' });
    this.lasso = h('div', { class: 'bp-lasso', hidden: true });
    this.peers = h('div', { class: 'bp-peers', 'aria-hidden': 'true' });
    this.pins = h('div', { class: 'bp-pins' });
    this.cursors = new Map();
    this.margins = h('div', { 'aria-hidden': 'true' });
    this.wires = svg('svg', { class: 'bp-wires', width: 1, height: 1, 'aria-hidden': 'true' });
    root.append(this.margins, this.wires, this.pins, this.frame, this.guides, this.lasso, this.peers);
  }
  screenBox(b) { const p = this.app.camera.toScreen(b); return { ...p, w: b.w * this.app.camera.z, h: b.h * this.app.camera.z }; }
  put(node, b) { Object.assign(place(node, b).style, { width: `${b.w}px`, height: `${b.h}px` }); }

  // Le cadre de sélection. Un seul élément : sa boîte (tournée avec lui) ; plusieurs : la boîte de leur ensemble, sans poignées.
  drawSelection() {
    const { app } = this;
    const list = app.selected();
    this.drawSheets(list);
    this.frame.replaceChildren();
    this.frame.hidden = !list.length || app.mode !== 'edit';
    this.frame.style.rotate = '';
    if (this.frame.hidden) return;
    const single = list.length === 1 ? list[0] : null;
    if (single?.type === 'line') { this.lineHandles(single); return; }
    const free = !app.readOnly && !app.gesture && !app.editing;
    if (single) {
      this.put(this.frame, this.screenBox(single));
      if (single.rot) this.frame.style.rotate = `${single.rot}deg`;
      if (free && !isLocked(single)) this.boxHandles(single);
    } else {
      this.put(this.frame, this.screenBox(extentOf(list, k => app.store.get(k)) ?? union(list.map(boxOf))));
      this.frame.append(h('span', { class: 'bp-sel-count' }, String(list.length)));
    }
  }
  // Les marges des cadres à format, et les liens entre écrans de ce qui est choisi (un écran entier montre tous les siens).
  drawSheets(list) {
    const { app } = this;
    const { store, camera } = app;
    const edit = app.mode === 'edit';
    this.margins.replaceChildren(...(edit ? store.frames().filter(isSheet).map(marginBox).filter(Boolean).map(b => { const n = h('div', { class: 'bp-margin' }); this.put(n, this.screenBox(b)); return n; }) : []));
    const screens = edit ? store.frames().filter(isScreen) : [];
    const chosen = new Set(list.map(el => el.key));
    const links = !list.length || !screens.length ? [] : store.list().map(el => ({ el, own: el.type === 'frame' ? null : frameOf(el, screens), to: el.type === 'frame' ? null : store.get(goOf(el, () => null)?.to) })).filter(l => l.to && isScreen(l.to) && (chosen.has(l.el.key) || (l.own && chosen.has(l.own.key))));
    this.wires.replaceChildren(...links.flatMap(({ el, to }) => {
      const right = to.x > el.x;
      const a = camera.toScreen({ x: right ? el.x + el.w : el.x, y: el.y + el.h / 2 });
      const b = camera.toScreen({ x: right ? to.x : to.x + to.w, y: to.y + to.h * 0.12 });
      const s = right ? 1 : -1;
      const pull = Math.max(30, Math.abs(b.x - a.x) / 2) * s;
      return [svg('path', { d: `M${a.x} ${a.y}C${a.x + pull} ${a.y} ${b.x - pull} ${b.y} ${b.x} ${b.y}M${b.x - 8 * s} ${b.y - 6}L${b.x} ${b.y}L${b.x - 8 * s} ${b.y + 6}` }), svg('circle', { cx: a.x, cy: a.y, r: 4 })];
    }));
  }
  boxHandles(el) {
    const small = el.w * this.app.camera.z < 40 || el.h * this.app.camera.z < 40;
    // Une pile prend la taille de ce qu'elle range : elle n'a pas de poignées.
    const names = el.type === 'stack' ? [] : small ? ['se'] : el.type === 'activity' ? ['nw', 'ne', 'se', 'sw'] : el.type === 'text' ? ['e', 'w', 'se'] : HANDLES;
    this.frame.append(...names.map(d => h('span', { class: `bp-handle bp-handle-${d}`, dataset: { handle: d } })), ...(isSheet(el) || el.type === 'stack' ? [] : [h('span', { class: 'bp-rotate', dataset: { handle: 'rotate' }, title: this.app.t('sel.rotate') })]));
    if (el.type !== 'pen') this.frame.append(...this.anchors(el));
  }
  // Les départs de connecteur, un par bord. Dehors, un sujet de carte mentale montre à la place un sujet en pointillé avec un « + » : un clic ajoute, tirer relie toujours.
  anchors(el) {
    const { map, renderer, store, camera, t } = this.app;
    const topic = map.grows(el);
    const outward = topic ? map.outward(el) : [];
    const child = topic && store.kin.parents.has(el.key);
    return Object.keys(SIDES).map(side => {
      const reach = renderer.foldReach(el, side);
      const add = outward.includes(side);
      const tip = add || (topic && !child) ? t('map.child') : child && 'ns'.includes(side) ? t('map.sibling') : t('sel.anchor');
      const n = h('button', { type: 'button', tabindex: -1, class: `bp-anchor bp-anchor-${side}${add ? ' bp-add' : ''}`, dataset: { anchor: side }, title: topic ? t('map.addTip', { what: tip }) : tip, 'aria-label': tip }, add && icon('plus', 14));
      // Entre le sujet et ses enfants, le « + » se met après le bouton − ; quand on s'éloigne et que la place manque, au-dessus de lui. De très loin il s'efface : la barre garde le même ajout.
      if (topic && !add) n.hidden = this.covers(el, side, 18 + reach);
      const room = add && reach && !isShutOn(store.folded(el), side) ? 80 * unitOf(el) * camera.z : Infinity;
      if (reach + 38 <= room) { if (reach) n.style.setProperty('--out', `${Math.round(reach)}px`); } else { n.classList.add('bp-add-up'); n.hidden = room < 38; }
      return n;
    });
  }
  // Le point d'un bord tomberait-il sur un autre élément ? Dans une carte serrée, il se ferait prendre pour le sujet voisin.
  covers(el, side, far) {
    const { store, camera } = this.app;
    const [dx, dy] = SIDES[side];
    const d = far / camera.z;
    const p = { x: el.x + el.w / 2 + dx * (el.w / 2 + d), y: el.y + el.h / 2 + dy * (el.h / 2 + d) };
    const pad = 12 / camera.z;
    return store.seen().some(o => o.key !== el.key && !['line', 'frame'].includes(o.type) && p.x > o.x - pad && p.x < o.x + o.w + pad && p.y > o.y - pad && p.y < o.y + o.h + pad);
  }
  lineHandles(line) {
    this.put(this.frame, { x: 0, y: 0, w: 0, h: 0 });
    if (this.app.readOnly || isLocked(line)) return;
    // Un rond plein sur chaque coude posé, un rond creux au milieu de chaque tronçon : le tirer en pose un nouveau.
    const { camera, store } = this.app;
    const p = linePath(line, k => store.get(k));
    const ends = [p.start, p.end].map(e => camera.toScreen(e));
    const clear = at => ends.every(e => Math.hypot(e.x - at.x, e.y - at.y) > 20);
    const via = viaOf(line);
    if (via.length < VIA_MAX) p.legs.forEach((at, i) => { const s = camera.toScreen(at); if (clear(s)) this.frame.append(place(h('span', { class: 'bp-bend bp-bend-new', dataset: { bend: `+${i}` }, title: this.app.t('bend.add') }), s)); });
    via.forEach((at, i) => this.frame.append(place(h('span', { class: 'bp-bend', dataset: { bend: String(i) }, title: this.app.t('bend.move') }), camera.toScreen(at))));
    lineEnds(line, k => this.app.store.get(k)).forEach((e, i) => this.frame.append(place(h('span', { class: 'bp-end', dataset: { end: i ? 'to' : 'from' } }), this.app.camera.toScreen(e.p))));
  }
  setGuides(guides) {
    const { camera } = this.app;
    this.guides.replaceChildren(...guides.map(g => {
      const a = camera.toScreen(g.axis === 'x' ? { x: g.at, y: g.from } : { x: g.from, y: g.at });
      const n = place(h('span', { class: `bp-guide bp-guide-${g.axis}` }), a);
      n.style[g.axis === 'x' ? 'height' : 'width'] = `${(g.to - g.from) * camera.z}px`;
      return n;
    }));
  }
  setLasso(box) { this.lasso.hidden = !box; if (box) this.put(this.lasso, this.screenBox(box)); }
  // L'élément que vise un connecteur en train d'être tiré.
  setTarget(key) { this.app.world.querySelector('.bp-target')?.classList.remove('bp-target'); if (key) this.app.renderer.node(key)?.classList.add('bp-target'); }

  drawPeers() {
    const { app } = this;
    const alive = new Set();
    app.world.querySelectorAll('.bp-peer-sel').forEach(n => { n.classList.remove('bp-peer-sel'); delete n.dataset.peer; });
    for (const p of app.live.peers) {
      for (const key of p.sel) { const n = app.renderer.node(key); if (n) { n.classList.add('bp-peer-sel'); n.dataset.peer = p.color; n.style.setProperty('--peer', PALETTE[p.color].strong); } }
      if (!p.cursor || app.mode === 'home') continue;
      alive.add(p.client);
      let n = this.cursors.get(p.client);
      if (!n) { n = h('div', { class: 'bp-cursor', dataset: { color: p.color } }, svg('svg', { viewBox: '0 0 24 24', width: 20, height: 20 }, svg('path', { d: 'M4 2l16 9-7 1.6L9.6 20z' })), h('span', null, p.name)); this.cursors.set(p.client, n); this.peers.append(n); }
      n.lastChild.textContent = p.name;
      n.classList.toggle('bp-cursor-laser', Boolean(p.laser));
      place(n, app.camera.toScreen({ x: p.cursor[0], y: p.cursor[1] }));
    }
    for (const [client, n] of this.cursors) if (!alive.has(client)) { n.remove(); this.cursors.delete(client); }
  }
  // Une réaction qui s'envole d'un point du tableau.
  burst(emoji, point) {
    const n = place(h('div', { class: 'bp-burst' }, h('span', null, emoji)), this.app.camera.toScreen(point));
    this.peers.append(n);
    setTimeout(() => n.remove(), 1800);
  }
  drawPins() {
    const { app } = this;
    const list = app.comments?.visiblePins() ?? [];
    // Le titre d'un cadre est juste au-dessus de lui : une pastille qui le cacherait passe sous son point.
    const tops = app.store.frames().map(f => ({ ...app.camera.toScreen(f), w: f.w * app.camera.z }));
    const hides = p => tops.some(f => p.x > f.x - 26 && p.x < f.x + f.w - 4 && p.y > f.y - 28 && p.y < f.y + 24);
    this.pins.replaceChildren(...list.map(c => {
      const n = h('button', { type: 'button', class: `bp-pin${c.row.Resolved ? ' bp-pin-done' : ''}`, dataset: { comment: c.row.Key }, 'aria-label': app.t('comment.pin', { who: c.row.Author || '?' }) }, icon('comment', 14), c.count > 1 ? String(c.count) : null);
      const p = app.camera.toScreen(c.at);
      n.classList.toggle('bp-pin-under', hides(p));
      return place(n, p);
    }));
  }
  refresh() { this.drawSelection(); this.drawPeers(); this.drawPins(); }
}
// Le point d'une carte de commentaire accrochée à un élément : son coin haut droit.
export const cornerOf = el => rotate({ x: el.x + el.w, y: el.y }, center(el), el.rot);
