// Les gestes de la carte mentale et des éléments qui se plient : replier et déplier, ajouter un enfant ou un frère, garder la carte rangée tant que personne ne l'a arrangée à la main.
import { foldBut, foldFrame, foldTo, heldBy, isTidy, movesOf, rootOf, sidesOf, tick, tucked, unitOf } from '../core/branch.js';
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
  // `on` null : l'inverse de maintenant ; `side` : ce côté seulement, celui du bouton touché (null : tous).
  toggle(el, on = null, side = null) {
    const { store } = this;
    if (!this.canFold(el)) return;
    const now = store.folded(el);
    const next = el.type === 'frame' ? on ?? !now : foldTo(this.kin(), el.key, now, on, side);
    if (next === now) return;
    if (!this.app.canEdit()) { store.peek(el.key, next); return; }
    store.peek(el.key, null);
    store.run(() => {
      if (el.type === 'frame') { store.update(foldFrame(el, store.list(), next)); return; }
      this.tidily(el.key, () => store.set(el.key, { style: { fold: next || undefined } }));
    });
    const gone = store.hidden;
    if ([...this.app.sel].some(k => gone.has(k))) this.app.select([el.key]);
    this.app.emit('selection');
  }
  // Déplie tout ce qui cache un élément (une recherche, un commentaire y mène). Caché par l'œil, il se voit en transparence, sur cet écran seulement : chercher ne le remontre pas aux autres.
  reveal(key) {
    if (this.store.away.has(key)) this.store.see(true);
    for (let i = 0; i < 50 && this.store.hidden.has(key); i++) {
      const el = this.store.get(key);
      const kin = this.kin();
      const ends = el.type === 'line' ? [el.from, el.to].filter(Boolean) : [key];
      const inside = o => (o.type === 'frame' ? heldBy(o, this.store.list()).some(k => k === key || ends.includes(k)) : ends.some(k => tucked(kin, o.key, this.store.folded(o)).has(k)));
      const head = this.store.list().find(o => this.store.folded(o) && inside(o));
      if (!head) return;
      this.toggle(head, false, head.type === 'frame' ? null : sidesOf(kin, head.key).find(s => ends.some(k => tucked(kin, head.key, s).has(k))));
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
  // Un sujet qui grandit en largeur : ses traits partent à gauche et à droite. Les bords d'un tel sujet ajoutent des sujets, pas des formes reliées par une flèche.
  grows(el) {
    if (!this.isTopic(el)) return false;
    const { sides, parents } = this.kin();
    return [...sidesOf(this.kin(), el.key), ...(parents.get(el.key) ?? []).map(p => sides.get(p).get(el.key))].every(s => s === 'e' || s === 'w');
  }
  // Les côtés où naissent ses enfants : les deux pour le sujet central, celui qui s'éloigne du parent pour les autres.
  outward(el) { const { nodes, parents } = this.kin(); const parent = nodes.get(parents.get(el.key)?.[0]); return !parent ? ['w', 'e'] : [mid(el) < mid(parent) ? 'w' : 'e']; }
  // Un clic sur le bord `side` d'un sujet : dehors, un enfant de ce côté ; dessus ou dessous, un frère à cette place.
  extend(el, side) {
    if (['n', 's'].includes(side) && this.kin().parents.has(el.key)) this.sibling(el, side === 'n');
    else this.child(el, this.outward(el).includes(side) ? side : null);
  }
  // Un enfant : sous le dernier, du côté où sont les autres ; pour le sujet central d'une carte à deux côtés, du côté le moins chargé.
  child(el, side = null) {
    if (!this.app.canEdit()) return;
    const { nodes, kids, parents } = this.kin();
    const list = (kids.get(el.key) ?? []).map(k => nodes.get(k)).filter(o => o.type !== 'image');
    const parent = nodes.get(parents.get(el.key)?.[0]);
    const lefts = list.filter(o => mid(o) < mid(el));
    const left = side ? side === 'w' : parent ? mid(el) < mid(parent) : lefts.length > 0 && lefts.length * 2 < list.length;
    const same = parent ? list : left ? lefts : list.filter(o => !lefts.includes(o));
    this.#grow(el, same.at(-1) ?? null, left, parent ? el.color : CYCLE[list.length % CYCLE.length]);
  }
  sibling(el, before = false) {
    const { nodes, parents } = this.kin();
    const parent = nodes.get(parents.get(el.key)?.[0]);
    if (!parent) { this.child(el); return; }
    if (!this.app.canEdit()) return;
    const top = !parents.has(parent.key);
    this.#grow(parent, el, mid(el) < mid(parent), top ? CYCLE[this.kin().kids.get(parent.key).length % CYCLE.length] : el.color, before);
  }
  #grow(parent, near, left, color, before = false) {
    const { app, store } = this;
    const k = parent.style.size && parent.style.mind ? parent.style.size / 20 : (parent.style.size ?? 14) / 14;
    const like = near ?? (this.isTopic(parent) && !parent.style.mind && parent.type === 'shape' ? parent : null);
    const style = like?.type === 'shape' ? { ...like.style, fold: undefined, in: undefined, mind: undefined, locked: undefined } : { ...TOPIC, size: TOPIC.size * k };
    const made = sized(normalize({ type: 'shape', text: '', color, by: app.me.name, z: store.topZ() + 1, style }), measure, 240 * k);
    made.x = left ? parent.x - 80 * k - made.w : parent.x + parent.w + 80 * k;
    // Tout contre son voisin : l'ordre des hauteurs fait l'ordre des frères quand la carte se range.
    made.y = near ? near.y + (before ? -1 : 1) : parent.y + parent.h / 2 - made.h / 2;
    store.begin();
    const neat = this.tidily(parent.key, () => {
      if (parent.style.fold) store.set(parent.key, { style: { fold: foldBut(this.kin(), parent.key, store.folded(parent), left ? 'w' : 'e') } });
      store.add(made);
      store.add({ type: 'line', from: parent.key, to: made.key, color, by: app.me.name, z: store.bottomZ() - 1, style: { route: 'curve', end: 'none', s1: left ? 'w' : 'e', s2: left ? 'e' : 'w', ...(k === 1 ? {} : { width: 2 * k }) } });
    });
    // Une carte arrangée à la main ne se range pas toute seule : le nouveau sujet cherche juste une place libre.
    if (!neat) {
      const step = (made.h + 16 * k) * (before ? -1 : 1);
      const free = y => !store.seen().some(o => o.key !== made.key && isBlock(o) && overlap(boxOf(o), { ...made, y }));
      let y = !near ? made.y : before ? near.y + step : near.y + near.h + 16 * k;
      for (let i = 0; i < 40 && !free(y); i++) y += step;
      store.set(made.key, { y });
    }
    app.setTool('select');
    app.select([made.key]);
    app.editor.start(made.key);
    app.keepInView(store.get(made.key));
  }
  // Pendant la frappe, un sujet prend la taille de son texte ; `null` si la personne lui a donné la sienne.
  fits(el) { if (el.type !== 'shape' || !this.isTopic(el)) return false; const s = sized(el, measure, 240 * unitOf(el)); return Math.abs(s.w - el.w) <= 2 && Math.abs(s.h - el.h) <= 2; }
  resized(el, text) { const s = sized({ ...el, text }, measure, 240 * unitOf(el)); const { nodes, parents } = this.kin(); const parent = nodes.get(parents.get(el.key)?.[0]); const left = parent && el.x + el.w / 2 < parent.x + parent.w / 2; return { w: s.w, h: s.h, x: left ? el.x + el.w - s.w : el.x, y: el.y + (el.h - s.h) / 2 }; }
}
const mid = o => o.x + o.w / 2;
const isBlock = o => !['line', 'frame'].includes(o.type);
const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
