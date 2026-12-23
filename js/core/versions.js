// Les versions d'un tableau : une photographie de ses éléments, la relire, dire ce que la restaurer changerait. Pur. Les images n'y sont pas copiées : elles ne quittent jamais `Board_Images`.
import { normalize, same } from './model.js';

const FORMAT = 1;
export const pack = list => JSON.stringify({ v: FORMAT, elements: list });
// Les éléments d'une version, ou null si elle ne se lit pas (écrite à la main, abîmée, ou d'un format plus récent).
export function unpack(text) {
  let doc;
  try { doc = JSON.parse(text); } catch (error) { return null; }
  if (doc?.v !== FORMAT || !Array.isArray(doc.elements)) return null;
  return doc.elements.filter(el => el && typeof el === 'object' && el.key).map(normalize);
}
// Ce que restaurer `then` ferait au tableau `now` : combien d'éléments reviennent, partent ou changent.
export function compare(now, then) {
  const here = new Map(now.map(el => [el.key, el]));
  const there = new Set(then.map(el => el.key));
  return { back: then.filter(el => !here.has(el.key)).length, gone: now.filter(el => !there.has(el.key)).length, changed: then.filter(el => here.has(el.key) && !same(here.get(el.key), el)).length };
}
// Remet le tableau dans l'état de la version, en une seule étape d'annulation. Ce qui n'a pas changé n'est pas touché.
export function restore(store, then) {
  store.run(() => {
    const there = new Set(then.map(el => el.key));
    const gone = store.list().filter(el => !there.has(el.key)).map(el => el.key);
    if (gone.length) store.remove(gone);
    const moved = then.filter(el => !same(store.get(el.key), el));
    if (moved.length) store.addAll(moved, { back: true });
  });
}
