// Une page entière d'un rapport de Grist BI dans une carte : quelles tuiles, où, ce que chacune montre, et les filtres qu'un clic pose. Pur : les lignes viennent de js/grist/apps.js, le dessin est dans
// js/ui/report.js (à l'écran) et js/core/report-draw.js (dans l'export). Les calculs sont ceux du kit, les mêmes que dans Grist BI ; les filtres suivent ses règles : un par colonne, la tuile cliquée reste entière.
import { agreger, groupes, texteDeCellule } from '../../kit/js/graphique/donnees.js';
import { formateurDe } from '../../kit/js/graphique/nombres.js';
import { avecDerivees } from '../../kit/js/graphique/serie.js';
import { normalize } from './model.js';

export const REPORT = Object.freeze({ w: 960, h: 640, head: 40, pad: 12, gap: 10, title: 26, figure: 104 });
export const HEAD_ROOM = 560; // en deçà, l'en-tête laisse « Ajouter l'extension » à la barre de la sélection
export const OWN = Object.freeze(['kpi', 'gauge', 'progress', 'table', 'pivot', 'heatmap', 'text']); // ce que Board+ montre lui-même, sans l'extension « Graphique »
const FIGURES = ['kpi', 'gauge'];
export const [MOST_ROWS, MOST_COLS, MOST_TILES] = [200, 30, 40]; // au-delà, la carte dit ce qu'elle laisse de côté

export const isReport = link => link?.kind === 'report';
export const reportLink = (file, page = null) => ({ kind: 'report', app: 'bi', id: String(file.id), type: 'rapport', name: file.name, ...(page ? { page } : {}) });
export const reportCard = (file, page, by = '') => normalize({ type: 'card', w: REPORT.w, h: REPORT.h, link: reportLink(file, page), by });

// ---------- les pages et leurs tuiles ----------
// `read` : ce que `lireRapport` du kit rend ; `drawn` : les formes que le module graphique dessine. `why` : la raison de ne pas montrer une tuile.
export function pagesOf(read, drawn) {
  if (!read?.ok) return [];
  return read.pages.map(p => ({ id: p.id, name: p.nom, current: p.id === read.pageCourante, more: Math.max(0, p.tuiles.length - MOST_TILES), tiles: p.tuiles.slice(0, MOST_TILES).map(({ id, definition, grisee }) => ({
    id, definition, name: String(definition?.title ?? '').trim().slice(0, 120), table: definition?.table || read.table,
    why: grisee ? grisee.raison : drawn.includes(definition.type) || OWN.includes(definition.type) ? null : 'dessin' })) }));
}
export const pageOf = (pages, id) => pages.find(p => p.id === id) ?? pages.find(p => p.current) ?? pages[0] ?? null;

// Où va chaque tuile dans une largeur : les chiffres d'abord, en rangée, puis les graphiques. Les rangées se partagent la hauteur ; si elle ne suffit pas, la page défile. -> { boxes: Map(id → boîte), h }
export function placeTiles(tiles, w, h) {
  const { pad, gap, figure } = REPORT;
  const inner = Math.max(80, w - 2 * pad);
  const boxes = new Map();
  const small = tiles.filter(t => FIGURES.includes(t.definition?.type));
  const big = tiles.filter(t => !small.includes(t));
  let y = pad;
  const lay = (list, cols, tall) => {
    for (let i = 0; i < list.length; i += cols) {
      const row = list.slice(i, i + cols);
      const each = (inner - gap * (row.length - 1)) / row.length;
      row.forEach((t, k) => boxes.set(t.id, { x: pad + k * (each + gap), y, w: each, h: tall }));
      y += tall + gap;
    }
  };
  const fit = Math.max(1, Math.floor((inner + gap) / (150 + gap)));
  lay(small, small.length <= fit ? Math.max(1, small.length) : Math.max(1, Math.min(fit, Math.ceil(small.length / Math.ceil(small.length / fit)))), figure);
  const cols = inner < 520 ? 1 : big.length === 1 ? 1 : big.length === 2 || big.length === 4 || inner < 860 ? 2 : 3;
  const rows = Math.ceil(big.length / cols);
  lay(big, cols, rows ? Math.max(190, (h - y - pad - gap * (rows - 1)) / rows) : 0);
  return { boxes, h: y - (tiles.length ? gap : 0) + pad };
}

