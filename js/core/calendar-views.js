// Le même cadre « calendrier », en semaine (les heures) ou en chronologie (une barre par événement, de quatre semaines à un an). Pur : l'écran et l'export posent les mêmes nombres.
import { ajouterJours, ajouterMois, debutDeSemaine, ecartEnJours, estJour, estWeekEnd, joursDeSemaine, premierDuMois } from '../../kit/js/calendrier/noyau/dates.js';
import { jourMoisCourt, moisAnneeCourt, nomCourt, numeroDuJour, titreDeSemaine } from '../../kit/js/calendrier/noyau/format.js';
import { eventsBetween, HEAD, monthView, today, turned as monthTurned } from './calendar.js';
import { cellText } from './cards.js';

export const VIEWS = Object.freeze(['month', 'week', 'line']);
export const SPANS = Object.freeze({ weeks: 28, quarter: 91, year: 364 });
export const modeOf = link => (VIEWS.includes(link?.view) ? link.view : 'month');
export const spanOf = link => (Object.hasOwn(SPANS, link?.span) ? link.span : 'quarter');
// Le premier jour montré : celui que le tableau garde, sinon aujourd'hui avec un peu de recul.
export function firstOf(link, now) {
  const kept = estJour(link.day ?? '') ? link.day : null;
  if (modeOf(link) === 'week') return debutDeSemaine(kept ?? today(now));
  return { weeks: () => debutDeSemaine(kept ?? ajouterJours(today(now), -7)), quarter: () => debutDeSemaine(kept ?? ajouterJours(today(now), -14)), year: () => premierDuMois(kept ?? ajouterMois(today(now), -1)) }[spanOf(link)]();
}
export function turned(link, by, now) {
  if (modeOf(link) === 'month') return monthTurned(link, by, now);
  const first = firstOf(link, now);
  if (modeOf(link) === 'week') return { ...link, day: ajouterJours(first, 7 * by) };
  return { ...link, day: { weeks: () => ajouterJours(first, 14 * by), quarter: () => ajouterJours(first, 28 * by), year: () => ajouterMois(first, 3 * by) }[spanOf(link)]() };
}
export const viewOfCalendar = (link, table, rows, refs, lang, now) => ({ month: monthView, week: weekView, line: lineView }[modeOf(link)])(link, table, rows, refs, lang, now);

// ---------- la semaine ----------
const minutes = text => (/^\d\d:\d\d/.test(text ?? '') ? Number(text.slice(0, 2)) * 60 + Number(text.slice(3, 5)) : null);
export function weekView(link, table, rows, refs, lang, now) {
  const days = joursDeSemaine(firstOf(link, now));
  const events = table ? eventsBetween(link, table, rows, refs, days[0], days[6]) : [];
  const timed = e => e.from === e.to && minutes(e.time) !== null;
  const spans = events.filter(timed).map(e => { const start = minutes(e.time); return { ...e, start, stop: Math.max(start + 30, minutes(e.until) ?? 0) }; });
  const from = Math.min(8, ...spans.map(e => Math.floor(e.start / 60)));
  const to = Math.max(18, ...spans.map(e => Math.ceil(Math.min(1440, e.stop) / 60)));
  const current = today(now);
  return { view: 'week', title: titreDeSemaine(days, lang), from, to,
    days: days.map(day => ({ day, name: nomCourt(day, lang), number: numeroDuJour(day), today: day === current, all: events.filter(e => !timed(e) && e.from <= day && day <= e.to).map(e => ({ ...e, more: e.from < day })), events: abreast(spans.filter(e => e.from === day)) })) };
}
// Des événements qui se chevauchent se rangent côte à côte : chacun reçoit sa colonne et le nombre de colonnes de son groupe.
function abreast(list) {
  const out = [];
  let group = [];
  let end = -1;
  const close = () => { const cols = Math.max(0, ...group.map(e => e.col)) + 1; out.push(...group.map(e => ({ ...e, cols }))); group = []; };
  for (const e of [...list].sort((a, b) => a.start - b.start || b.stop - a.stop)) {
    if (group.length && e.start >= end) { close(); end = -1; }
    const busy = new Set(group.filter(g => g.stop > e.start).map(g => g.col));
    let col = 0;
    while (busy.has(col)) col++;
    group.push({ ...e, col });
    end = Math.max(end, e.stop);
  }
  if (group.length) close();
  return out;
}
// Les mesures : une colonne d'heures, les noms des jours, la bande des journées entières, puis les heures.
export const [HOURS, NAMES, BAND] = [34, 22, 18];
export function weekBox(el, view) {
  const most = Math.max(0, ...view.days.map(d => d.all.length));
  const room = Math.min(most, Math.max(1, Math.floor((el.h - HEAD - NAMES) * 0.3 / BAND)));
  const top = HEAD + NAMES + room * BAND + (room ? 4 : 0);
  return { room, top, day: (el.w - 2 - HOURS) / 7, hour: Math.max(4, (el.h - top - 2) / (view.to - view.from)) };
}

