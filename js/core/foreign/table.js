// CSV et Excel (.xlsx) : ce que donnent Miro, Klaxoon, Mural, FigJam et Lucidspark (une idée par ligne), et le « CSV of Shape Data » de Lucidchart, qui dit les formes et leurs liens. Une seule écriture : un CSV à ouvrir dans un tableur.
import { safeUrl } from '../clipboard.js';
import { frameOf } from '../geometry.js';
import { decode } from '../mindread.js';
import { newKey, normalize } from '../model.js';
import { COLORS, PALETTE } from '../palette.js';
import { kid, kids, parseXml, rawText } from '../xml.js';
import { unzip } from '../zip.js';
import { hexOf, label, linkOf, paged, paintOf, Tally } from './common.js';
import { isLucidCsv, lucidRows } from './lucid.js';

const ROWS = 3000;
const fold = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// Le séparateur : celui qui revient le plus hors des guillemets, dans la première ligne écrite.
function separator(text) {
  const head = text.replace(/"(?:[^"]|"")*"/g, '').split(/\r?\n/).find(l => l.trim()) ?? '';
  return [',', ';', '\t'].map(c => [c, head.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
}
export function parseCsv(source) {
  const text = source.replace(/^\ufeff/, '').replace(/^sep=(.)\r?\n/i, '');
  const sep = separator(text);
  const rows = [];
  let [row, cell, quoted] = [[], '', false];
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false; } else if (c === '"' && !cell) quoted = true; else if (c === sep) { row.push(cell); cell = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i += 1; rows.push([...row, cell]); [row, cell] = [[], '']; } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows.map(r => r.map(v => v.replace(/\r\n?/g, '\n').trim())).filter(r => r.some(Boolean));
}
const column = ref => [...(/^[A-Z]+/.exec(ref ?? '')?.[0] ?? '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
// Les feuilles d'un classeur : [{ name, rows }]. Seules les valeurs sont lues, jamais une formule.
export async function readSheets(bytes) {
  const files = await unzip(bytes, n => /^xl\/(workbook\.xml|sharedStrings\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/.test(n), { files: 5000, bytes: 60 * 1024 * 1024 });
  const xml = name => { const b = files.get(name); return b ? parseXml(new TextDecoder().decode(b)) : null; };
  const words = n => (n.children ?? []).map(c => (typeof c === 'string' ? '' : c.name === 't' ? rawText(c) : c.name === 'r' ? words(c) : '')).join('');
  const shared = kids(xml('xl/sharedStrings.xml'), 'si').map(words);
  const ways = new Map(kids(xml('xl/_rels/workbook.xml.rels'), 'Relationship').map(r => [r.attrs.Id, r.attrs.Target.replace(/^\/?(xl\/)?/, 'xl/')]));
  return kids(kid(xml('xl/workbook.xml'), 'sheets'), 'sheet').map(s => {
    const rows = kids(kid(xml(ways.get(s.attrs.id)), 'sheetData'), 'row').slice(0, ROWS + 1).map(r => {
      const out = [];
      kids(r, 'c').forEach((c, i) => { const v = rawText(kid(c, 'v')); const at = c.attrs.r ? column(c.attrs.r) : i; if (at >= 0 && at < 500) out[at] = (c.attrs.t === 's' ? shared[Number(v)] : c.attrs.t === 'inlineStr' ? words(kid(c, 'is')) : c.attrs.t === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : v) ?? ''; });
      return Array.from(out, v => String(v ?? '').replace(/_x000D_/g, '').trim());
    }).filter(r => r.some(Boolean));
    return { name: s.attrs.name ?? '', rows };
  }).filter(s => s.rows.length);
}

// ---------- une idée par ligne ----------
const ROLES = {
  text: /^(text|texte|content|contenu|title|titre|name|nom|idea|idee|note|notes|sticky note|sticky note text|label|description|card title|message|valeur|value)$/, color: /^(bg color|background color|background|color hexa|color|couleur|colour|sticky color|fill|fond)$/, x: /^(x|position x|x position|pos x|left|x coordinate)$/, y: /^(y|position y|y position|pos y|top|y coordinate)$/, w: /^(w|width|largeur)$/, h: /^(h|height|hauteur)$/,
  first: /^(firstname|first name|prenom)$/, last: /^(lastname|last name)$/, by: /^(author|auteur|created by|creator|cree par|auteur e|user|participant)$/, group: /^(categories|category|categorie|area|frame|cadre|section|column|colonne|zone|group|groupe|theme|cluster|tags?|etiquettes?)$/, link: /^(link|url|lien|hyperlink|file)$/, type: /^(type|kind|object type|widget type)$/, votes: /^(likes|votes|vote count|j aime)$/, colorName: /^color label$/,
};
const FRENCH = { jaune: 'yellow', orange: 'orange', rouge: 'red', rose: 'pink', violet: 'purple', bleu: 'blue', vert: 'green', gris: 'gray', cyan: 'blue', teal: 'green', turquoise: 'blue', magenta: 'pink', lime: 'green', grey: 'gray', white: 'gray', black: 'gray' };
function colorNamed(value) {
  const hex = hexOf(value);
  if (hex) return paintOf(hex).color;
  const words = fold(value).split(' ');
  return words.map(w => (COLORS.includes(w) ? w : FRENCH[w])).find(Boolean) ?? null;
}
// Le rôle de chaque colonne, ou null quand la première ligne n'est pas un titre.
function rolesOf(head) {
  const found = {};
  for (const [role, re] of Object.entries(ROLES)) { const i = head.findIndex(n => re.test(n)); if (i >= 0) found[role] = i; }
  return found.text !== undefined && (head.length === 1 || Object.keys(found).length > 1) ? found : null;
}
const number = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const KIND = { text: 'text', texte: 'text', shape: 'shape', forme: 'shape' };
function fromIdeas(rows, roles, tally) {
  const get = (r, role) => (roles[role] === undefined ? '' : r[roles[role]] ?? '');
  const items = [];
  for (const r of rows.slice(1, ROWS + 1)) {
    const text = get(r, 'text').replace(/^'(?=[=+@-])/, '');
    const url = safeUrl(get(r, 'link'));
    if (!text && !url) { tally.skip('texts'); continue; }
    const type = KIND[fold(get(r, 'type'))] ?? 'note';
    const [x, y] = [number(get(r, 'x')), number(get(r, 'y'))];
    if (number(get(r, 'votes'))) tally.skip('votes');
    items.push({ x, y, group: get(r, 'group'), el: normalize({ key: newKey(), type, text: text || url, color: colorNamed(get(r, 'color')) ?? colorNamed(get(r, 'colorName')) ?? (type === 'note' ? 'yellow' : 'gray'), by: get(r, 'by') || [get(r, 'first'), get(r, 'last')].filter(Boolean).join(' '), link: url ? { kind: 'url', url } : null, ...(x !== null && y !== null ? { w: number(get(r, 'w')) || undefined, h: number(get(r, 'h')) || undefined } : {}) }) });
  }
  tally.skip('rows', rows.length - 1 - Math.min(rows.length - 1, ROWS));
  // Des places dans le fichier, et de vraies : on les garde.
  const placed = items.filter(i => i.x !== null && i.y !== null);
  if (placed.length === items.length && new Set(placed.map(i => `${i.x} ${i.y}`)).size > items.length / 2) return items.map(i => normalize({ ...i.el, x: i.x, y: i.y }));
  // Sinon une colonne par catégorie, sous son nom ; sans catégorie, une grille.
  const groups = new Map();
  for (const i of items) groups.set(i.group, [...(groups.get(i.group) ?? []), i.el]);
  if (groups.size < 2 || groups.size > 40) return grid(items.map(i => i.el), Math.ceil(Math.sqrt(items.length)));
  let x = 0;
  return [...groups].sort(([a], [b]) => (a === '') - (b === '')).flatMap(([name, list]) => {
    const cols = Math.max(1, Math.ceil(list.length / 8));
    const out = [...(name ? [label(name, { x, y: -50, size: 20, style: { bold: true } })] : []), ...grid(list, cols).map(el => normalize({ ...el, x: el.x + x }))];
    x += cols * 200 + 60;
    return out;
  });
}
const grid = (list, cols) => list.map((el, i) => normalize({ ...el, x: (i % cols) * 200, y: Math.floor(i / cols) * 200 }));
// Un tableau sans titres connus : une note par case écrite, à sa place ; sur une seule colonne, en grille.
function fromCells(rows) {
  const cells = rows.slice(0, ROWS).flatMap((r, y) => r.map((text, x) => (text ? normalize({ key: newKey(), type: 'note', x: x * 200, y: y * 200, text, color: 'yellow' }) : null))).filter(Boolean).slice(0, ROWS);
  return rows.every(r => r.filter(Boolean).length < 2) ? grid(cells, Math.ceil(Math.sqrt(cells.length))) : cells;
}
function fromRows({ name, rows }, tally) {
  const head = rows[0].map(fold);
  if (isLucidCsv(head)) { tally.placeless = true; return lucidRows(rows.slice(1), head, tally); }
  const roles = rolesOf(head);
  return [{ name, elements: roles ? fromIdeas(rows, roles, tally) : fromCells(rows) }];
}
export function fromSheets(sheets) {
  const tally = new Tally();
  return { elements: paged(sheets.filter(s => s.rows.length).flatMap(s => fromRows(s, tally))), images: [], ignored: tally.ignored, placeless: Boolean(tally.placeless) };
}
export const readCsv = (bytes, name = '') => fromSheets([{ name, rows: parseCsv(decode(bytes)) }]);
export const readXlsx = async bytes => fromSheets(await readSheets(bytes));

// ---------- écrire ----------
// Un tableur prendrait pour une formule un texte qui commence par l'un de ces signes : une apostrophe l'en empêche, la lecture la retire.
const guard = v => (/^[=+@\t\r]|^-(?=\S)/.test(v) ? `'${v}` : v);
const quote = v => (/[",;\n\r\t]|^\s|\s$/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
export function toCsv(elements, { textOf = el => el.text }) {
  const frames = elements.filter(el => el.type === 'frame');
  const rows = elements.filter(el => !['line', 'frame', 'pen', 'stack', 'icon'].includes(el.type)).sort((a, b) => a.y - b.y || a.x - b.x).map(el => [textOf(el), el.type, PALETTE[el.color]?.soft ?? '', el.by, frameOf(el, frames)?.text ?? '', linkOf(el), ...[el.x, el.y, el.w, el.h].map(v => String(Math.round(v)))]);
  return `\ufeff${[['Text', 'Type', 'Color', 'Author', 'Frame', 'Link', 'X', 'Y', 'Width', 'Height'], ...rows].map(r => r.map((v, i) => quote(i < 6 ? guard(v) : v)).join(',')).join('\r\n')}\r\n`;
}
