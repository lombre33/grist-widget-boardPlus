// Le kanban vivant : les lignes d'une table de Grist rangées par une de ses colonnes (un statut, une personne). Rien n'est copié : la colonne d'une carte est sa valeur dans Grist. Pur.
import { cellText, viewOf } from './cards.js';
import { normalize } from './model.js';
import { cut } from './table.js';

export const KANBAN = Object.freeze({ head: 40, name: 34, card: 58, gap: 8, pad: 8, add: 30, lane: 230 });
export const isKanban = el => el?.type === 'card' && el.link?.kind === 'kanban';
// Les colonnes par lesquelles une table se range : un choix, ou une référence vers une autre table.
export const lanesColumns = table => table.columns.filter(c => c.base === 'Choice' || (c.base === 'Ref' && c.visible));
const MOST = 12;
// Les colonnes du kanban : les choix dans leur ordre, puis les valeurs rencontrées qui n'y sont pas, puis « sans valeur » s'il y en a. [{ value (ce qui s'écrit), label, fill, ink, cards }]
export function kanbanView(link, table, rows, refs, lang = 'fr', now = undefined) {
  const by = table?.columns.find(c => c.id === link.by);
  if (!by) return { lanes: [], more: 0, total: 0 };
  const lanes = new Map();
  const lane = (value, label, option = {}) => { if (!lanes.has(value)) lanes.set(value, { value, label, fill: option.fillColor ?? null, ink: option.textColor ?? null, cards: [] }); return lanes.get(value); };
  for (const x of by.choices) lane(x, x, by.choiceOptions[x]);
  const blank = v => v === null || v === undefined || v === '' || (by.base === 'Ref' && !v);
  const none = { value: by.base === 'Ref' ? 0 : '', label: '', fill: null, ink: null, cards: [] };
  for (const row of rows) {
    const v = row[by.id];
    const card = viewOf({ as: 'task', cols: link.cols }, table, row, refs, lang, now);
    (blank(v) ? none : lane(v, cellText(v, by, refs))).cards.push({ row: row.id, title: card.title, person: link.cols.person === by.id ? '' : card.person, dates: card.dates ?? '', late: Boolean(card.late) });
  }
  const list = [...lanes.values()];
  if (by.base === 'Ref') list.sort((a, b) => a.label.localeCompare(b.label));
  const shown = list.slice(0, MOST);
  if (none.cards.length || !shown.length) shown.push(none);
  return { lanes: shown, more: list.length - Math.min(MOST, list.length), total: rows.length };
}
export const kanbanCard = (table, cols, by, lanes = 4, who = '') => normalize({ type: 'card', w: Math.max(2, Math.min(6, lanes)) * KANBAN.lane + KANBAN.pad, h: 520, by: who, link: { kind: 'kanban', table: table.id, cols, by } });
// Combien de cartes tiennent dans une colonne, et lesquelles : la dernière place dit combien il en reste.
export const roomIn = el => Math.max(1, Math.floor((el.h - KANBAN.head - KANBAN.name - KANBAN.add - KANBAN.pad) / (KANBAN.card + KANBAN.gap)));
export const shownIn = (cards, room) => (cards.length <= room ? { shown: cards, rest: 0 } : { shown: cards.slice(0, Math.max(1, room - 1)), rest: cards.length - Math.max(1, room - 1) });
// Changer de colonne : ce qui s'écrit. null : la carte y est déjà.
export const laneChange = (row, by, value) => ((row[by.id] || (by.base === 'Ref' ? 0 : '')) === value ? null : { [by.id]: value });

export function drawKanban(el, view, { esc, ink, measure }) {
  const text = (x, y, value, size, fill, more = '') => `<text x="${Math.round(x * 10) / 10}" y="${Math.round(y * 10) / 10}" font-size="${size}" fill="${fill}"${more}>${esc(value)}</text>`;
  const K = KANBAN;
  const parts = [`<rect width="${el.w}" height="${el.h}" rx="8" fill="#ffffff" stroke="#c3cad6"/>`, text(12, 26, cut(view.title, el.w - 24, 15, measure, true), 15, ink, ' font-weight="700"')];
  const w = (el.w - K.pad) / Math.max(1, view.lanes.length) - K.pad;
  const room = roomIn(el);
  view.lanes.forEach((lane, i) => {
    const x = K.pad + i * (w + K.pad);
    const label = `${lane.label || view.none} · ${lane.cards.length}`;
    parts.push(`<rect x="${x}" y="${K.head}" width="${w}" height="${el.h - K.head - K.pad}" rx="6" fill="#f3f5f8"/>`);
    const name = cut(label, w - 28, 12, measure, true);
    if (lane.fill) parts.push(`<rect x="${x + 6}" y="${K.head + 7}" width="${Math.min(w - 12, measure(name, 12, true) + 16)}" height="20" rx="10" fill="${esc(lane.fill)}"/>`);
    parts.push(text(x + 14, K.head + 21, name, 12, lane.fill ? lane.ink ?? '#000000' : ink, ' font-weight="700"'));
    const { shown, rest } = shownIn(lane.cards, room);
    shown.forEach((c, j) => {
      const y = K.head + K.name + j * (K.card + K.gap);
      parts.push(`<rect x="${x + 6}" y="${y}" width="${w - 12}" height="${K.card}" rx="6" fill="#ffffff" stroke="#c3cad6"/>`, text(x + 14, y + 22, cut(c.title || view.untitled, w - 28, 13, measure, true), 13, ink, ' font-weight="700"'));
      const line = [c.person, c.dates].filter(Boolean).join(' · ');
      if (line) parts.push(text(x + 14, y + 43, cut(line, w - 28, 11, measure), 11, c.late ? '#b42318' : '#5f6b7e'));
    });
    if (rest) parts.push(text(x + 14, K.head + K.name + shown.length * (K.card + K.gap) + 14, `+${rest}`, 12, '#5f6b7e'));
  });
  return parts.join('');
}
