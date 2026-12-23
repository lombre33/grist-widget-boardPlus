// Visio : lecture de .vsdx (Visio, Lucidchart, Miro, draw.io) et de .vdx, l'ancien format en un seul XML. Chaque dessin devient des éléments du tableau ; les mesures sont en pouces, l'axe vertical monte.
import { safeUrl } from '../clipboard.js';
import { penFrom } from '../geometry.js';
import { newKey, normalize } from '../model.js';
import { kid, kids, parseXml, rawText } from '../xml.js';
import { unzip } from '../zip.js';
import { base64, groupUp, hexOf, label, paged, paintOf, Tally } from './common.js';

const PX = 96;
const LIMITS = { files: 20000, bytes: 80 * 1024 * 1024 };
const PALETTE16 = ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff00ff', '#00ffff', '#800000', '#008000', '#000080', '#808000', '#800080', '#008080', '#c0c0c0', '#e6e6e6', '#cdcdcd', '#b3b3b3', '#9a9a9a', '#808080', '#666666', '#4d4d4d', '#333333', '#1a1a1a'];
const PARTS = new Set(['Char', 'Para', 'Geom', 'Hyperlink', 'Text', 'Shapes', 'ForeignData', 'Section', 'Cell', 'Data1', 'Data2', 'Data3']);

