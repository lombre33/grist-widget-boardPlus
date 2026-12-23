// Une table sur le tableau. Deux sortes, la même allure : une vraie table de Grist, vivante (link.kind « table » : rien n'est copié, les lignes se relisent), et une table libre
// (link.kind « grid » : ses cases sont gardées dans `style`, une par attribut, pour que deux personnes écrivent dans deux cases sans se gêner). Pur.
import { cellText } from './cards.js';
import { cell } from './merge.js';
import { newKey, normalize, round } from './model.js';

export const LIVE = Object.freeze({ head: 36, names: 28, row: 28, foot: 32, grip: 26, most: 8 });
export const FREE = Object.freeze({ w: 160, h: 44, least: 24, mostRows: 200, mostCols: 40 });
export const isLive = el => el?.type === 'card' && el.link?.kind === 'table';
export const isFree = el => el?.type === 'card' && el.link?.kind === 'grid';
export const isTable = el => isLive(el) || isFree(el);
const col = (table, id) => table?.columns.find(c => c.id === id) ?? null;
// Des largeurs relatives ramenées à la place disponible.
const share = (weights, total) => { const sum = weights.reduce((n, w) => n + w, 0) || 1; return weights.map(w => w * total / sum); };
const weight = (value, fallback) => (Number.isFinite(value) && value > 0 ? value : fallback);

// ---------- la table de Grist ----------
export const columnsOf = table => table.columns.filter(c => c.id !== 'manualSort' && !c.id.startsWith('gristHelper'));
export const liveLink = (table, cols = columnsOf(table).slice(0, LIVE.most).map(c => c.id)) => ({ kind: 'table', table: table.id, cols });
export const liveCard = (table, cols, by = '') => { const link = liveLink(table, cols); return normalize({ type: 'card', w: Math.max(320, Math.min(1200, link.cols.length * 150 + LIVE.grip)), h: LIVE.head + LIVE.names + 10 * LIVE.row + LIVE.foot, by, link }); };
const plainNumber = (value, lang) => value.toLocaleString(lang, { useGrouping: false, maximumFractionDigits: 10 });
export const textOf = (row, column, refs, lang) => (typeof row[column.id] === 'number' && ['Int', 'Numeric'].includes(column.base) ? plainNumber(row[column.id], lang) : cell(row, column, refs, lang));

