// Les éléments d'interface des maquettes, aux jetons de la charte. Chacun se décrit en pièces simples (boîtes, textes, tracés) que l'écran et l'export dessinent pareil : il n'y a qu'un seul dessin.
// Le texte de l'élément porte ses libellés, un par ligne ; une ligne qui commence par « * » est la ligne active.
import { UI } from './palette.js';
import { glyph } from './glyphs.js';
import { hexOr, inkOn } from './design.js';

export const UI_KINDS = Object.freeze({
  button: { w: 140, h: 40 }, field: { w: 260, h: 62 }, area: { w: 260, h: 110 }, select: { w: 260, h: 62 }, search: { w: 260, h: 40 }, check: { w: 200, h: 28 }, toggle: { w: 200, h: 28 },
  tabs: { w: 320, h: 42 }, nav: { w: 390, h: 56 }, tabbar: { w: 390, h: 64 }, menu: { w: 220, h: 156 }, card: { w: 300, h: 96 }, list: { w: 320, h: 232 }, table: { w: 460, h: 200 }, badge: { w: 80, h: 26 }, avatar: { w: 44, h: 44 },
});
// Ce qu'une table de Grist peut nourrir, et le nombre de colonnes que ça montre.
export const BINDABLE = Object.freeze({ list: 2, table: 5, card: 2, field: 1, select: 1, badge: 1, avatar: 1, menu: 1 });
export const ROW_H = 58;
export const linesOf = text => String(text ?? '').split('\n').map(l => l.trim()).filter(Boolean);
const active = l => l.startsWith('*');
const bare = l => l.replace(/^\*\s*/, '');
const initials = name => String(name || '?').trim().split(/[\s@._-]+/).slice(0, 2).map(w => [...w][0] ?? '').join('').toUpperCase() || '?';

const box = (x, y, w, h, r, fill, line = null) => ({ k: 'box', x, y, w: Math.max(0, w), h: Math.max(0, h), r, fill, line });
const text = (x, y, value, size = 14, more = {}) => ({ k: 'text', x, y, value: String(value), size, fill: 'text', anchor: 'start', max: Infinity, ...more });
const mark = (name, x, y, size, line = 'muted') => ({ k: 'path', d: glyph(name), x, y, size, line });
const middle = (h, size) => h / 2 + size * 0.35;

