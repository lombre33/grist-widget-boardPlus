// draw.io (diagrams.net) : lecture et écriture de .drawio, .xml, et du schéma caché dans un .drawio.svg ou .drawio.png. Lucidchart relit aussi ce fichier.
import { safeUrl } from '../clipboard.js';
import { frameOf, linePath, penPath } from '../geometry.js';
import { newKey, normalize } from '../model.js';
import { PALETTE } from '../palette.js';
import { escapeXml as x, kid, kids, parseXml, rawText, unescapeXml } from '../xml.js';
import { inflate } from '../zip.js';
import { base64, colorsOf, groupUp, hexOf, label, linkOf, paged, paintOf, richText, sideAt, sizeIn, SPOTS, Tally, unbase64, utf8 } from './common.js';

const num = (v, d = 0) => { const n = parseFloat(v); return Number.isFinite(n) ? n : d; };
export function styleOf(text) {
  const out = {};
  for (const part of String(text ?? '').split(';')) { const at = part.indexOf('='); if (at > 0) out[part.slice(0, at).trim()] = part.slice(at + 1).trim(); else if (part.trim()) out.name ??= part.trim(); }
  return out;
}
const SHAPES = [[/ellipse|^cloud$|start_1$|start_2$|terminal|on-page/i, 'ellipse'], [/rhombus|decision/i, 'diamond'], [/triangle|extract|merge/i, 'triangle'], [/parallelogram|flowchart\.data$|trapezoid/i, 'parallelogram'], [/hexagon|preparation/i, 'hexagon'], [/cylinder|datastore|database|storage/i, 'cylinder'], [/singleArrow|arrow/i, 'arrow'], [/callout/i, 'bubble'], [/star/i, 'star'], [/terminator|roundRect/i, 'round']];
const shapeOf = s => { const name = s.shape ?? s.name ?? ''; return name === 'cloud' ? 'blob' : SHAPES.find(([re]) => re.test(name))?.[1] ?? (s.rounded === '1' ? 'round' : 'rect'); };
const cap = (v, fallback) => { const k = v ?? fallback; return !k || k === 'none' ? 'none' : /^(open|openThin|openAsync|async)$/.test(k) ? 'arrow' : /classic|block/.test(k) ? 'triangle' : 'dot'; };
const FONT = { bold: 1, italic: 2, strike: 8 };
const letters = (s, size = 12) => ({ size: Math.max(4, num(s.fontSize, size)), ...Object.fromEntries(Object.entries(FONT).filter(([, bit]) => num(s.fontStyle) & bit).map(([k]) => [k, true])) });