// Une forme, quel que soit le format : { cells: nom → { v, f }, sections: nom → [{ cells, type }] }. Le .vdx range les mêmes noms dans des balises.
const own = node => new Map(kids(node, 'Cell').map(c => [c.attrs.N, { v: c.attrs.V ?? '', f: c.attrs.F ?? '' }]));
const plain = node => new Map((node.children ?? []).filter(c => typeof c === 'object').map(c => [c.name, { v: rawText(c).trim(), f: c.attrs.F ?? '' }]));
function sheet(node) {
  const cells = own(node);
  const sections = new Map();
  const put = (name, row) => sections.set(name, [...(sections.get(name) ?? []), row]);
  for (const s of kids(node, 'Section')) {
    const rows = kids(s, 'Row').map(r => ({ type: r.attrs.T ?? '', cells: own(r), gone: r.attrs.Del === '1' })).filter(r => !r.gone);
    if (s.attrs.N === 'Geometry') { if (s.attrs.Del !== '1') put('Geometry', { cells: own(s), rows }); } else for (const r of rows) put(s.attrs.N, r);
  }
  for (const c of node.children ?? []) {
    if (typeof c === 'string') continue;
    if (!PARTS.has(c.name)) for (const [k, v] of plain(c)) { if (!cells.has(k)) cells.set(k, v); } else if (c.name === 'Char') put('Character', { cells: plain(c) }); else if (c.name === 'Para') put('Paragraph', { cells: plain(c) }); else if (c.name === 'Hyperlink') put('Hyperlink', { cells: plain(c) });
    else if (c.name === 'Geom') put('Geometry', { cells: plain(c), rows: (c.children ?? []).filter(r => typeof r === 'object' && kid(r, 'X')).map(r => ({ type: r.name, cells: plain(r) })) });
  }
  return { node, cells, sections };
}
class Shape {
  constructor(node, book, master) {
    Object.assign(this, sheet(node));
    this.id = node.attrs.ID;
    this.book = book;
    this.master = master;
    this.styles = ['LineStyle', 'FillStyle', 'TextStyle'].map(k => node.attrs[k] ?? master?.node.attrs[k]);
  }
  // La valeur d'une case : la sienne, celle du modèle dont la forme est tirée, puis celle de son style.
  cell(name, style = null) {
    for (const from of [this, this.master]) { const c = from?.cells.get(name); if (c && c.v !== '' && !/^inh$/i.test(c.f) && !/^inh$/i.test(c.v)) return c; }
    let id = style === null ? null : this.styles[style];
    for (let i = 0; id !== undefined && id !== null && i < 20; i++) { const s = this.book.styles.get(id); const c = s?.cells.get(name); if (c && c.v !== '' && !/^inh$/i.test(c.f)) return c; id = s?.node.attrs[['LineStyle', 'FillStyle', 'TextStyle'][style]]; }
    return null;
  }
  num(name, fallback = 0, style = null) { const v = parseFloat(this.cell(name, style)?.v); return Number.isFinite(v) ? v : fallback; }
  has(name) { return Boolean(this.cell(name)); }
  section(name) { return this.sections.get(name) ?? this.master?.sections.get(name) ?? []; }
  // Une couleur : #rrggbb, ou un rang dans la palette. Une couleur de thème sans valeur écrite rend ''.
  color(name, style) { const v = this.cell(name, style)?.v ?? ''; const hex = hexOf(v); return hex || (/^\d+$/.test(v) ? this.book.colors.get(v) ?? PALETTE16[Number(v)] ?? '' : ''); }
  get text() { const t = kid(this.node, 'Text') ?? kid(this.master?.node, 'Text'); return t ? rawText(t).replace(/[\u2028\u000b]/g, '\n').replace(/\r\n?/g, '\n').replace(/\ufffc/g, '').trim() : ''; }
  get name() { return `${this.node.attrs.NameU ?? this.node.attrs.Name ?? ''} ${this.master?.title ?? ''}`; }
  letters() {
    const row = this.section('Character')[0]?.cells;
    const at = (name, fallback) => { const v = parseFloat(row?.get(name)?.v); return Number.isFinite(v) ? v : this.num(name, fallback, 2); };
    const bits = at('Style', 0);
    const own = this.section('Paragraph')[0]?.cells.get('HorzAlign')?.v;
    const align = { 0: 'left', 2: 'right' }[own ?? this.num('HorzAlign', 1, 2)] ?? 'center';
    return { size: Math.max(4, Math.round(at('Size', 1 / 9) * PX * 10) / 10), align, ...(bits & 1 ? { bold: true } : {}), ...(bits & 2 ? { italic: true } : {}), color: hexOf(row?.get('Color')?.v) };
  }
}
// Vers le repère du parent : { point(x, y), angle, flip }.
function placeOf(s, outer) {
  const [px, py, lx, ly] = [s.num('PinX'), s.num('PinY'), s.num('LocPinX', s.num('Width') / 2), s.num('LocPinY', s.num('Height') / 2)];
  const a = s.num('Angle');
  const [fx, fy] = [s.num('FlipX') ? -1 : 1, s.num('FlipY') ? -1 : 1];
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  return { turn: outer.turn + a * (outer.mirror ? -1 : 1), mirror: outer.mirror !== (fx * fy < 0), point: (x, y) => { const [dx, dy] = [(x - lx) * fx, (y - ly) * fy]; return outer.point(px + dx * cos - dy * sin, py + dx * sin + dy * cos); } };
}

