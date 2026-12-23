// L'état du tableau ouvert : ses éléments, l'annulation et les abonnés. Sans DOM ni Grist. Tout changement de la personne passe par une transaction (`run`, ou `begin` … `end` pour un
// geste) ; ce qui vient de Grist passe par `applyRemote`, qui n'entre jamais dans la pile d'annulation.
import { canon, diff, merge, normalize, round, same } from './model.js';
import { followed } from './rich.js';
import { foldState, hiddenOf, kinship } from './branch.js';
import { awayOf } from './hide.js';
import { mergeText } from './textmerge.js';

const LIMIT = 200;
const PLACE = ['x', 'y', 'w', 'h', 'rot', 'z'];

export class Store {
  #els = new Map();
  #subs = new Set();
  onHistory = null; // appelé quand une étape vient d'être rangée : « Annuler » devient possible
  #undo = [];
  #redo = [];
  #open = null; // la transaction en cours : Map clé -> élément d'avant (null : il n'existait pas)
  #sorted = null;
  settle = null; // (before, els) -> Map clé -> élément : ce qui suit un geste (js/core/settle.js), dans la même étape
  born = null; // (element) -> element : ce qu'un élément neuf reçoit de la séance en cours (js/core/session.js)
  #kin = null;
  #hidden = null;
  #away = null;
  #seeing = false; // les éléments cachés par l'œil se voient en transparence, sur cet écran seulement
  #peeks = new Map(); // plié ou déplié pour cet écran seulement (lecture seule, présentation)

