// Une ligne de Grist lue et corrigée depuis le tableau, des lignes rangées par colonnes, des notes changées en événements. Pur : rien n'est écrit ici, on rend des valeurs et des actions.
import { cellText } from './cards.js';
import { normalize } from './model.js';

const EDITABLE = { Text: 'text', Choice: 'choice', Date: 'date', DateTime: 'datetime', Int: 'number', Numeric: 'number', Bool: 'bool', Ref: 'ref' };
const MOST = 14;
// Les champs d'une fiche : les colonnes que la carte connaît d'abord, puis les autres ; [{ column, kind, role, locked }]. Une colonne calculée ou d'un type que l'on ne sait pas saisir est montrée, pas modifiable.
export function fieldsOf(link, table) {
  const roles = new Map(Object.entries(link.cols ?? {}).filter(([, id]) => id).map(([role, id]) => [id, role]));
  const known = [...roles.keys()].map(id => table.columns.find(c => c.id === id)).filter(Boolean);
  const rest = table.columns.filter(c => !roles.has(c.id) && c.id !== 'manualSort' && !c.id.startsWith('gristHelper'));
  return [...known, ...rest].slice(0, MOST).map(column => {
    const kind = column.base === 'Ref' && !column.visible ? null : EDITABLE[column.base] ?? null;
    return { column, kind, role: roles.get(column.id) ?? null, locked: column.isFormula ? 'formula' : kind ? null : 'type' };
  });
}

// ---------- dates ----------
// Grist garde des secondes ; une colonne DateTime a son fuseau, et c'est dans ce fuseau que la personne lit et saisit.
const zoneOf = column => (column.base === 'DateTime' ? column.type.split(':')[1] || 'UTC' : 'UTC');
function wall(seconds, zone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(seconds * 1000)).map(p => [p.type, Number(p.value)]));
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) / 1000;
}
export function dateInput(value, column) {
  if (typeof value !== 'number') return '';
  return new Date(wall(value, zoneOf(column)) * 1000).toISOString().slice(0, column.base === 'DateTime' ? 16 : 10);
}
export function parseDate(text, column) {
  const at = Date.parse(`${text.length === 10 ? `${text}T00:00` : text.slice(0, 16)}Z`) / 1000;
  if (!Number.isFinite(at)) return null;
  const zone = zoneOf(column);
  let seconds = at - (wall(at, zone) - at);
  seconds = at - (wall(seconds, zone) - seconds); // une seconde fois : le décalage peut changer entre les deux (heure d'été)
  return seconds;
}
// La valeur d'un champ pour la saisie, et le chemin inverse. `undefined` : ce qui est écrit ne se comprend pas.
export function toField(value, { kind, column }) {
  if (kind === 'date' || kind === 'datetime') return dateInput(value, column);
  if (kind === 'bool') return Boolean(value);
  if (kind === 'ref') return value ? String(value) : '';
  return value === null || value === undefined || Array.isArray(value) ? '' : String(value);
}
export function fromField(input, { kind, column }) {
  if (kind === 'bool') return Boolean(input);
  const text = String(input);
  if (kind === 'text' || kind === 'choice') return text;
  if (!text.trim()) return kind === 'ref' ? 0 : null;
  if (kind === 'date' || kind === 'datetime') return parseDate(text, column) ?? undefined;
  const n = Number(text.replace(/[\s\u00a0\u202f]/g, '').replace(',', '.'));
  return Number.isFinite(n) && (column.base === 'Numeric' || Number.isInteger(n)) ? n : undefined;
}
// Ce que la personne a changé, et rien d'autre : une colonne qu'elle n'a pas touchée n'écrase pas le travail d'un autre.
export function changes(fields, before, inputs) {
  const values = {};
  const bad = [];
  for (const f of fields) {
    if (f.locked || !(f.column.id in inputs) || inputs[f.column.id] === toField(before[f.column.id], f)) continue;
    const value = fromField(inputs[f.column.id], f);
    if (value === undefined) bad.push(f.column.id); else values[f.column.id] = value;
  }
  return { values, bad };
}

