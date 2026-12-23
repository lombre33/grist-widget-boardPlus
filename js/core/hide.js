// Cacher un élément (le bouton œil). Pour tout le monde, enregistré avec le tableau : `style.hidden` vaut true sur l'élément caché, et la clé de cet élément sur ce qu'il emporte (le contenu d'un cadre
// ou d'une pile, la branche d'un sujet). Marquer chacun évite qu'une note posée plus tard à la place d'un cadre caché disparaisse aussitôt. Pur.
import { below, heldBy } from './branch.js';
import { descendants } from './stack.js';

const isAway = el => Boolean(el?.style.hidden);
// Ce qui part avec un élément : le contenu d'un cadre ou d'une pile, la branche d'un sujet sauf ce qu'un autre parent resté visible tient aussi.
export function carried(key, list, kin) {
  const el = list.find(o => o.key === key);
  if (el.type === 'frame') return new Set([...(el.style.fold ? [] : heldBy(el, list)), ...list.filter(o => o.style.in === key).map(o => o.key)]);
  if (el.type === 'stack') { const kids = new Set(descendants(key, list)); kids.delete(key); return kids; }
  if (!kin.mind.has(key)) return new Set();
  const out = below(kin, key);
  const stays = new Set(list.filter(o => !isAway(o)).map(o => o.key));
  for (let again = true; again;) {
    again = false;
    for (const k of out) if (kin.parents.get(k).some(p => p !== key && !out.has(p) && stays.has(p))) { out.delete(k); again = true; }
  }
  return out;
}
// Les changements à écrire. Ce qui était déjà caché le reste pour son propre compte.
export function hideMoves(keys, list, kin) {
  const get = new Map(list.map(el => [el.key, el]));
  const heads = keys.filter(k => get.has(k) && !isAway(get.get(k)));
  const marks = new Map(heads.map(k => [k, true]));
  for (const k of heads) for (const kid of carried(k, list, kin)) if (!marks.has(kid) && !isAway(get.get(kid))) marks.set(kid, k);
  return [...marks].map(([key, hidden]) => ({ key, style: { hidden } }));
}
// Un élément caché par lui-même : celui dont on parle dans la liste. Sa tête retirée ou remontrée, un élément emporté compte pour lui : rien ne reste introuvable.
export function hiddenHeads(list) {
  const own = new Set(list.filter(el => el.style.hidden === true).map(el => el.key));
  return list.filter(el => isAway(el) && (own.has(el.key) || !own.has(el.style.hidden)));
}
// `keys` null : tout. Remontrer un élément remontre ce qu'il avait emporté.
export function showMoves(keys, list) {
  const wanted = keys && new Set(keys);
  return list.filter(el => isAway(el) && (!wanted || wanted.has(el.key) || wanted.has(el.style.hidden))).map(el => ({ key: el.key, style: { hidden: undefined } }));
}
// Ce qui ne se voit pas à cause de l'œil : les éléments marqués, et les traits qui y tiennent.
export function awayOf(list) {
  const out = new Set(list.filter(isAway).map(el => el.key));
  if (out.size) for (const el of list) if (el.type === 'line' && (out.has(el.from) || out.has(el.to))) out.add(el.key);
  return out;
}
