// Les gestes de la carte mentale et des éléments qui se plient : replier et déplier, ajouter un enfant ou un frère, garder la carte rangée tant que personne ne l'a arrangée à la main.
import { below, foldFrame, isTidy, kinship, movesOf, rootOf, tick } from '../core/branch.js';
import { boxOf } from '../core/geometry.js';
import { canHoldText, normalize } from '../core/model.js';
import { CYCLE, sized } from '../core/tree.js';
import { measure } from './render.js';
import { say } from './widgets.js';

const TOPIC = { shape: 'round', size: 14, fill: 'soft' };
export class Mapping {
  constructor(app) { this.app = app; }
  get store() { return this.app.store; }
  kin() { return this.store.kin; }
  isTopic(el) { return Boolean(el && (el.style.mind || this.kin().mind.has(el.key)) && canHoldText(el) && el.type !== 'line'); }
  canFold(el) { return Boolean(el) && (el.type === 'frame' || this.kin().kids.has(el.key)); }

  // ---------- plier ----------
  // Qui ne peut pas écrire, ou présente, plie pour son écran seulement.
  toggle(el, on = !this.store.folded(el)) {
    const { store } = this;
    if (!this.canFold(el) || store.folded(el) === on) return;
    if (!this.app.canEdit()) { store.peek(el.key, on); return; }
    store.peek(el.key, null);
    store.run(() => {
      if (el.type === 'frame') { store.update(foldFrame(el, store.list(), on)); return; }
      this.tidily(el.key, () => store.set(el.key, { style: { fold: on || undefined } }));
    });
    const gone = store.hidden;
    if ([...this.app.sel].some(k => gone.has(k))) this.app.select([el.key]);
    this.app.emit('selection');
  }
  // Déplie tout ce qui cache un élément (une recherche, un commentaire y mène).
  reveal(key) {
    for (let i = 0; i < 50 && this.store.hidden.has(key); i++) {
      const el = this.store.get(key);
      const kin = this.kin();
      const head = this.store.list().find(o => this.store.folded(o) && (o.key === el.style.in || (o.type !== 'frame' && below(kin, o.key).has(key)) || (el.type === 'line' && [el.from, el.to].some(k => k && (o.key === this.store.get(k)?.style.in || below(kin, o.key).has(k))))));
      if (!head) return;
      this.toggle(head, false);
    }
  }
  // Fait `change`, puis range l'arbre s'il l'était avant.
  tidily(key, change) {
    const fold = el => this.store.folded(el);
    const root = rootOf(this.kin(), key);
    const neat = root && isTidy(this.kin(), root, fold);
    change();
    if (!neat) return false;
    const now = rootOf(this.kin(), root);
    if (now) this.store.update(movesOf(this.kin(), now, fold));
    return true;
  }
  tidy(key) { const root = rootOf(this.kin(), key); if (!root) { say(this.app.t('map.noTree')); return; } this.store.update(movesOf(this.kin(), root, el => this.store.folded(el))); }
  check(el, line) { if (!this.app.canEdit()) { say(this.app.t('state.readOnlyWhy')); return; } this.store.set(el.key, { text: tick(el.text, line) }); }