const NAMED = [[/decision|diamond|gateway|exclusive/i, 'diamond'], [/ellipse|circle|\boval|connectorblock/i, 'ellipse'], [/terminator|start\/end|rounded|pill/i, 'round'], [/database|cylinder|\bcan\b|data ?store/i, 'cylinder'], [/parallelogram|^data\b/i, 'parallelogram'], [/hexagon|preparation/i, 'hexagon'], [/triangle/i, 'triangle'], [/callout|speech/i, 'bubble'], [/cloud/i, 'blob'], [/heart/i, 'heart'], [/star(?!t)/i, 'star'], [/^(right |left |simple )?arrow\b/i, 'arrow']];
// La forme la plus proche : le nom de son modèle, sinon ses sommets.
function kindOf(s, w, h) {
  const named = NAMED.find(([re]) => re.test(s.name.trim()));
  if (named) return named[1];
  const rows = s.section('Geometry').find(g => g.rows.length)?.rows ?? [];
  if (rows.some(r => r.type === 'Ellipse')) return 'ellipse';
  const pts = [];
  for (const r of rows) {
    const [x, y] = ['X', 'Y'].map(k => parseFloat(r.cells.get(k)?.v));
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const p = r.type.startsWith('Rel') ? [x, y] : [x / (w || 1), y / (h || 1)];
    if (!pts.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.02)) pts.push(p);
  }
  const arcs = rows.filter(r => /Arc|Bez|Spline|NURBS/i.test(r.type)).length;
  if (arcs) return arcs >= 4 && rows.filter(r => /LineTo/.test(r.type)).length < 2 && pts.length <= 4 ? 'ellipse' : pts.length >= 6 ? 'round' : 'rect';
  const corner = ([x, y]) => [x, y].every(v => v < 0.03 || v > 0.97);
  if (pts.length === 3) return 'triangle';
  if (pts.length === 4 && pts.every(([x, y]) => (Math.abs(x - 0.5) < 0.05) !== (Math.abs(y - 0.5) < 0.05))) return 'diamond';
  if (pts.length === 4 && pts.filter(corner).length === 2) return 'parallelogram';
  return pts.length === 6 && !pts.some(corner) ? 'hexagon' : 'rect';
}
// Un trait à main levée : une ligne ouverte, sans fond. Rend ses points (de 0 à la taille, l'axe vertical descendant), ou null.
function strokeOf(geometry, w, h) {
  const [g] = geometry;
  if (geometry.length !== 1 || g.cells.get('NoFill')?.v !== '1' || g.rows.filter(r => /MoveTo/.test(r.type)).length !== 1) return null;
  const pts = g.rows.map(r => { const [x, y] = ['X', 'Y'].map(k => parseFloat(r.cells.get(k)?.v)); return r.type.startsWith('Rel') ? [x * w, (1 - y) * h] : [x, h - y]; });
  return pts.length > 1 && pts.flat().every(Number.isFinite) && Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) > 0.02 ? pts : null;
}
const cap = n => (!n ? 'none' : [10, 11, 20, 21, 22, 41, 42].includes(n) ? 'dot' : [1, 3, 12].includes(n) ? 'arrow' : 'triangle');
const glued = f => /Sheet\.(\d+)!/.exec(f ?? '')?.[1];

