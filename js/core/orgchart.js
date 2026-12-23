// L'organigramme : des lignes d'une table qui désignent leur responsable (ou leur parent), posées en cartes reliées de haut en bas. Pur : les lignes viennent de js/grist/.
import { cellText } from './cards.js';
import { normalize } from './model.js';

const fold = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const LEADER = /(responsable|manager|superieur|hierarch|chef|boss|parent|n\s?\+\s?1|reports?.?to|supervis|rattach|directeur)/;
const CARD = { w: 260, h: 124 };
const [ACROSS, DOWN, STACK, INSET] = [32, 72, 20, 40];

// La colonne qui désigne la ligne au-dessus : une référence à la même table d'abord (au nom parlant de préférence), sinon une colonne de texte ou de choix au nom parlant. null : aucune.
export function leaderColumn(table) {
  const named = c => LEADER.test(fold(c.id)) || LEADER.test(fold(c.label));
  const own = table.columns.filter(c => c.base === 'Ref' && c.refTable === table.id);
  return own.find(named) ?? own[0] ?? table.columns.find(c => ['Text', 'Choice'].includes(c.base) && named(c)) ?? null;
}
// Pour chaque ligne, le numéro de la ligne au-dessus, ou null. En texte, le nom ou l'adresse écrits doivent désigner une seule ligne. `titles` : Map ligne -> nom montré sur la carte.
export function parentsOf(rows, column, { titles, emails = new Map(), refs = null }) {
  const byName = new Map();
  if (column.base !== 'Ref') for (const r of rows) for (const key of [titles.get(r.id), emails.get(r.id)].map(fold)) if (key) byName.set(key, byName.has(key) && byName.get(key) !== r.id ? null : r.id);
  const ids = new Set(rows.map(r => r.id));
  return new Map(rows.map(r => {
    const id = column.base === 'Ref' ? r[column.id] : byName.get(fold(cellText(r[column.id], column, refs)));
    return [r.id, ids.has(id) && id !== r.id ? id : null];
  }));
}
// L'arbre des lignes choisies : sous sa première personne au-dessus qui est choisie elle aussi. Une boucle est coupée à sa première ligne : rien ne se perd.
export function forest(keys, parents) {
  const chosen = new Set(keys);
  const up = new Map();
  for (const key of keys) {
    const seen = new Set([key]);
    let p = parents.get(key) ?? null;
    while (p !== null && !chosen.has(p) && !seen.has(p)) { seen.add(p); p = parents.get(p) ?? null; }
    up.set(key, p !== null && chosen.has(p) && p !== key ? p : null);
  }
  for (const key of keys) {
    const seen = new Set();
    let k = key;
    while (k !== null && !seen.has(k)) { seen.add(k); k = up.get(k); }
    if (k !== null) up.set(k, null);
  }
  const kids = new Map(keys.map(k => [k, []]));
  for (const key of keys) if (up.get(key) !== null) kids.get(up.get(key)).push(key);
  return { roots: keys.filter(k => up.get(k) === null), kids };
}
// items : [{ key, card }] -> des cartes et leurs traits. Plus de deux personnes sans équipe sous la même se suivent en colonne : l'organigramme reste lisible en largeur.
export function layOrg(items, parents, { by = '' } = {}) {
  const cards = new Map(items.map(({ key, card }) => [key, normalize({ type: 'card', ...CARD, by, ...card })]));
  const { roots, kids } = forest(items.map(i => i.key), parents);
  const lines = [];
  const join = (a, b, side) => lines.push(normalize({ type: 'line', from: cards.get(a).key, to: cards.get(b).key, color: 'gray', by, style: { route: 'elbow', end: 'none', s1: 's', s2: side } }));
  const shift = (list, dx, dy) => list.map(p => ({ ...p, x: p.x + dx, y: p.y + dy }));
  // Une branche posée à partir de (0, 0) : ses places, sa largeur, et le milieu de sa tête.
  function branch(key) {
    const below = kids.get(key);
    if (!below.length) return { w: CARD.w, head: CARD.w / 2, places: [{ key, x: 0, y: 0 }] };
    const top = CARD.h + DOWN;
    if (below.length > 2 && below.every(k => !kids.get(k).length)) {
      const x = CARD.w / 2 + INSET;
      for (const k of below) join(key, k, 'w');
      return { w: x + CARD.w, head: CARD.w / 2, places: [{ key, x: 0, y: 0 }, ...below.map((k, i) => ({ key: k, x, y: top - DOWN + STACK * 2 + i * (CARD.h + STACK) }))] };
    }
    let x = 0;
    const parts = below.map(k => { join(key, k, 'n'); const b = branch(k); const at = { ...b, x }; x += b.w + ACROSS; return at; });
    const middle = (parts[0].x + parts[0].head + parts.at(-1).x + parts.at(-1).head) / 2;
    const left = Math.min(0, middle - CARD.w / 2);
    const w = Math.max(x - ACROSS, middle + CARD.w / 2) - left;
    return { w, head: middle - left, places: [{ key, x: middle - CARD.w / 2 - left, y: 0 }, ...parts.flatMap(p => shift(p.places, p.x - left, top))] };
  }
  let x = 0;
  const places = roots.flatMap(k => { const b = branch(k); const at = shift(b.places, x, 0); x += b.w + ACROSS * 2; return at; });
  return [...lines, ...places.map(p => ({ ...cards.get(p.key), x: Math.round(p.x), y: Math.round(p.y) }))].map((el, i) => ({ ...el, z: i + 1 }));
}
