// Le tableau (ou une sélection) en un fichier SVG autonome, en clair : mêmes tracés et même coupe des lignes qu'à l'écran. Tout texte est échappé, aucune adresse externe.
import { shownText } from './branch.js';
import { INK, PALETTE } from './palette.js';
import { boxOf, capPath, linePath, penPath, shapePath, textBox, union } from './geometry.js';
import { LINE, sizeOf, wrap } from './textfit.js';
import { viewOf } from './activity.js';
import { drawActivity } from './activity-draw.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const n = v => Math.round(v * 100) / 100;
const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const strong = el => PALETTE[el.color]?.strong ?? INK;
const soft = el => PALETTE[el.color]?.soft ?? '#ffffff';

function textLines(text, box, { size, bold, italic, strike, color, align = 'left', middle = false }, measure) {
  if (!text) return '';
  const lines = wrap(text, box.w, size, measure, bold);
  const total = lines.length * size * LINE;
  const top = box.y + (middle ? Math.max(0, (box.h - total) / 2) : 0);
  const x = align === 'center' ? box.x + box.w / 2 : align === 'right' ? box.x + box.w : box.x;
  const spans = lines.map((l, i) => (l ? `<tspan x="${n(x)}" y="${n(top + (i + 0.5) * size * LINE + size * 0.35)}">${esc(l)}</tspan>` : '')).join('');
  return `<text font-size="${size}" fill="${color}" text-anchor="${{ left: 'start', center: 'middle', right: 'end' }[align]}"${bold ? ' font-weight="700"' : ''}${italic ? ' font-style="italic"' : ''}${strike ? ' text-decoration="line-through"' : ''}>${spans}</text>`;
}
const styleText = (el, measure, extra) => { const box = textBox(el); return textLines(shownText(el.text), box, { size: sizeOf(el, box, measure), bold: el.style.bold, italic: el.style.italic, strike: el.style.strike, color: INK, align: el.style.align, ...extra }, measure); };
const dash = el => (el.style.dash ? ` stroke-dasharray="${(el.style.width ?? 2) * 3} ${(el.style.width ?? 2) * 2.5}"` : '');

