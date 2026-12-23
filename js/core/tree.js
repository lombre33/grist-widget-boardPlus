// La carte mentale et le tableau : poser une carte lue (js/core/mindread.js) en formes reliées, et retrouver une carte dans des éléments reliés, avant de l'écrire (js/core/mindwrite.js).
import { newKey, normalize } from './model.js';
import { nearestColor } from './excalidraw.js';
import { textBox, union } from './geometry.js';
import { LINE, wrap } from './textfit.js';

const [SIBLINGS, LEVELS, FAMILIES] = [16, 80, 80];
export const CYCLE = ['green', 'orange', 'purple', 'pink', 'red', 'yellow'];

// La taille d'une forme d'après son texte : la mesure de l'écran, 240 px de large au plus.
export function sized(el, measure, max) {
  const { size = 14, bold } = el.style; // sans taille choisie, une forme écrit en 14 : celles de la barre d'outils et des modèles
  const pad = textBox({ ...el, w: 400, h: 400 });
  const lines = wrap(el.text, max, size, measure, bold);
  const w = Math.max(el.type === 'note' ? 140 : 70, Math.ceil(Math.max(...lines.map(l => measure(l, size, bold)))) + (400 - pad.w) + 8);
  return { ...el, w, h: Math.max(el.type === 'note' ? 60 : 40, Math.ceil(lines.length * size * LINE) + (400 - pad.h) + 6) };
}
const shift = (items, dx, dy) => items.map(b => ({ ...b, x: b.x + dx, y: b.y + dy }));

