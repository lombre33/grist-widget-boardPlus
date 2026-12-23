// Ce qui suit un geste, dans la même étape d'annulation : la hauteur d'un texte, les piles qui se rangent, les copies d'un composant qui suivent leur modèle, le trait d'un sujet passé de l'autre côté. Pur.
import { canon, same } from './model.js';
import { adopt, propagate } from './components.js';
import { turned } from './branch.js';
import { layoutStacks, stackUnder } from './stack.js';

const TEXTUAL = ['size', 'bold', 'italic', 'font', 'leading'];
// Une copie de composant entre dans une pile par sa racine, si elle n'en a qu'une ; ses morceaux du dedans restent entre eux.
function joins(el, list) {
  if (el.style.locked) return false;
  if (!el.style.unit) return true;
  const unit = list.filter(o => o.style.unit === el.style.unit);
  const roots = unit.filter(o => !unit.some(p => p.key === o.style.pile));
  return roots.length === 1 && roots[0].key === el.key;
}
// before : Map clé -> élément d'avant (null : il n'existait pas), ce que le geste a touché. els : Map des éléments d'après. Rend une Map clé -> élément (null : à retirer) à appliquer en plus.
export function settle(before, els, { textHeight = null } = {}) {
  const out = new Map();
  const live = new Map(els);
  const put = el => { live.set(el.key, el); out.set(el.key, el); };
  const drop = key => { live.delete(key); out.set(key, null); };
  const restyled = [...before].filter(([key, was]) => { const now = live.get(key); return was && now?.type === 'text' && (now.text !== was.text || now.w !== was.w || TEXTUAL.some(k => !same(now.style[k], was.style[k]))); });
  if (textHeight) for (const [key] of restyled) { const el = live.get(key); const h = textHeight(el); if (Math.abs(h - el.h) > 0.5) put({ ...el, h }); }

  let special = false;
  for (const el of live.values()) if (el.type === 'stack' || el.style.master || el.style.pile) { special = true; break; }
  if (special) {
    const list = [...live.values()];
    for (const [key, was] of before) {
      const el = live.get(key);
      if (!el || el.type === 'line' || el.type === 'frame') continue;
      const parent = el.style.pile;
      const parentMoved = parent && before.has(parent);
      if (parent && !live.has(parent)) { put({ ...el, style: canon({ ...el.style, pile: undefined }) }); continue; }
      // Déplacé ou posé par la personne, sans sa pile : il entre dans la pile où il est lâché, ou sort de la sienne.
      if ((was && was.x === el.x && was.y === el.y) || parentMoved || (!was && parent)) continue;
      const host = joins(el, list) ? stackUnder(el, list)?.key : parent;
      if (host && host !== parent && el.style.use && [live.get(host).style.master, live.get(host).style.use].includes(el.style.use)) continue; // une copie n'entre jamais dans son propre composant
      if (host && before.has(host)) continue; // la pile a bougé (ou est née) avec lui : rien n'a changé entre eux
      if (host !== parent) put({ ...el, z: host ? Math.max(el.z, live.get(host).z + 0.5) : el.z, style: canon({ ...el.style, pile: host }) });
    }
    const past = key => (before.has(key) ? before.get(key) : els.get(key) ?? null);
    layoutStacks(live, put, past);
    adopt([...before.keys()], live, put);
    const ids = new Set();
    const touched = new Set([...before.keys(), ...out.keys()]);
    for (const key of touched) for (const el of [past(key), live.get(key)]) if (el?.style.master) ids.add(el.style.master);
    if (ids.size) {
      const everyone = new Set([...els.keys(), ...before.keys()]);
      const laid = new Map(live);
      propagate(ids, id => [...everyone].map(past).filter(el => el?.style.master === id), live, put, drop);
      layoutStacks(live, put, key => laid.get(key));
    }
  }
  for (const line of turned(before, live)) put(line);
  for (const [key, el] of out) if (same(el, els.get(key) ?? null)) out.delete(key);
  return out;
}