const isTag = (edge, cell) => edge.edge && cell.vertex && !cell.kids.length;
function readPage(model, tally) {
  const cells = new Map();
  for (const node of kid(model, 'root')?.children ?? []) {
    if (typeof node === 'string') continue;
    // Une cellule qui porte des données est emballée : l'identifiant, le texte et le lien sont sur l'emballage.
    const cell = node.name === 'mxCell' ? node : kid(node, 'mxCell');
    if (!cell) continue;
    const geo = kid(cell, 'mxGeometry');
    const a = cell.attrs;
    const id = node.attrs.id ?? a.id;
    if (!id) continue;
    const small = a.collapsed === '1' ? kid(geo, 'mxRectangle') : null; // replié là-bas : on le pose à sa taille ouverte
    const text = richText((node.attrs.label ?? a.value ?? '').replace(/%([\w ]+)%/g, (all, k) => (node.attrs.placeholders === '1' ? node.attrs[k] ?? all : all)));
    cells.set(id, { id, parent: a.parent ?? '', text, link: safeUrl(node.attrs.link), style: styleOf(a.style), vertex: a.vertex === '1', edge: a.edge === '1', source: a.source, target: a.target, hidden: a.visible === '0', geo, box: (small ?? geo)?.attrs ?? {}, kids: [] });
  }
  for (const c of cells.values()) cells.get(c.parent)?.kids.push(c);
  const elements = [];
  const keys = new Map();
  const done = new Set();
  const add = raw => { const el = normalize(raw); elements.push(el); return el; };
  const lines = [];
  const visit = (c, at) => {
    if (done.has(c.id)) return;
    done.add(c.id);
    const hidden = at.hidden || c.hidden;
    if (c.edge) lines.push([c, { ...at, hidden }]);
    // Le texte d'un connecteur est une cellule posée dessus : il rejoint le connecteur.
    if (!c.vertex) { for (const k of c.kids) if (!isTag(c, k)) visit(k, { ...at, hidden }); return; }
    const s = c.style;
    const [w, h] = [num(c.box.width), num(c.box.height)];
    const point = c.geo?.attrs.relative === '1';
    const off = point ? kids(c.geo, 'mxPoint').find(p => p.attrs.as === 'offset')?.attrs ?? {} : {};
    const X = at.x + (point ? num(c.box.x) * at.w + num(off.x) : num(c.box.x));
    const Y = at.y + (point ? num(c.box.y) * at.h + num(off.y) : num(c.box.y));
    const lane = s.name === 'swimlane' || s.shape === 'swimlane' || s.shape === 'table';
    const holds = c.kids.some(k => k.vertex);
    const plain = s.name === 'group' || (holds && !c.text && s.fillColor === 'none' && s.strokeColor === 'none');
    const block = holds && (plain || /stackLayout|tableLayout/.test(s.childLayout ?? '') || s.shape === 'tableRow');
    const frame = !at.framed && !block && (lane || s.container === '1') && (holds || s.container === '1');
    const group = at.group || (block ? newKey() : '');
    const { color, fill } = paintOf(s.fillColor === 'none' ? '' : hexOf(s.fillColor) || (s.name === 'text' ? '' : '#ffffff'), s.strokeColor);
    const base = { x: X, y: Y, w, h, rot: num(s.rotation), color, link: c.link ? { kind: 'url', url: c.link } : null, group, style: { ...(hidden ? { hidden: true } : {}), ...(num(s.opacity, 100) < 100 ? { opacity: num(s.opacity) / 100 } : {}), ...(s.locked === '1' ? { locked: true } : {}) } };
    const type = { ...letters(s), align: ['left', 'right'].includes(s.align) ? s.align : 'center' };
    const edge = { width: s.strokeColor === 'none' ? 0 : Math.max(1, Math.min(12, num(s.strokeWidth, 1.5))), dash: s.dashed === '1' };
    const picture = /^data:image\/[\w+.-]+[,;]/.test(s.image ?? '');
    if (frame) {
      const bar = lane ? num(s.startSize, 23) : 0;
      const flat = s.horizontal === '0';
      keys.set(c.id, add({ ...base, type: 'frame', key: newKey(), text: c.text.replace(/\n/g, ' '), group: '', ...(flat ? { x: X + bar, w: w - bar } : { y: Y + bar, h: h - bar }), style: hidden ? { hidden: true } : {} }));
    } else if (lane && (holds || c.text)) {
      const bar = num(s.startSize, 23);
      const own = group || newKey();
      const flat = s.horizontal === '0';
      keys.set(c.id, add({ ...base, group: own, type: 'shape', key: newKey(), style: { ...base.style, ...edge, shape: 'rect', fill: fill === 'solid' ? 'soft' : fill } }));
      if (c.text && bar) add({ ...base, group: own, type: 'shape', key: newKey(), text: c.text, ...(flat ? { x: X + bar / 2 - h / 2, y: Y + h / 2 - bar / 2, w: h, h: bar, rot: -90 } : { h: bar }), style: { ...base.style, ...edge, ...type, bold: true, shape: 'rect', fill: fill === 'paper' ? 'soft' : fill } });
    } else if (picture) {
      const image = newKey();
      const [, mime, data] = /^data:(image\/[\w+.-]+)(?:;base64)?,(.*)$/.exec(s.image) ?? [];
      const coded = /^[\w+/=\s]+$/.test(data ?? '');
      let bytes = data ?? '';
      try { if (!coded) bytes = base64(utf8(decodeURIComponent(data))); } catch (error) { bytes = ''; }
      if (bytes) { tally.images.push({ key: image, data: `data:${mime};base64,${bytes}` }); keys.set(c.id, add({ ...base, type: 'image', key: newKey(), text: c.text, style: { ...base.style, image } })); } else tally.skip('images');
      if (bytes && c.text) elements.push(label(c.text, { x: X + w / 2, y: Y + h + 2, size: type.size, align: 'center', group }));
    } else if (!plain) {
      if (s.image) tally.skip('images'); // une adresse d'ailleurs : elle n'est jamais appelée
      const text = s.name === 'text' || s.shape === 'text' || (fill === 'none' && s.strokeColor === 'none');
      const outside = !text && c.text && (s.verticalLabelPosition === 'bottom' || s.verticalLabelPosition === 'top' || ['left', 'right'].includes(s.labelPosition));
      if (text) { if (c.text) keys.set(c.id, w > 8 ? add({ ...base, h: Math.max(h, type.size * 1.3 + 4), type: 'text', key: newKey(), text: c.text, color: paintOf('', s.fontColor).color, style: { ...base.style, ...type, align: s.align ?? 'left' } }) : (elements.push(label(c.text, { x: X, y: Y, ...base, ...type, style: { ...base.style, ...type } })), elements.at(-1))); } else if (/^(line|partialRectangle)$/.test(s.name ?? s.shape) && !c.text && !holds) {
        if (s.name === 'line') add({ ...base, type: 'line', key: newKey(), w: 0, h: 0, color: paintOf('', s.strokeColor).color, style: { ...base.style, ...edge, route: 'straight', start: 'none', end: 'none', p1: [X, Y + h / 2], p2: [X + w, Y + h / 2] } });
      } else {
        const shape = shapeOf(s);
        // Le triangle de draw.io pointe à droite ; le nôtre, en haut. Sans texte, il tourne ; avec, le texte reste droit.
        const turn = shape === 'triangle' && !c.text ? { north: 0, south: 180, west: 270 }[s.direction] ?? 90 : 0;
        const side = turn % 180 ? { x: X + (w - h) / 2, y: Y + (h - w) / 2, w: h, h: w } : {};
        const el = s.shape === 'note' || s.name === 'note' ? { type: 'note', style: { ...base.style, ...type } } : { type: 'shape', style: { ...base.style, ...edge, ...type, shape, fill } };
        keys.set(c.id, add({ ...base, ...side, ...el, rot: base.rot + turn, key: newKey(), text: outside ? '' : c.text }));
        if (outside) elements.push(label(c.text, { x: s.labelPosition === 'right' ? X + w + 4 : s.labelPosition === 'left' ? X - 4 : X + w / 2, y: s.verticalLabelPosition === 'top' ? Y - type.size * 1.3 - 6 : s.verticalLabelPosition === 'bottom' ? Y + h + 2 : Y + h / 2 - type.size * 0.65, size: type.size, align: s.labelPosition === 'right' ? 'left' : s.labelPosition === 'left' ? 'right' : 'center', group, style: base.style }));
      }
    }
    for (const k of c.kids) visit(k, { x: X, y: Y, w, h, hidden, group, framed: at.framed || frame });
  };
  for (const c of cells.values()) if (!cells.has(c.parent)) visit(c, { x: 0, y: 0, w: 0, h: 0, hidden: false, group: '', framed: tally.framed });
  // Les connecteurs après les formes qu'ils relient, dessinés sous elles.
  const drawn = lines.map(([c, at]) => {
    const s = c.style;
    const [a, b] = [keys.get(c.source), keys.get(c.target)];
    const named = as => { const p = kids(c.geo, 'mxPoint').find(k => k.attrs.as === as)?.attrs; return p ? [at.x + num(p.x), at.y + num(p.y)] : null; };
    const bends = kids(kids(c.geo, 'Array').find(k => k.attrs.as === 'points'), 'mxPoint').map(p => [at.x + num(p.attrs.x), at.y + num(p.attrs.y)]);
    const spare = el => (el ? [el.x + el.w / 2, el.y + el.h / 2] : null);
    const p1 = named('sourcePoint') ?? bends[0] ?? spare(b) ?? [0, 0];
    const p2 = named('targetPoint') ?? bends.at(-1) ?? spare(a) ?? [100, 0];
    const text = [c.text, ...c.kids.filter(k => isTag(c, k)).map(k => k.text)].filter(Boolean).join('\n');
    const side = end => sideAt(parseFloat(s[`${end}X`]), parseFloat(s[`${end}Y`]));
    return normalize({ key: newKey(), type: 'line', from: a?.key, to: b?.key, text, color: paintOf('', s.strokeColor).color, link: c.link ? { kind: 'url', url: c.link } : null, style: { ...(at.hidden ? { hidden: true } : {}), route: s.curved === '1' ? 'curve' : /orthogonal|elbow|entityRelation|segment|sideToSide|topToBottom/i.test(s.edgeStyle ?? s.name ?? '') || (bends.length && !s.edgeStyle) ? 'elbow' : 'straight',
      start: cap(s.startArrow, 'none'), end: cap(s.endArrow, 'classic'), width: Math.max(1, Math.min(12, num(s.strokeWidth, 1.5))), dash: s.dashed === '1', ...letters(s, 11), s1: side('exit'), s2: side('entry'), p1, p2 } });
  });
  const back = elements.filter(el => el.type === 'frame');
  return groupUp([...back, ...drawn, ...elements.filter(el => el.type !== 'frame')]);
}

