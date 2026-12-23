// Le cadre « calendrier » : un mois d'une table d'événements, montré sur le tableau. Pur. Les jours, les mois et les répétitions sont ceux du noyau du calendrier du kit, les mêmes que Calendar+.
import { ajouterJours, ajouterMois, ecartEnJours, estJour, grilleDuMois, premierDuMois } from '../../kit/js/calendrier/noyau/dates.js';
import { nomCourt, titreDuMois } from '../../kit/js/calendrier/noyau/format.js';
import { intervallesDeSerie } from '../../kit/js/calendrier/noyau/repetitions.js';
import { cellText } from './cards.js';
import { colorFor } from './palette.js';
import { dateInput, eventRows, parseDate } from './record.js';

export const SIZE = Object.freeze({ w: 700, h: 560, least: 280 });
export const isCalendar = el => el?.type === 'card' && el.link?.kind === 'calendar';
const zoneOf = column => (column.base === 'DateTime' ? column.type.split(':')[1] || 'UTC' : 'UTC');
const col = (table, id) => table.columns.find(c => c.id === id) ?? null;
export const today = (now = Date.now()) => { const d = new Date(now); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n, i) => String(n).padStart(i ? 2 : 4, '0')).join('-'); };
// Le mois montré : celui que le tableau garde, sinon le mois en cours.
export const monthOf = (link, now) => premierDuMois(estJour(`${link.month}-01`) ? `${link.month}-01` : today(now));
export const turned = (link, by, now) => ({ ...link, month: ajouterMois(monthOf(link, now), by).slice(0, 7) });

// Les passages des événements entre deux jours : [{ row, title, from, to, time, color, repeats }], les plus longs puis les plus tôt d'abord.
export function eventsBetween(link, table, rows, refs, first, last) {
  const [start, end, title] = [link.cols?.start, link.cols?.end, link.cols?.title].map(id => col(table, id));
  if (!start) return [];
  const [de, a] = [parseDate(ajouterJours(first, -1), start), parseDate(ajouterJours(last, 2), start)];
  const agenda = col(table, link.agenda?.column) ?? table.columns.find(c => c.refTable === 'Calendrier_Agendas' && c.base === 'Ref');
  const out = [];
  for (const row of rows) {
    const at = row[start.id];
    if (typeof at !== 'number' || (link.agenda && row[link.agenda.column] !== link.agenda.id)) continue;
    const until = end && row[end.id] >= at ? row[end.id] : at;
    const repeats = Boolean(row.Repeat);
    const series = repeats ? intervallesDeSerie({ debut: at, fin: until, fuseau: zoneOf(start), regle: row.Repeat, jusquau: typeof row.RepeatUntil === 'number' ? row.RepeatUntil : null }, { de, a, max: 100 }) : null;
    for (const { debut, fin } of series?.intervalles ?? [{ debut: at, fin: until }]) {
      const text = dateInput(debut, start);
      const close = end ? dateInput(end.base === 'DateTime' && fin > debut ? fin - 1 : fin, end).slice(0, 10) : text.slice(0, 10); // finir à minuit, c'est finir la veille
      const [from, to] = [text.slice(0, 10), close < text.slice(0, 10) ? text.slice(0, 10) : close];
      if (to < first || from > last) continue;
      out.push({ row: row.id, title: title ? cellText(row[title.id], title, refs) : '', from, to, time: start.base === 'DateTime' ? text.slice(11) : '', until: end?.base === 'DateTime' && fin > debut ? dateInput(fin, end).slice(11).replace(/^00:00/, '24:00') : '', color: agenda && !link.agenda ? colorFor(cellText(row[agenda.id], agenda, refs) || '?') : 'blue', repeats });
    }
  }
  return out.sort((x, y) => (x.from === y.from ? ecartEnJours(y.from, y.to) - ecartEnJours(x.from, x.to) || (x.time < y.time ? -1 : x.time > y.time ? 1 : 0) : x.from < y.from ? -1 : 1));
}
// Ce que le cadre montre : { title, names, weeks: [[{ day, number, inside, today, events }]] }.
export function monthView(link, table, rows, refs, lang, now) {
  const month = monthOf(link, now);
  const grid = grilleDuMois(month);
  const days = grid.flat();
  const events = table ? eventsBetween(link, table, rows, refs, days[0].jour, days.at(-1).jour) : [];
  const current = today(now);
  return { title: titreDuMois(month, lang), names: grid[0].map(d => nomCourt(d.jour, lang)),
    weeks: grid.map(week => week.map(({ jour, dansLeMois }) => ({ day: jour, number: Number(jour.slice(8)), inside: dansLeMois, today: jour === current, events: events.filter(e => e.from <= jour && jour <= e.to).map(e => ({ ...e, more: e.from < jour })) }))) };
}
// Les mesures communes à l'écran et à l'export : l'en-tête, la ligne des noms de jours, puis des cases égales. `room` : combien d'événements tiennent dans une case.
export const HEAD = 40;
const [NAMES, NUMBER, LINE] = [20, 22, 19];
export function gridOf(el, weeks) {
  const h = (el.h - HEAD - NAMES - 1) / weeks;
  return { cell: { w: (el.w - 2) / 7, h }, room: Math.max(0, Math.floor((h - NUMBER) / LINE)) };
}
// Ce qui se montre dans une case : les premiers, et combien il en reste. La dernière place dit « +n » quand tout ne tient pas.
export const fitting = (events, room) => (events.length <= room ? { shown: events, rest: 0 } : { shown: events.slice(0, Math.max(0, room - 1)), rest: events.length - Math.max(0, room - 1) });

