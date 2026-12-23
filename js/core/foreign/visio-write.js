// Écrire un fichier Visio (.vsdx) : celui que relisent Lucidchart, Miro, draw.io et Visio. Un seul document, une seule page ; les connecteurs restent collés à leurs formes.
import { linePath, penPath } from '../geometry.js';
import { PALETTE } from '../palette.js';
import { extentOf } from '../svg.js';
import { escapeXml as x } from '../xml.js';
import { zip } from '../zip.js';
import { colorsOf, hexOf, linkOf, sizeIn, unbase64 } from './common.js';

const PX = 96;
const NS = 'xmlns="http://schemas.microsoft.com/office/visio/2012/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xml:space="preserve"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const REL = 'http://schemas.microsoft.com/visio/2010/relationships';
const n = v => Math.round(v * 1e5) / 1e5;
const cell = (name, value, f = '') => `<Cell N="${name}" V="${typeof value === 'number' ? n(value) : x(value)}"${f ? ` F="${x(f)}"` : ''}/>`;
const cells = o => Object.entries(o).map(([k, v]) => cell(k, v)).join('');
const row = (type, i, o) => `<Row T="${type}" IX="${i + 1}">${cells(o)}</Row>`;
const geometry = (rows, { fill = true, line = true } = {}) => `<Section N="Geometry" IX="0">${cells({ NoFill: fill ? 0 : 1, NoLine: line ? 0 : 1 })}${rows.join('')}</Section>`;
// Les sommets, de 0 à 1, l'axe vertical montant.
const POLY = { rect: [[0, 0], [1, 0], [1, 1], [0, 1]], diamond: [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], triangle: [[0, 0], [1, 0], [0.5, 1]], parallelogram: [[0, 0], [0.8, 0], [1, 1], [0.2, 1]], hexagon: [[0.15, 0], [0.85, 0], [1, 0.5], [0.85, 1], [0.15, 1], [0, 0.5]], arrow: [[0, 0.25], [0.6, 0.25], [0.6, 0], [1, 0.5], [0.6, 1], [0.6, 0.75], [0, 0.75]], banner: [[0, 0], [1, 0], [0.88, 0.5], [1, 1], [0, 1], [0.12, 0.5]], star: Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.2 : 0.5; const a = (i * 36 + 90) * Math.PI / 180; return [0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r]; }) };
const NAMES = { rect: 'Rectangle', round: 'Rounded Rectangle', ellipse: 'Ellipse', diamond: 'Diamond', triangle: 'Triangle', parallelogram: 'Parallelogram', hexagon: 'Hexagon', cylinder: 'Can', arrow: 'Arrow', star: 'Star' };
function outline(kind, w, h, paint) {
  if (['ellipse', 'ring', 'blob'].includes(kind)) return geometry([row('Ellipse', 0, { X: w / 2, Y: h / 2, A: w, B: h / 2, C: w / 2, D: h })], paint);
  if (kind === 'cylinder') { const r = Math.min(h / 6, 0.19); return geometry([row('MoveTo', 0, { X: 0, Y: r }), row('EllipticalArcTo', 1, { X: w, Y: r, A: w / 2, B: 0, C: 0, D: w / 2 / r }), row('LineTo', 2, { X: w, Y: h - r }), row('EllipticalArcTo', 3, { X: 0, Y: h - r, A: w / 2, B: h, C: 0, D: w / 2 / r }), row('EllipticalArcTo', 4, { X: w, Y: h - r, A: w / 2, B: h - 2 * r, C: 0, D: w / 2 / r }), row('EllipticalArcTo', 5, { X: 0, Y: h - r, A: w / 2, B: h, C: 0, D: w / 2 / r }), row('LineTo', 6, { X: 0, Y: r })], paint); }
  const pts = POLY[kind] ?? POLY.rect;
  return geometry([...pts, pts[0]].map(([a, b], i) => row(i ? 'RelLineTo' : 'RelMoveTo', i, { X: a, Y: b })), paint);
}
const CAPS = { none: 0, arrow: 1, triangle: 4, dot: 10 };
const ALIGN = { left: 0, center: 1, right: 2 };
const letters = (el, size, ink, align) => `<Section N="Character"><Row IX="0">${cells({ Color: ink, Size: size / PX, Style: (el.style.bold ? 1 : 0) + (el.style.italic ? 2 : 0) })}</Row></Section><Section N="Paragraph"><Row IX="0">${cells({ HorzAlign: ALIGN[align] ?? 1 })}</Row></Section>`;
const words = text => (text ? `<Text><cp IX="0"/><pp IX="0"/>${x(text).replace(/&#10;/g, '\n')}</Text>` : '');
const link = el => (linkOf(el) ? `<Section N="Hyperlink"><Row N="Row_1">${cells({ Address: linkOf(el) })}</Row></Section>` : '');