function control(el, label, value, { icon = null, tall = false } = {}) {
  const top = label ? 22 : 0;
  const h = el.h - top;
  return [label && text(0, 13, label, 13, { bold: true, max: el.w }), box(0, top, el.w, h, 7, 'surface', 'borderStrong'),
    text(12, tall ? top + 24 : top + middle(h, 14), value, 14, { fill: 'muted', max: el.w - 24 - (icon ? 22 : 0) }), icon && mark(icon, el.w - 28, top + h / 2 - 8, 16)];
}
const split = l => l.split('|').map(c => c.trim());
const DRAW = {
  button(el, [label = '']) { const plain = el.style.look === 'plain'; return [box(0, 0, el.w, el.h, 7, plain ? 'surface' : 'accent', plain ? 'borderStrong' : null), text(el.w / 2, middle(el.h, 14), label, 14, { fill: plain ? 'text' : 'onAccent', bold: true, anchor: 'middle', max: el.w - 16 })]; },
  field: (el, [label = '', value = '']) => control(el, label, value),
  area: (el, [label = '', value = '']) => control(el, label, value, { tall: true }),
  select: (el, [label = '', value = '']) => control(el, label, value, { icon: 'down' }),
  search: (el, [value = '']) => [box(0, 0, el.w, el.h, 7, 'surface', 'borderStrong'), mark('search', 11, el.h / 2 - 8, 16), text(36, middle(el.h, 14), value, 14, { fill: 'muted', max: el.w - 46 })],
  check: (el, [label = '']) => { const on = el.style.on !== false; const y = el.h / 2 - 9; return [box(0, y, 18, 18, 5, on ? 'accent' : 'surface', on ? null : 'borderStrong'), on && mark('check', 2, y + 2, 14, 'onAccent'), text(28, middle(el.h, 14), bare(label), 14, { max: el.w - 28 })]; },
  toggle: (el, [label = '']) => { const on = el.style.on !== false; const y = el.h / 2 - 10; return [box(0, y, 36, 20, 10, on ? 'accent' : 'borderStrong'), box(on ? 18 : 2, y + 2, 16, 16, 8, 'surface'), text(46, middle(el.h, 14), bare(label), 14, { max: el.w - 46 })]; },
  tabs(el, lines) {
    const each = el.w / Math.max(1, lines.length);
    const on = Math.max(0, lines.findIndex(active));
    return [box(0, el.h - 1, el.w, 1, 0, 'border'), ...lines.flatMap((l, i) => [text(each * (i + 0.5), middle(el.h, 14), bare(l), 14, { anchor: 'middle', bold: i === on, fill: i === on ? 'accentInk' : 'muted', max: each - 8 }), i === on && box(each * i + 6, el.h - 3, each - 12, 3, 1.5, 'accent')])];
  },
  nav(el, [title = '', ...items]) {
    const parts = [box(0, 0, el.w, el.h, 0, 'surface'), box(0, el.h - 1, el.w, 1, 0, 'border')];
    if (!items.length) return [...parts, mark('left', 12, el.h / 2 - 10, 20, 'accent'), text(el.w / 2, middle(el.h, 16), title, 16, { bold: true, anchor: 'middle', max: el.w - 90 }), mark('menu', el.w - 32, el.h / 2 - 10, 20, 'text')];
    const each = Math.min(120, (el.w * 0.6) / items.length);
    return [...parts, text(16, middle(el.h, 16), title, 16, { bold: true, max: el.w * 0.38 }), ...items.map((l, i) => text(el.w - 16 - each * (items.length - i - 0.5), middle(el.h, 14), bare(l), 14, { anchor: 'middle', fill: active(l) ? 'accentInk' : 'muted', bold: active(l), max: each - 8 }))];
  },
  tabbar(el, lines) {
    const each = el.w / Math.max(1, lines.length);
    const on = Math.max(0, lines.findIndex(active));
    return [box(0, 0, el.w, el.h, 0, 'surface'), box(0, 0, el.w, 1, 0, 'border'), ...lines.flatMap((l, i) => { const [name, icon = ['home', 'search', 'calendar', 'user', 'menu'][i % 5]] = split(bare(l)); const c = i === on ? 'accentInk' : 'muted'; return [mark(icon, each * (i + 0.5) - 11, 10, 22, c), text(each * (i + 0.5), el.h - 12, name, 11, { anchor: 'middle', fill: c, bold: i === on, max: each - 4 })]; })];
  },
  menu(el, lines) { const rows = lines.slice(0, Math.max(0, Math.floor((el.h - 8) / 36))); return [box(0, 0, el.w, el.h, 10, 'surface', 'border'), ...rows.flatMap((l, i) => [active(l) && box(5, 5 + i * 36, el.w - 10, 34, 7, 'accentSoft'), text(16, 5 + i * 36 + middle(34, 14), bare(l), 14, { fill: active(l) ? 'accentInk' : 'text', max: el.w - 32 })])]; },
  card(el, [title = '', ...rest], rows) { const row = rows?.[0]; return [box(0, 0, el.w, el.h, 10, 'surface', 'border'), text(16, 30, row ? row[0] : title, 15, { bold: true, max: el.w - 32 }), ...(row ? row.slice(1) : rest).filter(Boolean).slice(0, Math.max(0, Math.floor((el.h - 40) / 20))).map((l, i) => text(16, 53 + i * 20, l, 13, { fill: 'muted', max: el.w - 32 }))]; },
  list(el, lines, rows) {
    const items = (rows ?? lines.map(split)).slice(0, Math.max(1, Math.floor(el.h / ROW_H)));
    return [box(0, 0, el.w, el.h, 10, 'surface', 'border'), ...items.flatMap(([a = '', b = ''], i) => { const y = i * ROW_H; return [i > 0 && box(14, y, el.w - 28, 1, 0, 'border'), box(14, y + 11, 36, 36, 18, 'accentSoft'), text(32, y + 34, initials(a), 13, { anchor: 'middle', bold: true, fill: 'accentInk' }), text(62, b ? y + 26 : y + 34, a, 14, { bold: true, max: el.w - 100 }), b && text(62, y + 44, b, 12, { fill: 'muted', max: el.w - 100 }), mark('right', el.w - 30, y + 21, 16)]; })];
  },
  table(el, lines, rows, heads) {
    const head = heads ?? split(lines[0] ?? '');
    const body = (rows ?? lines.slice(1).map(split)).slice(0, Math.max(0, Math.floor((el.h - 34) / 33)));
    const each = (el.w - 8) / Math.max(1, head.length);
    return [box(0, 0, el.w, el.h, 10, 'surface', 'border'), box(1, 1, el.w - 2, 33, 9, 'sunken'), ...head.map((c, i) => text(14 + i * each, 22, c, 12, { bold: true, fill: 'muted', max: each - 14 })),
      ...body.flatMap((r, j) => [box(1, 34 + j * 33, el.w - 2, 1, 0, 'border'), ...head.map((_, i) => text(14 + i * each, 34 + j * 33 + 21, r[i] ?? '', 13, { max: each - 14 }))])];
  },
  badge: (el, [label = '']) => [box(0, 0, el.w, el.h, el.h / 2, 'accentSoft'), text(el.w / 2, middle(el.h, 12), label, 12, { bold: true, anchor: 'middle', fill: 'accentInk', max: el.w - 12 })],
  avatar: (el, [name = '']) => { const d = Math.min(el.w, el.h); return [box(0, 0, d, d, d / 2, 'accentSoft'), text(d / 2, d / 2 + d * 0.13, initials(name), Math.round(d * 0.36), { bold: true, anchor: 'middle', fill: 'accentInk' })]; },
};