// ---------- la chronologie ----------
// Les colonnes d'une table qui peuvent faire les rangées : un choix, une personne, une référence.
export const groupColumns = (table, cols = {}) => (table?.columns ?? []).filter(c => ['Choice', 'Ref'].includes(c.base) && ![cols.start, cols.end, cols.title].includes(c.id));
export function lineView(link, table, rows, refs, lang, now) {
  const span = spanOf(link);
  const days = SPANS[span];
  const first = firstOf(link, now);
  const last = ajouterJours(first, days - 1);
  const by = groupColumns(table, link.cols).find(c => c.id === link.by) ?? null;
  const known = new Map(rows.map(r => [r.id, r]));
  const bars = (table ? eventsBetween(link, table, rows, refs, first, last) : []).map(e => ({ ...e, a: Math.max(0, ecartEnJours(first, e.from)), b: Math.min(days, ecartEnJours(first, e.to) + 1), before: e.from < first, after: e.to > last, group: by ? cellText(known.get(e.row)[by.id], by, refs) : '' }));
  // L'ordre des choix de la colonne ; les autres valeurs par nom ; « rien » à la fin.
  const order = by?.choices ?? [];
  const rank = g => (g === '' ? 1e6 : order.includes(g) ? order.indexOf(g) : 1e3);
  const names = [...new Set(bars.map(e => e.group))].sort((x, y) => rank(x) - rank(y) || x.localeCompare(y));
  const current = today(now);
  const at = ecartEnJours(first, current);
  return { view: 'line', title: `${jourMoisCourt(first, lang)} – ${jourMoisCourt(last, lang)} ${last.slice(0, 4)}`, first, days, span, grouped: Boolean(by), by: by?.label ?? '', groups: names.map(name => ({ name, bars: bars.filter(e => e.group === name) })), today: at >= 0 && at < days ? at : null, ticks: ticksOf(first, days, span, lang), off: span === 'weeks' ? Array.from({ length: days }, (_, i) => i).filter(i => estWeekEnd(ajouterJours(first, i))) : [] };
}
function ticksOf(first, days, span, lang) {
  const out = [];
  if (span === 'year') { for (let day = first, i = 0; i < 13; i++, day = ajouterMois(first, i)) { const at = ecartEnJours(first, day); if (at < days) out.push({ at, label: moisAnneeCourt(day, lang) }); } } else for (let at = 0; at < days; at += span === 'weeks' ? 7 : 14) out.push({ at, label: jourMoisCourt(ajouterJours(first, at), lang) });
  return out;
}
const [LANE, AXIS, SIDE] = [22, 22, 110];
// Où va chaque barre : { side, day, top, height, rows: [{ name, y, h }], bars: [{ …, x, y, w, h, tail }], hidden }. Une barre trop courte pour son titre l'écrit à sa droite ; la place du titre est réservée dans la rangée.
export function lineBox(el, view, measure = (text, size) => text.length * size * 0.56) {
  const side = view.grouped ? Math.min(SIDE, el.w * 0.25) : 0;
  const day = (el.w - 2 - side) / view.days;
  const top = HEAD + AXIS;
  const lanes = Math.max(1, Math.floor((el.h - top - 6) / LANE));
  const out = { side, day, top, height: el.h - top - 2, lane: LANE, rows: [], bars: [], hidden: [] };
  let row = 0;
  for (const group of view.groups) {
    const ends = [];
    const start = row;
    for (const e of [...group.bars].sort((x, y) => x.a - y.a || y.b - x.b)) {
      const [x, w] = [side + e.a * day, Math.max(6, (e.b - e.a) * day - 2)];
      const wide = measure(e.title || '…', 11) + 12;
      const tail = wide > w;
      let k = ends.findIndex(end => end <= x);
      if (k < 0) k = ends.length;
      if (start + k >= lanes) { out.hidden.push(e); continue; }
      ends[k] = x + (tail ? w + wide : w + 2);
      const left = tail && x + w + wide > el.w; // pas la place à droite : le titre passe à gauche
      out.bars.push({ ...e, x, y: top + (start + k) * LANE + 3, w, h: LANE - 5, tail: tail ? (left ? 'left' : 'right') : '' });
    }
    if (ends.length) { out.rows.push({ name: group.name, y: top + start * LANE, h: ends.length * LANE }); row = start + ends.length; }
  }
  return out;
}