  get size() { return this.#els.size; }
  get canUndo() { return this.#undo.length > 0; }
  get canRedo() { return this.#redo.length > 0; }
  get busy() { return this.#open !== null; }
  get(key) { return this.#els.get(key) ?? null; }
  has(key) { return this.#els.has(key); }
  // Les éléments du plus bas au plus haut ; les cadres sont toujours sous le reste.
  list() {
    if (!this.#sorted) this.#sorted = [...this.#els.values()].sort((a, b) => (b.type === 'frame') - (a.type === 'frame') || a.z - b.z || (a.key < b.key ? -1 : 1));
    return this.#sorted;
  }
  // Ce qui se replie (js/core/branch.js) : la parenté des éléments, ce qui ne se voit pas, ce qui se voit.
  get kin() { this.#kin ??= kinship(this.list()); return this.#kin; }
  // false, true, ou les côtés repliés d'un sujet (« w »).
  folded(el) { const value = this.#peeks.get(el.key) ?? el.style.fold; return value ? foldState(this.kin, el, value) : false; }
  get hidden() { if (!this.#hidden) { const list = this.list(); const tucked = list.some(el => this.folded(el)) ? hiddenOf(list, el => this.folded(el), this.kin) : new Set(); this.#hidden = this.#seeing || !this.away.size ? tucked : new Set([...tucked, ...this.away]); } return this.#hidden; }
  // Ce que l'œil cache (js/core/hide.js) ; `unseen` : ce qui ne doit jamais sortir du tableau (présentation, image, PDF), même quand cet écran le montre en transparence.
  get away() { this.#away ??= awayOf(this.list()); return this.#away; }
  get unseen() { const { hidden, away } = this; return this.#seeing && away.size ? new Set([...hidden, ...away]) : hidden; }
  get seeing() { return this.#seeing; }
  see(on) { if (on === this.#seeing) return; this.#seeing = on; this.#emit([], true); }
  seen() { const { hidden } = this; return hidden.size ? this.list().filter(el => !hidden.has(el.key)) : this.list(); }
  peek(key, state) { if (state === null) this.#peeks.delete(key); else this.#peeks.set(key, state); this.#emit([key], true); }
  unpeek() { if (this.#peeks.size) { this.#peeks.clear(); this.#emit([], true); } }
  frames() { return this.list().filter(el => el.type === 'frame'); }
  topZ() { return this.list().reduce((n, el) => Math.max(n, el.z), 0); }
  bottomZ() { return this.list().reduce((n, el) => Math.min(n, el.z), 0); }

  // fn({ keys, remote }) après chaque changement.
  on(fn) { this.#subs.add(fn); return () => this.#subs.delete(fn); }
  #emit(keys, remote = false) { this.#sorted = this.#kin = this.#hidden = this.#away = null; for (const fn of [...this.#subs]) fn({ keys, remote }); }

  load(list) {
    this.#els = new Map(list.map(el => { const n = normalize(el); return [n.key, n]; }));
    this.#undo = [];
    this.#redo = [];
    this.#open = null;
    this.#peeks.clear();
    this.#seeing = false;
    this.#emit(null, true);
  }

  begin() { if (!this.#open) this.#open = new Map(); }
  #remember(key) { if (!this.#open.has(key)) this.#open.set(key, this.#els.get(key) ?? null); }
  #within(fn) {
    if (this.#open) return fn();
    this.begin();
    try { return fn(); } finally { this.end(); }
  }
  run(fn) { return this.#within(() => fn(this)); }

  add(raw) {
    const el = this.#fresh(normalize(raw));
    return this.#within(() => { this.#remember(el.key); this.#els.set(el.key, el); this.#emit([el.key]); return el; });
  }
  #fresh(el) { return this.born?.(el) ?? el; }
  // `back` : des éléments qui reviennent tels qu'ils étaient (une version restaurée, un geste repris).
  addAll(list, { back = false } = {}) {
    const els = list.map(raw => (back ? normalize(raw) : this.#fresh(normalize(raw))));
    this.#within(() => { for (const el of els) { this.#remember(el.key); this.#els.set(el.key, el); } this.#emit(els.map(el => el.key)); });
    return els;
  }
  // changes : [{ key, …champs }] ; `style` est fusionné attribut par attribut (undefined retire l'attribut).
  update(changes) {
    this.#within(() => {
      const keys = [];
      for (const { key, ...patch } of changes) {
        const el = this.#els.get(key);
        if (!el) continue;
        const next = { ...el, ...patch, key };
        for (const f of PLACE) next[f] = Number.isFinite(next[f]) ? round(next[f]) : el[f]; // la précision gardée par Grist ; un calcul raté ne rend jamais un élément impossible à placer
        if (patch.style) next.style = canon({ ...el.style, ...patch.style });
        if (next.text !== el.text && el.style.spans && !Object.hasOwn(patch.style ?? {}, 'spans')) next.style = canon({ ...next.style, spans: followed(el.style.spans, el.text, next.text) });
        if (patch.link) next.link = canon(patch.link);
        if (same(next, el)) continue;
        this.#remember(key);
        this.#els.set(key, next);
        keys.push(key);
      }
      if (keys.length) this.#emit(keys);
    });
  }
  set(key, patch) { this.update([{ key, ...patch }]); }
  // Retire des éléments ; un connecteur accroché à un élément retiré part avec lui.
  remove(keys) {
    const gone = new Set(keys);
    for (const el of this.#els.values()) if (el.type === 'line' && (gone.has(el.from) || gone.has(el.to))) gone.add(el.key);
    this.#within(() => {
      for (const key of gone) { if (!this.#els.has(key)) continue; this.#remember(key); this.#els.delete(key); }
      this.#emit([...gone]);
    });
  }

  #settle() {
    if (!this.#open?.size || !this.settle) return;
    const after = this.settle(this.#open, this.#els);
    if (!after.size) return;
    for (const [key, el] of after) { this.#remember(key); if (el) this.#els.set(key, el); else this.#els.delete(key); }
    this.#emit([...after.keys()]);
  }
  // Ferme la transaction : elle devient une entrée d'annulation si quelque chose a changé. Rend vrai dans ce cas.
  end() {
    this.#settle();
    const open = this.#open;
    this.#open = null;
    if (!open) return false;
    const steps = [];
    for (const [key, before] of open) {
      const after = this.#els.get(key) ?? null;
      if (same(before, after)) continue;
      steps.push({ key, before, after });
    }
    if (!steps.length) return false;
    this.#undo.push(steps);
    if (this.#undo.length > LIMIT) this.#undo.shift();
    this.#redo = [];
    this.onHistory?.();
    return true;
  }
  cancel() {
    const open = this.#open;
    this.#open = null;
    if (!open) return;
    for (const [key, before] of open) { if (before) this.#els.set(key, before); else this.#els.delete(key); }
    this.#emit([...open.keys()]);
  }

  undo() { return this.#travel(this.#undo, this.#redo, 'before', 'after'); }
  redo() { return this.#travel(this.#redo, this.#undo, 'after', 'before'); }
  // N'applique que les champs que l'étape avait changés : ce qu'une autre personne a fait depuis au même élément reste.
  #travel(from, to, target, origin) {
    this.end();
    const steps = from.pop();
    if (!steps) return null;
    for (const s of steps) {
      const now = this.#els.get(s.key);
      if (!s[target]) this.#els.delete(s.key);
      else if (!s[origin]) this.#els.set(s.key, s[target]);
      else if (now) this.#els.set(s.key, { ...now, ...diff(s[origin], s[target]), text: mergeText(s[origin].text, now.text, s[target].text) });
    }
    to.push(steps);
    const keys = steps.map(s => s.key);
    this.#emit(keys);
    return keys;
  }

  // changes : [[clé, élément | null]] venus de Grist. Un élément touché par un geste en cours garde le geste : la fusion se refait à la lecture suivante.
  applyRemote(changes) {
    const keys = [];
    for (const [key, el] of changes) {
      // Une frappe est en cours sur cet élément : « Annuler » défera la nôtre, pas ce que l'autre vient d'écrire.
      const [now, before] = [this.#els.get(key), this.#open?.get(key)];
      if (el && now && before) this.#open.set(key, merge(now, before, el));
      if (el) this.#els.set(key, el); else this.#els.delete(key);
      keys.push(key);
    }
    if (keys.length) this.#emit(keys, true);
  }
}