const DRAW = {
  note: (el, c) => `<rect width="${el.w}" height="${el.h}" rx="4" fill="${soft(el)}"/>${styleText(el, c.measure, { align: el.style.align ?? 'center', middle: true })}`,
  text: (el, c) => styleText(el, c.measure, { color: el.color === 'gray' ? INK : strong(el) }),
  shape(el, c) {
    const fill = { none: 'none', solid: strong(el), soft: soft(el) }[el.style.fill] ?? '#ffffff';
    return `<path d="${shapePath(el.style.shape, el.w, el.h)}" fill="${fill}" stroke="${strong(el)}" stroke-width="${el.style.width ?? 2}" stroke-linejoin="round"${dash(el)}/>${styleText(el, c.measure, { align: el.style.align ?? 'center', middle: true, color: el.style.fill === 'solid' ? '#ffffff' : INK })}`;
  },
  frame: el => `<rect width="${el.w}" height="${el.h}" rx="8" fill="${soft(el)}" fill-opacity="0.18" stroke="${strong(el)}" stroke-opacity="0.45"/><text y="-9" font-size="14" font-weight="700" fill="${strong(el)}">${esc(el.text)}</text>`,
  pen: el => `<path d="${penPath(el)}" fill="none" stroke="${el.style.marker ? soft(el) : strong(el)}" stroke-width="${el.style.width ?? 3}" stroke-linecap="round" stroke-linejoin="round"${el.style.marker ? ' stroke-opacity="0.75"' : ''}/>`,
  image(el, c) { const data = c.imageOf(el); return data ? `<image width="${el.w}" height="${el.h}" preserveAspectRatio="xMidYMid slice" href="${esc(data)}"/>` : `<rect width="${el.w}" height="${el.h}" fill="#e6e9ed"/>`; },
  activity(el, c) { const a = c.activityOf ? c.activityOf(el) : { view: viewOf(el), labels: { kind: '', status: '' } }; return a?.view ? drawActivity(el, a, c.measure, { esc, ink: INK, soft: soft(el), strong: strong(el), textLines: (text, box, style) => textLines(text, box, style, c.measure) }) : ''; },
  card(el, c) {
    const card = c.cardOf(el);
    const tall = card.poster || card.picture ? Math.max(0, el.h - 38 - 14 * LINE - 14) : 0; // la vignette d'une vidéo ou la capture d'une page, au-dessus de son titre
    const [cx, cy] = [el.w / 2, 30 + tall / 2];
    const view = `x="12" y="30" width="${n(el.w - 24)}" height="${n(tall)}"`;
    const disk = card.poster ? `<circle cx="${n(cx)}" cy="${n(cy)}" r="24" fill="#ffffff"/><path d="M${n(cx - 7)} ${n(cy - 11)}L${n(cx + 12)} ${n(cy)}L${n(cx - 7)} ${n(cy + 11)}Z" fill="${INK}"/>` : '';
    const poster = tall > 40 ? `${card.picture ? `<image ${view} preserveAspectRatio="xMidYMin slice" href="${esc(card.picture)}"/>` : `<rect ${view} rx="6" fill="${INK}"/>`}${disk}` : '';
    const down = poster ? tall + 8 : 0;
    const box = { x: 12, y: 30 + down, w: el.w - 24, h: el.h - 38 - down };
    const title = wrap(card.title, box.w, 14, c.measure, true).slice(0, 2).join('\n');
    const used = title.split('\n').length * 14 * LINE;
    return `<rect width="${el.w}" height="${el.h}" rx="8" fill="#ffffff" stroke="#c3cad6"/><text x="12" y="20" font-size="11" fill="#5f6b7e">${esc(card.kind)}</text>${poster}${textLines(title, box, { size: 14, bold: true, color: INK }, c.measure)}${poster ? '' : textLines(card.lines.join(' · '), { ...box, y: box.y + used + 4 }, { size: 12, color: '#5f6b7e' }, c.measure)}`;
  },
};
function drawLine(el, c) {
  const p = linePath(el, c.get);
  const width = el.style.width ?? 2;
  const cap = (kind, at, dir) => { const s = capPath(kind, at, dir, width); return s ? `<path d="${s.d}" fill="${s.fill ? strong(el) : 'none'}" stroke="${strong(el)}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>` : ''; };
  const label = el.text ? (() => { const w = Math.min(200, c.measure(el.text, 12, false) + 12); return `<rect x="${n(p.mid.x - w / 2)}" y="${n(p.mid.y - 10)}" width="${n(w)}" height="20" rx="4" fill="#ffffff"/><text x="${n(p.mid.x)}" y="${n(p.mid.y + 4)}" font-size="12" text-anchor="middle" fill="${INK}">${esc(el.text)}</text>`; })() : '';
  return `<path d="${p.d}" fill="none" stroke="${strong(el)}" stroke-width="${width}" stroke-linecap="round"${dash(el)}/>${cap(el.style.start ?? 'none', p.start, p.dirStart)}${cap(el.style.end ?? 'arrow', p.end, p.dirEnd)}${label}`;
}

export function extentOf(elements, get) {
  return union(elements.map(el => { if (el.type === 'line') return linePath(el, get).box; const b = boxOf(el); return el.type === 'frame' ? { ...b, y: b.y - 28, h: b.h + 28 } : b; }));
}
// `frame` : ne montrer que ce cadre, sans son titre ni marge.
// options : { get(clé), measure, imageOf(el) -> data:…, cardOf(el) -> { kind, title, lines }, activityOf(el) -> { view, labels }, padding, background }
export function toSvg(elements, { padding = 32, background = '#ffffff', frame = null, ...c }) {
  const u = frame ?? extentOf(elements, c.get) ?? { x: 0, y: 0, w: 100, h: 100 };
  if (frame) padding = 0;
  const [x, y, w, h] = [u.x - padding, u.y - padding, u.w + 2 * padding, u.h + 2 * padding].map(n);
  const body = elements.map(el => {
    if (el.type === 'line') return `<g>${drawLine(el, c)}</g>`;
    if (!DRAW[el.type]) return '';
    return `<g transform="translate(${n(el.x)} ${n(el.y)})${el.rot ? ` rotate(${n(el.rot)} ${n(el.w / 2)} ${n(el.h / 2)})` : ''}">${DRAW[el.type](el, c)}</g>`;
  }).join('\n');
  const back = background ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${background}"/>` : '';
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}" font-family="${esc(FONT)}">${back}${body}</svg>`, width: w, height: h };
}