function readPage({ contents, sheet: page, media }, book, tally) {
  const size = new Shape(page ?? { name: 'PageSheet', attrs: {}, children: [] }, book, null);
  const scale = PX * ((size.num('PageScale', 1) || 1) / (size.num('DrawingScale', 1) || 1));
  const tall = size.num('PageHeight', 11);
  const dark = size.section('Layer').map((r, i) => (r.cells.get('Visible')?.v === '0' ? String(i) : null)).filter(Boolean);
  const [elements, lines, keys] = [[], [], new Map()];
  const visit = (node, outer, group, parent) => {
    if (node.attrs.Del === '1') return;
    const m = node.attrs.Master ? book.masters.get(node.attrs.Master) : parent;
    const base = m && (node.attrs.MasterShape ? m.shapes.get(node.attrs.MasterShape) : node.attrs.Master ? m.first : null);
    const s = new Shape(node, book, base ? Object.assign(new Shape(base, book, null), { title: node.attrs.Master ? m.name : '' }) : null);
    const at = placeOf(s, outer);
    const [w, h] = [Math.abs(s.num('Width')), Math.abs(s.num('Height'))];
    const layers = (s.cell('LayerMember')?.v ?? '').split(';').filter(Boolean);
    const url = safeUrl(s.section('Hyperlink')[0]?.cells.get('Address')?.v);
    const text = s.text;
    const type = s.letters();
    const extra = { ...(layers.length && layers.every(l => dark.includes(l)) ? { hidden: true } : {}) };
    const link = url ? { kind: 'url', url } : null;
    const width = s.num('LinePattern', 1, 0) === 0 ? 0 : Math.max(1, Math.min(12, Math.round(s.num('LineWeight', 0.01, 0) * PX * 10) / 10));
    const stroke = { width, dash: s.num('LinePattern', 1, 0) > 1 };
    const { color: ink, ...letters } = type;
    if (s.has('BeginX') && s.has('EndX') && s.num('ObjType') !== 1) {
      const ends = ['Begin', 'End'].map(k => outer.point(s.num(`${k}X`), s.num(`${k}Y`)));
      const rows = s.section('Geometry').flatMap(g => g.rows);
      const turns = rows.filter(r => /LineTo/.test(r.type)).length;
      const glue = k => glued(s.cells.get(`${k === 'Begin' ? 'Beg' : 'End'}Trigger`)?.f) ?? glued(s.cells.get(`${k}X`)?.f);
      lines.push({ id: s.id, glue: [glue('Begin'), glue('End')], raw: { key: newKey(), type: 'line', text, color: paintOf('', s.color('LineColor', 0)).color, link, style: { ...extra, ...stroke, width: Math.max(1, width), size: letters.size, route: s.num('ConLineRouteExt') === 2 || rows.some(r => /Arc|Bez|Spline|NURBS/i.test(r.type)) ? 'curve' : turns > 1 ? 'elbow' : 'straight', start: cap(s.num('BeginArrow', 0, 0)), end: cap(s.num('EndArrow', 0, 0)), p1: ends[0], p2: ends[1] } } });
      return;
    }
    const inner = kid(node, 'Shapes') ?? kids(node, 'Section').map(x => kid(x, 'Shapes')).find(Boolean) ?? kids(node, 'Cell').map(x => kid(x, 'Shapes')).find(Boolean);
    const parts = kids(inner, 'Shape');
    const together = group || (parts.length ? newKey() : '');
    const [cx, cy] = at.point(w / 2, h / 2);
    const box = { x: cx - w * scale / 2, y: cy - h * scale / 2, w: w * scale, h: h * scale, rot: Math.round(-at.turn * 1800 / Math.PI) / 10, group: together, link };
    const geometry = s.section('Geometry').filter(g => g.rows.length && g.cells.get('NoShow')?.v !== '1');
    const filled = geometry.some(g => g.cells.get('NoFill')?.v !== '1') && s.num('FillPattern', 1, 1) !== 0;
    const lined = geometry.some(g => g.cells.get('NoLine')?.v !== '1') && width > 0;
    const foreign = kid(node, 'ForeignData') ?? kid(s.master?.node, 'ForeignData');
    const paint = paintOf(filled ? s.color('FillForegnd', 1) || '#ffffff' : '', s.color('LineColor', 0));
    // Un texte dont la zone sort de la forme se pose à part.
    const [tx, ty] = [s.num('TxtPinX', w / 2), s.num('TxtPinY', h / 2)];
    const out = text && (tx < 0 || ty < 0 || tx > w || ty > h || !(w && h));
    const free = () => { const [x, y] = at.point(tx + s.num('TxtWidth') / 2 - s.num('TxtLocPinX'), ty + s.num('TxtHeight') / 2 - s.num('TxtLocPinY')); return label(text, { x, y: y - text.split('\n').length * letters.size * 0.65, size: letters.size, align: 'center', group: together, link: null, color: paintOf('', ink).color, style: { ...letters, ...extra } }); };
    let made = null;
    if (foreign) {
      const data = pictureOf(foreign, media);
      if (data) { const image = newKey(); tally.images.push({ key: image, data }); made = normalize({ ...box, key: newKey(), type: 'image', text, style: { ...extra, image } }); } else tally.skip('images');
    } else if ((w || h) && lined && !text && strokeOf(geometry, w, h)) {
      const pen = penFrom(strokeOf(geometry, w, h).map(p => p.map(v => v * scale)));
      made = normalize({ ...box, key: newKey(), type: 'pen', color: paint.color, w: pen.w, h: pen.h, x: box.x + pen.x, y: box.y + pen.y, style: { ...extra, width, pts: pen.pts, pw: pen.w, ph: pen.h } });
    } else if (w && h && (filled || lined) && !group && !tally.framed && /^(frame|container|swim ?lane)\b/i.test(s.name.trim())) {
      made = normalize({ ...box, key: newKey(), type: 'frame', text, color: paint.color, group: '', style: extra });
    } else if (w && h && (filled || lined)) {
      made = /sticky|post-?it/i.test(s.name) ? normalize({ ...box, key: newKey(), type: 'note', text: out ? '' : text, color: paint.color, style: { ...extra, ...letters } }) : normalize({ ...box, key: newKey(), type: 'shape', text: out ? '' : text, color: paint.color, style: { ...extra, ...stroke, width: lined ? width : 0, ...letters, shape: kindOf(s, w, h), fill: paint.fill } });
    } else if (text && !out) made = normalize({ ...box, key: newKey(), type: 'text', text, color: paintOf('', ink).color, h: Math.max(box.h, letters.size * 1.3 + 4), style: { ...extra, ...letters } });
    if (made) elements.push(made);
    if (out && made?.type !== 'frame') elements.push(free());
    const from = elements.length;
    for (const p of parts) visit(p, at, together, m ?? parent);
    // Lucidchart écrit le texte sur un groupe et le dessin dans la forme du dedans : les deux ne font qu'un.
    const inside = made?.type === 'text' ? elements[from] : null;
    if (inside?.type === 'shape' && !inside.text && Math.abs(inside.w - box.w) < 3 && Math.abs(inside.h - box.h) < 3 && Math.abs(inside.x - box.x) < 3 && Math.abs(inside.y - box.y) < 3) {
      const named = NAMED.find(([re]) => re.test(s.name.trim()))?.[1];
      elements[from] = normalize({ ...inside, text: made.text, link: made.link ?? inside.link, style: { ...inside.style, ...letters, ...(named ? { shape: named } : {}) } });
      elements.splice(elements.indexOf(made), 1);
      made = elements[from - 1];
    }
    const target = made ?? elements[from];
    if (target) keys.set(s.id, target.key);
  };
  const root = { turn: 0, mirror: false, point: (x, y) => [x * scale, (tall - y) * scale] };
  for (const n of kids(kid(contents, 'Shapes'), 'Shape')) visit(n, root, '', null);
  const joints = new Map();
  for (const c of kids(kid(contents, 'Connects'), 'Connect')) { const end = /^Begin/.test(c.attrs.FromCell) || c.attrs.FromPart === '9' ? 0 : /^End/.test(c.attrs.FromCell) || c.attrs.FromPart === '12' ? 1 : -1; if (end >= 0) joints.set(`${c.attrs.FromSheet} ${end}`, c.attrs.ToSheet); }
  const drawn = lines.map(({ id, glue, raw }) => { const [from, to] = [0, 1].map(i => keys.get(joints.get(`${id} ${i}`) ?? glue[i]) ?? ''); return normalize({ ...raw, from, to: from && from === to ? '' : to }); });
  const back = elements.filter(el => el.type === 'frame');
  return groupUp([...back, ...drawn, ...elements.filter(el => el.type !== 'frame')]);
}
const MIMES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', svg: 'image/svg+xml', webp: 'image/webp' };
function pictureOf(foreign, media) {
  const rel = kid(foreign, 'Rel')?.attrs.id;
  const file = rel && media.get(rel);
  if (file) { const mime = MIMES[/\.(\w+)$/.exec(file.name)?.[1].toLowerCase()]; return mime ? `data:${mime};base64,${base64(file.bytes)}` : null; }
  const mime = MIMES[(foreign.attrs.CompressionType ?? '').toLowerCase()];
  const data = rawText(foreign).replace(/\s+/g, '');
  return mime && data ? `data:${mime};base64,${data}` : null;
}
const masterOf = (name, contents) => { const list = kids(kid(contents, 'Shapes'), 'Shape'); const shapes = new Map(); const walk = n => { shapes.set(n.attrs.ID, n); kids(kid(n, 'Shapes'), 'Shape').forEach(walk); }; list.forEach(walk); return { name, first: list[0], shapes }; };
const bookOf = doc => ({ masters: new Map(), styles: new Map(kids(kid(doc, 'StyleSheets'), 'StyleSheet').map(s => [s.attrs.ID, sheet(s)])), colors: new Map(kids(kid(doc, 'Colors'), 'ColorEntry').map(c => [c.attrs.IX, hexOf(c.attrs.RGB)])) });
const finish = (pages, tally) => ({ elements: paged(pages), images: tally.images, ignored: tally.ignored });
const fresh = () => Object.assign(new Tally(), { images: [] });