// ---------- le dessin pour un fichier (SVG), en clair ----------
export function drawView(el, view, { esc, ink, palette, measure, cut, none }) {
  const n = v => Math.round(v * 10) / 10;
  const text = (x, y, value, size, fill, more = '') => `<text x="${n(x)}" y="${n(y)}" font-size="${size}" fill="${fill}"${more}>${esc(value)}</text>`;
  const rule = (x1, y1, x2, y2, stroke = '#e1e5eb') => `<path d="M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}" fill="none" stroke="${stroke}"/>`;
  const chip = (x, y, w, h, e, label, tail = '') => {
    const room = w - 8;
    return `<rect x="${n(x)}" y="${n(y)}" width="${n(Math.max(2, w))}" height="${n(h)}" rx="3" fill="${palette[e.color].soft}" stroke="${palette[e.color].strong}" stroke-width="0.6"/>${tail ? text(tail === 'left' ? x - 4 : x + w + 4, y + 12, label, 11, ink, tail === 'left' ? ' text-anchor="end"' : '') : room > 8 && h > 11 ? text(x + 4, y + 12, cut(label, room, 11, measure, false), 11, ink) : ''}`;
  };
  const parts = [`<rect width="${el.w}" height="${el.h}" rx="8" fill="#ffffff" stroke="#c3cad6"/>`, text(12, 26, view.title, 15, ink, ' font-weight="700"')];
  if (view.view === 'week') {
    const box = weekBox(el, view);
    for (let i = view.from; i < view.to; i++) { const y = box.top + (i - view.from) * box.hour; parts.push(rule(HOURS, y, el.w - 1, y)); if (box.hour >= 14 || i % 2 === 0) parts.push(text(HOURS - 5, y + 10, `${i}`, 10, '#5f6b7e', ' text-anchor="end"')); }
    view.days.forEach((d, i) => {
      const x = 1 + HOURS + i * box.day;
      parts.push(rule(x, HEAD, x, el.h - 1), text(x + box.day / 2, HEAD + 15, `${d.name} ${d.number}`, 11, d.today ? '#2558c4' : '#5f6b7e', ` text-anchor="middle"${d.today ? ' font-weight="700"' : ''}`));
      d.all.slice(0, box.room).forEach((e, k) => parts.push(chip(x + 2, HEAD + NAMES + k * BAND, box.day - 4, BAND - 2, e, e.title || none)));
      for (const e of d.events) { const w = (box.day - 4) / e.cols; parts.push(chip(x + 2 + e.col * w, box.top + (e.start / 60 - view.from) * box.hour, w - 1, Math.max(8, (Math.min(1440, e.stop) - e.start) / 60 * box.hour - 1), e, `${e.time} ${e.title || none}`)); }
    });
    return parts.join('');
  }
  const box = lineBox(el, view, measure);
  for (const i of view.off) parts.push(`<rect x="${n(box.side + i * box.day)}" y="${HEAD + 22}" width="${n(box.day)}" height="${n(box.height)}" fill="#f3f5f8"/>`);
  for (const k of view.ticks) { const x = 1 + box.side + k.at * box.day; parts.push(rule(x, HEAD + 4, x, el.h - 1), text(x + 4, HEAD + 15, k.label, 10, '#5f6b7e')); }
  for (const r of box.rows) { if (r.y > box.top) parts.push(rule(1, r.y, el.w - 1, r.y)); if (view.grouped) parts.push(text(10, r.y + 15, cut(r.name || none, box.side - 14, 11, measure, true), 11, ink, ' font-weight="700"')); }
  if (view.today !== null) { const x = box.side + (view.today + 0.5) * box.day; parts.push(rule(x, HEAD + 20, x, el.h - 1, '#b42318')); }
  for (const e of box.bars) parts.push(chip(e.x, e.y, e.w, e.h, e, e.title || none, e.tail));
  if (box.hidden.length) parts.push(text(el.w - 10, el.h - 8, `+${box.hidden.length}`, 11, '#5f6b7e', ' text-anchor="end"'));
  return parts.join('');
}