export function filtered(rows, table, filter, refs) {
  const c = col(table, filter?.id);
  return c ? rows.filter(r => cellText(r[c.id], c, refs) === filter.value) : rows;
}
// Une colonne de choix se range dans l'ordre de ses choix, une référence par son texte, le reste par sa valeur ; le vide toujours à la fin.
export function sorted(rows, table, sort, refs, lang) {
  const c = col(table, sort?.id);
  if (!c) return rows;
  const rank = r => { const v = r[c.id]; if (v === null || v === undefined || v === '' || (c.base === 'Ref' && !v)) return null; if (c.base === 'Choice') { const i = c.choices.indexOf(v); return i >= 0 ? i : `~${v}`; } return typeof v === 'number' && c.base !== 'Ref' ? v : typeof v === 'boolean' ? Number(v) : cellText(v, c, refs); };
  const by = new Intl.Collator(lang, { numeric: true, sensitivity: 'base' });
  const order = (a, b) => (typeof a === 'number' && typeof b === 'number' ? a - b : typeof a === 'number' ? -1 : typeof b === 'number' ? 1 : by.compare(a, b));
  return rows.map(r => [rank(r), r]).sort(([a], [b]) => (a === null ? (b === null ? 0 : 1) : b === null ? -1 : (sort.down ? -1 : 1) * order(a, b))).map(x => x[1]);
}
// Les valeurs d'une colonne, pour choisir un filtre : [{ value, n }], les plus fréquentes d'abord.
export function valuesIn(rows, table, id, refs, most = 40) {
  const c = col(table, id);
  const counts = new Map();
  for (const r of c ? rows : []) { const v = cellText(r[id], c, refs); counts.set(v, (counts.get(v) ?? 0) + 1); }
  return [...counts].map(([value, n]) => ({ value, n })).sort((a, b) => b.n - a.n || a.value.localeCompare(b.value)).slice(0, most);
}
export const roomFor = el => Math.max(1, Math.floor((el.h - LIVE.head - LIVE.names - LIVE.foot) / LIVE.row));
// Ce que la table montre : les colonnes gardées qui existent encore, et la page de lignes demandée. { columns: [{ id, label, w, num, down }], rows: [{ row, cells: [{ text, fill, ink }] }], total, all, from }
export function liveView(el, table, rows, refs, lang = 'fr', from = 0) {
  const { link } = el;
  const kept = (Array.isArray(link.cols) ? link.cols : []).map(id => col(table, id)).filter(Boolean);
  const widths = share(kept.map(c => weight(link.widths?.[c.id], 150)), Math.max(0, el.w - LIVE.grip - 2));
  const list = table ? sorted(filtered(rows, table, link.filter, refs), table, link.sort, refs, lang) : [];
  const room = roomFor(el);
  const start = Math.max(0, Math.min(from, Math.floor(Math.max(0, list.length - 1) / room) * room));
  const show = (r, c) => { const text = textOf(r, c, refs, lang); const o = c.base === 'Choice' ? c.choiceOptions[text] : null; return { text, fill: o?.fillColor ?? null, ink: o?.textColor ?? null }; };
  return { title: link.name || link.table, room, from: start, total: list.length, all: rows.length, ids: list.map(r => r.id),
    columns: kept.map((c, i) => ({ id: c.id, label: c.label, w: widths[i], num: ['Int', 'Numeric'].includes(c.base), sort: link.sort?.id === c.id ? (link.sort.down ? 'down' : 'up') : null, filter: link.filter?.id === c.id })),
    rows: list.slice(start, start + room).map(r => ({ row: r.id, cells: kept.map(c => show(r, c)) })) };
}
// Tirer le bord d'une colonne : elle prend à sa voisine, la table garde sa largeur.
function slide(widths, i, by, least) {
  const d = Math.max(least - widths[i], Math.min(by, widths[i + 1] - least));
  return widths.map((w, k) => round(k === i ? w + d : k === i + 1 ? w - d : w));
}
export function slideLive(el, view, i, by) {
  const w = slide(view.columns.map(c => c.w), i, by, 40);
  return { link: { ...el.link, widths: Object.fromEntries(view.columns.map((c, k) => [c.id, w[k]])) } };
}
export function shiftColumn(link, id, by) {
  const cols = [...link.cols];
  const [i, j] = [cols.indexOf(id), cols.indexOf(id) + by];
  if (i < 0 || !(j in cols)) return link;
  [cols[i], cols[j]] = [cols[j], cols[i]];
  return { ...link, cols };
}
// Une ligne neuve porte la valeur du filtre, sinon elle disparaîtrait aussitôt créée. null : la colonne filtrée ne se remplit pas d'ici.
export function newRow(link, table, refs) {
  const c = col(table, link.filter?.id);
  if (!c) return {};
  const { value } = link.filter;
  if (!value) return {};
  if (c.isFormula) return null;
  if (c.base === 'Ref') { const found = [...(refs?.get(c.refTable)?.get(c.visible) ?? [])].find(([, label]) => String(label) === value); return found ? { [c.id]: found[0] } : null; }
  if (c.base === 'Bool') return { [c.id]: true };
  if (['Text', 'Choice'].includes(c.base)) return { [c.id]: value };
  const n = Number(value);
  return ['Int', 'Numeric'].includes(c.base) && Number.isFinite(n) ? { [c.id]: n } : null;
}
// La colonne où s'écrit le texte d'une note lâchée sur la table : la première colonne de texte montrée qui se remplit, sinon la première de la table.
export const titleColumn = (link, table) => { const fits = c => c && c.base === 'Text' && !c.isFormula; return link.cols.map(id => col(table, id)).find(fits) ?? columnsOf(table).find(fits) ?? null; };

