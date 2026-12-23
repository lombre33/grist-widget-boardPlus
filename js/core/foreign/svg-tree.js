// Un SVG quelconque, mis à plat : ses tracés, ses textes et ses images, à leur place et avec leurs couleurs. Rien n'en est exécuté ni appelé : ni script, ni adresse, ni police.
import { kid, parseXml, rawText } from '../xml.js';
import { hexOf } from './common.js';
import { apply, matrixOf, numbers, readPath, scaleOf, times, IDENTITY } from './svg-shapes.js';

const MOST = 60000;
const NAMED = { black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00', orange: '#ffa500', purple: '#800080', pink: '#ffc0cb', gray: '#808080', grey: '#808080', silver: '#c0c0c0', navy: '#000080', teal: '#008080', lime: '#00ff00', aqua: '#00ffff', cyan: '#00ffff', magenta: '#ff00ff', fuchsia: '#ff00ff', maroon: '#800000', olive: '#808000', brown: '#a52a2a', gold: '#ffd700', lightgray: '#d3d3d3', lightgrey: '#d3d3d3', darkgray: '#a9a9a9', dimgray: '#696969', whitesmoke: '#f5f5f5', lightblue: '#add8e6', steelblue: '#4682b4', tomato: '#ff6347', coral: '#ff7f50', salmon: '#fa8072', indigo: '#4b0082', violet: '#ee82ee', beige: '#f5f5dc', ivory: '#fffff0', lightyellow: '#ffffe0', lightgreen: '#90ee90', darkgreen: '#006400', darkblue: '#00008b', darkred: '#8b0000' };
const INHERITED = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'fill-opacity', 'stroke-opacity', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'color', 'visibility', 'marker-start', 'marker-end'];
const OWN = ['opacity', 'display'];
const declared = text => Object.fromEntries(String(text ?? '').replace(/\/\*[\s\S]*?\*\//g, '').split(';').map(p => { const at = p.indexOf(':'); return at > 0 ? [p.slice(0, at).trim().toLowerCase(), p.slice(at + 1).replace(/!important/, '').trim()] : null; }).filter(Boolean));
// La feuille de style : les sélecteurs simples (une balise, une classe, un identifiant), les seuls qu'écrivent les outils de dessin.
function sheetOf(root) {
  const rules = [];
  const look = n => { for (const c of n.children) if (typeof c === 'object') { if (c.name === 'style') for (const [, heads, body] of rawText(c).replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}@]+)\{([^{}]*)\}/g)) { for (const s of heads.split(',')) { const m = /(?:^|[\s>])(\w+)?(?:([.#])([\w-]+))?$/.exec(s.trim()); if (m && (m[1] || m[3])) rules.push([m[1], m[2], m[3], declared(body)]); } } else look(c); } };
  look(root);
  return node => { const classes = (node.attrs.class ?? '').split(/\s+/); const out = {}; for (const [tag, sign, name, body] of rules) if ((!tag || tag === node.name) && (!sign || (sign === '#' ? node.attrs.id === name : classes.includes(name)))) Object.assign(out, body); return out; };
}
const len = (v, base = 0) => { const n = parseFloat(v); return Number.isFinite(n) ? (/%\s*$/.test(v) ? n * base / 100 : /em\s*$/.test(v) ? n * 16 : n * (/pt\s*$/.test(v) ? 4 / 3 : 1)) : 0; };

// Rend { marks, outside } ; une marque : { k: 'path' | 'text' | 'image' | 'gap', … }. `outside` : les images appelées par une adresse, jamais suivies.
export function flatten(source) {
  const root = parseXml(source);
  if (root.name !== 'svg') return null;
  const ids = new Map();
  const index = n => { if (n.attrs.id && !ids.has(n.attrs.id)) ids.set(n.attrs.id, n); for (const c of n.children) if (typeof c === 'object') index(c); };
  index(root);
  const css = sheetOf(root);
  const marks = [];
  let [outside, budget] = [0, MOST];
  const target = v => ids.get(/#([^)"']+)/.exec(v ?? '')?.[1]);
  function color(value, st) {
    const v = String(value ?? '').trim();
    if (!v || v === 'none' || v === 'transparent') return '';
    if (v === 'currentColor') return color(st.color ?? '#000000', {});
    // Un dégradé devient sa première couleur ; un motif, un gris.
    if (v.startsWith('url(')) { let g = target(v); for (let i = 0; g && i < 5 && !kid(g, 'stop'); i++) g = target(g.attrs.href); const stop = kid(g, 'stop'); return stop ? color(stop.attrs['stop-color'] ?? declared(stop.attrs.style)['stop-color'] ?? '#000000', {}) : '#c0c0c0'; }
    return hexOf(v) || NAMED[v.toLowerCase()] || '#000000';
  }
  const look = (st, own, m) => {
    const alpha = Math.max(0, Math.min(1, st.alpha));
    const weight = (st['stroke-width'] === undefined ? 1 : len(st['stroke-width'])) * scaleOf(m);
    // Un fond transparent prend la couleur qu'il a sur du blanc.
    const see = st['fill-opacity'] === undefined ? 1 : Math.max(0, Math.min(1, len(st['fill-opacity'], 1)));
    const plain = see < 0.03 ? '' : color(st.fill ?? '#000000', st);
    return { clear: see < 0.6, fill: plain && see < 1 ? `#${[1, 3, 5].map(i => Math.round(255 - (255 - parseInt(plain.slice(i, i + 2), 16)) * see).toString(16).padStart(2, '0')).join('')}` : plain, stroke: weight && st['stroke-opacity'] !== '0' ? color(st.stroke, st) : '', width: weight, dash: numbers(st['stroke-dasharray']).some(v => v > 0) && st['stroke-dasharray'] !== 'none', opacity: alpha, start: Boolean(target(st['marker-start'])), end: Boolean(target(st['marker-end'])) };
  };
  const words = n => n.children.map(c => (typeof c === 'string' ? c : c.name === 'br' ? '\n' : ['style', 'script', 'title', 'desc'].includes(c.name) ? '' : /^(div|p|li|h\d|tr)$/.test(c.name) ? `\n${words(c)}\n` : words(c))).join('');
  // Un <text> : ses morceaux, chacun à sa ligne de base. Une ligne nouvelle quand la hauteur change.
  function textMark(node, st, m) {
    const lines = [];
    const at = { x: numbers(node.attrs.x)[0] ?? 0, y: numbers(node.attrs.y)[0] ?? 0 };
    let [style, x0] = [st, at.x];
    const run = (n, s) => { for (const c of n.children) {
      if (typeof c === 'string') { const t = c.replace(/\s+/g, ' '); if (!t.trim() && !lines.length) continue; const l = lines.at(-1); if (l && Math.abs(l.y - at.y) < 0.5) l.text += t; else if (t.trim()) lines.push({ y: at.y, text: t }); continue; }
      if (!['tspan', 'textPath', 'a'].includes(c.name)) continue;
      const inner = merge(c, s);
      if (!lines.length) style = inner;
      if (c.attrs.x !== undefined) { at.x = numbers(c.attrs.x)[0] ?? at.x; if (!lines.length) x0 = at.x; }
      if (c.attrs.y !== undefined) at.y = numbers(c.attrs.y)[0] ?? at.y;
      if (c.attrs.dy !== undefined) at.y += /em/.test(c.attrs.dy) ? parseFloat(c.attrs.dy) * len(inner['font-size'] ?? '16') : numbers(c.attrs.dy)[0] ?? 0;
      run(c, inner);
    } };
    run(node, st);
    const text = lines.map(l => l.text.trim()).filter(Boolean).join('\n');
    if (!text) return;
    const size = len(style['font-size'] ?? '16') * scaleOf(m);
    const [x, y] = apply(m, [x0, lines[0].y]);
    marks.push({ k: 'text', text, x, y, size, anchor: { middle: 'center', end: 'right' }[style['text-anchor']] ?? 'left', color: color(style.fill ?? '#000000', style), bold: /bold|[6-9]00/.test(style['font-weight'] ?? ''), italic: style['font-style'] === 'italic', opacity: st.alpha, turn: Math.atan2(m[1], m[0]) * 180 / Math.PI });
  }
  const merge = (node, st) => {
    const own = { ...Object.fromEntries([...INHERITED, ...OWN].filter(k => node.attrs[k] !== undefined).map(k => [k, node.attrs[k]])), ...css(node), ...declared(node.attrs.style) };
    const out = { ...st, ...Object.fromEntries(Object.entries(own).filter(([k, v]) => INHERITED.includes(k) && v !== 'inherit')) };
    out.alpha = st.alpha * (own.opacity === undefined ? 1 : len(own.opacity, 1));
    out.gone = own.display === 'none' || out.visibility === 'hidden' || out.alpha < 0.02;
    return out;
  };
  const put = (d, st, m, glyph) => { const subs = readPath(d, m); if (subs.length) marks.push({ k: 'path', subs, glyph, origin: apply(m, [0, 0]), ...look(st, null, m) }); };
  function walk(node, st0, m0, deep, glyph) {
    if (deep > 60 || (budget -= 1) < 0) return;
    const a = node.attrs;
    const st = merge(node, st0);
    if (st.gone) return;
    const m = a.transform ? times(m0, matrixOf(a.transform)) : m0;
    const n = (name, base) => len(a[name], base);
    const inside = (matrix = m) => { for (const c of node.children) if (typeof c === 'object') walk(c, st, matrix, deep + 1, glyph); };
    switch (node.name) {
      case 'svg': case 'g': case 'a': {
        const v = node.name === 'svg' ? numbers(a.viewBox) : [];
        // Un <svg> posé dans un autre : sa place, puis son échelle.
        if (deep && v.length === 4 && a.width && a.height) { const k = Math.min(n('width') / v[2], n('height') / v[3]) || 1; inside(times(m, [k, 0, 0, k, n('x') - v[0] * k, n('y') - v[1] * k])); } else inside(deep && node.name === 'svg' ? times(m, [1, 0, 0, 1, n('x'), n('y')]) : m);
        break;
      }
      // Un texte en HTML et son double pour les lecteurs simples (draw.io) : les mots du premier, la place du second.
      case 'switch': {
        const [html, plain] = [kid(node, 'foreignObject'), node.children.find(c => typeof c === 'object' && ['text', 'image', 'g'].includes(c.name))];
        const from = marks.length;
        if (plain) walk(plain, st, m, deep + 1, glyph);
        const text = html ? tidy(words(html)) : '';
        const [mark] = marks.slice(from);
        if (text && mark?.k === 'text') { mark.y -= 0; mark.text = text; mark.middle = true; } else if (text && mark?.k === 'image') marks.splice(from, 1, { k: 'text', text, x: mark.box.x + mark.box.w / 2, y: mark.box.y + mark.box.h / 2, middle: true, size: 12, anchor: 'center', color: '#1d2228', opacity: 1, turn: 0 }); else if (html && !mark) walk(html, st, m, deep + 1, glyph);
        break;
      }
      case 'foreignObject': {
        const text = tidy(words(node));
        const [x, y] = apply(m, [n('x') + n('width') / 2, n('y') + n('height') / 2]);
        if (text) marks.push({ k: 'text', text, x, y, middle: true, size: len(st['font-size'] ?? '14') * scaleOf(m), anchor: 'center', color: color(st.color ?? '#1d2228', st), opacity: st.alpha, turn: 0 });
        break;
      }
      case 'use': { const to = target(a.href); if (to && to !== node) { const at = times(m, [1, 0, 0, 1, n('x'), n('y')]); if (to.name === 'symbol') for (const c of to.children) { if (typeof c === 'object') walk(c, merge(to, st), at, deep + 1, a.href); } else walk(to, st, at, deep + 1, a.href); } break; }
      case 'path': put(a.d, st, m, glyph); break;
      case 'rect': { const [x, y, w, h] = [n('x'), n('y'), n('width'), n('height')]; const [r0, r1] = [a.rx ?? a.ry, a.ry ?? a.rx].map((v, i) => Math.min(len(v), (i ? h : w) / 2)); if (w > 0 && h > 0) put(r0 && r1 ? `M${x + r0} ${y}H${x + w - r0}A${r0} ${r1} 0 0 1 ${x + w} ${y + r1}V${y + h - r1}A${r0} ${r1} 0 0 1 ${x + w - r0} ${y + h}H${x + r0}A${r0} ${r1} 0 0 1 ${x} ${y + h - r1}V${y + r1}A${r0} ${r1} 0 0 1 ${x + r0} ${y}Z` : `M${x} ${y}H${x + w}V${y + h}H${x}Z`, st, m); else marks.push({ k: 'gap' }); break; }
      case 'circle': case 'ellipse': { const [x, y] = [n('cx'), n('cy')]; const [rx, ry] = node.name === 'circle' ? [n('r'), n('r')] : [n('rx'), n('ry')]; if (rx > 0 && ry > 0) put(`M${x - rx} ${y}A${rx} ${ry} 0 1 1 ${x + rx} ${y}A${rx} ${ry} 0 1 1 ${x - rx} ${y}Z`, st, m); break; }
      case 'line': put(`M${n('x1')} ${n('y1')}L${n('x2')} ${n('y2')}`, { ...st, fill: 'none' }, m); break;
      case 'polyline': case 'polygon': { const v = numbers(a.points); if (v.length > 3) put(`M${v.slice(0, v.length - v.length % 2).join(' ')}${node.name === 'polygon' ? 'Z' : ''}`, st, m); break; }
      case 'text': textMark(node, st, m); break;
      case 'image': {
        const href = (a.href ?? '').trim();
        const [w, h] = [n('width'), n('height')];
        const [p, q] = [apply(m, [n('x'), n('y')]), apply(m, [n('x') + w, n('y') + h])];
        const box = { x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(q[0] - p[0]), h: Math.abs(q[1] - p[1]) };
        if (/^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,/i.test(href) && box.w > 0 && box.h > 0) marks.push({ k: 'image', data: href.replace(/\s+/g, ''), box }); else outside += 1;
        break;
      }
      default: break;
    }
  }
  walk(root, { alpha: 1 }, IDENTITY, 0, null);
  return { marks, outside, full: budget < 0 };
}
const tidy = t => t.split('\n').map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