// Le contenu d'une page : le modèle en clair, ou serré (deflate, puis base64).
async function modelOf(page) {
  const open = kid(page, 'mxGraphModel');
  if (open) return open;
  const packed = rawText(page).trim();
  if (!packed) return null;
  const text = new TextDecoder().decode(await inflate(unbase64(packed)));
  return parseXml(/^%3C/i.test(text) ? decodeURIComponent(text) : text);
}
// Le schéma que draw.io cache dans une image : l'attribut `content` d'un SVG, un bloc de texte `mxfile` d'un PNG.
export async function hiddenIn(bytes) {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 400));
  if (/<svg[\s>]/.test(head) || /^\s*(<\?xml|<!DOCTYPE|<!--)/.test(head)) { const m = /<svg\b[^>]*?\scontent="([^"]+)"/.exec(new TextDecoder().decode(bytes)); return m ? unescapeXml(m[1]) : null; }
  if (!head.startsWith('\x89PNG')) return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let at = 8; at + 12 <= bytes.length;) {
    const size = v.getUint32(at);
    const kind = head.length && String.fromCharCode(...bytes.subarray(at + 4, at + 8));
    const data = bytes.subarray(at + 8, at + 8 + size);
    const cut = data.indexOf(0);
    if (/^[tz]TXt$|^tEXt$/.test(kind) && new TextDecoder('latin1').decode(data.subarray(0, cut)) === 'mxfile') { const body = kind === 'tEXt' ? data.subarray(cut + 1) : await inflate(data.subarray(cut + 4)); return decodeURIComponent(new TextDecoder().decode(body)); }
    at += size + 12;
  }
  return null;
}
export const isDrawio = text => /<(mxfile|mxGraphModel)[\s>]/.test(text.slice(0, 4000));
export async function readDrawio(text) {
  const doc = parseXml(text);
  const pages = doc.name === 'mxfile' ? kids(doc, 'diagram') : doc.name === 'mxGraphModel' ? [null] : null;
  if (!pages) return null;
  const tally = new Tally();
  tally.images = [];
  tally.framed = pages.length > 1; // les pages sont déjà des cadres, et un cadre n'en contient pas d'autre
  const read = [];
  for (const [i, page] of pages.entries()) { const model = page ? await modelOf(page) : doc; if (model) read.push({ name: page?.attrs.name || `Page ${i + 1}`, elements: readPage(model, tally) }); }
  return { elements: paged(read), images: tally.images, ignored: tally.ignored };
}