// ---------- la table libre ----------
const slot = (row, column) => `t.${row}.${column}`;
const id = () => newKey().slice(0, 6);
export const isSlot = key => key.startsWith('t.');
const listOf = (list, size, fallback) => (Array.isArray(list) ? list.filter(x => x && typeof x.id === 'string') : []).map(x => ({ ...x, [size]: weight(x[size], fallback) }));
// Des textes en lignes et colonnes -> l'élément, chaque colonne à la largeur de ce qu'elle porte.
export function freeTable(rows, { by = '', head = true, measure = s => s.length * 7.5, ...more } = {}) {
  const wide = Math.min(FREE.mostCols, Math.max(1, ...rows.map(r => r.length)));
  const kept = rows.slice(0, FREE.mostRows);
  const cols = Array.from({ length: wide }, (_, i) => ({ id: id(), w: Math.round(Math.max(90, Math.min(320, Math.max(0, ...kept.map(r => measure(String(r[i] ?? ''), 14))) + 28))) }));
  const lines = kept.map(() => ({ id: id(), h: FREE.h }));
  const style = { rows: lines, cols, ...(head ? { head: true } : {}) };
  kept.forEach((r, j) => r.slice(0, wide).forEach((value, i) => { if (String(value ?? '')) style[slot(lines[j].id, cols[i].id)] = String(value); }));
  return normalize({ type: 'card', w: cols.reduce((n, c) => n + c.w, 0), h: lines.length * FREE.h, by, link: { kind: 'grid' }, style, ...more });
}
export const blankTable = (rows, cols, options) => { const el = freeTable(Array.from({ length: rows }, () => Array(cols).fill('')), options); const style = { ...el.style, cols: el.style.cols.map(c => ({ ...c, w: FREE.w })) }; return normalize({ ...el, style, w: cols * FREE.w }); };
// { columns: [{ id, w, align }], rows: [{ id, h, cells: [texte] }], head } en vraies tailles.
export function freeView(el) {
  const cols = listOf(el.style.cols, 'w', FREE.w);
  const rows = listOf(el.style.rows, 'h', FREE.h);
  const [ws, hs] = [share(cols.map(c => c.w), el.w), share(rows.map(r => r.h), el.h)];
  return { head: Boolean(el.style.head), columns: cols.map((c, i) => ({ ...c, w: ws[i] })), rows: rows.map((r, j) => ({ id: r.id, h: hs[j], cells: cols.map(c => String(el.style[slot(r.id, c.id)] ?? '')) })) };
}
const sizes = view => ({ cols: view.columns.map(c => ({ ...c, w: round(c.w) })), rows: view.rows.map(({ id: key, h }) => ({ id: key, h: round(h) })) });
export const setSlot = (row, column, text) => ({ style: { [slot(row, column)]: text || undefined } });
export function addLine(el, at) {
  const view = freeView(el);
  if (view.rows.length >= FREE.mostRows) return null;
  const { cols, rows } = sizes(view);
  const h = Math.max(FREE.least, round(el.h / Math.max(1, rows.length)));
  const line = { id: id(), h };
  rows.splice(at, 0, line);
  return { h: el.h + h, style: { cols, rows }, made: line.id };
}
export function addColumn(el, at) {
  const view = freeView(el);
  if (view.columns.length >= FREE.mostCols) return null;
  const { cols, rows } = sizes(view);
  const w = round(el.w / Math.max(1, cols.length));
  const column = { id: id(), w };
  cols.splice(at, 0, column);
  return { w: el.w + w, style: { cols, rows }, made: column.id };
}
// La dernière ligne et la dernière colonne ne se retirent pas : la table disparaîtrait. null dans ce cas.
export function dropLine(el, key) {
  const view = freeView(el);
  const gone = view.rows.find(r => r.id === key);
  if (!gone || view.rows.length < 2) return null;
  const { cols, rows } = sizes(view);
  return { h: el.h - gone.h, style: { cols, rows: rows.filter(r => r.id !== key), ...Object.fromEntries(cols.map(c => [slot(key, c.id), undefined])) } };
}
export function dropColumn(el, key) {
  const view = freeView(el);
  const gone = view.columns.find(c => c.id === key);
  if (!gone || view.columns.length < 2) return null;
  const { cols, rows } = sizes(view);
  return { w: el.w - gone.w, style: { rows, cols: cols.filter(c => c.id !== key), ...Object.fromEntries(rows.map(r => [slot(r.id, key), undefined])) } };
}
export function slideFree(el, i, by) { const view = freeView(el); const { cols, rows } = sizes(view); const w = slide(view.columns.map(c => c.w), i, by, FREE.least); return { style: { rows, cols: cols.map((c, k) => ({ ...c, w: w[k] })) } }; }
export const alignColumn = (el, key, align) => ({ style: { cols: listOf(el.style.cols, 'w', FREE.w).map(c => (c.id === key ? { ...c, align } : c)) } });
// Une case dont le texte ne tient plus : sa ligne grandit, la table avec elle.
export function growLine(el, key, need) {
  const { cols, rows } = sizes(freeView(el));
  const row = rows.find(r => r.id === key);
  if (!row || need <= row.h) return null;
  const more = need - row.h;
  row.h = round(need);
  return { h: el.h + more, style: { cols, rows } };
}
// Les textes en lignes, pour copier la table ailleurs (tabulations) ou la relire dans un autre fichier.
export const linesOf = el => freeView(el).rows.map(r => r.cells);
// Un collage de tableur : au moins une tabulation, et chaque ligne une ligne de la table. Une case entre guillemets peut porter des retours à la ligne.
export function readTabs(text) {
  const clean = String(text).replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  if (!clean.includes('\t')) return null;
  const rows = [[]];
  const cellAt = /(?:"((?:[^"]|"")*)"|([^\t\n]*))(\t|\n|$)/y;
  while (cellAt.lastIndex < clean.length) {
    const m = cellAt.exec(clean);
    if (!m) return clean.split('\n').map(l => l.split('\t'));
    rows.at(-1).push((m[1] !== undefined ? m[1].replace(/""/g, '"') : m[2]).trim());
    if (m[3] === '\n') rows.push([]); else if (!m[3]) break;
    else if (cellAt.lastIndex === clean.length) rows.at(-1).push('');
  }
  return rows;
}

