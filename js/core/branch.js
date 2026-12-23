// Les branches d'une carte mentale et les cadres : replier, déplier, ajouter un sujet, garder l'arbre rangé. Pur. Rien de neuf à enregistrer : `style.fold` sur l'élément replié (`true` : tous ses côtés ; « w », « ew » : ceux-là seulement), `style.in` (la clé du
// cadre) sur ce qu'un cadre replié contient, `style.tall` sa hauteur d'avant.
import { boxOf, center, contains, frameOf, linePath, sideToward, SIDES } from './geometry.js';
import { canon, isLocked } from './model.js';

const [SIBLINGS, LEVELS] = [16, 80]; // les mêmes écarts que js/core/tree.js
export const FOLDED = 44;
const isNode = el => !['line', 'frame', 'pen'].includes(el.type);
// L'échelle d'un sujet : 1 pour un sujet posé au zoom 100 %.
export const unitOf = el => (el.style.size ?? 14) / (el.style.mind || el.style.size >= 20 ? 20 : 14);
const middle = el => el.x + el.w / 2;

// Les liens de parenté : les traits pleins, dans le sens de leur flèche ; un trait pointillé sans flèche vers une note ou une image compte aussi (la note d'un sujet).
// Rend { kids: Map clé → [clés, de haut en bas], parents: Map clé → [clés], mind: Set (reliés par une branche sans flèche), sides: Map clé → (Map enfant → le côté d'où part son trait : n, e, s ou w) }.
export function kinship(list) {
  const nodes = new Map(list.filter(isNode).map(el => [el.key, el]));
  const [kids, parents, mind, sides] = [new Map(), new Map(), new Set(), new Map()];
  for (const l of list) {
    if (l.type !== 'line' || l.from === l.to || !nodes.has(l.from) || !nodes.has(l.to)) continue;
    const [start, end] = [(l.style.start ?? 'none') !== 'none', (l.style.end ?? 'arrow') !== 'none'];
    if ((start && end) || (l.style.dash && (start || end || !['note', 'image'].includes(nodes.get(l.to).type)))) continue;
    const [a, b, side] = start ? [l.to, l.from, l.style.s2] : [l.from, l.to, l.style.s1];
    if (parents.get(b)?.includes(a)) continue;
    if (!kids.has(a)) { kids.set(a, []); sides.set(a, new Map()); }
    kids.get(a).push(b);
    sides.get(a).set(b, SIDES[side] ? side : sideToward(nodes.get(a), center(nodes.get(b))));
    parents.set(b, [...(parents.get(b) ?? []), a]);
    if (!start && !end && !l.style.dash) { mind.add(a); mind.add(b); }
  }
  for (const all of kids.values()) all.sort((a, b) => nodes.get(a).y - nodes.get(b).y || nodes.get(a).x - nodes.get(b).x);
  return { nodes, kids, parents, mind, sides };
}
// Tout ce qui descend d'un élément, lui non compris.
export function below(kin, key) {
  const seen = new Set([key]);
  const todo = [key];
  while (todo.length) for (const k of kin.kids.get(todo.pop()) ?? []) if (!seen.has(k)) { seen.add(k); todo.push(k); }
  seen.delete(key);
  return seen;
}
// ---------- replier un côté ----------
// Un sujet a un bouton par côté d'où partent des enfants. Son état : false (tout est ouvert), true (tout est replié), ou les côtés repliés (« w »).
export const sidesOf = (kin, key) => { const has = new Set(kin.sides.get(key)?.values()); return Object.keys(SIDES).filter(s => has.has(s)); };
const stateOf = (sides, shut) => { const list = sides.filter(s => shut.has(s)); return list.length === sides.length ? list.length > 0 : list.join('') || false; };
const shutOf = (sides, state) => new Set(state === true ? sides : [...(state || '')]);
// Ce que vaut un `style.fold` lu : un côté qui n'a plus d'enfants ne compte pas.
export function foldState(kin, el, value) {
  if (!value || el.type === 'frame') return Boolean(value);
  const sides = sidesOf(kin, el.key);
  return stateOf(sides, shutOf(sides, typeof value === 'string' ? value : true));
}
// L'état d'après : `side` null pour tous les côtés, `on` null pour l'inverse de maintenant.
export function foldTo(kin, key, state, on = null, side = null) {
  const sides = sidesOf(kin, key);
  const shut = shutOf(sides, state);
  const close = on ?? (side ? !shut.has(side) : !state);
  for (const s of side ? [side] : sides) if (close) shut.add(s); else shut.delete(s);
  return stateOf(sides, shut);
}
// Ce qu'il faut écrire dans `style.fold` avant de poser un enfant de ce côté : les autres côtés repliés le restent, le nouveau venu se voit.
export const foldBut = (kin, key, state, side) => { const shut = shutOf(sidesOf(kin, key), state); shut.delete(side); return [...shut].join('') || undefined; };
export const isShutOn = (state, side) => state === true || Boolean(state && state.includes(side));
const isShut = (kin, key, state, kid) => isShutOn(state, kin.sides.get(key).get(kid));
// Tout ce que cet état range sous l'élément : les enfants des côtés repliés et leur descendance.
export function tucked(kin, key, state) {
  const out = new Set();
  for (const kid of kin.kids.get(key) ?? []) if (isShut(kin, key, state, kid)) { out.add(kid); for (const k of below(kin, kid)) out.add(k); }
  out.delete(key);
  return out;
}
// Ce qui ne se voit pas : ce que rangent les éléments repliés, sauf ce qu'un autre parent visible tient aussi ; le contenu des cadres repliés ; les traits dont un bout ne se voit pas.
// `folded(el)` : l'état propre à cet écran, quand il diffère de celui du tableau.
export function hiddenOf(list, folded = el => el.style.fold, kin = null) {
  const out = new Set();
  const heads = list.filter(folded);
  if (!heads.length) return out;
  const frames = new Set(heads.filter(el => el.type === 'frame').map(el => el.key));
  const closed = heads.filter(isNode);
  if (closed.length) {
    const k = kin ?? kinship(list);
    const states = new Map(closed.map(el => [el.key, foldState(k, el, folded(el))]));
    for (const [key, state] of states) for (const x of tucked(k, key, state)) out.add(x);
    for (let again = true; again;) {
      again = false;
      for (const key of out) if (k.parents.get(key).some(p => !out.has(p) && !isShut(k, p, states.get(p), key))) { out.delete(key); again = true; }
    }
    for (const key of states.keys()) if (!(k.parents.get(key) ?? []).length) out.delete(key);
  }
  for (const el of list) if (frames.has(el.style.in)) out.add(el.key);
  // Replié pour cet écran seulement : rien n'est marqué, la place dit ce qu'il contient.
  for (const el of heads) if (el.type === 'frame' && !el.style.fold) for (const key of heldBy(el, list)) out.add(key);
  for (const el of list) if (el.type === 'line' && (out.has(el.from) || out.has(el.to))) out.add(el.key);
  return out;
}

