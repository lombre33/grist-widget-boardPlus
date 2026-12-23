// Les étiquettes et les icônes d'un élément : des mots libres (`style.tags`) et de petits repères (`style.marks`), les mêmes idées que dans XMind ou Klaxoon. Pur.
// Ce qu'un tableau en porte se compte, se trie et se filtre ; le filtre estompe le reste sur un seul écran, rien n'est enregistré.
import { colorFor, PALETTE } from './palette.js';
import { glyph } from './glyphs.js';

export const TAG_MAX = 40;
const MOST = 12;
export const MARKS = Object.freeze({
  p1: { color: 'red', sign: '1' }, p2: { color: 'orange', sign: '2' }, p3: { color: 'blue', sign: '3' }, done: { color: 'green', glyph: 'check' }, doing: { color: 'orange', glyph: 'clock' }, stop: { color: 'red', glyph: 'close' },
  flag: { color: 'red', glyph: 'flag' }, star: { color: 'orange', glyph: 'star' }, heart: { color: 'pink', glyph: 'heart' }, ask: { color: 'purple', sign: '?' }, risk: { color: 'red', sign: '!' }, idea: { color: 'purple', glyph: 'bolt' },
});
export const canTag = el => ['note', 'shape', 'text', 'image', 'card'].includes(el?.type);
const clean = value => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, TAG_MAX);
const same = (a, b) => a.toLocaleLowerCase() === b.toLocaleLowerCase();
export const tagsOf = el => (Array.isArray(el?.style.tags) ? [...new Set(el.style.tags.filter(x => typeof x === 'string').map(clean).filter(Boolean))].slice(0, MOST) : []);
export const marksOf = el => (Array.isArray(el?.style.marks) ? Object.keys(MARKS).filter(m => el.style.marks.includes(m)) : []);
// Mettre ou retirer une valeur sur un élément : le changement de style, prêt pour le tableau. Une étiquette déjà écrite autrement (majuscules) garde sa première écriture.
const patch = (key, list) => ({ style: { [key]: list.length ? list : undefined } });
export function tagged(el, value, on) {
  const name = clean(value);
  const rest = tagsOf(el).filter(x => !same(x, name));
  return patch('tags', on && name ? [...rest, name].slice(0, MOST) : rest);
}
// Les trois priorités s'excluent, l'avancement aussi : poser l'une retire les autres.
const SETS = [['p1', 'p2', 'p3'], ['done', 'doing', 'stop']];
export function marked(el, mark, on) {
  const rivals = SETS.find(s => s.includes(mark)) ?? [mark];
  return patch('marks', [...marksOf(el).filter(m => !rivals.includes(m)), ...(on ? [mark] : [])]);
}

// ---------- compter et filtrer ----------
// Ce qu'un élément porte, en clés : « tag:Urgent », « mark:p1 », « who:Zoé ».
export const keysOf = el => [...tagsOf(el).map(x => `tag:${x.toLocaleLowerCase()}`), ...marksOf(el).map(x => `mark:${x}`), ...(typeof el.style.who?.name === 'string' && el.style.who.name ? [`who:${el.style.who.name.toLocaleLowerCase()}`] : [])];
// [{ key, kind, label, n }], les étiquettes d'abord, puis les icônes et les personnes ; dans chaque sorte, l'ordre des noms.
export function countsOf(list) {
  const out = new Map();
  const add = (kind, label) => { const key = `${kind}:${kind === 'mark' ? label : label.toLocaleLowerCase()}`; const x = out.get(key) ?? { key, kind, label, n: 0 }; x.n++; out.set(key, x); };
  for (const el of list) {
    for (const x of tagsOf(el)) add('tag', x);
    for (const x of marksOf(el)) add('mark', x);
    if (typeof el.style.who?.name === 'string' && el.style.who.name) add('who', el.style.who.name);
  }
  const [kinds, marks] = [['tag', 'mark', 'who'], Object.keys(MARKS)];
  return [...out.values()].sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind) || (a.kind === 'mark' ? marks.indexOf(a.label) - marks.indexOf(b.label) : a.label.localeCompare(b.label)));
}
// Un élément passe s'il porte l'une des valeurs choisies de chaque sorte : (Urgent ou RH) et (Zoé).
export function passes(el, filter) {
  const has = new Set(keysOf(el));
  const kinds = new Map();
  for (const key of filter) { const kind = key.split(':')[0]; kinds.set(kind, Boolean(kinds.get(kind)) || has.has(key)); }
  return [...kinds.values()].every(Boolean);
}
// Estompé par le filtre ? Un cadre jamais ; un connecteur, quand l'un de ses bouts l'est.
export function dims(el, filter, get) {
  if (!filter?.size || el.type === 'frame') return false;
  if (el.type === 'line') return [el.from, el.to].some(k => { const o = k && get(k); return o && dims(o, filter, get); });
  return !passes(el, filter);
}

// ---------- la place, commune à l'écran et à l'export ----------
export const CHIP = Object.freeze({ h: 18, size: 11, gap: 4, x: 8, mark: 20 });
// Les étiquettes qui tiennent sur le bord bas, et combien il en reste : { chips: [{ text, x, w, color }], rest }.
export function chipsOf(el, measure) {
  const all = tagsOf(el);
  const chips = [];
  let x = CHIP.x;
  for (const text of all) {
    const w = Math.min(150, Math.ceil(measure(text, CHIP.size, true)) + 14);
    if (chips.length && x + w > el.w - (chips.length < all.length - 1 ? 34 : 8)) break;
    chips.push({ text, x, w, color: colorFor(text.toLocaleLowerCase()) });
    x += w + CHIP.gap;
  }
  return { chips, rest: all.length - chips.length, end: x };
}
export const marksAt = el => (el.style.who?.name ? 26 : 2);
export function drawTags(el, { esc, measure, cut }) {
  if (!canTag(el)) return '';
  const { chips, rest, end } = chipsOf(el, measure);
  const y = el.h - CHIP.h / 2;
  const word = (x, top, text, fill, more = '') => `<text x="${x}" y="${top}" font-size="${CHIP.size}" font-weight="700" fill="${fill}"${more}>${esc(text)}</text>`;
  const parts = chips.map(c => `<rect x="${c.x}" y="${y}" width="${c.w}" height="${CHIP.h}" rx="9" fill="${PALETTE[c.color].strong}" stroke="#ffffff"/>${word(c.x + 7, y + 13, cut(c.text, c.w - 13, CHIP.size, measure, true), '#ffffff')}`);
  if (rest > 0) parts.push(word(end, y + 13, `+${rest}`, '#4c5561'));
  marksOf(el).forEach((name, i) => {
    const m = MARKS[name];
    const x = marksAt(el) + i * 22;
    parts.push(`<circle cx="${x + 10}" cy="0" r="10" fill="${PALETTE[m.color].strong}" stroke="#ffffff"/>${m.sign ? word(x + 10, 4, m.sign, '#ffffff', ' text-anchor="middle"') : `<path d="${glyph(m.glyph)}" transform="translate(${x + 4} -6) scale(0.5)" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`}`);
  });
  return parts.join('');
}