export function ellipsis(value, max, fits) {
  if (fits(value) <= max) return value;
  let n = value.length;
  while (n > 0 && fits(`${value.slice(0, n).trimEnd()}…`) > max) n--;
  return n ? `${value.slice(0, n).trimEnd()}…` : '';
}
// Les pièces d'un élément, prêtes à dessiner : `fill` et `line` nomment un jeton (js/core/palette.js, UI) ou sont une couleur #rrggbb. data : { rows, heads } venus d'une table, ou null.
export function uiParts(el, measure, data = null) {
  const draw = Object.hasOwn(DRAW, el.style.ui) ? DRAW[el.style.ui] : DRAW.button;
  let lines = linesOf(el.text);
  const rows = data?.rows ?? null;
  if (rows && ['field', 'select'].includes(el.style.ui)) lines = [lines[0] ?? data.heads?.[0] ?? '', rows[0]?.[0] ?? ''];
  if (rows && ['badge', 'avatar'].includes(el.style.ui)) lines = [rows[0]?.[0] ?? ''];
  if (rows && el.style.ui === 'menu') lines = rows.map(r => r[0]);
  const paint = hexOr(el.style.paint);
  const own = paint ? { accent: paint, accentInk: paint, onAccent: inkOn(paint) } : {};
  const color = c => (c ? own[c] ?? c : null);
  return draw(el, lines, rows, data?.heads).filter(Boolean).map(p => (p.k === 'box' ? { ...p, fill: color(p.fill), line: color(p.line) } : p.k === 'path' ? { ...p, line: color(p.line) } : { ...p, fill: color(p.fill), value: ellipsis(p.value, Math.max(0, p.max), v => measure(v, p.size, p.bold, el.style.font)) }));
}
export const uiHex = c => (c ? hexOr(c) ?? UI[c] ?? UI.text : 'none');
