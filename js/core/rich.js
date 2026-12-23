// Mettre en forme quelques mots d'un texte : gras, italique, barré, couleur, lien. Le texte reste du texte simple (il se fusionne, se cherche et se lit dans Grist tel quel) ; la mise en forme
// est à côté, dans `style.spans` : [{ a, z, b, i, s, c, u }], du signe `a` au signe `z` exclu. Elle suit chaque changement du texte, d'où qu'il vienne. Pur.
import { edits } from './textmerge.js';
import { PALETTE } from './palette.js';

export const MARKS = Object.freeze(['b', 'i', 's', 'c', 'u']);
const MOST = 200;
const URL_OK = /^(https?:\/\/|mailto:)\S+$/i;
const good = { b: v => v === true, i: v => v === true, s: v => v === true, c: v => typeof v === 'string' && Object.hasOwn(PALETTE, v), u: v => typeof v === 'string' && v.length < 2000 && URL_OK.test(v) };
const lookOf = span => { const out = {}; for (const k of MARKS) if (good[k](span[k])) out[k] = span[k]; return Object.keys(out).length ? out : null; };
const key = look => (look ? MARKS.map(k => look[k] ?? '').join('|') : '');

// Un relevé signe par signe : l'allure de chacun, ou null.
function toCells(spans, length) {
  const cells = new Array(length).fill(null);
  for (const span of (Array.isArray(spans) ? spans : []).slice(0, MOST)) {
    if (!span || !Number.isInteger(span.a) || !Number.isInteger(span.z)) continue;
    const look = lookOf(span);
    if (look) for (let i = Math.max(0, span.a); i < Math.min(length, span.z); i++) cells[i] = cells[i] ? { ...cells[i], ...look } : look;
  }
  return cells;
}
function toSpans(cells) {
  const out = [];
  let last = '';
  cells.forEach((look, i) => { const k = key(look); if (k && k === last) out.at(-1).z = i + 1; else if (k) out.push({ a: i, z: i + 1, ...look }); last = k; });
  return out.length ? out.slice(0, MOST) : undefined;
}
export const spansOf = (spans, length) => toSpans(toCells(spans, length)) ?? [];

// Le texte découpé selon son allure, de `from` à `to` : [{ from, to, text, b, i, s, c, u }].
export function piecesOf(text, spans, from = 0, to = text.length) {
  const out = [];
  let at = from;
  for (const s of spansOf(spans, text.length)) {
    if (s.z <= from || s.a >= to) continue;
    const [a, z] = [Math.max(from, s.a), Math.min(to, s.z)];
    if (a > at) out.push({ from: at, to: a, text: text.slice(at, a) });
    out.push({ ...lookOf(s), from: a, to: z, text: text.slice(a, z) });
    at = z;
  }
  if (at < to) out.push({ from: at, to, text: text.slice(at, to) });
  return out;
}
// Toute la plage porte-t-elle cette marque ? Les blancs ne comptent pas.
export const wears = (text, spans, from, to, mark) => { const parts = piecesOf(text, spans, from, to).filter(p => p.text.trim()); return parts.length > 0 && parts.every(p => p[mark] !== undefined && p[mark] === parts[0][mark]) ? parts[0][mark] : undefined; };
// Poser une marque sur une plage, ou l'y retirer (`value` vide).
export function dressed(spans, length, from, to, mark, value) {
  const cells = toCells(spans, length);
  for (let i = Math.max(0, from); i < Math.min(length, to); i++) { const { [mark]: old, ...rest } = cells[i] ?? {}; cells[i] = lookOf({ ...rest, ...(value ? { [mark]: value } : {}) }); }
  return toSpans(cells);
}
// Le texte a changé : ce qui est tapé dans un mot, ou juste à sa suite, prend son allure ; un lien, lui, ne s'allonge que de l'intérieur.
function shifted(cells, before, after) {
  const out = [];
  let at = 0;
  for (const e of edits(before, after)) {
    for (; at < e.from; at++) out.push(cells[at]);
    const from = e.to > e.from ? cells[e.from] : cells[e.from - 1] ?? null;
    const next = cells[e.to] ?? null;
    const { u, ...rest } = from ?? {};
    const look = u && u !== next?.u && e.to === e.from ? lookOf(rest) : from;
    for (let i = 0; i < e.text.length; i++) out.push(look);
    at = e.to;
  }
  for (; at < before.length; at++) out.push(cells[at]);
  return out;
}
export const followed = (spans, before, after) => (spans === undefined ? undefined : toSpans(shifted(toCells(spans, before.length), before, after)));
// Deux personnes ont touché au même texte : { text, style } de chacune, et le texte réuni. Celle qui n'a pas touché à l'allure suit l'autre ; sinon les deux s'ajoutent.
export function mergeSpans(base, local, remote, text) {
  const spans = [base, local, remote].map(x => x.style?.spans);
  if (spans.every(x => x === undefined)) return undefined;
  const same = (x, y) => JSON.stringify(x ?? null) === JSON.stringify(y ?? null);
  const [mine, theirs] = [followed(spans[1] ?? [], local.text, text), followed(spans[2] ?? [], remote.text, text)];
  if (same(followed(spans[0] ?? [], base.text, local.text), toSpans(toCells(spans[1], local.text.length)))) return theirs;
  if (same(followed(spans[0] ?? [], base.text, remote.text), toSpans(toCells(spans[2], remote.text.length)))) return mine;
  const [a, b] = [toCells(mine, text.length), toCells(theirs, text.length)];
  return toSpans(a.map((look, i) => (look || b[i] ? { ...b[i], ...look } : null)));
}
// La largeur d'un passage, chaque morceau mesuré dans sa graisse.
export function widthIn(text, spans, size, measure, bold) {
  const all = piecesOf(text, spans);
  return (from, to) => { let w = 0; for (const p of all) if (p.to > from && p.from < to) w += measure(text.slice(Math.max(from, p.from), Math.min(to, p.to)), size, Boolean(bold || p.b)); return w; };
}