// ---------- le dessin pour un fichier (SVG), en clair ----------
const n1 = v => Math.round(v * 10) / 10;
export function cut(text, width, size, measure, bold = false) {
  const one = String(text).replace(/\s+/g, ' ');
  if (measure(one, size, bold) <= width) return one;
  let [low, high] = [0, one.length];
  while (low < high) { const mid = (low + high + 1) >> 1; if (measure(`${one.slice(0, mid)}…`, size, bold) <= width) low = mid; else high = mid - 1; }
  return low ? `${one.slice(0, low).trimEnd()}…` : '';
}
const MUTED = '#5f6b7e';
const EDGE = '#e1e5eb';
export function drawLive(el, view, { esc, ink, measure }) {
  const text = (x, y, value, size, fill, more = '') => `<text x="${n1(x)}" y="${n1(y)}" font-size="${size}" fill="${fill}"${more}>${esc(value)}</text>`;
  const top = LIVE.head + LIVE.names;
  const parts = [`<rect width="${el.w}" height="${el.h}" rx="8" fill="#ffffff" stroke="#c3cad6"/>`, text(12, 23, cut(view.title, el.w - 24, 14, measure, true), 14, ink, ' font-weight="700"'), `<rect x="1" y="${LIVE.head}" width="${n1(el.w - 2)}" height="${LIVE.names}" fill="#f3f5f8"/>`];
  let x = LIVE.grip;
  view.columns.forEach((c, i) => {
    const [at, more] = c.num ? [x + c.w - 8, ' text-anchor="end"'] : [x + 8, ''];
    parts.push(text(at, LIVE.head + 18, cut(c.label, c.w - 16, 12, measure, true), 12, MUTED, ` font-weight="700"${more}`));
    view.rows.forEach((r, j) => {
      const { text: value, fill, ink: own } = r.cells[i];
      if (!value) return;
      const y = top + j * LIVE.row;
      const shown = cut(value, c.w - (fill ? 26 : 16), 12, measure);
      if (fill) parts.push(`<rect x="${n1(x + 6)}" y="${n1(y + 5)}" width="${n1(Math.min(c.w - 12, measure(shown, 12, false) + 14))}" height="18" rx="9" fill="${esc(fill)}"/>`);
      parts.push(text(fill ? x + 13 : at, y + 18, shown, 12, fill ? own ?? '#000000' : ink, more));
    });
    x += c.w;
  });
  view.rows.forEach((_, j) => parts.push(`<path d="M1 ${top + (j + 1) * LIVE.row}h${n1(el.w - 2)}" fill="none" stroke="${EDGE}"/>`));
  if (view.count) parts.push(text(12, el.h - 11, view.count, 11, MUTED));
  return parts.join('');
}
export function drawFree(el, { esc, textLines, wrap, measure, ink, line }) {
  const view = freeView(el);
  const parts = [`<rect width="${el.w}" height="${el.h}" rx="4" fill="#ffffff" stroke="#c3cad6"/>`];
  let y = 0;
  view.rows.forEach((r, j) => {
    const head = view.head && j === 0;
    if (head) parts.push(`<rect x="0.5" y="0.5" width="${n1(el.w - 1)}" height="${n1(r.h - 0.5)}" rx="4" fill="#f3f5f8"/>`);
    let x = 0;
    view.columns.forEach((c, i) => {
      if (r.cells[i]) {
        const lines = wrap(r.cells[i], c.w - 16, 14, measure, head).slice(0, Math.max(1, Math.floor((r.h - 8) / (14 * line))));
        parts.push(textLines(lines.join('\n'), { x: x + 8, y, w: c.w - 16, h: r.h }, { size: 14, bold: head, align: c.align ?? 'left', middle: true, color: ink }));
      }
      x += c.w;
    });
    y += r.h;
    if (j < view.rows.length - 1) parts.push(`<path d="M0 ${n1(y)}h${n1(el.w)}" fill="none" stroke="#c3cad6"/>`);
  });
  let x = 0;
  for (const c of view.columns.slice(0, -1)) { x += c.w; parts.push(`<path d="M${n1(x)} 0v${n1(el.h)}" fill="none" stroke="#c3cad6"/>`); }
  return parts.join('');
}