// ---------- ranger un arbre ----------
// La racine d'un arbre propre (un seul parent chacun, pas de boucle) où se trouve `key`, ou null.
export function rootOf(kin, key) {
  const seen = new Set();
  let at = key;
  while (kin.parents.has(at)) { if (seen.has(at) || kin.parents.get(at).length > 1) return null; seen.add(at); [at] = kin.parents.get(at); }
  return [...below(kin, at)].some(k => kin.parents.get(k).length > 1) ? null : at;
}
// Où va chaque élément de l'arbre pour qu'il soit rangé, la racine ne bougeant pas : Map clé → { x, y }. Un côté replié ne prend que la place de sa tête ; ce qu'elle cache la suit.
export function layTree(kin, root, folded = el => el.style.fold) {
  const at = new Map();
  const { nodes, kids } = kin;
  const k = (nodes.get(root).style.size ?? 20) / 20;
  const heights = new Map();
  const state = key => foldState(kin, nodes.get(key), folded(nodes.get(key)));
  const open = key => { const now = state(key); return (kids.get(key) ?? []).filter(kid => !isShut(kin, key, now, kid)); };
  const pile = list => list.reduce((s, c) => s + heights.get(c), 0) + SIBLINGS * k * Math.max(0, list.length - 1);
  const measure = key => { const list = open(key); list.forEach(measure); heights.set(key, Math.max(nodes.get(key).h, pile(list))); };
  measure(root);
  const put = (key, x, cy, left) => {
    const el = nodes.get(key);
    at.set(key, { x: Math.round(x), y: Math.round(cy - el.h / 2) });
    side(el, x, open(key), cy, left);
    for (const b of tucked(kin, key, state(key))) { const o = nodes.get(b); at.set(b, { x: o.x + Math.round(x) - el.x, y: o.y + Math.round(cy - el.h / 2) - el.y }); }
  };
  const side = (el, x, list, cy, left) => {
    let y = cy - pile(list) / 2;
    for (const c of list) { const h = heights.get(c); put(c, left ? x - LEVELS * k - nodes.get(c).w : x + el.w + LEVELS * k, y + h / 2, left); y += h + SIBLINGS * k; }
  };
  const top = nodes.get(root);
  at.set(root, { x: top.x, y: top.y });
  const cy = top.y + top.h / 2;
  const list = open(root);
  side(top, top.x, list.filter(c => middle(nodes.get(c)) >= middle(top)), cy, false);
  side(top, top.x, list.filter(c => middle(nodes.get(c)) < middle(top)), cy, true);
  for (const b of tucked(kin, root, state(root))) at.set(b, { x: nodes.get(b).x, y: nodes.get(b).y });
  return at;
}
// Un sujet passé de l'autre côté de son parent : son trait sort et arrive par les côtés qui se font face. `before` : Map clé → élément d'avant ; rend les traits à changer.
export function turned(before, els) {
  const out = [];
  for (const l of els.values()) {
    if (l.type !== 'line' || !(before.get(l.from) || before.get(l.to)) || !['ew', 'we', 'e', 'w'].includes(`${l.style.s1}${l.style.s2 ?? ''}`)) continue;
    const [a, b] = [els.get(l.from), els.get(l.to)];
    if (!a || !b) continue;
    const toward = (p, q) => (middle(q) >= middle(p) ? 'e' : 'w');
    const [was, now] = [toward(before.get(l.from) ?? a, before.get(l.to) ?? b), toward(a, b)];
    if (was !== now && l.style.s1 === was) out.push({ ...l, style: canon({ ...l.style, s1: now, s2: l.style.s2 && was }) });
  }
  return out;
}
// L'arbre est-il encore comme on l'a rangé ? Sinon la personne a placé ses sujets elle-même, et on n'y touche pas.
export const isTidy = (kin, root, folded) => [...layTree(kin, root, folded)].every(([key, p]) => { const el = kin.nodes.get(key); return Math.abs(el.x - p.x) <= 4 && Math.abs(el.y - p.y) <= 4; });
// Un sujet verrouillé reste où il est.
export const movesOf = (kin, root, folded) => [...layTree(kin, root, folded)].filter(([key, p]) => { const el = kin.nodes.get(key); if (isLocked(el)) return false; return el.x !== p.x || el.y !== p.y; }).map(([key, p]) => ({ key, ...p }));

