// Le tableau (ou une sélection) en un fichier SVG autonome, en clair : mêmes tracés et même coupe des lignes qu'à l'écran. Tout texte est échappé, aucune adresse externe.
import { drawReport } from './report-draw.js';
import { shownText } from './branch.js';
import { INK, PALETTE, colorFor, initials } from './palette.js';
import { boxOf, linePath, penPath, textBox, union } from './geometry.js';
import { capPath, tipAt, tipsOf } from './route.js';
import { LINE, inFont, sizeOf, wrap, wrapAt } from './textfit.js';
import { followed, piecesOf, spansOf, widthIn } from './rich.js';
import { SHADOWS, boxPath, clips, filtersOf, fontStack, gradientLine, gradientOf, hexOr, imagePlace, imageRadius, inkOf, isSheet, leadingOf, opacityOf, outline, shadowOf, sheetOf } from './design.js';
import { glyph } from './glyphs.js';
import { uiHex, uiParts } from './uikit.js';
import { drawMonth } from './calendar.js';
import { drawView } from './calendar-views.js';
import { cut, drawFree, drawLive } from './table.js';
import { drawTags } from './tags.js';
import { drawKanban } from './kanban.js';
import { viewOf } from './activity.js';
import { drawActivity } from './activity-draw.js';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const n = v => Math.round(v * 100) / 100;
const FONT = fontStack('system');
const strong = el => hexOr(el.style.paint, PALETTE[el.color]?.strong ?? INK);
const soft = el => hexOr(el.style.paint, PALETTE[el.color]?.soft ?? '#ffffff');

