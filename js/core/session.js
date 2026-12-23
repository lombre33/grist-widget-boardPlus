// Écrire en privé, écrire sans nom : deux réglages du tableau, les mêmes pour tous. Pur.
// En privé, ce qui s'écrit porte la marque de la séance (`style.veil`) ; chacun reconnaît les siens par une liste gardée chez lui, jamais dans le document : rien n'y dit qui a écrit quoi.
import { canon } from './model.js';

export const VEILED = Object.freeze(['note', 'text', 'shape']);
export const HIDDEN = '• • •';
// Un élément neuf : marqué en séance privée, sans auteur en mode anonyme. Une copie perd la marque d'une séance d'avant.
export function born(el, { private: open = null, anonymous = false } = {}) {
  const veil = open?.id && VEILED.includes(el.type) ? open.id : undefined;
  if (el.style.veil === veil && !(anonymous && el.by)) return el;
  return { ...el, by: anonymous ? '' : el.by, style: canon({ ...el.style, veil }) };
}
// Caché à cette personne : écrit pendant la séance en cours, et pas par elle. `mine` : les clés qu'elle a écrites.
export const veils = (el, settings, mine) => Boolean(settings?.private?.id && el?.style.veil === settings.private.id && !mine.has(el.key));
// Ce que les autres en voient : sa place, sa taille et sa couleur.
export const veil = el => ({ ...el, text: HIDDEN, by: '', link: null, style: canon({ ...el.style, who: undefined, tags: undefined, marks: undefined, name: undefined, strike: undefined, spans: undefined }) });