  // ---------- ajouter ----------
  root(p) {
    const { app } = this;
    const k = app.scale;
    app.writeAt(sized(normalize({ type: 'shape', text: app.t('map.root'), color: 'blue', z: this.store.topZ() + 1, by: app.me.name, style: { shape: 'round', size: 20 * k, bold: true, fill: 'solid', mind: true } }), measure, 240 * k), p);
  }
  // Un enfant : sous le dernier, du côté où sont les autres ; pour le sujet central d'une carte à deux côtés, du côté le moins chargé.
  child(el) {
    if (!this.app.canEdit()) return;
    if (this.store.folded(el)) this.toggle(el, false);
    const { nodes, kids, parents } = this.kin();
    const list = (kids.get(el.key) ?? []).map(k => nodes.get(k)).filter(o => o.type !== 'image');
    const mid = o => o.x + o.w / 2;
    const parent = nodes.get(parents.get(el.key)?.[0]);
    const lefts = list.filter(o => mid(o) < mid(el));
    const left = parent ? mid(el) < mid(parent) : lefts.length > 0 && lefts.length * 2 < list.length;
    const same = parent || !lefts.length ? list : left ? lefts : list.filter(o => !lefts.includes(o));
    this.#grow(el, same.at(-1) ?? null, left, parent ? el.color : CYCLE[list.length % CYCLE.length]);
  }
  sibling(el) {
    const { nodes, parents } = this.kin();
    const parent = nodes.get(parents.get(el.key)?.[0]);
    if (!parent) { this.child(el); return; }
    if (!this.app.canEdit()) return;
    const top = !parents.has(parent.key);
    this.#grow(parent, el, el.x + el.w / 2 < parent.x + parent.w / 2, top ? CYCLE[this.kin().kids.get(parent.key).length % CYCLE.length] : el.color);
  }
  #grow(parent, after, left, color) {
    const { app, store } = this;
    const k = parent.style.size && parent.style.mind ? parent.style.size / 20 : (parent.style.size ?? 14) / 14;
    const like = after ?? (this.isTopic(parent) && !parent.style.mind && parent.type === 'shape' ? parent : null);
    const style = like?.type === 'shape' ? { ...like.style, fold: undefined, in: undefined, mind: undefined, locked: undefined } : { ...TOPIC, size: TOPIC.size * k };
    const made = sized(normalize({ type: 'shape', text: '', color, by: app.me.name, z: store.topZ() + 1, style }), measure, 240 * k);
    made.x = left ? parent.x - 80 * k - made.w : parent.x + parent.w + 80 * k;
    made.y = after ? after.y + after.h + 16 * k : parent.y + parent.h / 2 - made.h / 2;
    store.begin();
    const neat = this.tidily(parent.key, () => {
      store.add(made);
      store.add({ type: 'line', from: parent.key, to: made.key, color, by: app.me.name, z: store.bottomZ() - 1, style: { route: 'curve', end: 'none', s1: left ? 'w' : 'e', s2: left ? 'e' : 'w', ...(k === 1 ? {} : { width: 2 * k }) } });
    });
    // Une carte arrangée à la main ne se range pas toute seule : le nouveau sujet cherche juste une place libre.
    if (!neat) { const hits = b => store.seen().some(o => o.key !== made.key && isBlock(o) && overlap(boxOf(o), b)); let { y } = made; for (let i = 0; i < 40 && hits({ ...made, y }); i++) y += made.h + 16 * k; store.set(made.key, { y }); }
    app.setTool('select');
    app.select([made.key]);
    app.editor.start(made.key);
    app.keepInView(store.get(made.key));
  }
  // Pendant la frappe, un sujet prend la taille de son texte ; `null` si la personne lui a donné la sienne.
  fits(el) { if (el.type !== 'shape' || !this.isTopic(el)) return false; const s = sized(el, measure, 240 * this.#unit(el)); return Math.abs(s.w - el.w) <= 2 && Math.abs(s.h - el.h) <= 2; }
  resized(el, text) { const s = sized({ ...el, text }, measure, 240 * this.#unit(el)); const { nodes, parents } = this.kin(); const parent = nodes.get(parents.get(el.key)?.[0]); const left = parent && el.x + el.w / 2 < parent.x + parent.w / 2; return { w: s.w, h: s.h, x: left ? el.x + el.w - s.w : el.x, y: el.y + (el.h - s.h) / 2 }; }
  #unit(el) { return (el.style.size ?? 14) / (el.style.mind || el.style.size >= 20 ? 20 : 14); }
}
const isBlock = o => !['line', 'frame'].includes(o.type);
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