export async function readVsdx(bytes) {
  const files = await unzip(bytes, n => /^visio\/(document\.xml|pages\/|masters\/|media\/)/.test(n) && !n.endsWith('/'), LIMITS);
  const xml = name => { const b = files.get(name); return b ? parseXml(new TextDecoder(b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : 'utf-8').decode(b)) : null; };
  const index = xml('visio/pages/pages.xml');
  if (!index) return null;
  // Les liens d'une partie vers les autres : identifiant → nom de fichier dans l'archive.
  const rels = part => { const at = part.lastIndexOf('/'); return new Map(kids(xml(`${part.slice(0, at)}/_rels${part.slice(at)}.rels`), 'Relationship').map(r => [r.attrs.Id, r.attrs.Target.startsWith('/') ? r.attrs.Target.slice(1) : new URL(r.attrs.Target, `file:///${part}`).pathname.slice(1)])); };
  const book = bookOf(xml('visio/document.xml'));
  const [masters, ways] = [xml('visio/masters/masters.xml'), rels('visio/masters/masters.xml')];
  for (const m of kids(masters, 'Master')) { const contents = xml(ways.get(kid(m, 'Rel')?.attrs.id)); if (contents) book.masters.set(m.attrs.ID, masterOf(m.attrs.NameU ?? m.attrs.Name ?? '', contents)); }
  const tally = fresh();
  const paths = rels('visio/pages/pages.xml');
  const sheets = kids(index, 'Page').filter(p => p.attrs.Background !== '1');
  tally.framed = sheets.length > 1; // les pages sont déjà des cadres, et un cadre n'en contient pas d'autre
  const pages = sheets.map(p => {
    const part = paths.get(kid(p, 'Rel')?.attrs.id);
    const contents = part && xml(part);
    if (!contents) return null;
    const media = new Map([...rels(part)].filter(([, to]) => files.has(to)).map(([id, to]) => [id, { name: to, bytes: files.get(to) }]));
    return { name: p.attrs.Name ?? p.attrs.NameU ?? '', elements: readPage({ contents, sheet: kid(p, 'PageSheet'), media }, book, tally) };
  }).filter(Boolean);
  return finish(pages, tally);
}
export function readVdx(text) {
  const doc = parseXml(text);
  if (doc.name !== 'VisioDocument') return null;
  const book = bookOf(doc);
  for (const m of kids(kid(doc, 'Masters'), 'Master')) book.masters.set(m.attrs.ID, masterOf(m.attrs.NameU ?? m.attrs.Name ?? '', m));
  const tally = fresh();
  const sheets = kids(kid(doc, 'Pages'), 'Page').filter(p => p.attrs.Background !== '1');
  tally.framed = sheets.length > 1;
  return finish(sheets.map(p => ({ name: p.attrs.Name ?? p.attrs.NameU ?? '', elements: readPage({ contents: p, sheet: kid(p, 'PageSheet'), media: new Map() }, book, tally) })), tally);
}
