// Les composants : un modèle (`style.master`) et ses copies (`style.use`, une copie = un `style.unit`). `style.part` relie chaque morceau d'une copie au morceau du modèle. Changer le modèle met à jour
// toutes les copies ; une copie garde ce qu'elle a changé de son texte, de sa couleur, de son image et de son lien. Pur.
import { viaMoved } from './route.js';
import { canon, newKey, normalize, round, same } from './model.js';

const FIELDS = ['text', 'color'];
const STYLES = ['paint', 'paint2', 'ink', 'image', 'crop', 'go'];
const OWN = ['master', 'use', 'unit', 'part', 'compName', 'in', 'pile', 'fold', 'tall', 'locked'];

export const masterParts = (id, list) => list.filter(el => el.style.master === id);
export function componentsOf(list) {
  const out = new Map();
  for (const el of list) if (el.style.master) { const c = out.get(el.style.master) ?? { id: el.style.master, name: '', parts: [] }; c.parts.push(el); c.name ||= String(el.style.compName ?? ''); out.set(c.id, c); }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}
export function unitsOf(id, list) {
  const out = new Map();
  for (const el of list) if (el.style.use === id && el.style.unit) { if (!out.has(el.style.unit)) out.set(el.style.unit, []); out.get(el.style.unit).push(el); }
  return out;
}
const origin = parts => ({ x: Math.min(...parts.map(p => (p.type === 'line' ? Infinity : p.x))), y: Math.min(...parts.map(p => (p.type === 'line' ? Infinity : p.y))) });
const known = o => ({ x: Number.isFinite(o.x) ? o.x : 0, y: Number.isFinite(o.y) ? o.y : 0 });
export const asMaster = (list, name, id = newKey()) => list.map(el => ({ key: el.key, style: { master: id, part: el.key, compName: name, use: undefined, unit: undefined } }));
export const detached = list => list.map(el => ({ key: el.key, style: { master: undefined, use: undefined, unit: undefined, part: undefined, compName: undefined } }));

// Ce qu'une copie montre d'un morceau du modèle. `old` : ce morceau avant le changement (sert à savoir ce que la copie avait changé elle-même).
function partFor(now, old, mine, { unit, dx, dy, keyOf, reset = false }) {
  const style = Object.fromEntries(Object.entries(now.style).filter(([k]) => !OWN.includes(k)));
  if (mine && !reset) {
    for (const k of STYLES) if (!same(mine.style[k], (old ?? now).style[k])) { if (mine.style[k] === undefined) delete style[k]; else style[k] = mine.style[k]; }
    if (mine.style.locked) style.locked = true;
  }
  // Un morceau caché dans le modèle l'est dans la copie, sauf si la copie en a décidé autrement ; la tête qui l'emporte est alors celle de la copie.
  if (mine && !reset && Boolean(mine.style.hidden) !== Boolean((old ?? now).style.hidden)) { if (mine.style.hidden) style.hidden = mine.style.hidden; else delete style.hidden; } else if (typeof style.hidden === 'string') style.hidden = keyOf(style.hidden) ?? true;
  const inside = now.style.pile ? keyOf(now.style.pile) : null;
  Object.assign(style, { use: now.style.master, unit, part: now.style.part }, inside ? { pile: inside } : mine?.style.pile ? { pile: mine.style.pile } : {});
  const out = { ...now, key: mine?.key ?? newKey(), x: round(now.x + dx), y: round(now.y + dy), z: mine?.z ?? now.z, group: mine?.group ?? '', by: mine?.by ?? now.by };
  if (now.type === 'line') {
    out.from = now.from ? keyOf(now.from) ?? '' : '';
    out.to = now.to ? keyOf(now.to) ?? '' : '';
    if (style.via) style.via = viaMoved(style.via, dx, dy);
    for (const p of ['p1', 'p2']) if (Array.isArray(style[p])) style[p] = [round(style[p][0] + dx), round(style[p][1] + dy)];
  }
  if (mine && !reset) for (const f of FIELDS) if (!same(mine[f], (old ?? now)[f])) out[f] = mine[f];
  out.style = canon(style);
  return out;
}
const byPart = parts => new Map(parts.map(p => [p.style.part, p]));
function rebuild(now, old, unit, mine, { reset = false, topZ = 0 } = {}) {
  const a = known(origin(now));
  const b = known(origin(mine));
  const [olds, mines] = [byPart(old), byPart(mine)];
  const keys = new Map(now.map(p => [p.key, mines.get(p.style.part)?.key ?? newKey()]));
  const group = mine.find(m => m.group)?.group ?? '';
  // Un morceau que la copie n'a plus, mais que le modèle avait déjà, a été retiré exprès : il ne revient pas.
  return now.filter(p => mines.has(p.style.part) || !olds.has(p.style.part) || reset).map((p, i) => {
    const m = mines.get(p.style.part) ?? null;
    const made = partFor(p, olds.get(p.style.part), m, { unit, dx: b.x - a.x, dy: b.y - a.y, keyOf: k => keys.get(k), reset });
    return m ? made : { ...made, key: keys.get(p.key), z: topZ + i + 1, group };
  });
}
// L'allure d'un modèle sans sa place : deux modèles pareils à un déplacement près ne changent rien aux copies.
const looks = parts => { const o = known(origin(parts)); return parts.map(p => [p.style.part, p.type, round(p.x - o.x), round(p.y - o.y), p.w, p.h, p.rot, p.text, p.color, p.link, p.from, p.to, canon({ ...p.style, locked: undefined, p1: undefined, p2: undefined, via: undefined })]).sort((x, y) => (x[0] < y[0] ? -1 : 1)); };

// Après un geste : `was(clé)` rend l'élément d'avant, `els` les éléments d'après. `put` et `drop` changent `els`.
export function propagate(ids, was, els, put, drop) {
  const list = () => [...els.values()];
  for (const id of ids) {
    const now = masterParts(id, list());
    const old = was(id);
    if (!now.length || same(looks(old), looks(now))) continue; // un modèle supprimé laisse ses copies telles quelles
    const gone = new Set(old.map(p => p.style.part).filter(part => !now.some(p => p.style.part === part)));
    let topZ = list().reduce((n, el) => Math.max(n, el.z), 0);
    for (const [unit, mine] of unitsOf(id, list())) {
      for (const el of rebuild(now, old, unit, mine, { topZ })) { put(el); topZ = Math.max(topZ, el.z); }
      for (const m of mine) if (gone.has(m.style.part)) drop(m.key);
    }
  }
}
// Ce qui rejoint un modèle : posé dans une de ses piles, ou groupé avec ses morceaux.
export function adopt(keys, els, put) {
  const list = [...els.values()];
  for (const key of keys) {
    const el = els.get(key);
    if (!el || el.style.master || el.style.use || el.type === 'frame') continue;
    const host = (el.style.pile && els.get(el.style.pile)?.style.master ? els.get(el.style.pile) : null) ?? (el.group ? list.find(o => o.group === el.group && o.style.master) : null);
    if (host) put({ ...el, style: canon({ ...el.style, master: host.style.master, part: el.key, compName: host.style.compName }) });
  }
}
// Rend à une copie tout ce que le modèle montre.
export const resetUnit = (id, unit, list) => { const now = masterParts(id, list); const mine = list.filter(el => el.style.use === id && el.style.unit === unit); return now.length && mine.length ? rebuild(now, now, unit, mine, { reset: true, topZ: list.reduce((n, el) => Math.max(n, el.z), 0) }).map(normalize) : []; };
