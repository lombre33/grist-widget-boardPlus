// Trier des notes : une colonne par couleur, par auteur ou par personne chargée, ou une grille des plus votées aux moins votées. Pur : rend des places et des titres, rien n'est déplacé ici.
import { boxOf } from './geometry.js';
import { normalize, round } from './model.js';
import { COLORS } from './palette.js';
import { tagsOf } from './tags.js';

export const SORTS = Object.freeze(['color', 'author', 'who', 'tag', 'votes']);
export const canSort = el => ['note', 'card', 'shape', 'image'].includes(el.type) && !el.style.locked;
const GAP = 20;
const TALL = 6;
const place = text => text.toLocaleLowerCase();

// [{ label, list }], sans valeur à la fin. `votesOf(clé)` et `nameOf(couleur)` viennent de l'écran.
export function sortGroups(list, by, { votesOf = () => 0, nameOf = c => c } = {}) {
  const order = [...list].sort((a, b) => a.y - b.y || a.x - b.x);
  if (by === 'votes') return [{ label: '', list: order.sort((a, b) => votesOf(b.key) - votesOf(a.key)) }];
  const value = el => (by === 'color' ? el.color : by === 'author' ? el.by : by === 'tag' ? tagsOf(el)[0] ?? '' : el.style.who?.name ?? '');
  const groups = new Map();
  for (const el of order) { const v = value(el); if (!groups.has(v)) groups.set(v, []); groups.get(v).push(el); }
  const rank = v => (by === 'color' ? String(COLORS.indexOf(v)) : v ? `0${place(v)}` : '1');
  return [...groups].sort(([a], [b]) => (rank(a) < rank(b) ? -1 : 1)).map(([v, all]) => ({ label: by === 'color' ? nameOf(v) : v, none: !v, list: all }));
}
// Les places : depuis le coin haut gauche de ce qui est trié. Les titres d'un tri précédent (`style.sorted`) dans cette zone sont à retirer.
export function sortLayout(list, by, { none = '—', author = '', all = [], ...help } = {}) {
  const boxes = list.map(boxOf);
  const [x0, y0] = [Math.min(...boxes.map(b => b.x)), Math.min(...boxes.map(b => b.y))];
  const [x1, y1] = [Math.max(...boxes.map(b => b.x + b.w)), Math.max(...boxes.map(b => b.y + b.h))];
  const [w, h] = [Math.max(...list.map(el => el.w)), Math.max(...list.map(el => el.h))];
  const k = Math.max(0.05, w / 180);
  const gap = GAP * k;
  const groups = sortGroups(list, by, help);
  const titled = by !== 'votes';
  const [moves, titles] = [[], []];
  let x = x0;
  for (const g of groups) {
    const cols = titled ? Math.ceil(g.list.length / TALL) : Math.ceil(Math.sqrt(g.list.length));
    const at = i => (titled ? [Math.floor(i / TALL), i % TALL] : [i % cols, Math.floor(i / cols)]);
    g.list.forEach((el, i) => { const [c, r] = at(i); moves.push({ key: el.key, x: round(x + c * (w + gap)), y: round(y0 + r * (h + gap)) }); });
    const wide = cols * (w + gap) - gap;
    if (titled) titles.push(normalize({ type: 'text', x: round(x), y: round(y0 - 44 * k), w: wide, h: 34 * k, text: g.none ? none : g.label, by: author, style: { size: round(20 * k), bold: true, sorted: true } }));
    x += wide + gap * 2;
  }
  const old = all.filter(el => el.style.sorted && el.x >= x0 - 4 && el.x <= x1 && el.y >= y0 - 60 * k && el.y <= y1).map(el => el.key);
  return { moves, titles, old };
}
