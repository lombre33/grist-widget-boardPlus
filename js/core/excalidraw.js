// Le format ouvert d'Excalidraw (.excalidraw, JSON) : lecture et écriture. On ne reprend que le format, pas le moteur. Ce qui n'a pas d'équivalent est rapproché au plus près.
import { PALETTE, INK } from './palette.js';
import { safeUrl } from './clipboard.js';
import { linkCard } from './video.js';
import { newKey, normalize } from './model.js';
import { linePath, penFrom } from './geometry.js';

const KINDS = { rectangle: 'rect', ellipse: 'ellipse', diamond: 'diamond' };
const BACK = { rect: 'rectangle', round: 'rectangle', ellipse: 'ellipse', diamond: 'diamond' };

const rgb = hex => { const m = /^#?([0-9a-f]{6})$/i.exec(String(hex)); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export function nearestColor(hex) {
  const c = rgb(hex);
  if (!c || Math.max(...c) - Math.min(...c) < 12) return 'gray'; // un gris, un noir ou un blanc n'a pas de teinte
  let best = 'gray';
  let far = Infinity;
  for (const [name, p] of Object.entries(PALETTE)) for (const v of [p.soft, p.strong]) {
    const d = rgb(v).reduce((n, x, i) => n + (x - c[i]) ** 2, 0);
    if (d < far) { far = d; best = name; }
  }
  return best;
}
const WIDTHS = w => Math.max(1, Math.min(12, Math.round(w || 2)));
const DEG = 180 / Math.PI;