// ---------- les filtres ----------
const keyOf = value => (value === null || value === undefined ? '' : texteDeCellule(value));
const same = (a, b) => a.table === b.table && a.column === b.column;
const equal = (a, b) => same(a, b) && (a.range ? Boolean(b.range) && a.range.min === b.range.min && a.range.max === b.range.max : !b.range && a.value === b.value);
export const matchesFilter = (row, { column, value, range }) => {
  if (!range) return keyOf(row[column]) === value;
  const v = row[column];
  return typeof v === 'number' && v >= range.min && (range.open ? v < range.max : v <= range.max);
};
// Ce qu'un clic sur une marque du graphique veut dire, ou null quand elle ne désigne rien qu'on puisse filtrer (un radar : tout son polygone).
export function filterOf(tile, mark) {
  const { type, dimension, measure } = tile.definition;
  if (type === 'histogram') return mark.plage ? { table: tile.table, from: tile.id, column: measure, range: { min: mark.plage.min, max: mark.plage.max, open: Boolean(mark.plage.maxExclusif) }, label: String(mark.categorie) } : null;
  if (type === 'radar' || !dimension) return null;
  return { table: tile.table, from: tile.id, column: dimension, value: keyOf(mark.categorie), label: keyOf(mark.categorie) };
}
// Le même clic retire le filtre ; une autre valeur de la même colonne le remplace ; une autre colonne s'ajoute.
export function toggleFilter(filters, next) {
  const i = filters.findIndex(f => same(f, next));
  if (i < 0) return [...filters, next];
  return equal(filters[i], next) ? filters.filter((_, k) => k !== i) : filters.map((f, k) => (k === i ? next : f));
}
// Une case d'un tableau croisé pose deux filtres à la fois ; les reprend tous les deux si les deux y sont déjà.
export function toggleBoth(filters, pair) {
  const on = pair.every(p => filters.some(f => equal(f, p)));
  return on ? filters.filter(f => !pair.some(p => equal(f, p))) : pair.reduce((list, p) => (list.some(f => equal(f, p)) ? list : toggleFilter(list, p)), filters);
}
export const filtersFor = (tile, filters) => filters.filter(f => f.table === tile.table && f.from !== tile.id);
export const pickedIn = (tile, filters) => filters.filter(f => f.from === tile.id);
export function filterRows(rows, filters) {
  if (!filters.length) return rows;
  const read = avecDerivees(rows, filters.map(f => f.column));
  return rows.filter((_, i) => filters.every(f => matchesFilter(read[i], f)));
}
// Les colonnes où choisir une valeur sans passer par un graphique, et les valeurs d'une colonne, de la plus fréquente à la plus rare.
export const filterColumns = source => source.colonnes.filter(c => ['text', 'bool', 'list'].includes(c.genre));
export function valuesOf(source, column, most = 40) {
  const seen = new Map();
  for (const r of source.lignes) { const k = keyOf(r[column]); seen.set(k, (seen.get(k) ?? 0) + 1); }
  return [...seen].sort((a, b) => b[1] - a[1]).slice(0, most).map(([value, n]) => ({ value, n }));
}