// ---------- cadres ----------
// Replier : le contenu se marque, le cadre devient un bandeau. Déplier : l'inverse. Rend les changements à écrire.
export function foldFrame(frame, list, on) {
  if (!on) return [{ key: frame.key, h: frame.style.tall ?? 300, style: { fold: undefined, tall: undefined } }, ...list.filter(el => el.style.in === frame.key).map(el => ({ key: el.key, style: { in: undefined } }))];
  const frames = list.filter(el => el.type === 'frame');
  const get = key => list.find(el => el.key === key);
  const inside = el => (el.type === 'line' ? !el.from && !el.to && contains(frame, linePath(el, get).box) : el.type === 'frame' ? el.key !== frame.key && contains(frame, boxOf(el)) : frameOf(el, frames)?.key === frame.key);
  const members = list.filter(el => !el.style.in && inside(el));
  const nested = new Set(members.filter(el => el.type === 'frame').map(el => el.key));
  for (const el of list) if (!members.includes(el) && !el.style.in && nested.has(frameOf(el, frames)?.key)) members.push(el);
  return [{ key: frame.key, h: FOLDED, style: { fold: true, tall: frame.h } }, ...members.map(el => ({ key: el.key, style: { in: frame.key } }))];
}

// Ce qu'un cadre tient, replié ou non : ses éléments, ses traits libres, ses cadres et leur contenu.
export const heldBy = (frame, list) => (frame.style.fold ? list.filter(el => el.style.in === frame.key).map(el => el.key) : foldFrame(frame, list, true).slice(1).map(c => c.key));

// ---------- listes à cocher ----------
// Une ligne qui commence par « [ ] » ou « [x] » (avec ou sans tiret) est une case.
const BOX = /^(\s*(?:[-*•]\s+)?)\[([ xX]?)\](?=\s|$)/;
export const hasBoxes = text => text.split('\n').some(l => BOX.test(l));
export const boxLines = text => text.split('\n').map(line => { const m = BOX.exec(line); return m ? { box: true, on: m[2].trim() !== '', lead: m[1].replace(/[-*•]\s+$/, ''), text: line.slice(m[0].length).replace(/^\s/, '') } : { box: false, text: line }; });
export const tick = (text, index) => text.split('\n').map((line, i) => (i === index ? line.replace(BOX, (all, lead, x) => `${lead}[${x.trim() ? ' ' : 'x'}]`) : line)).join('\n');
export const shownText = text => (hasBoxes(text) ? boxLines(text).map(l => (l.box ? `${l.lead}${l.on ? '☑' : '☐'} ${l.text}` : l.text)).join('\n') : text);