// Un texte dont quelques mots ont leur allure : chaque morceau s'écrit à sa place, mesurée ; ainsi l'image et le PDF n'ont rien à deviner.
function richLines(text, spans, box, { size, bold, italic, strike, color, align = 'left', middle = false, leading = LINE, font = null }, measure) {
  const widthOf = widthIn(text, spans, size, measure, bold);
  const lines = wrapAt(text, box.w, widthOf);
  const top = box.y + (middle ? Math.max(0, (box.h - lines.length * size * leading) / 2) : 0);
  const hexOfWord = p => (p.c ? PALETTE[p.c].strong : p.u ? PALETTE.blue.strong : color);
  return lines.map(([from, to], i) => {
    const w = widthOf(from, to);
    const x = align === 'center' ? box.x + (box.w - w) / 2 : align === 'right' ? box.x + box.w - w : box.x;
    const y = top + (i + 0.5) * size * leading + size * 0.35;
    return piecesOf(text, spans, from, to).filter(p => p.text.trim()).map(p => {
      const lead = p.text.length - p.text.trimStart().length;
      const drawn = [(strike || p.s) && 'line-through', p.u && 'underline'].filter(Boolean).join(' ');
      return `<text x="${n(x + widthOf(from, p.from + lead))}" y="${n(y)}" font-size="${size}"${font ? ` font-family="${esc(fontStack(font))}"` : ''} fill="${hexOfWord(p)}"${bold || p.b ? ' font-weight="700"' : ''}${italic || p.i ? ' font-style="italic"' : ''}${drawn ? ` text-decoration="${drawn}"` : ''}>${esc(p.text.trim())}</text>`;
    }).join('');
  }).join('');
}
function textLines(text, box, { size, bold, italic, strike, color, align = 'left', middle = false, leading = LINE, font = null }, measure) {
  if (!text) return '';
  const lines = wrap(text, box.w, size, measure, bold);
  const total = lines.length * size * leading;
  const top = box.y + (middle ? Math.max(0, (box.h - total) / 2) : 0);
  const x = align === 'center' ? box.x + box.w / 2 : align === 'right' ? box.x + box.w : box.x;
  const spans = lines.map((l, i) => (l ? `<tspan x="${n(x)}" y="${n(top + (i + 0.5) * size * leading + size * 0.35)}">${esc(l)}</tspan>` : '')).join('');
  return `<text font-size="${size}"${font ? ` font-family="${esc(fontStack(font))}"` : ''} fill="${color}" text-anchor="${{ left: 'start', center: 'middle', right: 'end' }[align]}"${bold ? ' font-weight="700"' : ''}${italic ? ' font-style="italic"' : ''}${strike ? ' text-decoration="line-through"' : ''}>${spans}</text>`;
}
const styleText = (el, measure, extra) => { const box = textBox(el); const text = shownText(el.text); const spans = el.style.spans && spansOf(followed(el.style.spans, el.text, text), text.length); return (spans?.length ? richLines.bind(null, text, spans) : textLines.bind(null, text))(box, { size: sizeOf(el, box, measure), bold: el.style.bold, italic: el.style.italic, strike: el.style.strike, align: el.style.align, leading: leadingOf(el), font: el.style.font, ...extra, color: inkOf(el) ?? extra?.color ?? INK }, inFont(measure, el)); };
// Un remplissage : le dégradé de l'élément s'il en a un (déclaré une fois dans <defs>), sinon la couleur donnée.
function paintOf(el, c, plain) {
  const g = gradientOf(el);
  if (!g) return plain;
  const l = gradientLine(el.w, el.h, g.angle);
  return `url(#${c.def(id => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${l.x1}" y1="${l.y1}" x2="${l.x2}" y2="${l.y2}"><stop stop-color="${g.from}"/><stop offset="1" stop-color="${g.to}"/></linearGradient>`)})`;
}
// Une image dans sa boîte : recadrée, arrondie, avec ses réglages de lumière.
function picture(el, c) {
  const data = c.imageOf(el);
  if (!data) return '';
  const ratio = c.ratioOf?.(el) ?? null;
  const p = imagePlace(el, ratio);
  const f = filtersOf(el);
  const linear = (slope, shift) => `<feComponentTransfer>${['R', 'G', 'B'].map(x => `<feFunc${x} type="linear" slope="${slope}" intercept="${shift}"/>`).join('')}</feComponentTransfer>`;
  const steps = [f.bright !== 1 && linear(f.bright, 0), f.contrast !== 1 && linear(f.contrast, n(0.5 - f.contrast / 2)), f.gray > 0 && `<feColorMatrix type="saturate" values="${n(1 - f.gray)}"/>`].filter(Boolean).join('');
  const filter = steps ? ` filter="url(#${c.def(id => `<filter id="${id}" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB">${steps}</filter>`)})"` : '';
  const clip = c.def(id => `<clipPath id="${id}"><path d="${boxPath({ ...el, style: { radius: imageRadius(el) } })}"/></clipPath>`);
  return `<g clip-path="url(#${clip})"><image x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" preserveAspectRatio="${ratio ? 'none' : 'xMidYMid slice'}" href="${esc(data)}"${filter}/></g>`;
}
function uiPart(p, el) {
  if (p.k === 'box') return `<rect x="${n(p.x)}" y="${n(p.y)}" width="${n(p.w)}" height="${n(p.h)}" rx="${n(p.r)}" fill="${uiHex(p.fill)}"${p.line ? ` stroke="${uiHex(p.line)}"` : ''}/>`;
  if (p.k === 'path') return `<path d="${p.d}" transform="translate(${n(p.x)} ${n(p.y)}) scale(${p.size / 24})" fill="none" stroke="${uiHex(p.line)}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
  return p.value ? `<text x="${n(p.x)}" y="${n(p.y)}" font-size="${p.size}"${el.style.font ? ` font-family="${esc(fontStack(el.style.font))}"` : ''} text-anchor="${p.anchor}" fill="${uiHex(p.fill)}"${p.bold ? ' font-weight="700"' : ''}>${esc(p.value)}</text>` : '';
}
const thick = (el, fallback) => { const w = el.style.width; return typeof w === 'number' && w >= 0 && w <= 200 ? w : fallback; };
const dash = el => (el.style.dash ? ` stroke-dasharray="${(el.style.width ?? 2) * 3} ${(el.style.width ?? 2) * 2.5}"` : '');

const section = el => `<rect width="${el.w}" height="${el.h}" rx="8" fill="${soft(el)}" fill-opacity="0.18" stroke="${strong(el)}" stroke-opacity="0.45"/><text y="-9" font-size="14" font-weight="700" fill="${strong(el)}">${esc(el.text)}</text>`;
const DRAW = {
  note: (el, c) => `<rect width="${el.w}" height="${el.h}" rx="4" fill="${soft(el)}"/>${styleText(el, c.measure, { align: el.style.align ?? 'center', middle: true })}`,
  text: (el, c) => styleText(el, c.measure, { color: el.color === 'gray' ? INK : strong(el) }),
  shape(el, c) {
    const fill = paintOf(el, c, { none: 'none', solid: strong(el), soft: soft(el) }[el.style.fill] ?? '#ffffff');
    const edge = thick(el, 2);
    return `<path d="${outline(el)}" fill="${fill}" fill-rule="evenodd"${edge ? ` stroke="${el.style.fill === 'gradient' ? fill : strong(el)}" stroke-width="${edge}" stroke-linejoin="round"${dash(el)}` : ''}/>${styleText(el, c.measure, { align: el.style.align ?? 'center', middle: true, color: el.style.fill === 'solid' ? '#ffffff' : INK })}`;
  },
  frame(el, c) {
    if (!isSheet(el)) return section(el);
    return `<path d="${boxPath(el)}" fill="${paintOf(el, c, hexOr(el.style.paint, '#ffffff'))}"/>${el.style.image ? picture(el, c) : ''}${c.bare ? '' : `<path d="${boxPath(el)}" fill="none" stroke="#c3cad6"/><text y="-9" font-size="14" font-weight="700" fill="#5f6b7e">${esc(el.text)}</text>`}`;
  },
  stack(el, c) {
    const fill = paintOf(el, c, hexOr(el.style.paint));
    const edge = thick(el, 0);
    return fill || edge ? `<path d="${boxPath(el)}" fill="${fill ?? 'none'}"${edge ? ` stroke="${PALETTE[el.color]?.strong ?? INK}" stroke-width="${edge}"` : ''}/>` : '';
  },
  icon: el => `<path d="${glyph(el.style.icon)}" transform="scale(${el.w / 24} ${el.h / 24})" fill="none" stroke="${strong(el)}" stroke-width="${thick(el, 1.8)}" stroke-linecap="round" stroke-linejoin="round"/>`,
  ui: (el, c) => uiParts(el, c.measure, c.dataOf?.(el) ?? null).map(p => uiPart(p, el)).join(''),
  pen: el => `<path d="${penPath(el)}" fill="none" stroke="${el.style.marker ? soft(el) : strong(el)}" stroke-width="${el.style.width ?? 3}" stroke-linecap="round" stroke-linejoin="round"${el.style.marker ? ' stroke-opacity="0.75"' : ''}/>`,
  image(el, c) { return c.imageOf(el) ? picture(el, c) : `<rect width="${el.w}" height="${el.h}" fill="#e6e9ed"/>`; },
  activity(el, c) { const a = c.activityOf ? c.activityOf(el) : { view: viewOf(el), labels: { kind: '', status: '' } }; return a?.view ? drawActivity(el, a, c.measure, { esc, ink: INK, soft: soft(el), strong: strong(el), textLines: (text, box, style) => textLines(text, box, style, c.measure) }) : ''; },
  card(el, c) {
    const card = c.cardOf(el);
    if (card.month?.view) return drawView(el, card.month, { esc, ink: INK, palette: PALETTE, measure: c.measure, cut, none: '…' });
    if (card.month) return drawMonth(el, card.month, { esc, ink: INK, palette: PALETTE });
    if (card.grid) return drawLive(el, card.grid, { esc, ink: INK, measure: c.measure });
    if (card.free) return drawFree(el, { esc, ink: INK, wrap, line: LINE, measure: c.measure, textLines: (text, box, style) => textLines(text, box, style, c.measure) });
    if (card.kanban) return drawKanban(el, card.kanban, { esc, ink: INK, measure: c.measure });
    if (card.report) return drawReport(el, card.report, { esc, ink: INK, measure: c.measure });
    const tall = card.poster || card.picture ? Math.max(0, el.h - 38 - 14 * LINE - 14) : 0; // la vignette d'une vidéo ou la capture d'une page, au-dessus de son titre
    const [cx, cy] = [el.w / 2, 30 + tall / 2];
    const view = `x="12" y="30" width="${n(el.w - 24)}" height="${n(tall)}"`;
    const disk = card.poster ? `<circle cx="${n(cx)}" cy="${n(cy)}" r="24" fill="#ffffff"/><path d="M${n(cx - 7)} ${n(cy - 11)}L${n(cx + 12)} ${n(cy)}L${n(cx - 7)} ${n(cy + 11)}Z" fill="${INK}"/>` : '';
    const poster = tall > 40 ? `${card.picture ? `<image ${view} preserveAspectRatio="xMidYMin slice" href="${esc(card.picture)}"/>` : `<rect ${view} rx="6" fill="${INK}"/>`}${disk}` : '';
    const down = poster ? tall + 8 : 0;
    const left = card.face ? 68 : 12;
    const box = { x: left, y: 30 + down, w: el.w - left - 12, h: el.h - 38 - down };
    const title = wrap(card.title, box.w, 14, c.measure, true).slice(0, 2).join('\n');
    const used = title.split('\n').length * 14 * LINE;
    return `<rect width="${el.w}" height="${el.h}" rx="8" fill="#ffffff" stroke="#c3cad6"/>${card.face ? faceOf(card, c) : ''}<text x="${left}" y="20" font-size="11" fill="#5f6b7e">${esc(card.kind)}</text>${poster}${textLines(title, box, { size: 14, bold: true, color: INK }, c.measure)}${poster ? '' : textLines(card.lines.join(' · '), { ...box, y: box.y + used + 4 }, { size: 12, color: '#5f6b7e' }, c.measure)}`;
  },
};
// La personne chargée de l'élément : ses initiales dans un rond, comme à l'écran.
function whoMark(el) {
  const name = el.style.who?.name;
  if (typeof name !== 'string' || !name) return '';
  return `<circle cx="6" cy="4" r="14" fill="${PALETTE[colorFor(name)].strong}" stroke="#ffffff" stroke-width="2"/><text x="6" y="8" font-size="11" font-weight="700" text-anchor="middle" fill="#ffffff">${esc(initials(name))}</text>`;
}
// Le visage d'une personne sur sa carte : sa photo, ou ses initiales.
function faceOf({ title, face }, c) {
  if (!face.photo) return `<circle cx="34" cy="34" r="22" fill="${PALETTE[colorFor(title)].strong}"/><text x="34" y="39" font-size="15" font-weight="700" text-anchor="middle" fill="#ffffff">${esc(initials(title))}</text>`;
  const clip = c.def(id => `<clipPath id="${id}"><path d="M12 34a22 22 0 1 0 44 0a22 22 0 1 0 -44 0Z"/></clipPath>`);
  return `<g clip-path="url(#${clip})"><image x="12" y="12" width="44" height="44" preserveAspectRatio="none" href="${esc(face.photo)}"/></g>`;
}
function drawLine(el, c) {
  const p = linePath(el, c.get);
  const width = el.style.width ?? 2;
  const cap = (kind, at, dir) => { const s = capPath(kind, at, dir, width); return s ? `<path d="${s.d}" fill="${s.fill === 'open' ? '#ffffff' : s.fill ? strong(el) : 'none'}" stroke="${strong(el)}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>` : ''; };
  const label = el.text ? (() => { const w = Math.min(200, c.measure(el.text, 12, false) + 12); return `<rect x="${n(p.mid.x - w / 2)}" y="${n(p.mid.y - 10)}" width="${n(w)}" height="20" rx="4" fill="#ffffff"/><text x="${n(p.mid.x)}" y="${n(p.mid.y + 4)}" font-size="12" text-anchor="middle" fill="${INK}">${esc(el.text)}</text>`; })() : '';
  const tips = tipsOf(el).map(({ end, text }) => { const w = c.measure(text, 11, false); const q = tipAt(p[end], end === 'start' ? p.dirStart : p.dirEnd, w, 14, width); return `<text x="${n(q.x)}" y="${n(q.y + 4)}" font-size="11" text-anchor="middle" fill="${INK}">${esc(text)}</text>`; }).join('');
  return `<path d="${p.d}" fill="none" stroke="${strong(el)}" stroke-width="${width}" stroke-linecap="round"${dash(el)}/>${cap(el.style.start ?? 'none', p.start, p.dirStart)}${cap(el.style.end ?? 'arrow', p.end, p.dirEnd)}${label}${tips}`;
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
  // Ce qui se déclare avant de servir (dégradés, ombres, découpes) : une fois chacun, sous un nom qui ne vient jamais d'un élément.
  const defs = new Map();
  c.def = make => { const key = make('_'); if (!defs.has(key)) { const id = `d${defs.size}`; defs.set(key, [id, make(id)]); } return defs.get(key)[0]; };
  c.bare = Boolean(frame);
  const sheets = elements.filter(isSheet);
  const body = elements.map(el => {
    if (el.style.hidden) return '';
    if (el.type === 'line') return `<g>${drawLine(el, c)}</g>`;
    if (!DRAW[el.type]) return '';
    const sheet = sheetOf(el, sheets);
    const clip = sheet && clips(sheet) ? c.def(id => `<clipPath id="${id}"><rect x="${n(sheet.x)}" y="${n(sheet.y)}" width="${n(sheet.w)}" height="${n(sheet.h)}"/></clipPath>`) : null;
    const s = el.type === 'frame' ? null : SHADOWS[shadowOf(el)];
    const shade = s ? c.def(id => `<filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feDropShadow dx="0" dy="${s.dy}" stdDeviation="${s.blur}" flood-color="#101828" flood-opacity="${s.alpha}"/></filter>`) : null;
    const look = `${opacityOf(el) < 1 ? ` opacity="${opacityOf(el)}"` : ''}${shade ? ` filter="url(#${shade})"` : ''}`;
    const drawn = `<g transform="translate(${n(el.x)} ${n(el.y)})${el.rot ? ` rotate(${n(el.rot)} ${n(el.w / 2)} ${n(el.h / 2)})` : ''}"${look}>${DRAW[el.type](el, c)}${whoMark(el)}${drawTags(el, { esc, measure: c.measure, cut })}</g>`;
    return clip ? `<g clip-path="url(#${clip})">${drawn}</g>` : drawn;
  }).join('\n');
  const back = background ? `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${background}"/>` : '';
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}" font-family="${esc(FONT)}">${defs.size ? `<defs>${[...defs.values()].map(d => d[1]).join('')}</defs>` : ''}${back}${body}</svg>`, width: w, height: h };
}
