// Le design d'un cadre et d'un élément : formats, polices, couleurs libres, dégradés, ombres, images recadrées, découpe et inspection. Pur : l'écran et l'export dessinent avec les mêmes valeurs.
// Toute valeur de `style` peut venir d'un fichier importé ou d'une cellule de Grist : elle passe par une fonction d'ici avant d'être dessinée, jamais telle quelle.
import { INK, PALETTE } from './palette.js';
import { boxOf, center, contains, frameOf, rotate, shapePath } from './geometry.js';
import { round } from './model.js';
import { FREE, familyOf, isFree } from './fonts.js';

const MM = 96 / 25.4;
const mm = (w, h) => ({ w: Math.round(w * MM), h: Math.round(h * MM), mm: [w, h] });
export const FORMATS = Object.freeze({
  a4: mm(210, 297), a4l: mm(297, 210), a3: mm(297, 420), a3l: mm(420, 297), a5: mm(148, 210), badge: mm(86, 54), slide: { w: 1280, h: 720 }, square: { w: 1080, h: 1080 }, story: { w: 1080, h: 1920 }, banner: { w: 1500, h: 500 },
});
export const SCREENS = Object.freeze({ phone: { w: 390, h: 844 }, tablet: { w: 820, h: 1180 }, desktop: { w: 1440, h: 900 }, widget: { w: 700, h: 400 } });
export const KINDS = Object.freeze(['design', 'screen']);
export const isSheet = el => el?.type === 'frame' && KINDS.includes(el.style.kind);
export const isScreen = el => isSheet(el) && el.style.kind === 'screen';
// Le format d'un cadre d'après sa taille, ou null (taille libre).
export function formatOf(el) {
  const known = isScreen(el) ? SCREENS : FORMATS;
  return Object.keys(known).find(k => Math.abs(known[k].w - el.w) < 1 && Math.abs(known[k].h - el.h) < 1) ?? null;
}
export const toMm = px => Math.round(px / MM * 10) / 10;
export const POINTS = 0.75; // un pixel d'un cadre à format, en points d'un PDF : un A4 sort en A4

const UI_FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
// Des polices déjà sur les ordinateurs : rien n'est téléchargé.
export const FONTS = Object.freeze({
  system: UI_FONT, humanist: "Seravek, 'Gill Sans Nova', Ubuntu, Calibri, 'DejaVu Sans', sans-serif", geometric: "Avenir, Montserrat, Corbel, 'URW Gothic', sans-serif", serif: "Charter, 'Bitstream Charter', 'Sitka Text', Cambria, 'Liberation Serif', serif",
  elegant: "Didot, 'Bodoni MT', 'Noto Serif Display', 'URW Palladio L', P052, Sylfaen, serif", slab: "Rockwell, 'Rockwell Nova', 'Roboto Slab', 'DejaVu Serif', 'Sitka Small', serif", condensed: "Bahnschrift, 'DIN Alternate', 'Franklin Gothic Medium', 'Nimbus Sans Narrow', sans-serif",
  hand: "'Segoe Print', 'Bradley Hand', Chilanka, TSCu_Comic, casual, cursive", mono: "ui-monospace, 'Cascadia Code', 'Source Code Pro', Menlo, Consolas, 'DejaVu Sans Mono', monospace",
});
export const fontStack = id => (isFree(id) ? `'${familyOf(id)}', ${FONTS[FREE[id].like]}` : Object.hasOwn(FONTS, id) ? FONTS[id] : UI_FONT);
export const isFont = id => isFree(id) || Object.hasOwn(FONTS, id);
// La police d'un `font-family` écrit par fontStack.
export const fontOf = stack => [...Object.keys(FREE), ...Object.keys(FONTS)].find(id => fontStack(id) === stack) ?? 'system';
// Les styles de texte réutilisables. `head` : la police des titres de la marque ; sinon celle du corps.
export const TEXT_ROLES = Object.freeze({ title: { size: 64, bold: true, leading: 1.1, head: true }, subtitle: { size: 32, leading: 1.25, head: true }, heading: { size: 24, bold: true, leading: 1.25, head: true }, body: { size: 16, leading: 1.45 }, caption: { size: 12, leading: 1.4 } });
export function roleStyle(role, brand = null) {
  const r = TEXT_ROLES[role];
  if (!r) return {};
  const font = r.head ? brand?.heading : brand?.body;
  return { role, size: r.size, bold: r.bold, leading: r.leading, font: font && font !== 'system' ? font : undefined };
}

