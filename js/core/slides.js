// Les écrans d'une présentation : l'ordre de lecture des cadres, ou celui que l'on a choisi (`style.order`), sans ceux que l'on passe (`style.skip`). Pur.
import { readingOrder } from './geometry.js';

const rank = el => (Number.isFinite(el.style.order) ? el.style.order : Infinity);
// Un cadre créé après coup n'a pas de rang : il vient à la suite, dans l'ordre de lecture.
export const slidesOf = frames => readingOrder(frames).map((el, i) => ({ el, i })).sort((a, b) => (rank(a.el) === rank(b.el) ? a.i - b.i : rank(a.el) - rank(b.el))).map(x => x.el);
export const shownSlides = frames => slidesOf(frames).filter(el => !el.style.skip);
// Avancer ou reculer un cadre : tous reçoivent leur rang, pour que l'ordre soit le même chez tout le monde.
export function moveSlide(frames, key, step) {
  const list = slidesOf(frames);
  const from = list.findIndex(el => el.key === key);
  const to = from + step;
  if (from < 0 || to < 0 || to >= list.length) return [];
  list.splice(to, 0, ...list.splice(from, 1));
  return list.map((el, i) => ({ key: el.key, style: { order: i + 1 } })).filter(m => frames.find(f => f.key === m.key).style.order !== m.style.order);
}
export const notesOf = el => (typeof el?.style.notes === 'string' ? el.style.notes : '');