// ---------- ranger ----------
// Par quoi des lignes peuvent se ranger : statut, personne, mois. Seulement ce que la table porte.
export const groupings = cols => [cols.status && 'status', cols.person && 'person', (cols.due || cols.start) && 'month'].filter(Boolean);
const monthOf = (value, column, lang) => (typeof value === 'number' ? { rank: dateInput(value, column).slice(0, 7), label: new Intl.DateTimeFormat(lang, { month: 'long', year: 'numeric', timeZone: zoneOf(column) }).format(new Date(value * 1000)) } : null);
// items : [{ row, card }] -> [{ label, cards }], dans l'ordre des choix de la colonne, des mois ou des noms ; sans valeur : à la fin, `label` vide.
export function groupRows(items, by, { table, cols, refs, lang }) {
  const column = table.columns.find(c => c.id === (by === 'month' ? cols.due ?? cols.start : cols[by]));
  const groups = new Map();
  for (const { row, card } of items) {
    const value = row[column.id];
    const month = by === 'month' ? monthOf(value, column, lang) : null;
    const label = by === 'month' ? month?.label ?? '' : cellText(value, column, refs);
    const at = column.choices.indexOf(label);
    if (!groups.has(label)) groups.set(label, { label, rank: !label ? '\uffff' : by === 'month' ? month.rank : at >= 0 ? String(at).padStart(4, '0') : `9${label.toLowerCase()}`, cards: [] });
    groups.get(label).cards.push(card);
  }
  return [...groups.values()].sort((a, b) => (a.rank < b.rank ? -1 : a.rank > b.rank ? 1 : 0)).map(({ label, cards }) => ({ label, cards }));
}
const CARD = { w: 260, h: 124, gap: 16, pad: 24, head: 24 };
// Un cadre par groupe, ses cartes dessous l'une de l'autre ; au-delà de huit, une colonne de plus dans le même cadre.
export function layGroups(groups, { none, by = '' }) {
  const out = [];
  const tall = Math.min(8, Math.max(1, ...groups.map(g => g.cards.length)));
  const h = CARD.head + tall * (CARD.h + CARD.gap) - CARD.gap + CARD.pad;
  let x = 0;
  for (const g of groups) {
    const wide = Math.ceil(g.cards.length / tall);
    const w = CARD.pad * 2 + wide * (CARD.w + CARD.gap) - CARD.gap;
    out.push(normalize({ type: 'frame', x, y: 0, w, h, text: g.label || none, by }));
    g.cards.forEach((card, i) => out.push(normalize({ type: 'card', w: CARD.w, h: CARD.h, by, ...card, x: x + CARD.pad + Math.floor(i / tall) * (CARD.w + CARD.gap), y: CARD.head + (i % tall) * (CARD.h + CARD.gap) })));
    x += w + 40;
  }
  return out;
}

// ---------- notes en événements ----------
// Chaque note devient une ligne ; elles se suivent, `minutes` chacune, à partir de `start` (en secondes). Sur une colonne sans heure, un jour chacune.
export function eventRows(notes, table, cols, { start, minutes, extra = {} }) {
  const writable = id => { const c = table.columns.find(x => x.id === id); return c && !c.isFormula ? c : null; };
  const [title, from, to] = [cols.title, cols.start, cols.end].map(writable);
  if (!title || !from || !Number.isFinite(start)) return null;
  const step = from.base === 'Date' ? 86400 : minutes * 60;
  const values = { [title.id]: notes.map(n => n.text.replace(/\s+/g, ' ').trim()), [from.id]: notes.map((n, i) => start + i * step) };
  if (to) values[to.id] = notes.map((n, i) => (to.base === 'Date' ? start + i * step : start + (i + 1) * step));
  for (const [id, value] of Object.entries(extra)) if (writable(id) && !(id in values)) values[id] = notes.map(() => value);
  return ['BulkAddRecord', table.id, notes.map(() => null), values];
}