const clamp = (v, low, high, fallback) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : fallback);
export const hexOr = (v, fallback = null) => (/^#[0-9a-f]{6}$/i.test(v) ? String(v).toLowerCase() : fallback);
const channels = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
export function luminance(hex) { const [r, g, b] = channels(hex).map(v => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }
export const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
export const inkOn = hex => (contrast('#ffffff', hex) >= contrast(INK, hex) ? '#ffffff' : INK);

export const opacityOf = el => clamp(el.style.opacity, 0.05, 1, 1);
export const shadowOf = el => (['soft', 'strong'].includes(el.style.shadow) ? el.style.shadow : null);
export const SHADOWS = Object.freeze({ soft: { dy: 2, blur: 5, alpha: 0.22 }, strong: { dy: 10, blur: 16, alpha: 0.34 } });
export const radiusOf = (el, fallback = 0) => Math.min(clamp(el.style.radius, 0, 2000, fallback), el.w / 2, el.h / 2);
export const leadingOf = el => clamp(el.style.leading, 0.8, 3, 1.3);
export const marginOf = el => clamp(el.style.margin, 0, Math.min(el.w, el.h) / 2 - 1, 0);
// Le dégradé d'un élément : { from, to, angle } ou null.
export function gradientOf(el) {
  if (el.style.fill !== 'gradient') return null;
  const from = hexOr(el.style.paint, PALETTE[el.color]?.strong ?? INK);
  return { from, to: hexOr(el.style.paint2, PALETTE[el.color]?.soft ?? '#ffffff'), angle: clamp(el.style.angle, 0, 360, 135) };
}
// Les deux bouts d'un dégradé dans une boîte, à la règle de CSS (linear-gradient) : l'export SVG et l'écran tombent pareil.
export function gradientLine(w, h, angle) {
  const a = angle * Math.PI / 180;
  const [sin, cos] = [Math.sin(a), Math.cos(a)];
  const half = (Math.abs(w * sin) + Math.abs(h * cos)) / 2;
  return { x1: round(w / 2 - sin * half) + 0, y1: round(h / 2 + cos * half) + 0, x2: round(w / 2 + sin * half), y2: round(h / 2 - cos * half) + 0 };
}
// La couleur du texte d'un élément quand son style la décide : choisie, ou lisible sur un fond libre. null : la règle ordinaire du type.
export function inkOf(el) {
  const own = hexOr(el.style.ink);
  if (own) return own;
  const paint = hexOr(el.style.paint);
  if (el.type === 'text') return paint;
  if (el.type === 'shape' && el.style.fill === 'gradient') return inkOn(gradientOf(el).from);
  if (paint && (el.type === 'note' || (el.type === 'shape' && ['solid', 'soft'].includes(el.style.fill)))) return inkOn(paint);
  return null;
}
const rounded = (w, h, r) => (r ? `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${r}A${r} ${r} 0 0 1 0 ${h - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z` : `M0 0H${w}V${h}H0Z`);
export const boxPath = (el, fallback = 0) => rounded(el.w, el.h, round(radiusOf(el, fallback)));
// Le contour d'une forme ; un rectangle suit l'arrondi choisi.
export const outline = el => (el.style.radius !== undefined && ['rect', 'round', undefined].includes(el.style.shape) ? boxPath(el) : shapePath(el.style.shape, el.w, el.h));

// ---------- images ----------
export const cropOf = el => { const c = el.style.crop ?? {}; return { z: clamp(c.z, 1, 8, 1), x: clamp(c.x, 0, 1, 0.5), y: clamp(c.y, 0, 1, 0.5) }; };
// La place de l'image entière dans sa boîte : elle la couvre, agrandie de `z`, poussée vers `x`, `y`. `ratio` : largeur sur hauteur du fichier.
export function imagePlace(el, ratio) {
  const { z, x, y } = cropOf(el);
  const r = ratio > 0 ? ratio : el.w / el.h;
  const cover = r > el.w / el.h ? { w: el.h * r, h: el.h } : { w: el.w, h: el.w / r };
  const [w, h] = [cover.w * z, cover.h * z];
  return { x: round(x * (el.w - w)), y: round(y * (el.h - h)), w: round(w), h: round(h) };
}
export const imageRadius = el => (el.style.mask === 'circle' ? Math.min(el.w, el.h) / 2 : radiusOf(el, el.type === 'frame' ? 0 : 4));
export const filtersOf = el => ({ bright: clamp(el.style.bright, 0.2, 2, 1), contrast: clamp(el.style.contrast, 0.2, 2, 1), gray: clamp(el.style.gray, 0, 1, 0) });
export function cssFilter(el) {
  const f = filtersOf(el);
  return [f.bright !== 1 && `brightness(${f.bright})`, f.contrast !== 1 && `contrast(${f.contrast})`, f.gray > 0 && `grayscale(${f.gray})`].filter(Boolean).join(' ');
}

// ---------- découpe ----------
export const clips = el => isSheet(el) && el.style.clip !== false;
export const sheetOf = (el, sheets) => (el.type === 'frame' || el.type === 'line' ? null : frameOf(el, sheets));
// Le cadre vu depuis l'élément (tourné ou non), en points de sa propre boîte ; null quand rien ne dépasse.
export function clipPolygon(el, sheet) {
  if (!sheet || !clips(sheet) || contains(sheet, boxOf(el))) return null;
  const c = center(el);
  return [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => { const p = rotate({ x: sheet.x + i * sheet.w, y: sheet.y + j * sheet.h }, c, -(el.rot || 0)); return [round(p.x - el.x), round(p.y - el.y)]; });
}
// Les repères d'un cadre : ses marges, une boîte de plus où s'aimanter.
export function marginBox(el) { const m = isSheet(el) ? marginOf(el) : 0; return m ? { x: el.x + m, y: el.y + m, w: el.w - 2 * m, h: el.h - 2 * m } : null; }

// ---------- inspecter ----------
const px = n => `${round(n)}px`;
// Le CSS d'un élément, tel qu'un développeur l'écrirait dans son cadre.
export function cssOf(el, sheet = null) {
  const s = el.style;
  const out = [];
  const add = (k, v) => { if (v !== null && v !== undefined && v !== '') out.push(`${k}: ${v};`); };
  if (sheet) { add('position', 'absolute'); add('left', px(el.x - sheet.x)); add('top', px(el.y - sheet.y)); }
  add('width', px(el.w));
  if (el.type !== 'text') add('height', px(el.h));
  if (el.rot) add('transform', `rotate(${el.rot}deg)`);
  if (el.type === 'stack') { add('display', 'flex'); if (s.dir !== 'row') add('flex-direction', 'column'); add('gap', px(s.gap ?? 12)); add('padding', px(s.pad ?? 16)); add('align-items', { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch' }[s.align ?? 'start']); }
  const g = gradientOf(el);
  const paint = hexOr(s.paint);
  if (g) add('background', `linear-gradient(${g.angle}deg, ${g.from}, ${g.to})`);
  else if (paint && el.type !== 'text') add('background', paint);
  else if (el.type === 'note' || (el.type === 'shape' && s.fill === 'soft')) add('background', PALETTE[el.color]?.soft);
  else if (el.type === 'shape' && s.fill === 'solid') add('background', PALETTE[el.color]?.strong);
  if (el.type === 'shape' && (s.width ?? 2) > 0) add('border', `${s.width ?? 2}px ${s.dash ? 'dashed' : 'solid'} ${paint ?? PALETTE[el.color]?.strong}`);
  const r = el.type === 'shape' && s.shape === 'ellipse' || s.mask === 'circle' ? '50%' : s.radius ? px(radiusOf(el)) : null;
  add('border-radius', r);
  if (['text', 'note', 'shape'].includes(el.type) && el.text) {
    if (s.font) add('font-family', fontStack(s.font));
    if (s.size) add('font-size', px(s.size));
    if (s.bold) add('font-weight', 700);
    if (s.italic) add('font-style', 'italic');
    if (s.leading) add('line-height', leadingOf(el));
    add('color', inkOf(el) ?? (el.type === 'text' && el.color !== 'gray' ? PALETTE[el.color]?.strong : INK));
    if (s.align) add('text-align', s.align);
  }
  if (shadowOf(el)) { const d = SHADOWS[shadowOf(el)]; add('box-shadow', `0 ${d.dy}px ${d.blur * 2}px rgba(16, 24, 40, ${d.alpha})`); }
  if (opacityOf(el) < 1) add('opacity', opacityOf(el));
  add('filter', cssFilter(el));
  return out.join('\n');
}
// Les écarts d'un élément aux quatre bords de son cadre.
export function gapsOf(el, sheet) { const b = boxOf(el); return { left: round(b.x - sheet.x), top: round(b.y - sheet.y), right: round(sheet.x + sheet.w - b.x - b.w), bottom: round(sheet.y + sheet.h - b.y - b.h) }; }
// Où poser `n` copies d'un cadre : en grille, à droite de tout ce qui est déjà à sa hauteur.
export function spread(sheet, n, frames = [], gap = 80) {
  const cols = Math.max(1, Math.ceil(Math.sqrt(n * sheet.h / sheet.w)));
  const bottom = sheet.y + Math.ceil(n / cols) * (sheet.h + gap);
  const x0 = Math.max(sheet.x + sheet.w, ...frames.filter(f => f.y < bottom && f.y + f.h > sheet.y).map(f => f.x + f.w)) + gap;
  return Array.from({ length: n }, (_, i) => ({ x: round(x0 + (i % cols) * (sheet.w + gap)), y: round(sheet.y + Math.floor(i / cols) * (sheet.h + gap)) }));
}