const within = node => [node.id, ...node.children.flatMap(within)];
// options : { measure, layout: 'tree' (vers la droite) | 'radial' (des deux côtés), imageOf(nom) → { key, w, h }, by, colors }. Rend des éléments autour de l'origine.
export function toElements(map, { measure, layout = 'tree', imageOf = () => null, by = '', colors = CYCLE } = {}) {
  const boxes = new Map(); // nœud → élément
  const lines = [];
  const tucked = new Set(); // les sujets que cache une branche repliée
  const join = (a, b, left, dash) => lines.push(normalize({ type: 'line', from: a.key, to: b.key, color: b.type === 'note' ? 'gray' : b.color, by, style: { route: 'curve', end: 'none', s1: left ? 'w' : 'e', s2: left ? 'e' : 'w', ...(dash ? { dash: true } : {}) } }));
  // Une branche posée avec son coin haut gauche à 0 : ses éléments, sa hauteur ; `edge` : le bord d'où partent ses enfants.
  function branch(node, color, depth, left) {
    const root = depth === 0;
    const own = node.color && !root ? nearestColor(node.color) : color;
    const el = sized(normalize({ key: newKey(), type: 'shape', text: node.text, color: own, by, link: node.link ? { kind: 'url', url: node.link } : null, style: { shape: 'round', size: root ? 20 : 14, ...(root ? { bold: true, fill: 'solid' } : { fill: 'soft' }) } }), measure, root ? 300 : 240);
    const extras = [];
    if (node.note) extras.push({ el: sized(normalize({ key: newKey(), type: 'note', text: node.note.slice(0, 2000), color: 'yellow', by, style: { size: 12, align: 'left' } }), measure, 220), dash: true });
    const picture = node.image && imageOf(node.image);
    if (picture) extras.push({ el: normalize({ key: newKey(), type: 'image', text: node.text, w: picture.w, h: picture.h, by, style: { image: picture.key } }), dash: true });
    const side = (list, toLeft) => stack([...(toLeft === left || !root ? extras.map(x => ({ items: [x.el], top: x.el, h: x.el.h, dash: x.dash })) : []), ...list.map((c, i) => branch(c, root ? colors[(i + (toLeft ? 3 : 0)) % colors.length] : own, depth + 1, toLeft))], el, toLeft);
    const [right, other] = !root ? [node.children, []] : layout === 'radial' ? halves(node.children) : [node.children, []];
    const parts = root ? [side(right, false), other.length ? side(other, true) : null] : [side(node.children, left)];
    // Repliée dans le fichier, une branche ne prend que la place de son sujet ; ce qu'elle cache est centré dessus, prêt à se rouvrir.
    const shut = Boolean(node.folded && !root && node.children.length);
    const h = shut ? el.h : Math.max(el.h, ...parts.map(p => p?.h ?? 0));
    const top = { ...el, x: 0, y: (h - el.h) / 2, ...(shut ? { style: { ...el.style, fold: true } } : {}) };
    if (shut) for (const id of node.children.flatMap(within)) tucked.add(id);
    boxes.set(node.id, top.key);
    return { top, h, items: [top, ...parts.flatMap(p => (p ? shift(p.items, 0, (h - p.h) / 2) : []))] };
  }
  function stack(list, parent, left) {
    let y = 0;
    const items = [];
    for (const b of list) {
      join(parent, b.top, left, b.dash);
      items.push(...shift(b.items, left ? -LEVELS - b.top.w : parent.w + LEVELS, y));
      y += b.h + SIBLINGS;
    }
    return { items, h: Math.max(0, y - SIBLINGS) };
  }
  // Les côtés du fichier quand il les dit, sinon la moitié des branches de chaque côté.
  function halves(children) {
    if (children.some(c => c.side === 'left') && children.some(c => c.side === 'right')) return [children.filter(c => c.side !== 'left'), children.filter(c => c.side === 'left')];
    const weight = n => Math.max(1, n.children.reduce((s, c) => s + weight(c), 0));
    const total = children.reduce((s, c) => s + weight(c), 0);
    let sum = 0;
    const cut = children.findIndex(c => { sum += weight(c); return sum >= total / 2; }) + 1;
    return [children.slice(0, cut), children.slice(cut)];
  }
  let y = 0;
  const items = map.roots.flatMap(root => { const b = branch(root, 'blue', 0, false); const placed = shift(b.items, 0, y); y += b.h + FAMILIES; return placed; });
  const at = new Map(items.map(el => [el.key, el]));
  // Entre deux sujets de la même colonne, une relation passe par dehors : tout droit, elle se cacherait derrière ceux du milieu.
  const cross = map.relations.map(r => {
    const [a, b] = [at.get(boxes.get(r.from)), at.get(boxes.get(r.to))];
    const out = a.x < b.x + b.w && b.x < a.x + a.w ? { s1: a.x < 0 ? 'w' : 'e', s2: a.x < 0 ? 'w' : 'e' } : {};
    return normalize({ type: 'line', from: a.key, to: b.key, text: r.text, color: 'gray', by, style: { route: 'curve', dash: true, ...out } });
  });
  const frames = map.groups.map(g => { const u = union(g.ids.filter(id => !tucked.has(id)).map(id => at.get(boxes.get(id))).filter(Boolean)); return u && normalize({ key: newKey(), type: 'frame', x: u.x - 14, y: u.y - 14, w: u.w + 28, h: u.h + 28, text: g.text, color: 'gray', by }); }).filter(Boolean).sort((a, b) => b.w * b.h - a.w * a.h);
  return [...frames, ...lines, ...cross, ...items].map((el, i) => ({ ...el, x: Math.round(el.x), y: Math.round(el.y), z: i + 1 }));
}

