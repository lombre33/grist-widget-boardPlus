// Ce que partagent les lecteurs et les écrivains des autres tableaux blancs (js/core/foreign/) : couleurs, texte riche, pages en cadres, pièces recomposées. Un lecteur rend
// { elements, images: [{ key, data }], ignored: { sorte: nombre } }, ou null quand le fichier n'est pas de son format ; un écrivain rend un texte ou des octets.
import { nearestColor } from '../excalidraw.js';
import { newKey, normalize } from '../model.js';
import { INK, PALETTE } from '../palette.js';
import { estimate, LINE } from '../textfit.js';
import { union } from '../geometry.js';
import { unescapeXml } from '../xml.js';

export const MOST = 5000; // éléments gardés d'un fichier : au-delà, le tableau ne se manie plus
const channels = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
// Une couleur écrite de toutes les façons courantes, en #rrggbb, ou '' quand il n'y en a pas.
export function hexOf(value) {
  const v = String(value ?? '').trim().toLowerCase();
  const long = /#([0-9a-f]{6})\b/.exec(v)?.[1];
  if (long) return `#${long}`;
  const short = /#([0-9a-f]{3})\b/.exec(v)?.[1];
  if (short) return `#${[...short].map(c => c + c).join('')}`;
  const rgb = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(v);
  return rgb ? `#${rgb.slice(1).map(n => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join('')}` : /^[0-9a-f]{6}$/.test(v) ? `#${v}` : '';
}
const light = hex => { const [r, g, b] = channels(hex); return (r * 299 + g * 587 + b * 114) / 255000; };
const hued = hex => Boolean(hex) && nearestColor(hex) !== 'gray';
// La couleur et le remplissage les plus proches dans la palette du tableau. Un fond foncé devient plein (son texte est alors blanc), un fond blanc reste papier.
export function paintOf(fill, stroke) {
  const [f, s] = [hexOf(fill), hexOf(stroke)];
  return { color: nearestColor(hued(f) ? f : hued(s) && (!f || light(f) > 0.93) ? s : f || s || INK), fill: !f ? 'none' : light(f) > 0.96 && !hued(f) ? 'paper' : light(f) < 0.52 ? 'solid' : 'soft' };
}
// Les couleurs d'un élément, à écrire ailleurs : { fill ('' : aucun), stroke ('' : aucun), ink }.
export function colorsOf(el) {
  const p = PALETTE[el.color] ?? PALETTE.gray;
  const own = hexOf(el.style.paint);
  if (el.type === 'note') return { fill: own || p.soft, stroke: '', ink: INK };
  if (el.type === 'text') return { fill: '', stroke: '', ink: hexOf(el.style.ink) || (el.color === 'gray' ? INK : p.strong) };
  if (el.type === 'frame') return { fill: '#f7f8fa', stroke: p.strong, ink: p.strong };
  if (el.type !== 'shape') return { fill: '#ffffff', stroke: p.strong, ink: INK };
  const fill = { none: '', soft: own || p.soft, solid: own || p.strong }[el.style.fill ?? 'paper'] ?? '#ffffff';
  return { fill, stroke: el.style.width === 0 ? '' : own || p.strong, ink: hexOf(el.style.ink) || (el.style.fill === 'solid' ? '#ffffff' : INK) };
}
// Le texte d'un fragment HTML tel que les outils l'écrivent, sans exiger qu'il soit bien formé.
export function richText(html) {
  const text = String(html ?? '').slice(0, 200000);
  if (!/[<&]/.test(text)) return text.trim();
  return unescapeXml(text.replace(/<(style|script)\b[^<]*<\/\1>/gi, '').replace(/<br\s*\/?>/gi, '\n').replace(/<li\b[^<>]*>/gi, '\ue000• ').replace(/<\/?(?:p|div|li|ul|ol|h[1-6]|tr|table|blockquote|hr)\b[^<>]*>/gi, '\ue000').replace(/<\/?[a-z][^<>]*>/gi, ''))
    .replace(/\s*\ue000[\s\ue000]*/g, '\n').replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').trim();
}
export const widest = (text, size, bold) => Math.max(0, ...text.split('\n').map(l => estimate(l, size, bold)));
// Un texte libre, à la largeur de sa plus longue ligne ; (x, y) : le haut, au bord que dit `align`.
export function label(text, { x, y, size = 14, align = 'left', max = 600, ...more }) {
  const w = Math.min(max, Math.max(30, widest(text, size, more.style?.bold) + 12));
  const lines = text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil((estimate(l, size, more.style?.bold) + 1) / w)), 0);
  return normalize({ ...more, key: newKey(), type: 'text', x: x - (align === 'center' ? w / 2 : align === 'right' ? w : 0), y, w, h: lines * size * LINE + 4, text, style: { ...more.style, size, align } });
}
// Plusieurs pages : un cadre par page, côte à côte, au nom de la page. Une seule : ses éléments, tels quels.
export function paged(pages) {
  const full = pages.filter(p => p.elements.length);
  if (full.length < 2) return stacked(full.flatMap(p => p.elements));
  let x = 0;
  return stacked(full.flatMap(({ name, elements }) => {
    const u = extent(elements);
    const frame = normalize({ key: newKey(), type: 'frame', x, y: 0, w: u.w + 80, h: u.h + 80, text: name, color: 'gray' });
    const moved = elements.map(el => moveBy(el, x + 40 - u.x, 40 - u.y));
    x += frame.w + 80;
    return [frame, ...moved];
  }));
}
export const moveBy = (el, dx, dy) => normalize({ ...el, x: el.x + dx, y: el.y + dy, style: { ...el.style, ...Object.fromEntries(['p1', 'p2'].filter(k => el.style[k]).map(k => [k, [el.style[k][0] + dx, el.style[k][1] + dy]])) } });
export function extent(elements) {
  const boxes = elements.flatMap(el => (el.type !== 'line' ? [el] : [el.style.p1, el.style.p2].filter(Boolean).map(([x, y]) => ({ x, y, w: 1, h: 1 }))));
  return union(boxes) ?? { x: 0, y: 0, w: 1, h: 1 };
}
const stacked = list => list.slice(0, MOST).map((el, i) => ({ ...el, z: i + 1 }));
// Un seul morceau n'est pas un groupe.
export function groupUp(elements) {
  const count = new Map();
  for (const el of elements) if (el.group) count.set(el.group, (count.get(el.group) ?? 0) + 1);
  return elements.map(el => (count.get(el.group) === 1 ? { ...el, group: '' } : el));
}
export class Tally { constructor() { this.ignored = {}; } skip(kind, n = 1) { if (n) this.ignored[kind] = (this.ignored[kind] ?? 0) + n; } }
export const base64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
export const unbase64 = text => Uint8Array.from(atob(text.replace(/\s+/g, '')), c => c.charCodeAt(0));
export const utf8 = text => new TextEncoder().encode(text);
// Le bout d'un connecteur vu comme un point de son élément, de 0 à 1 : le milieu d'un côté.
export const SPOTS = Object.freeze({ n: [0.5, 0], e: [1, 0.5], s: [0.5, 1], w: [0, 0.5] });
export function sideAt(x, y) { if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined; const d = { w: x, e: 1 - x, n: y, s: 1 - y }; const side = Object.keys(d).sort((a, b) => d[a] - d[b])[0]; return Math.abs(d[side]) < 0.02 ? side : undefined; }
// ctx, pour écrire : { get(clé), textOf(él), imageOf(él), sizeOf(él), name }. Le lien web d'un élément, ou ''.
export const linkOf = el => (el.link?.kind === 'url' ? el.link.url : '');
// La taille d'écriture, quand l'écran ne la donne pas.
export const sizeIn = el => el.style.size ?? { text: 20, line: 12 }[el.type] ?? 14;