const CONNECTOR = `${HEAD}<MasterContents ${NS}><Shapes><Shape ID="5" Type="Shape" LineStyle="0" FillStyle="0" TextStyle="0">${cells({ PinX: 0.5, PinY: 0.5, Width: 1, Height: 0, LocPinX: 0.5, LocPinY: 0, BeginX: 0, BeginY: 0.5, EndX: 1, EndY: 0.5, ObjType: 2, GlueType: 2, DynFeedback: 2 })}${geometry([row('MoveTo', 0, { X: 0, Y: 0 }), row('LineTo', 1, { X: 1, Y: 0 })], { fill: false })}</Shape></Shapes></MasterContents>`;
const MASTERS = `${HEAD}<Masters ${NS}><Master ID="1" NameU="Dynamic connector" IsCustomNameU="1" Name="Dynamic connector" IsCustomName="1" Prompt="" IconSize="1" AlignName="2" MatchByName="1" IconUpdate="0" UniqueID="{002A9108-0000-0000-8E40-00608CF305B2}" BaseID="{F7290A45-E3AD-11D2-AE4F-006008C9F5A9}" PatternFlags="0" Hidden="0" MasterType="0"><PageSheet LineStyle="0" FillStyle="0" TextStyle="0">${cells({ PageWidth: 3, PageHeight: 3, PageScale: 1, DrawingScale: 1 })}</PageSheet><Rel r:id="rId1"/></Master></Masters>`;
const rels = list => `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${list.map(([type, target], i) => `<Relationship Id="rId${i + 1}" Type="${type.startsWith('http') ? type : `${REL}/${type}`}" Target="${target}"/>`).join('')}</Relationships>`;
const DOCUMENT = `${HEAD}<VisioDocument ${NS}><DocumentSettings TopPage="0" DefaultTextStyle="0" DefaultLineStyle="0" DefaultFillStyle="0"/><Colors/><FaceNames/><StyleSheets><StyleSheet ID="0" NameU="No Style" Name="No Style">${cells({ EnableLineProps: 1, EnableFillProps: 1, EnableTextProps: 1, LineWeight: 0.01, LineColor: '#000000', LinePattern: 1, FillForegnd: '#ffffff', FillPattern: 1, VerticalAlign: 1, LeftMargin: 0.05, RightMargin: 0.05, TopMargin: 0.03, BottomMargin: 0.03 })}</StyleSheet></StyleSheets></VisioDocument>`;