// ---------- écrire ----------
const NAMES = { rect: '', round: 'rounded=1;', ellipse: 'ellipse;', diamond: 'rhombus;', triangle: 'triangle;direction=north;', parallelogram: 'shape=parallelogram;perimeter=parallelogramPerimeter;', hexagon: 'shape=hexagon;perimeter=hexagonPerimeter2;', cylinder: 'shape=cylinder3;boundedLbl=1;size=12;', arrow: 'shape=singleArrow;', star: 'shape=mxgraph.basic.star;', bubble: 'shape=callout;', blob: 'ellipse;shape=cloud;' };
const CAPS = { none: 'none', arrow: 'open', triangle: 'block', dot: 'oval' };
const ROUTES = { elbow: 'edgeStyle=orthogonalEdgeStyle;rounded=1;', curve: 'curved=1;', straight: '' };
export const BAR = 28; // la barre de titre d'un cadre
const n = v => Math.round(v * 100) / 100;
const html = text => x(text).replace(/&#10;/g, '&lt;br&gt;').replace(/&amp;/g, '&amp;amp;').replace(/&lt;(?!br&gt;)/g, '&amp;lt;');
const fonts = (el, size) => `fontSize=${size};fontStyle=${Object.entries(FONT).reduce((s, [k, bit]) => s + (el.style[k] ? bit : 0), 0)};`;
const svgOf = el => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(el.w)} ${n(el.h)}" width="${n(el.w)}" height="${n(el.h)}" overflow="visible"><path d="${penPath(el)}" fill="none" stroke="${PALETTE[el.color]?.strong ?? '#1d2228'}" stroke-width="${el.style.width ?? 3}" stroke-linecap="round" stroke-linejoin="round"${el.style.marker ? ' stroke-opacity="0.4"' : ''}/></svg>`;
const embed = data => data.replace(/;base64,/, ','); // dans un style, le point-virgule sépare
export function toDrawio(elements, { get, textOf = el => el.text, imageOf = () => null, sizeOf = sizeIn, name = '' }) {
  const ids = new Map(elements.map((el, i) => [el.key, `b${i + 2}`]));
  // Ce qui est dans un cadre lui appartient là-bas aussi : ses mesures partent alors du coin du cadre.
  const frames = elements.filter(el => el.type === 'frame');
  const home = new Map(elements.filter(el => !['line', 'frame'].includes(el.type)).map(el => [el.key, frameOf(el, frames)]).filter(([, f]) => f));
  const cell = (el, style, value, geometry, more = 'vertex="1"') => {
    const link = linkOf(el);
    const body = `style="${x(style)}" ${more} parent="${ids.get(home.get(el.key)?.key) ?? 1}">${geometry}</mxCell>`;
    return link ? `<UserObject id="${ids.get(el.key)}" label="${value}" link="${x(link)}"><mxCell ${body}</UserObject>` : `<mxCell id="${ids.get(el.key)}" value="${value}" ${body}`;
  };
  const one = el => {
    const { fill, stroke, ink } = colorsOf(el);
    const common = `whiteSpace=wrap;html=1;${el.rot ? `rotation=${el.rot};` : ''}${typeof el.style.opacity === 'number' ? `opacity=${Math.round(el.style.opacity * 100)};` : ''}${el.style.locked ? 'locked=1;' : ''}`;
    const paint = `fillColor=${fill || 'none'};strokeColor=${stroke || 'none'};fontColor=${ink};`;
    const at = home.get(el.key);
    const box = `<mxGeometry x="${n(el.x - (at ? at.x : 0))}" y="${n(el.y - (at ? at.y - BAR : 0))}" width="${n(el.w)}" height="${n(el.h)}" as="geometry"/>`;
    const width = `strokeWidth=${el.style.width || 2};${el.style.dash ? 'dashed=1;' : ''}`;
    if (el.type === 'line') {
      const p = linePath(el, get);
      const [a, b] = [ids.get(el.from), ids.get(el.to)];
      const spot = (end, side) => { const s = SPOTS[side]; return s ? `${end}X=${s[0]};${end}Y=${s[1]};${end}Dx=0;${end}Dy=0;` : ''; };
      const ends = `${a ? '' : `<mxPoint x="${n(p.start.x)}" y="${n(p.start.y)}" as="sourcePoint"/>`}${b ? '' : `<mxPoint x="${n(p.end.x)}" y="${n(p.end.y)}" as="targetPoint"/>`}`;
      const color = hexOf(el.style.paint) || PALETTE[el.color]?.strong;
      return cell(el, `${ROUTES[el.style.route ?? 'elbow'] ?? ''}html=1;startArrow=${CAPS[el.style.start ?? 'none'] ?? 'none'};endArrow=${CAPS[el.style.end ?? 'arrow'] ?? 'open'};strokeColor=${color};${width}${spot('exit', el.style.s1)}${spot('entry', el.style.s2)}${fonts(el, sizeOf(el))}`, html(el.text), `<mxGeometry relative="1" as="geometry">${ends}</mxGeometry>`, `edge="1"${a ? ` source="${a}"` : ''}${b ? ` target="${b}"` : ''}`);
    }
    if (el.type === 'frame') return cell(el, `swimlane;startSize=${BAR};container=1;collapsible=0;html=1;swimlaneFillColor=${fill};fillColor=${PALETTE[el.color]?.soft ?? fill};strokeColor=${stroke};fontColor=${ink};`, html(el.text), `<mxGeometry x="${n(el.x)}" y="${n(el.y - BAR)}" width="${n(el.w)}" height="${n(el.h + BAR)}" as="geometry"/>`);
    const data = el.type === 'pen' ? `data:image/svg+xml;base64,${base64(utf8(svgOf(el)))}` : ['image', 'icon'].includes(el.type) ? imageOf(el) : null;
    if (data) return cell(el, `shape=image;aspect=fixed;imageAspect=0;verticalLabelPosition=bottom;verticalAlign=top;image=${embed(data)};${common}`, '', box);
    const text = html(textOf(el));
    const align = `align=${el.style.align ?? (el.type === 'text' ? 'left' : 'center')};`;
    if (el.type === 'text') return cell(el, `text;strokeColor=none;fillColor=none;fontColor=${ink};verticalAlign=top;${align}${fonts(el, sizeOf(el))}${common}`, text, box);
    if (el.type === 'note') return cell(el, `shape=note;size=12;${paint}${align}${fonts(el, sizeOf(el))}spacing=8;${common}`, text, box);
    return cell(el, `${el.type === 'shape' ? NAMES[el.style.shape] ?? '' : 'rounded=1;'}${paint}${width}${align}${fonts(el, sizeOf(el))}${common}`, text, box);
  };
  const back = [...elements].sort((a, b) => (b.type === 'frame') - (a.type === 'frame') || a.z - b.z);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<mxfile host="Board+"><diagram id="board" name="${x(name || 'Page 1')}"><mxGraphModel grid="1" gridSize="10" page="0" math="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>\n${back.map(one).join('\n')}\n</root></mxGraphModel></diagram></mxfile>\n`;
}
