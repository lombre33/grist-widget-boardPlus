// Le calendrier en semaine et en chronologie : ce qui se montre, où, et ce que l'on tourne.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawView, firstOf, groupColumns, lineBox, lineView, SPANS, turned, viewOfCalendar, weekBox, weekView } from '../js/core/calendar-views.js';
import { cut } from '../js/core/table.js';
import { PALETTE } from '../js/core/palette.js';
import { estimate } from '../js/core/textfit.js';

const col = (id, type, more = {}) => { const [base] = type.split(':'); return { id, label: id, type, base, refTable: null, visible: null, isFormula: false, choices: [], choiceOptions: {}, ...more }; };
const E = { id: 'E', columns: [col('Title', 'Text'), col('Start', 'DateTime:Europe/Paris'), col('End', 'DateTime:Europe/Paris'), col('State', 'Choice', { choices: ['Prévu', 'Fait'] })] };
const link = { kind: 'calendar', table: 'E', cols: { title: 'Title', start: 'Start', end: 'End' }, view: 'week', day: '2026-10-07' };
const at = (...x) => Date.UTC(...x) / 1000; // à Paris : deux heures de plus en octobre
const now = Date.UTC(2026, 9, 7, 12);
const row = (id, Title, Start, End, State = '') => ({ id, Title, Start, End, State });
const rows = [row(1, 'A', at(2026, 9, 7, 7), at(2026, 9, 7, 9), 'Fait'), row(2, 'B', at(2026, 9, 7, 8), at(2026, 9, 7, 10), 'Prévu'), row(3, 'C', at(2026, 9, 7, 12), at(2026, 9, 7, 13)), row(4, 'Long', at(2026, 9, 6, 8), at(2026, 9, 9, 8), 'Prévu'), row(5, 'Soir', at(2026, 9, 8, 20), at(2026, 9, 8, 22), 'Fait'), row(6, 'Nuit', at(2026, 9, 5, 2), at(2026, 9, 5, 3)), row(7, 'Vide', null, null)];
const draw = (view, el = { w: 700, h: 560 }) => drawView(el, view, { esc: s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'), ink: '#111111', palette: PALETTE, measure: estimate, cut, none: '…' });

test('une semaine : du lundi au dimanche, les chevauchements côte à côte, les longs dans la bande du haut', () => {
  const v = weekView(link, E, rows, new Map(), 'fr', now);
  assert.deepEqual([v.days[0].day, v.days[6].day], ['2026-10-05', '2026-10-11']);
  const wed = v.days[2]; assert.ok(wed.today);
  assert.deepEqual(wed.events.map(e => [e.title, e.col, e.cols, e.start]), [['A', 0, 2, 540], ['B', 1, 2, 600], ['C', 0, 1, 840]]);
  assert.deepEqual(v.days.map(d => d.all.length), [0, 1, 1, 1, 1, 0, 0]);
  assert.deepEqual([v.from, v.to], [4, 24], 'les heures s\'ouvrent sur ce qui déborde, minuit compris');
  assert.equal(v.days[3].events[0].stop, 1440);
  const box = weekBox({ w: 700, h: 560 }, v); assert.ok(box.hour > 4 && box.top + box.hour * (v.to - v.from) <= 560);
});
test('tourner : une semaine, un pas selon la durée ; « aujourd\'hui » oublie le jour gardé', () => {
  assert.equal(turned(link, 1, now).day, '2026-10-12'); assert.equal(turned(link, -1, now).day, '2026-09-28');
  assert.equal(turned({ view: 'line', span: 'weeks', day: '2026-10-05' }, 1, now).day, '2026-10-19');
  assert.equal(turned({ view: 'line', span: 'year', day: '2026-10-05' }, 1, now).day, '2027-01-01');
  assert.equal(turned({ month: '2026-12' }, 1, now).month, '2027-01');
  assert.equal(firstOf({ view: 'line', span: 'inconnu', day: 'x' }, now), '2026-09-21');
});
test('une chronologie : des barres dans leur période, rangées par choix dans l\'ordre de la colonne', () => {
  assert.deepEqual(groupColumns(E, link.cols).map(c => c.id), ['State']);
  const v = lineView({ ...link, view: 'line', span: 'weeks', day: '2026-10-07', by: 'State' }, E, rows, new Map(), 'fr', now);
  assert.equal(v.first, '2026-10-05'); assert.equal(v.today, 2); assert.deepEqual(v.groups.map(g => g.name), ['Prévu', 'Fait', '']);
  const long = v.groups[0].bars.find(e => e.title === 'Long'); assert.deepEqual([long.a, long.b], [1, 5]);
  const cutOff = lineView({ ...link, view: 'line', span: 'weeks', day: '2026-10-12' }, E, [row(9, 'X', at(2026, 9, 1), at(2027, 0, 5))], new Map(), 'fr', now).groups[0].bars[0];
  assert.deepEqual([cutOff.a, cutOff.b, cutOff.before, cutOff.after], [0, 28, true, true]);
});
test('rien ne se recouvre dans une chronologie, titres compris ; ce qui ne tient pas est compté', () => {
  const many = Array.from({ length: 60 }, (_, i) => row(i + 1, `Tâche numéro ${i}`, at(2026, 9, 5 + (i * 7) % 26, 8), at(2026, 9, 6 + (i * 7) % 26 + i % 4, 8), ['Prévu', 'Fait'][i % 2]));
  for (const span of Object.keys(SPANS)) for (const h of [200, 900]) {
    const v = lineView({ ...link, view: 'line', span, day: '2026-10-05', by: 'State' }, E, many, new Map(), 'fr', now);
    const box = lineBox({ w: 700, h }, v, estimate);
    assert.equal(box.bars.length + box.hidden.length, v.groups.flatMap(g => g.bars).length);
    for (const e of box.bars) assert.ok(e.y + e.h <= h && e.x >= box.side - 0.1 && e.x + e.w <= 701, JSON.stringify([span, h, e]));
    for (const a of box.bars) for (const b of box.bars) if (a !== b && a.y === b.y) assert.ok(a.x + a.w <= b.x + 0.1 || b.x + b.w <= a.x + 0.1, `${span} : ${a.title} sur ${b.title}`);
  }
});
test('les trois vues se dessinent dans un fichier, même vides ou sans table', () => {
  for (const view of [undefined, 'week', 'line']) for (const table of [E, null]) for (const span of Object.keys(SPANS)) {
    const v = viewOfCalendar({ ...link, view, span, by: 'State' }, table, table ? [...rows, row(8, '<b>', at(2026, 9, 7, 8), at(2026, 9, 7, 9))] : [], new Map(), 'fr', now);
    if (view) { const svg = draw(v); assert.doesNotMatch(svg, /NaN|undefined|<b>/); draw(v, { w: 280, h: 160 }); }
  }
});
