// JSON Canvas (.canvas) : le format ouvert des canevas d'Obsidian, lu aussi par d'autres outils de notes. https://jsoncanvas.org/spec/1.0/
import { safeUrl } from '../clipboard.js';
import { linePath, sideToward } from '../geometry.js';
import { newKey, normalize } from '../model.js';
import { PALETTE } from '../palette.js';
import { linkCard } from '../video.js';
import { linkOf, paintOf, Tally } from './common.js';

const NUMBERED = { 1: 'red', 2: 'orange', 3: 'yellow', 4: 'green', 5: 'blue', 6: 'purple' };
const colorOf = c => NUMBERED[c] ?? (c ? paintOf(c).color : null);
const SIDES = { top: 'n', right: 'e', bottom: 's', left: 'w' };
const BACK = { n: 'top', e: 'right', s: 'bottom', w: 'left' };
export const isCanvas = doc => Boolean(doc) && typeof doc === 'object' && !doc.elements && (Array.isArray(doc.nodes) || Array.isArray(doc.edges)) && (doc.nodes ?? []).every(n => ['text', 'file', 'link', 'group'].includes(n?.type));
export function fromCanvas(doc) {
  if (!isCanvas(doc)) return null;
  const tally = new Tally();
  const keys = new Map();
  const nodes = (doc.nodes ?? []).map(n => {
    const box = { key: newKey(), x: n.x, y: n.y, w: n.width, h: n.height, color: colorOf(n.color) ?? 'gray' };
    keys.set(n.id, box.key);
    if (n.type === 'group') return normalize({ ...box, type: 'frame', text: n.label ?? '' });
    const url = n.type === 'link' && safeUrl(n.url);
    if (url) return normalize({ ...box, ...linkCard(url), w: n.width, h: n.height });
    if (n.type === 'file') tally.skip('files'); // le fichier est dans le coffre de la personne : seul son nom vient
    return normalize({ ...box, type: 'shape', text: n.type === 'text' ? n.text : String(n.file ?? n.url ?? '').split('/').pop(), style: { shape: 'round', fill: n.color ? 'soft' : 'paper', align: 'left', size: 14 } });
  });
  const lines = (doc.edges ?? []).filter(e => keys.has(e.fromNode) && keys.has(e.toNode)).map(e => normalize({ key: newKey(), type: 'line', from: keys.get(e.fromNode), to: keys.get(e.toNode), text: e.label ?? '', color: colorOf(e.color) ?? 'gray', style: { route: 'curve', s1: SIDES[e.fromSide], s2: SIDES[e.toSide], start: e.fromEnd === 'arrow' ? 'arrow' : 'none', end: e.toEnd === 'none' ? 'none' : 'arrow' } }));
  return { elements: [...nodes.filter(n => n.type === 'frame'), ...lines, ...nodes.filter(n => n.type !== 'frame')].map((el, i) => ({ ...el, z: i + 1 })), images: [], ignored: tally.ignored };
}
export function toCanvas(elements, { get, textOf = el => el.text }) {
  const r = v => Math.round(v);
  const color = el => (el.color === 'gray' ? {} : { color: Object.keys(NUMBERED).find(k => NUMBERED[k] === el.color) ?? PALETTE[el.color]?.strong });
  const nodes = elements.filter(el => !['line', 'pen', 'stack', 'icon', 'image'].includes(el.type)).sort((a, b) => (b.type === 'frame') - (a.type === 'frame') || a.z - b.z).map(el => {
    const base = { id: el.key, x: r(el.x), y: r(el.y), width: Math.max(1, r(el.w)), height: Math.max(1, r(el.h)), ...color(el) };
    if (el.type === 'frame') return { ...base, type: 'group', label: el.text };
    return el.type === 'card' && linkOf(el) ? { ...base, type: 'link', url: linkOf(el) } : { ...base, type: 'text', text: `${textOf(el)}${linkOf(el) ? `\n\n${linkOf(el)}` : ''}` };
  });
  const known = new Set(nodes.map(n => n.id));
  const side = (el, end, other) => { const p = linePath(el, get); return BACK[el.style[end === 'from' ? 's1' : 's2'] ?? sideToward(get(el[end]), p[other])]; };
  const edges = elements.filter(el => el.type === 'line' && known.has(el.from) && known.has(el.to)).map(el => ({ id: el.key, fromNode: el.from, fromSide: side(el, 'from', 'end'), toNode: el.to, toSide: side(el, 'to', 'start'), fromEnd: (el.style.start ?? 'none') === 'none' ? 'none' : 'arrow', toEnd: el.style.end === 'none' ? 'none' : 'arrow', ...color(el), ...(el.text ? { label: el.text } : {}) }));
  return JSON.stringify({ nodes, edges }, null, 2);
}
