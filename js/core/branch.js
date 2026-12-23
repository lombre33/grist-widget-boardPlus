// Les branches d'une carte mentale et les cadres : replier, déplier, ajouter un sujet, garder l'arbre rangé. Pur. Rien de neuf à enregistrer : `style.fold` sur l'élément replié, `style.in` (la clé du
// cadre) sur ce qu'un cadre replié contient, `style.tall` sa hauteur d'avant.
import { boxOf, contains, frameOf, linePath } from './geometry.js';

const [SIBLINGS, LEVELS] = [16, 80]; // les mêmes écarts que js/core/tree.js
export const FOLDED = 44;
const isNode = el => !['line', 'frame', 'pen'].includes(el.type);
const middle = el => el.x + el.w / 2;

// Les liens de parenté : les traits pleins, dans le sens de leur flèche ; un trait pointillé sans flèche vers une note ou une image compte aussi (la note d'un sujet).
// Rend { kids: Map clé → [clés, de haut en bas], parents: Map clé → [clés], mind: Set (reliés par une branche sans flèche), sides: Map clé → côté des enfants }.
export function kinship(list) {
  const nodes = new Map(list.filter(isNode).map(el => [el.key, el]));
  const [kids, parents, mind, sides] = [new Map(), new Map(), new Set(), new Map()];
  for (const l of list) {
    if (l.type !== 'line' || l.from === l.to || !nodes.has(l.from) || !nodes.has(l.to)) continue;
    const [start, end] = [(l.style.start ?? 'none') !== 'none', (l.style.end ?? 'arrow') !== 'none'];
    if ((start && end) || (l.style.dash && (start || end || !['note', 'image'].includes(nodes.get(l.to).type)))) continue;
    const [a, b, side] = start ? [l.to, l.from, l.style.s2] : [l.from, l.to, l.style.s1];
    if (parents.get(b)?.includes(a)) continue;
    if (!kids.has(a)) { kids.set(a, []); sides.set(a, side ?? 'e'); }
    kids.get(a).push(b);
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
// Ce qui ne se voit pas : la descendance des éléments repliés, sauf ce qu'un autre parent visible tient aussi ; le contenu des cadres repliés ; les traits dont un bout ne se voit pas.
// `folded(el)` : l'état propre à cet écran, quand il diffère de celui du tableau.
export function hiddenOf(list, folded = el => Boolean(el.style.fold), kin = null) {
  const out = new Set();
  const heads = list.filter(folded);
  if (!heads.length) return out;
  const frames = new Set(heads.filter(el => el.type === 'frame').map(el => el.key));
  const closed = heads.filter(isNode);
  if (closed.length) {
    const k = kin ?? kinship(list);
    const shut = new Set(closed.map(el => el.key));
    for (const key of shut) for (const x of below(k, key)) out.add(x);
    for (let again = true; again;) {
      again = false;
      for (const key of out) if (k.parents.get(key).some(p => !out.has(p) && !shut.has(p))) { out.delete(key); again = true; }
    }
    for (const key of shut) if (!(k.parents.get(key) ?? []).length) out.delete(key);
  }
  for (const el of list) if (frames.has(el.style.in)) out.add(el.key);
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
// Où va chaque élément de l'arbre pour qu'il soit rangé, la racine ne bougeant pas : Map clé → { x, y }. Une branche repliée ne prend que la place de sa tête ; ce qu'elle cache la suit.
export function layTree(kin, root, folded = el => Boolean(el.style.fold)) {
  const at = new Map();
  const { nodes, kids } = kin;
  const k = (nodes.get(root).style.size ?? 20) / 20;
  const heights = new Map();
  const open = key => (folded(nodes.get(key)) ? [] : kids.get(key) ?? []);
  const pile = list => list.reduce((s, c) => s + heights.get(c), 0) + SIBLINGS * k * Math.max(0, list.length - 1);
  const measure = key => { const list = open(key); list.forEach(measure); heights.set(key, Math.max(nodes.get(key).h, pile(list))); };
  measure(root);
  const put = (key, x, cy, left) => {
    const el = nodes.get(key);
    at.set(key, { x: Math.round(x), y: Math.round(cy - el.h / 2) });
    side(el, x, open(key), cy, left);
    if (folded(el)) for (const b of below(kin, key)) { const o = nodes.get(b); at.set(b, { x: o.x + Math.round(x) - el.x, y: o.y + Math.round(cy - el.h / 2) - el.y }); }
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
  if (folded(top)) for (const b of below(kin, root)) at.set(b, { x: nodes.get(b).x, y: nodes.get(b).y });
  return at;
}
// L'arbre est-il encore comme on l'a rangé ? Sinon la personne a placé ses sujets elle-même, et on n'y touche pas.
export const isTidy = (kin, root, folded) => [...layTree(kin, root, folded)].every(([key, p]) => { const el = kin.nodes.get(key); return Math.abs(el.x - p.x) <= 4 && Math.abs(el.y - p.y) <= 4; });
export const movesOf = (kin, root, folded) => [...layTree(kin, root, folded)].filter(([key, p]) => { const el = kin.nodes.get(key); return el.x !== p.x || el.y !== p.y; }).map(([key, p]) => ({ key, ...p }));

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

// ---------- listes à cocher ----------
// Une ligne qui commence par « [ ] » ou « [x] » (avec ou sans tiret) est une case.
const BOX = /^(\s*(?:[-*•]\s+)?)\[([ xX]?)\](?=\s|$)/;
export const hasBoxes = text => text.split('\n').some(l => BOX.test(l));
export const boxLines = text => text.split('\n').map(line => { const m = BOX.exec(line); return m ? { box: true, on: m[2].trim() !== '', lead: m[1].replace(/[-*•]\s+$/, ''), text: line.slice(m[0].length).replace(/^\s/, '') } : { box: false, text: line }; });
export const tick = (text, index) => text.split('\n').map((line, i) => (i === index ? line.replace(BOX, (all, lead, x) => `${lead}[${x.trim() ? ' ' : 'x'}]`) : line)).join('\n');
export const shownText = text => (hasBoxes(text) ? boxLines(text).map(l => (l.box ? `${l.lead}${l.on ? '☑' : '☐'} ${l.text}` : l.text)).join('\n') : text);
