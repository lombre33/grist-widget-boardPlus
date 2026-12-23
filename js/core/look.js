// Copier la mise en forme d'un élément et l'appliquer à d'autres, comme un pinceau : l'allure seulement, jamais le texte, la taille du cadre, le lien ou les étiquettes. Pur.
import { canHoldText } from './model.js';

const TEXT = ['bold', 'italic', 'strike', 'align', 'size', 'font', 'leading', 'ink'];
const BODY = ['opacity', 'shadow', 'radius'];
const OWN = Object.freeze({ shape: ['fill', 'width', 'dash', 'stroke'], line: ['route', 'start', 'end', 'width', 'dash'], pen: ['width'], frame: ['fill'] });
const COLORLESS = ['card', 'image', 'ui', 'stack'];
const keysOf = el => new Set([...(canHoldText(el) && !['frame', 'line'].includes(el.type) ? TEXT : []), ...(['line', 'pen'].includes(el.type) ? ['opacity'] : BODY), ...(OWN[el.type] ?? []), ...(COLORLESS.includes(el.type) ? [] : ['paint'])]);
// Ce que l'on garde de l'élément copié : { type, color, style }.
export function lookOf(el) {
  const style = {};
  for (const k of keysOf(el)) style[k] = structuredClone(el.style[k]);
  return { type: el.type, color: COLORLESS.includes(el.type) ? null : el.color, style };
}
// Le changement à écrire sur `el` : seulement ce que les deux sortes ont en commun ; une valeur absente du modèle revient au réglage d'origine.
export function dress(el, look) {
  const style = {};
  for (const k of keysOf(el)) if (Object.hasOwn(look.style, k)) style[k] = structuredClone(look.style[k]);
  // La taille des lettres d'une note s'ajuste seule ; celle d'un texte fait sa hauteur : elle ne passe que d'une sorte à la même.
  if (el.type !== look.type) delete style.size;
  return { ...(look.color && !COLORLESS.includes(el.type) ? { color: look.color } : {}), style };
}
