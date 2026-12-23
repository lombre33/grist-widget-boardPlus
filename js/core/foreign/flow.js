// Poser un schéma dont le fichier ne dit pas les places (le CSV de Lucidchart, un organigramme Mermaid) : par rangs, dans le sens des flèches, les blocs d'un conteneur gardés ensemble.
import { union } from '../geometry.js';
import { normalize } from '../model.js';
import { estimate, LINE, wrap } from '../textfit.js';

const [GAP, STEP, PAD] = [40, 70, 32];
export function sizeFor(text, shape, size = 14) {
  const lines = wrap(text || ' ', 200, size, estimate);
  const [kx, ky] = { diamond: [1.9, 1.9], ellipse: [1.4, 1.4], triangle: [1.9, 2.2], hexagon: [1.3, 1.1], parallelogram: [1.4, 1.1], cylinder: [1.1, 1.6] }[shape] ?? [1, 1];
  return { w: Math.round(Math.max(110, (Math.max(...lines.map(l => estimate(l, size))) + 24) * kx)), h: Math.round(Math.max(56, (lines.length * size * LINE + 20) * ky)) };
}
// items : [{ id, parent, w, h }] ; links : [[de, vers]]. Rend une Map id → { x, y, w, h } ; un conteneur prend la taille de ce qu'il porte. across : de gauche à droite ; absent, le sens est choisi.
export function arrange(items, links, { across } = {}) {
  // Sans sens donné : celui dont le dessin ressemble le plus à un écran.
  if (across === undefined) { const both = [false, true].map(a => arrange(items, links, { across: a })); const shape = m => { const u = union([...m.values()]) ?? { w: 1, h: 1 }; return Math.abs(Math.log(u.w / u.h / 1.6)); }; return shape(both[1]) + 0.3 < shape(both[0]) ? both[1] : both[0]; }
  const byId = new Map(items.map(i => [i.id, i]));
  const up = id => { const chain = []; for (let i = byId.get(id); i && !chain.includes(i.id); i = byId.get(i.parent)) chain.push(i.id); return chain; };
  const kids = new Map();
  for (const i of items) { const p = byId.has(i.parent) && !up(i.parent).includes(i.id) ? i.parent : ''; kids.set(p, [...(kids.get(p) ?? []), i]); }
  const out = new Map();
  // Un étage : ses blocs, posés depuis (0, 0). Rend sa taille et les places de tout ce qu'il contient.
  function level(parent) {
    const list = kids.get(parent) ?? [];
    const inner = new Map(list.filter(i => kids.has(i.id)).map(i => [i.id, level(i.id)]));
    const boxes = new Map(list.map(i => { const c = inner.get(i.id); return [i.id, c ? { w: Math.max(c.w + 2 * PAD, i.w), h: c.h + 2 * PAD + 16 } : { w: i.w, h: i.h }]; }));
    const next = new Map(list.map(i => [i.id, new Set()]));
    const before = new Map(list.map(i => [i.id, new Set()]));
    for (const [a, b] of links) {
      const [from, to] = [up(a).find(k => boxes.has(k)), up(b).find(k => boxes.has(k))];
      if (from && to && from !== to && !next.get(to).has(from)) { next.get(from).add(to); before.get(to).add(from); }
    }
    // Le rang : le plus long chemin depuis une tête. Une boucle est coupée là où elle se referme.
    const rank = new Map();
    const waiting = new Map(list.map(i => [i.id, before.get(i.id).size]));
    const left = new Set(boxes.keys());
    let ready = list.filter(i => !waiting.get(i.id)).map(i => i.id);
    while (left.size) {
      if (!ready.length) ready = [[...left].sort((a, b) => waiting.get(a) - waiting.get(b))[0]];
      const id = ready.shift();
      if (!left.delete(id)) continue;
      rank.set(id, Math.max(0, ...[...before.get(id)].filter(k => rank.has(k)).map(k => rank.get(k) + 1)));
      for (const k of next.get(id)) { waiting.set(k, waiting.get(k) - 1); if (!waiting.get(k) && left.has(k)) ready.push(k); }
    }
    const alone = list.filter(i => !next.get(i.id).size && !before.get(i.id).size).map(i => i.id);
    const rows = [];
    for (const [id, r] of rank) if (!alone.includes(id)) (rows[r] ??= []).push(id);
    // Chaque rang se range sous ses prédécesseurs, pour croiser moins de traits.
    const order = new Map();
    for (const row of rows) { const mean = id => { const p = [...before.get(id)].filter(k => order.has(k)); return p.length ? p.reduce((s, k) => s + order.get(k), 0) / p.length : 1e9; }; const m = new Map(row.map(id => [id, mean(id)])); row.sort((a, b) => m.get(a) - m.get(b)); row.forEach((id, i) => order.set(id, i - (row.length - 1) / 2)); }
    const cols = Math.ceil(Math.sqrt(alone.length));
    for (let i = 0; i < alone.length; i += cols) rows.push(alone.slice(i, i + cols));
    const [main, cross, len, wide] = across ? ['x', 'y', 'w', 'h'] : ['y', 'x', 'h', 'w'];
    const spans = rows.map(row => row.reduce((s, id) => s + boxes.get(id)[wide] + GAP, -GAP));
    const full = Math.max(0, ...spans);
    const places = new Map();
    let at = 0;
    rows.forEach((row, r) => {
      const deep = Math.max(...row.map(id => boxes.get(id)[len]));
      let c = (full - spans[r]) / 2;
      for (const id of row) { const b = boxes.get(id); places.set(id, { ...b, [main]: at + (deep - b[len]) / 2, [cross]: c }); c += b[wide] + GAP; }
      at += deep + STEP;
    });
    for (const [id, c] of inner) { const p = places.get(id); for (const [k, b] of c.places) places.set(k, { ...b, x: b.x + p.x + (p.w - c.w) / 2, y: b.y + p.y + PAD + 16 }); }
    return { places, [len]: Math.max(0, at - STEP), [wide]: full };
  }
  for (const [id, b] of level('').places) out.set(id, b);
  return out;
}
// nodes : [{ id, parent, raw }] où raw est un élément sans place ; links : [{ from, to, raw }]. Un conteneur du premier étage devient un cadre, plus bas une forme.
export function lay(nodes, links, options = {}) {
  const holders = new Set(nodes.map(o => o.parent).filter(Boolean));
  const places = arrange(nodes.map(o => ({ ...o, ...(o.raw.w ? { w: o.raw.w, h: o.raw.h } : sizeFor(o.raw.text ?? '', o.raw.style?.shape, o.raw.style?.size)) })), links.map(l => [l.from, l.to]), options);
  const depth = o => { let d = 0; for (let p = nodes.find(k => k.id === o.parent); p && d < 50; p = nodes.find(k => k.id === p.parent)) d += 1; return d; };
  const known = new Map(nodes.map(o => [o.id, o]));
  const boxes = nodes.map(o => ({ d: holders.has(o.id) ? depth(o) : 99, el: normalize({ ...o.raw, ...places.get(o.id), ...(!holders.has(o.id) ? {} : !known.has(o.parent) && !options.framed ? { type: 'frame', style: {} } : { type: 'shape', style: { ...o.raw.style, shape: 'rect', fill: 'soft', align: 'left' } }) }) })).sort((a, b) => a.d - b.d);
  const lines = links.map(l => normalize({ ...l.raw, type: 'line', from: known.get(l.from)?.raw.key, to: known.get(l.to)?.raw.key }));
  const split = boxes.findIndex(b => b.d === 99);
  return [...boxes.slice(0, split < 0 ? undefined : split).map(b => b.el), ...lines, ...(split < 0 ? [] : boxes.slice(split).map(b => b.el))];
}