// ctx : { get, textOf, imageOf } ; imageOf rend un PNG, un JPEG ou un GIF en `data:`, ou null.
export function toVsdx(elements, { get, textOf = el => el.text, imageOf = () => null, sizeOf = sizeIn, name = '' }) {
  const all = extentOf(elements, get);
  const [ox, oy] = [all.x - 48, all.y - 48];
  const [wide, tall] = [(all.w + 96) / PX, (all.h + 96) / PX];
  const at = (px, py) => [(px - ox) / PX, tall - (py - oy) / PX];
  const ids = new Map(elements.map((el, i) => [el.key, i + 1]));
  const media = [];
  const joints = [];
  const box = el => { const [cx, cy] = at(el.x + el.w / 2, el.y + el.h / 2); const [w, h] = [el.w / PX, el.h / PX]; return { w, h, head: `${cells({ PinX: cx, PinY: cy, Width: w, Height: h })}${cell('LocPinX', w / 2, 'Width*0.5')}${cell('LocPinY', h / 2, 'Height*0.5')}${el.rot ? cells({ Angle: -el.rot * Math.PI / 180 }) : ''}` }; };
  const open = (el, title, more = '') => `<Shape ID="${ids.get(el.key)}" NameU="${title}.${ids.get(el.key)}" Name="${title}.${ids.get(el.key)}" Type="Shape" LineStyle="0" FillStyle="0" TextStyle="0"${more}>`;
  const stroke = (el, color) => cells({ LineColor: color, LineWeight: (el.style.width || 2) / PX, LinePattern: el.style.dash ? 2 : 1 });
  function connector(el) {
    const p = linePath(el, get);
    const [bx, by] = at(p.start.x, p.start.y);
    const [ex, ey] = at(p.end.x, p.end.y);
    const [w, h] = [ex - bx, ey - by];
    const ends = [['from', 'BeginX', 'Beg', 9], ['to', 'EndX', 'End', 12]].filter(([k]) => ids.has(el[k]) && get(el[k])?.type !== 'line');
    for (const [k, c, , part] of ends) joints.push(`<Connect FromSheet="${ids.get(el.key)}" FromCell="${c}" FromPart="${part}" ToSheet="${ids.get(el[k])}" ToCell="PinX" ToPart="3"/>`);
    const glue = ends.map(([k, , c]) => cell(`${c}Trigger`, 2, `_XFTRIGGER(Sheet.${ids.get(el[k])}!EventXFMod)`)).join('');
    // Le tracé dans le repère du trait : son début en (0, 0).
    const pts = [...p.d.matchAll(/([MLQC])([^MLQC]+)/g)].map(([, , v]) => v.trim().split(/[\s,]+/).map(Number).slice(-2)).map(([a, b]) => { const [px, py] = at(a, b); return [px - bx, py - by]; });
    const curve = el.style.route === 'curve';
    const path = curve && p.d.includes('C') ? (() => { const v = /C([^MLQC]+)/.exec(p.d)[1].trim().split(/[\s,]+/).map(Number); return Array.from({ length: 13 }, (_, i) => { const t = i / 12; const u = 1 - t; const f = [p.start.x, p.start.y].map((s, k) => u ** 3 * s + 3 * u * u * t * v[k] + 3 * u * t * t * v[2 + k] + t ** 3 * v[4 + k]); const [px, py] = at(...f); return [px - bx, py - by]; }); })() : pts;
    const color = hexOf(el.style.paint) || PALETTE[el.color]?.strong || '#4c5561';
    const [mx, my] = at(p.mid.x, p.mid.y);
    const label = el.text ? `${cells({ TxtPinX: mx - bx, TxtPinY: my - by, TxtWidth: 1.5, TxtHeight: 0.3, TxtLocPinX: 0.75, TxtLocPinY: 0.15, TextBkgnd: '#ffffff', TextBkgndTrans: 0 })}` : '';
    return `<Shape ID="${ids.get(el.key)}" NameU="Dynamic connector.${ids.get(el.key)}" Name="Dynamic connector.${ids.get(el.key)}" Type="Shape" Master="1" LineStyle="0" FillStyle="0" TextStyle="0">${cells({ PinX: (bx + ex) / 2, PinY: (by + ey) / 2, Width: w, Height: h, LocPinX: w / 2, LocPinY: h / 2, BeginX: bx, BeginY: by, EndX: ex, EndY: ey, ObjType: 2, FillPattern: 0, ConLineRouteExt: curve ? 2 : 1, ShapeRouteStyle: el.style.route === 'straight' ? 16 : 1, BeginArrow: CAPS[el.style.start ?? 'none'] ?? 0, EndArrow: CAPS[el.style.end ?? 'arrow'] ?? 1, BeginArrowSize: 2, EndArrowSize: 2 })}${glue}${stroke(el, color)}${label}${letters(el, sizeOf(el), '#1d2228', 'center')}${geometry(path.map(([a, b], i) => row(i ? 'LineTo' : 'MoveTo', i, { X: a, Y: b })), { fill: false })}${words(el.text)}</Shape>`;
  }
  function shape(el) {
    if (el.type === 'line') return connector(el);
    const { fill, stroke: line, ink } = colorsOf(el);
    const { w, h, head } = box(el);
    const data = ['image', 'icon'].includes(el.type) && /^data:image\/(png|jpeg|gif);base64,(.+)$/.exec(imageOf(el) ?? '');
    if (data) {
      const file = `image${media.length + 1}.${data[1] === 'jpeg' ? 'jpg' : data[1]}`;
      media.push([file, unbase64(data[2])]);
      return `<Shape ID="${ids.get(el.key)}" NameU="Picture.${ids.get(el.key)}" Name="Picture.${ids.get(el.key)}" Type="Foreign" LineStyle="0" FillStyle="0" TextStyle="0">${head}${cells({ LinePattern: 0, FillPattern: 0, ImgOffsetX: 0, ImgOffsetY: 0, ImgWidth: w, ImgHeight: h })}${link(el)}${outline('rect', w, h, { fill: false, line: false })}<ForeignData ForeignType="Bitmap" CompressionType="${data[1] === 'png' ? 'PNG' : data[1] === 'gif' ? 'GIF' : 'JPEG'}"><Rel r:id="rId${media.length + 1}"/></ForeignData></Shape>`;
    }
    if (el.type === 'pen') {
      const pts = [...penPath(el).matchAll(/([MLQ])([^MLQ]+)/g)].map(([, , v]) => v.trim().split(/[\s,]+/).map(Number).slice(-2));
      return `${open(el, 'Freeform')}${head}${cells({ FillPattern: 0 })}${stroke(el, PALETTE[el.color]?.strong ?? ink)}${geometry(pts.map(([a, b], i) => row(i ? 'LineTo' : 'MoveTo', i, { X: a / PX, Y: h - b / PX })), { fill: false })}</Shape>`;
    }
    const kind = el.type === 'shape' ? el.style.shape ?? 'rect' : el.type === 'card' || el.type === 'activity' ? 'round' : 'rect';
    const title = el.type === 'note' ? 'Sticky note' : el.type === 'text' ? 'Text' : el.type === 'frame' ? 'Frame' : NAMES[kind] ?? 'Rectangle';
    const align = el.style.align ?? (['text', 'frame'].includes(el.type) ? 'left' : 'center');
    const paint = `${fill ? cells({ FillForegnd: fill, FillPattern: 1 }) : cells({ FillPattern: 0 })}${line ? stroke({ ...el, style: { ...el.style, width: el.type === 'frame' ? 1 : el.style.width } }, line) : cells({ LinePattern: 0 })}${kind === 'round' ? cells({ Rounding: Math.min(w, h) / 5 }) : ''}`;
    // Le titre d'un cadre s'écrit au-dessus de lui, comme à l'écran.
    const above = el.type === 'frame' ? cells({ TxtPinX: w / 2, TxtPinY: h + 0.13, TxtWidth: w, TxtHeight: 0.25, TxtLocPinX: w / 2, TxtLocPinY: 0.125 }) : '';
    return `${open(el, title)}${head}${paint}${above}${cells({ VerticalAlign: el.type === 'text' ? 0 : 1 })}${link(el)}${letters(el, sizeOf(el), ink, align)}${outline(kind, w, h, { fill: Boolean(fill), line: Boolean(line) })}${words(el.type === 'frame' ? el.text : textOf(el))}</Shape>`;
  }
  const order = [...elements].sort((a, b) => (b.type === 'frame') - (a.type === 'frame') || a.z - b.z);
  const shapes = order.map(shape).join('\n');
  const page = `${HEAD}<PageContents ${NS}><Shapes>${shapes}</Shapes>${joints.length ? `<Connects>${joints.join('')}</Connects>` : ''}</PageContents>`;
  const pages = `${HEAD}<Pages ${NS}><Page ID="0" NameU="Page-1" Name="${x((name || 'Page-1').slice(0, 31))}" ViewScale="-1"><PageSheet LineStyle="0" FillStyle="0" TextStyle="0">${cells({ PageWidth: wide, PageHeight: tall, PageScale: 1, DrawingScale: 1, DrawingSizeType: 0, DrawingScaleType: 0 })}</PageSheet><Rel r:id="rId1"/></Page></Pages>`;
  const type = (part, kind) => `<Override PartName="/${part}" ContentType="application/vnd.ms-visio.${kind}+xml"/>`;
  const types = `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="gif" ContentType="image/gif"/>${type('visio/document.xml', 'drawing.main')}${type('visio/pages/pages.xml', 'pages')}${type('visio/pages/page1.xml', 'page')}${type('visio/masters/masters.xml', 'masters')}${type('visio/masters/master1.xml', 'master')}</Types>`;
  return zip([['[Content_Types].xml', types], ['_rels/.rels', rels([['document', 'visio/document.xml']])], ['visio/document.xml', DOCUMENT], ['visio/_rels/document.xml.rels', rels([['masters', 'masters/masters.xml'], ['pages', 'pages/pages.xml']])], ['visio/masters/masters.xml', MASTERS], ['visio/masters/_rels/masters.xml.rels', rels([['master', 'master1.xml']])], ['visio/masters/master1.xml', CONNECTOR],
    ['visio/pages/pages.xml', pages], ['visio/pages/_rels/pages.xml.rels', rels([['page', 'page1.xml']])], ['visio/pages/page1.xml', page], ['visio/pages/_rels/page1.xml.rels', rels([['master', '../masters/master1.xml'], ...media.map(([f]) => ['http://schemas.openxmlformats.org/officeDocument/2006/relationships/image', `../media/${f}`])])], ...media.map(([f, bytes]) => [`visio/media/${f}`, bytes])]);
}