function lineFrom(e, base, keys) {
  const pts = e.points?.length ? e.points : [[0, 0], [100, 0]];
  const last = pts[pts.length - 1];
  const cap = v => (v === 'arrow' ? 'arrow' : v === 'triangle' ? 'triangle' : v ? 'dot' : 'none');
  return normalize({ ...base, type: 'line', w: 0, h: 0, from: keys.get(e.startBinding?.elementId) ?? '', to: keys.get(e.endBinding?.elementId) ?? '',
    style: { route: e.elbowed ? 'elbow' : e.roundness && pts.length > 2 ? 'curve' : 'straight', start: cap(e.startArrowhead), end: cap(e.endArrowhead), width: WIDTHS(e.strokeWidth), dash: e.strokeStyle && e.strokeStyle !== 'solid',
      p1: [e.x + pts[0][0], e.y + pts[0][1]], p2: [e.x + last[0], e.y + last[1]] } });
}
// Une ligne fermée est un contour : un dessin, qui garde ses sommets.
const isClosed = e => e.type === 'line' && (e.polygon || (e.points?.length > 3 && Math.hypot(e.points[0][0] - e.points.at(-1)[0], e.points[0][1] - e.points.at(-1)[1]) < 1));
const SKIPPED = { image: 'images' };
// Rend { elements, images: [{ key, data }], ignored: { sorte: nombre } } ou null quand ce n'est pas un fichier Excalidraw.
export function fromExcalidraw(doc) {
  if (!doc || !Array.isArray(doc.elements) || (doc.type && !/^excalidraw/.test(doc.type))) return null;
  const alive = doc.elements.filter(e => e && !e.isDeleted);
  const keys = new Map(alive.map(e => [e.id, newKey()]));
  const texts = new Map(alive.filter(e => e.type === 'text' && e.containerId).map(e => [e.containerId, e.originalText ?? e.text ?? '']));
  const byHolder = new Map(alive.filter(e => e.type === 'text' && e.containerId).map(e => [e.containerId, e]));
  const images = [];
  const elements = [];
  const ignored = {};
  alive.forEach((e, i) => {
    const filled = e.backgroundColor && e.backgroundColor !== 'transparent';
    const base = { key: keys.get(e.id), x: e.x, y: e.y, w: e.width, h: e.height, z: i + 1, rot: (e.angle || 0) * DEG, group: e.groupIds?.at(-1) ?? '', text: texts.get(e.id) ?? '', color: nearestColor(filled ? e.backgroundColor : e.strokeColor), link: safeUrl(e.link) ? { kind: 'url', url: safeUrl(e.link) } : null, style: { ...(e.locked ? { locked: true } : {}), ...(e.opacity < 100 ? { opacity: e.opacity / 100 } : {}) } };
    const words = byHolder.get(e.id);
    const label = words ? { ...(words.textAlign && words.textAlign !== 'center' ? { align: words.textAlign } : {}), ...(words.fontSize ? { size: Math.round(words.fontSize) } : {}) } : {};
    if (KINDS[e.type]) elements.push(normalize({ ...base, type: 'shape', style: { ...base.style, ...label, shape: e.type === 'rectangle' && e.roundness ? 'round' : KINDS[e.type], fill: filled ? 'soft' : 'none', width: WIDTHS(e.strokeWidth), dash: Boolean(e.strokeStyle && e.strokeStyle !== 'solid') } }));
    else if (e.type === 'stickynote') elements.push(normalize({ ...base, type: 'note', style: { ...base.style, ...label } }));
    else if ((e.type === 'embeddable' || e.type === 'iframe') && safeUrl(e.link)) elements.push(normalize({ ...base, ...linkCard(safeUrl(e.link)), w: e.width, h: e.height }));
    else if (isClosed(e)) { const pen = penFrom(e.points.map(p => [e.x + p[0], e.y + p[1]])); elements.push(normalize({ ...base, ...pen, type: 'pen', style: { ...base.style, pts: pen.pts, pw: pen.w, ph: pen.h, width: WIDTHS(e.strokeWidth) } })); }
    else if (e.type === 'arrow' || e.type === 'line') elements.push(lineFrom(e, base, keys));
    else if (e.type === 'freedraw') { const pen = penFrom((e.points ?? []).map(p => [e.x + p[0], e.y + p[1]])); elements.push(normalize({ ...base, ...pen, type: 'pen', style: { ...base.style, pts: pen.pts, pw: pen.w, ph: pen.h, width: WIDTHS(e.strokeWidth * 2) } })); }
    else if (e.type === 'text' && !e.containerId) elements.push(normalize({ ...base, type: 'text', w: Math.max(40, e.width + 12), h: e.height + 4, text: e.originalText ?? e.text ?? '', style: { ...base.style, size: Math.round(e.fontSize || 20), ...(['center', 'right'].includes(e.textAlign) ? { align: e.textAlign } : {}) } }));
    else if (e.type === 'frame' || e.type === 'magicframe') elements.push(normalize({ ...base, type: 'frame', text: e.name || 'Frame' }));
    else if (e.type === 'image' && /^data:image\//.test(doc.files?.[e.fileId]?.dataURL ?? '')) { const image = newKey(); images.push({ key: image, data: doc.files[e.fileId].dataURL }); elements.push(normalize({ ...base, type: 'image', style: { ...base.style, image } })); }
    else if (e.type !== 'text') { const kind = SKIPPED[e.type] ?? 'shapes'; ignored[kind] = (ignored[kind] ?? 0) + 1; }
  });
  return { elements, images, ignored };
}

const seed = i => 1000 + i * 7919;
export function toExcalidraw(elements, { get, imageOf = () => null, textOf = el => el.text } = {}) {
  const out = [];
  const files = {};
  const common = (el, i) => ({ id: el.key, x: el.x, y: el.y, width: el.w, height: el.h, angle: (el.rot || 0) / DEG, strokeColor: PALETTE[el.color]?.strong ?? INK, backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: el.style.width ?? 2, strokeStyle: el.style.dash ? 'dashed' : 'solid',
    roughness: 0, opacity: Math.round((typeof el.style.opacity === 'number' ? el.style.opacity : 1) * 100), groupIds: el.group ? [el.group] : [], frameId: null, roundness: null, seed: seed(i), version: 1, versionNonce: seed(i), isDeleted: false, boundElements: [], updated: 1, link: el.link?.kind === 'url' ? el.link.url : null, locked: Boolean(el.style.locked) });
  const label = (el, i, text, size) => ({ ...common(el, i), id: `${el.key}-t`, type: 'text', x: el.x + 8, y: el.y + el.h / 2 - size * 0.65, width: el.w - 16, height: size * 1.3, strokeColor: INK, text, originalText: text, fontSize: size, fontFamily: 2, textAlign: 'center', verticalAlign: 'middle', containerId: el.key, lineHeight: 1.25, autoResize: true });
  elements.forEach((el, i) => {
    const c = common(el, i);
    if (el.type === 'line') {
      const p = linePath(el, get);
      out.push({ ...c, type: 'arrow', x: p.start.x, y: p.start.y, width: Math.abs(p.end.x - p.start.x), height: Math.abs(p.end.y - p.start.y), points: [[0, 0], [p.end.x - p.start.x, p.end.y - p.start.y]], startArrowhead: el.style.start && el.style.start !== 'none' ? el.style.start : null,
        endArrowhead: (el.style.end ?? 'arrow') === 'none' ? null : (el.style.end ?? 'arrow'), startBinding: el.from ? { elementId: el.from, focus: 0, gap: 4 } : null, endBinding: el.to ? { elementId: el.to, focus: 0, gap: 4 } : null });
    } else if (el.type === 'pen') {
      const sx = el.w / (el.style.pw || el.w || 1); const sy = el.h / (el.style.ph || el.h || 1);
      out.push({ ...c, type: 'freedraw', strokeWidth: (el.style.width ?? 3) / 2, points: (el.style.pts ?? []).map(p => [p[0] * sx, p[1] * sy]), pressures: [], simulatePressure: true });
    } else if (el.type === 'frame') out.push({ ...c, type: 'frame', name: el.text });
    else if (el.type === 'text') out.push({ ...c, type: 'text', text: el.text, originalText: el.text, fontSize: el.style.size ?? 20, fontFamily: 2, textAlign: el.style.align ?? 'left', verticalAlign: 'top', containerId: null, lineHeight: 1.25, autoResize: true });
    else if (el.type === 'image') { const data = imageOf(el); if (data) { files[el.style.image] = { id: el.style.image, dataURL: data, mimeType: data.slice(5, data.indexOf(';')), created: 1 }; out.push({ ...c, type: 'image', fileId: el.style.image, status: 'saved', scale: [1, 1] }); } }
    else {
      const text = textOf(el);
      const shape = el.type === 'shape';
      const fill = shape && (el.style.fill ?? 'paper') === 'none' ? 'transparent' : shape && (el.style.fill ?? 'paper') === 'paper' ? '#ffffff' : PALETTE[el.color]?.[el.style.fill === 'solid' ? 'strong' : 'soft'] ?? '#ffffff';
      out.push({ ...c, type: BACK[el.style.shape] ?? 'rectangle', roundness: el.style.shape === 'round' ? { type: 3 } : null, backgroundColor: fill, strokeColor: el.type === 'note' ? 'transparent' : c.strokeColor, boundElements: text ? [{ id: `${el.key}-t`, type: 'text' }] : [] });
      if (text) out.push(label(el, i, text, el.style.size ?? 16));
    }
  });
  return { type: 'excalidraw', version: 2, source: 'Board+', elements: out, appState: { viewBackgroundColor: '#ffffff', gridSize: null }, files };
}