// ---------- retrouver l'arbre ----------
const isNode = el => !['line', 'frame', 'pen', 'stack'].includes(el.type); // une pile range, elle ne dit rien
// options : { textOf(el), linkOf(el), rootKey, loose: titre d'une branche pour les éléments isolés, ou null pour les laisser, title }. Rend la même carte que les lecteurs, plus `lost` et `tied` (les racines possibles).
export function toMap(elements, { textOf = el => el.text, linkOf = el => el.link?.url ?? '', rootKey = null, loose = null, title = '' } = {}) {
  const nodes = new Map(elements.filter(isNode).map(el => [el.key, el]));
  const links = elements.filter(el => el.type === 'line' && el.from !== el.to && nodes.has(el.from) && nodes.has(el.to));
  // Un trait pointillé est une relation, pas une branche ; sauf vers une note seule, qui est la note de son élément. S'il n'y a que des pointillés, ils font l'arbre.
  const degree = new Map();
  for (const l of links) for (const k of [l.from, l.to]) degree.set(k, (degree.get(k) ?? 0) + 1);
  const memo = l => l.style.dash && nodes.get(l.to).type === 'note' && degree.get(l.to) === 1 && l.style.end === 'none';
  const solid = links.some(l => !l.style.dash);
  const tree = links.filter(l => !solid || !l.style.dash);
  const notes = new Map();
  if (solid || links.every(memo)) for (const l of links.filter(memo)) notes.set(l.to, l.from);
  const [next, inward] = [new Map(), new Set()];
  const go = (a, b, l) => { if (!next.has(a)) next.set(a, []); next.get(a).push([b, l]); };
  for (const l of tree) {
    if (notes.has(l.to)) continue;
    const [start, end] = [(l.style.start ?? 'none') !== 'none', (l.style.end ?? 'arrow') !== 'none'];
    const back = start && !end;
    inward.add(back ? l.from : l.to);
    if (back) go(l.to, l.from, l); else go(l.from, l.to, l);
    if (start === end) go(l.to, l.from, l);
  }
  const reach = key => { const seen = new Set([key]); const todo = [key]; while (todo.length) for (const [k] of next.get(todo.pop()) ?? []) if (!seen.has(k)) { seen.add(k); todo.push(k); } return seen.size; };
  const seen = new Set(notes.keys());
  const used = new Set();
  const make = key => { const el = nodes.get(key); return { id: key, text: textOf(el), color: el.color, link: linkOf(el), note: [...notes].filter(([, of]) => of === key).map(([k]) => nodes.get(k).text).join('\n'), side: '', ...(el.style.fold ? { folded: true } : {}), children: [] }; };
  function grow(key) {
    const root = make(key);
    const center = nodes.get(key).x + nodes.get(key).w / 2;
    seen.add(key);
    const todo = [root];
    for (const node of todo) {
      const near = (next.get(node.id) ?? []).filter(([k]) => !seen.has(k)).map(([k, l]) => [nodes.get(k), l]).sort(([a], [b]) => a.y - b.y || a.x - b.x);
      for (const [el, l] of near) { if (seen.has(el.key)) continue; seen.add(el.key); used.add(l.key); const child = make(el.key); if (node === root) child.side = el.x + el.w / 2 < center ? 'left' : 'right'; node.children.push(child); todo.push(child); }
    }
    return root;
  }
  const linked = [...nodes.keys()].filter(k => next.has(k) || inward.has(k) || [...notes.values()].includes(k));
  const size = new Map(linked.map(k => [k, reach(k)]));
  const best = () => { const left = linked.filter(k => !seen.has(k)); const heads = left.filter(k => !inward.has(k)); const from = heads.length ? heads : left; const max = Math.max(...from.map(k => size.get(k))); return from.filter(k => size.get(k) === max); };
  const roots = [];
  let tied = [];
  if (rootKey && nodes.has(rootKey)) roots.push(grow(rootKey));
  while (linked.some(k => !seen.has(k))) { const heads = best(); if (!roots.length) tied = heads; roots.push(grow(heads[0])); }
  const alone = [...nodes.values()].filter(el => !seen.has(el.key)).sort((a, b) => a.y - b.y || a.x - b.x);
  const kept = loose !== null ? alone.map(el => make(el.key)) : [];
  if (kept.length) { if (roots.length === 1) roots[0].children.push({ ...make(alone[0].key), id: 'loose', text: loose, note: '', link: '', children: kept }); else roots.push(...kept); }
  const relations = links.filter(l => !used.has(l.key) && !notes.has(l.to)).map(l => ({ from: l.from, to: l.to, text: l.text })).filter(r => seen.has(r.from) && seen.has(r.to));
  return { title, roots, relations, groups: [], ignored: {}, tied, alone: alone.length, count: seen.size + kept.length, lost: { pens: elements.filter(el => el.type === 'pen').length, frames: elements.filter(el => el.type === 'frame').length, alone: loose === null ? alone.length : 0 } };
}
// Les formats à un seul sujet central : plusieurs arbres se rangent sous le titre du tableau.
export const single = map => (map.roots.length === 1 ? map.roots[0] : { id: 'board', text: map.title, note: '', link: '', color: 'blue', side: '', children: map.roots });