// Le dessin pour un fichier (SVG), en clair.
export function drawMonth(el, view, { esc, ink, palette }) {
  const { cell, room } = gridOf(el, view.weeks.length);
  const cut = (text, width) => { const most = Math.max(1, Math.floor(width / 5.9)); return text.length > most ? `${text.slice(0, most - 1)}…` : text; };
  const text = (x, y, value, size, fill, more = '') => `<text x="${Math.round(x * 10) / 10}" y="${Math.round(y * 10) / 10}" font-size="${size}" fill="${fill}"${more}>${esc(value)}</text>`;
  const parts = [`<rect width="${el.w}" height="${el.h}" rx="8" fill="#ffffff" stroke="#c3cad6"/>`, text(12, 26, view.title, 15, ink, ' font-weight="700"')];
  view.names.forEach((name, i) => parts.push(text(1 + (i + 0.5) * cell.w, HEAD + 14, name, 11, '#5f6b7e', ' text-anchor="middle"')));
  view.weeks.forEach((week, j) => week.forEach((d, i) => {
    const [x, y] = [1 + i * cell.w, HEAD + NAMES + j * cell.h];
    parts.push(`<path d="M${x} ${y}h${cell.w}${i < 6 ? `v${cell.h}` : ''}" fill="none" stroke="#e1e5eb"/>`, text(x + 6, y + 15, String(d.number), 11, d.inside ? ink : '#8a94a3', d.today ? ' font-weight="700"' : ''));
    const { shown, rest } = fitting(d.events, room);
    shown.forEach((e, k) => { const top = y + NUMBER + k * LINE; parts.push(`<rect x="${x + 3}" y="${top}" width="${cell.w - 6}" height="${LINE - 3}" rx="3" fill="${palette[e.color].soft}"/>`, text(x + 7, top + 12, cut(`${e.time && !e.more ? `${e.time} ` : ''}${e.title}`, cell.w - 14), 11, ink)); });
    if (rest) parts.push(text(x + 7, y + NUMBER + shown.length * LINE + 12, `+${rest}`, 11, '#5f6b7e'));
  }));
  return parts.join('');
}

// ---------- écrire ----------
// Un événement porté d'un jour à un autre : ses heures et sa durée ne changent pas. null : rien à écrire. `fixed` : la colonne calculée ou la répétition qui l'empêche.
export function movedTo(row, table, cols, from, to) {
  const by = ecartEnJours(from, to);
  const values = {};
  for (const id of new Set([cols.start, cols.end])) {
    const c = col(table, id);
    if (!c || typeof row[id] !== 'number') continue;
    if (c.isFormula) return { fixed: 'formula' };
    const text = dateInput(row[id], c);
    values[id] = parseDate(`${ajouterJours(text.slice(0, 10), by)}${text.slice(10)}`, c);
  }
  if (row.Repeat) return { fixed: 'repeat' };
  return by && Object.keys(values).length ? { values } : null;
}
// Des notes posées sur un jour : une ligne chacune. Avec des heures, à la suite les unes des autres à partir de 9 h ; sans heure, toutes ce jour-là. null : la table ne porte pas un titre et un début modifiables.
export function rowsOnDay(notes, link, table, day, extra = {}) {
  const start = col(table, link.cols?.start);
  if (!start || !notes.length) return null;
  const more = link.agenda ? { [link.agenda.column]: link.agenda.id } : extra;
  if (start.base === 'DateTime') return eventRows(notes, table, link.cols, { start: parseDate(`${day}T09:00`, start), minutes: 60, extra: more });
  const one = notes.map(n => eventRows([n], table, link.cols, { start: parseDate(day, start), minutes: 0, extra: more }));
  return one[0] && ['BulkAddRecord', table.id, notes.map(() => null), Object.fromEntries(Object.keys(one[0][3]).map(id => [id, one.map(a => a[3][id][0])]))];
}