// ---------- ce qu'une tuile montre ----------
const number = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
export const GOALS = Object.freeze({ good: 90, warn: 60, goodMost: 100, warnMost: 110 }); // les seuils de Grist BI, en pour cent
// Un objectif : la part atteinte et son niveau. `atMost` : une limite à ne pas dépasser.
export function goalOf(definition, value, goal) {
  if (number(value) === null || number(goal) === null || goal <= 0) return null;
  const cap = definition.targetDir === 'atMost';
  const [good, warn] = [definition.goodPct ?? (cap ? GOALS.goodMost : GOALS.good), definition.warnPct ?? (cap ? GOALS.warnMost : GOALS.warn)];
  const pct = value * 100 / goal;
  return { pct, fill: Math.min(1, Math.max(0, pct / 100)), level: cap ? (pct <= good ? 'good' : pct <= warn ? 'warn' : 'bad') : pct >= good ? 'good' : pct >= warn ? 'warn' : 'bad' };
}
const aggOf = definition => (definition.aggFn && definition.aggFn !== 'none' ? definition.aggFn : 'sum');
const goalAgg = definition => definition.targetAgg ?? aggOf(definition);
function niceTop(v) { if (!(v > 0)) return 1; const base = 10 ** Math.floor(Math.log10(v)); return ([1, 2, 2.5, 5].find(k => k * base >= v - 1e-9) ?? 10) * base; }
function trendOf(definition, rows) {
  if (!definition.trendDimension) return null;
  const list = groupes(rows, definition.trendDimension, definition.measure, aggOf(definition)).filter(g => g.dimension !== null && Number.isFinite(Number(g.dimension))).sort((a, b) => b.dimension - a.dimension);
  return list.length > 1 && list[1].value && list[0].value !== null ? { pct: (list[0].value - list[1].value) * 100 / list[1].value, from: String(list[1].dimension) } : null;
}
function crossOf({ dimension, columnDimension, measure, ...d }, rows, format) {
  const [lines, cols] = [new Map(), new Set()];
  for (const r of rows) {
    const [a, b] = [keyOf(r[dimension]), keyOf(r[columnDimension])];
    cols.add(b);
    if (!lines.has(a)) lines.set(a, new Map());
    const line = lines.get(a);
    if (!line.has(b)) line.set(b, []);
    line.get(b).push(r[measure]);
  }
  const names = [...cols].slice(0, MOST_COLS);
  const kept = [...lines].slice(0, MOST_ROWS);
  const values = kept.map(([, line]) => names.map(b => (line.has(b) ? agreger(line.get(b), aggOf(d)) : null)));
  const all = values.flat().filter(v => v !== null);
  const [low, high] = [Math.min(...all), Math.max(...all)];
  const heat = d.type === 'heatmap' || d.pivotHeat;
  return { kind: 'cross', cols: names, rows: kept.map(([name], i) => ({ name, cells: values[i].map(v => ({ text: v === null ? '–' : format(v), heat: heat && v !== null ? (high > low ? (v - low) / (high - low) : 0.5) : null })) })), cut: lines.size > MOST_ROWS || cols.size > MOST_COLS ? { n: kept.length, total: lines.size } : null };
}
// Le texte d'une tuile de Grist BI, sans ses marques de mise en forme.
export const plain = text => String(text ?? '').replace(/^#{1,6}\s+/gm, '').replace(/^\s*[-*]\s+/gm, '• ').replace(/(\*\*|__)(.+?)\1/g, '$2').trim();

// Ce qu'une tuile que Board+ montre lui-même a à dire, d'après des lignes déjà filtrées. `source` : { colonnes, lignes, reglages }, la forme que le kit attend.
//   { kind: 'figure', value, goal, trend, scale } | { kind: 'bars', rows } | { kind: 'grid', cols, rows, cut } | { kind: 'cross', … } | { kind: 'text', text } | { why }
export function tileModel(definition, source, rows, lang) {
  if (definition.type === 'text') return { kind: 'text', text: plain(definition.text) };
  const columns = new Map(source.colonnes.map(c => [c.id, c]));
  const list = definition.type === 'table' ? (definition.columns ?? source.colonnes.map(c => c.id).slice(0, 8)) : [];
  const used = { table: list, kpi: [], gauge: [], progress: [definition.dimension], pivot: [definition.dimension, definition.columnDimension], heatmap: [definition.dimension, definition.columnDimension] }[definition.type];
  const needs = definition.type === 'table' ? [] : [...used, definition.aggFn === 'count' ? null : definition.measure, definition.targetColumn, definition.trendDimension];
  const missing = id => !columns.has(/\.(Annee|Trimestre|Mois)$/.test(id) ? id.slice(0, id.lastIndexOf('.')) : id);
  if (used.some(id => !id) || (definition.type !== 'table' && definition.aggFn !== 'count' && !definition.measure) || needs.some(id => id && missing(id)) || (list.length && list.every(missing))) return { why: 'colonne' };
  const read = avecDerivees(rows, [...used, definition.trendDimension].filter(Boolean));
  const { format, percent } = formateurDe(definition, definition.measure, source, lang);
  const show = v => format(v) || '–';
  const goalFrom = lines => (definition.targetColumn ? agreger(lines.map(r => r[definition.targetColumn]), goalAgg(definition)) : definition.target ?? null);
  const goal = (value, target) => { const g = goalOf(definition, value, target); return g && { ...g, text: percent(g.pct), target: show(target) }; };
  if (definition.type === 'table') {
    const cols = list.filter(id => !missing(id)).slice(0, MOST_COLS);
    const short = new Intl.DateTimeFormat(lang, { dateStyle: 'short', timeZone: 'UTC' });
    const day = v => { const at = new Date(`${String(v).slice(0, 10)}T00:00:00Z`); return Number.isNaN(at.getTime()) ? keyOf(v) : short.format(at) + (String(v).length > 10 ? ` ${String(v).slice(11, 16)}` : ''); };
    const cell = (v, id) => (v && columns.get(id)?.genre === 'date' ? day(v) : typeof v === 'number' ? formateurDe(definition, id, source, lang).format(v) : typeof v === 'boolean' ? (v ? '✓' : '') : keyOf(v));
    return { kind: 'grid', cols: cols.map(id => ({ id, name: columns.get(id)?.libelle ?? id, number: columns.get(id)?.genre === 'number' })), rows: read.slice(0, MOST_ROWS).map(r => cols.map(id => cell(r[id], id))), cut: read.length > MOST_ROWS ? { n: MOST_ROWS, total: read.length } : null };
  }
  if (definition.type === 'progress') {
    const lines = new Map();
    for (const r of read) { const k = keyOf(r[definition.dimension]); if (!lines.has(k)) lines.set(k, []); lines.get(k).push(r); }
    return { kind: 'bars', rows: [...lines].slice(0, MOST_ROWS).map(([name, its]) => { const v = agreger(its.map(r => r[definition.measure]), aggOf(definition)); return { name, value: show(v), goal: goal(v, goalFrom(its)) }; }), cut: lines.size > MOST_ROWS ? { n: MOST_ROWS, total: lines.size } : null };
  }
  if (definition.type === 'pivot' || definition.type === 'heatmap') return read.length ? crossOf(definition, read, show) : { why: 'vide' };
  const value = agreger(read.map(r => r[definition.measure]), aggOf(definition));
  const target = goalFrom(read);
  const trend = trendOf(definition, read);
  const model = { kind: 'figure', value: show(value), goal: goal(value, target), trend: trend && { up: trend.pct >= 0, text: percent(Math.abs(trend.pct)), from: trend.from }, scale: null };
  if (definition.type === 'gauge') {
    const min = definition.gaugeMin ?? 0;
    const max = definition.gaugeMax ?? niceTop(Math.max(value ?? 0, number(target) ?? 0) * 1.2);
    model.scale = { min: show(min), max: show(max), part: max > min ? Math.min(1, Math.max(0, ((value ?? min) - min) / (max - min))) : 0 };
  }
  return model;
}
// De quoi nommer une tuile sans titre : l'agrégat, ce qu'il compte, et par quoi ({ name, part } : une colonne, ou l'année, le trimestre, le mois d'une date).
export function subjectOf(definition, source) {
  const name = id => { const [base, part = null] = String(id).split('.'); return { name: source?.colonnes.find(x => x.id === base)?.libelle ?? base, part: ['Annee', 'Trimestre', 'Mois'].includes(part) ? part : null }; };
  return { agg: definition.type === 'histogram' ? null : aggOf(definition), measure: definition.measure ? name(definition.measure).name : null, by: definition.dimension && !FIGURES.includes(definition.type) ? name(definition.dimension) : null };
}
// Les lignes triées pour un tableau : les nombres comme des nombres, les vides toujours en dernier.
export function sortRows(rows, sort) {
  if (!sort) return rows;
  const blank = v => v === null || v === undefined || v === '';
  const way = sort.down ? -1 : 1;
  return [...rows].sort((a, b) => { const [x, y] = [a[sort.id], b[sort.id]]; if (blank(x) || blank(y)) return blank(x) - blank(y); return way * (typeof x === 'number' && typeof y === 'number' ? x - y : keyOf(x).localeCompare(keyOf(y), undefined, { numeric: true, sensitivity: 'base' })); });
}
export const nextSort = (sort, id) => (sort?.id !== id ? { id, down: false } : sort.down ? null : { id, down: true });
