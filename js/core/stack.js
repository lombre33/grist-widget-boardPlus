// La mise en page automatique : une pile (`type: 'stack'`) range ses enfants en ligne ou en colonne et suit leur taille. Un enfant porte `style.pile`, la clé de sa pile ; son rang est sa place.
import { boxOf, center } from './geometry.js';
import { round } from './model.js';

export const STACK = Object.freeze({ dir: 'col', gap: 12, pad: 16, align: 'start' });
const size = (v, fallback) => (typeof v === 'number' && v >= 0 && v < 5000 ? v : fallback);
export const stackStyle = el => ({ dir: el.style.dir === 'row' ? 'row' : 'col', gap: size(el.style.gap, STACK.gap), pad: size(el.style.pad, STACK.pad), align: ['start', 'center', 'end', 'stretch'].includes(el.style.align) ? el.style.align : STACK.align });

export const childrenOf = (key, list) => list.filter(el => el.style.pile === key && el.type !== 'line' && el.key !== key);
// Une pile et tout ce qu'elle contient, à toute profondeur. Une boucle (deux piles l'une dans l'autre) s'arrête d'elle-même.
export function descendants(key, list, seen = new Set([key])) {
  for (const el of childrenOf(key, list)) if (!seen.has(el.key)) { seen.add(el.key); if (el.type === 'stack') descendants(el.key, list, seen); }
  return seen;
}

// Range toutes les piles : `els` est une Map clé -> élément, que `put(élément)` met à jour. `was(clé)` rend l'élément d'avant le geste : un enfant qui grandit garde son rang, seul un enfant déplacé en change. Les piles du dedans d'abord, car leur taille compte pour celles du dehors.
export function layoutStacks(els, put, was = key => els.get(key)) {
  const list = [...els.values()];
  const stacks = list.filter(el => el.type === 'stack');
  if (!stacks.length) return;
  const inside = new Map(stacks.map(s => [s.key, childrenOf(s.key, list).map(el => el.key)]));
  const done = new Set();
  const shift = (key, dx, dy, seen = new Set()) => {
    if (seen.has(key) || (!dx && !dy)) return;
    seen.add(key);
    const el = els.get(key);
    put({ ...el, x: round(el.x + dx), y: round(el.y + dy) });
    for (const k of inside.get(key) ?? []) shift(k, dx, dy, seen);
  };
  const lay = key => {
    if (done.has(key)) return;
    done.add(key);
    const keys = inside.get(key);
    for (const k of keys) if (inside.has(k)) lay(k);
    if (!keys.length) return;
    const stack = els.get(key);
    const { dir, gap, pad, align } = stackStyle(stack);
    const [pos, len, cross, wide] = dir === 'row' ? ['x', 'w', 'y', 'h'] : ['y', 'h', 'x', 'w'];
    const old = was(key);
    const turned = old && stackStyle(old).dir !== dir; // changer de sens garde l'ordre
    const axis = turned ? cross : pos;
    const rank = kid => { const past = was(kid.key); return center(past && (turned || (past.x === kid.x && past.y === kid.y)) ? past : kid)[axis]; };
    const kids = keys.map(k => els.get(k)).sort((a, b) => rank(a) - rank(b) || (a.key < b.key ? -1 : 1));
    const across = Math.max(...kids.map(k => k[wide]));
    let at = stack[pos] + pad;
    for (const kid of kids) {
      // Une pile ou un dessin ne s'étire pas : sa taille vient de ce qu'il contient.
      const stretch = align === 'stretch' && !['stack', 'pen', 'icon', 'image'].includes(kid.type);
      if (stretch && kid[wide] !== across) put({ ...els.get(kid.key), [wide]: round(across) });
      const free = across - (stretch ? across : kid[wide]);
      const side = stack[cross] + pad + (align === 'center' ? free / 2 : align === 'end' ? free : 0);
      const [dMain, dCross] = [at - kid[pos], side - kid[cross]];
      shift(kid.key, dir === 'row' ? dMain : dCross, dir === 'row' ? dCross : dMain);
      at += kid[len] + gap;
    }
    const next = { ...stack, [len]: round(at - gap + pad - stack[pos]), [wide]: round(across + 2 * pad) };
    if (next.w !== stack.w || next.h !== stack.h) put(next);
  };
  for (const s of stacks) lay(s.key);
}

// La pile sous le centre d'un élément (la plus petite), sans jamais proposer une pile qu'il contient.
export function stackUnder(el, list) {
  const own = el.type === 'stack' ? descendants(el.key, list) : new Set([el.key]);
  const c = center(boxOf(el));
  let best = null;
  for (const s of list) if (s.type === 'stack' && !own.has(s.key) && !s.style.locked && c.x >= s.x && c.x <= s.x + s.w && c.y >= s.y && c.y <= s.y + s.h && (!best || s.w * s.h < best.w * best.h)) best = s;
  return best;
}
// La boîte d'une pile neuve autour d'éléments, et son sens : celui où ils s'étalent déjà.
export function stackAround(list) {
  const c = list.map(el => center(boxOf(el)));
  const spread = axis => Math.max(...c.map(p => p[axis])) - Math.min(...c.map(p => p[axis]));
  const boxes = list.map(boxOf);
  return { dir: spread('x') > spread('y') ? 'row' : 'col', x: Math.min(...boxes.map(b => b.x)) - STACK.pad, y: Math.min(...boxes.map(b => b.y)) - STACK.pad };
}
