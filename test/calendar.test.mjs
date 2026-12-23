// Le cadre « calendrier » (js/core/calendar.js) et l'organigramme (js/core/orgchart.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawMonth, fitting, gridOf, monthOf, monthView, movedTo, rowsOnDay, turned } from '../js/core/calendar.js';
import { dateInput } from '../js/core/record.js';
import { forest, layOrg, leaderColumn, parentsOf } from '../js/core/orgchart.js';
import { PALETTE } from '../js/core/palette.js';

const col = (id, type, more = {}) => { const [base, arg] = type.split(':'); return { id, label: id, type, base, refTable: base.startsWith('Ref') ? arg : null, visible: null, isFormula: false, choices: [], choiceOptions: {}, ...more }; };
const E = { id: 'E', columns: [col('Title', 'Text'), col('Start', 'DateTime:Europe/Paris'), col('End', 'DateTime:Europe/Paris')] };
const D = { id: 'D', columns: [col('Title', 'Text'), col('Start', 'Date'), col('End', 'Date')] };
const cols = { title: 'Title', start: 'Start', end: 'End' };
const link = { kind: 'calendar', table: 'E', cols, month: '2026-10' };
const at = (...x) => Date.UTC(...x) / 1000;
const days = (view, title) => view.weeks.flat().filter(d => d.events.some(e => e.title === title)).map(d => d.day);

test('un mois : semaines entières, jours d\'un événement long, fin à minuit, événement hors du mois', () => {
  const rows = [{ id: 1, Title: 'Salon', Start: at(2026, 9, 30, 8), End: at(2026, 10, 2, 16) }, { id: 2, Title: 'Soir', Start: at(2026, 9, 7, 18), End: at(2026, 9, 7, 22) }, { id: 3, Title: 'Loin', Start: at(2027, 1, 1), End: null }, { id: 4, Title: 'Vide', Start: null, End: null }];
  const v = monthView(link, E, rows, new Map(), 'fr', Date.UTC(2026, 9, 7, 12));
  assert.equal(v.title, 'Octobre 2026'); assert.equal(v.weeks.length, 5); assert.deepEqual([v.weeks[0][0].day, v.weeks[4][6].day], ['2026-09-28', '2026-11-01']);
  assert.deepEqual(days(v, 'Salon'), ['2026-10-30', '2026-10-31', '2026-11-01']);
  assert.deepEqual(days(v, 'Soir'), ['2026-10-07'], 'finir à minuit, c\'est finir la veille'); assert.deepEqual([...days(v, 'Loin'), ...days(v, 'Vide')], []);
  assert.deepEqual(v.weeks.flat().filter(d => d.today).map(d => d.day), ['2026-10-07']);
  assert.equal(monthView(link, E, rows, new Map(), 'en').names[0], 'Mon');
});
test('une répétition se déplie, un agenda se filtre', () => {
  const rows = [{ id: 1, Title: 'Point', Start: at(2026, 8, 7, 7), End: at(2026, 8, 7, 8), Repeat: 'FREQ=WEEKLY', RepeatUntil: at(2026, 9, 20) }];
  assert.deepEqual(days(monthView(link, E, rows, new Map(), 'fr'), 'Point'), ['2026-09-28', '2026-10-05', '2026-10-12', '2026-10-19']);
  const some = { ...link, agenda: { column: 'Agenda', id: 2, name: 'B' } };
  const own = [{ id: 1, Title: 'a', Start: at(2026, 9, 5, 9), Agenda: 1 }, { id: 2, Title: 'b', Start: at(2026, 9, 5, 9), Agenda: 2 }];
  const T = { ...E, columns: [...E.columns, col('Agenda', 'Ref:Calendrier_Agendas')] };
  assert.deepEqual([days(monthView(some, T, own, new Map(), 'fr'), 'a'), days(monthView(some, T, own, new Map(), 'fr'), 'b')], [[], ['2026-10-05']]);
});
test('le mois montré : gardé, tourné, ou celui d\'aujourd\'hui', () => {
  assert.equal(monthOf({}, Date.UTC(2026, 11, 23, 12)), '2026-12-01'); assert.equal(monthOf({ month: 'zut' }, Date.UTC(2026, 11, 23, 12)), '2026-12-01');
  assert.equal(turned({ month: '2026-12' }, 1).month, '2027-01'); assert.equal(turned({ month: '2026-01' }, -1).month, '2025-12');
});
test('déplacer un événement garde ses heures, même au changement d\'heure ; ce qui ne se déplace pas le dit', () => {
  const row = { id: 1, Title: 'A', Start: at(2026, 9, 24, 7), End: at(2026, 9, 24, 8, 30) };
  const { values } = movedTo(row, E, cols, '2026-10-24', '2026-10-26');
  assert.deepEqual([dateInput(values.Start, E.columns[1]), dateInput(values.End, E.columns[2])], ['2026-10-26T09:00', '2026-10-26T10:30']);
  assert.equal(movedTo(row, E, cols, '2026-10-24', '2026-10-24'), null);
  assert.equal(movedTo({ ...row, Repeat: 'FREQ=DAILY' }, E, cols, '2026-10-24', '2026-10-25').fixed, 'repeat');
  assert.equal(movedTo(row, { ...E, columns: E.columns.map(c => (c.id === 'End' ? { ...c, isFormula: true } : c)) }, cols, '2026-10-24', '2026-10-25').fixed, 'formula');
});
test('des notes sur un jour : à la suite avec des heures, le même jour sans heure', () => {
  const notes = [{ text: 'un\nbis' }, { text: 'deux' }];
  const [, table, ids, v] = rowsOnDay(notes, link, E, '2026-10-26', { Zut: 1 });
  assert.equal(table, 'E'); assert.deepEqual(ids, [null, null]); assert.deepEqual(v.Title, ['un bis', 'deux']); assert.ok(!('Zut' in v));
  assert.deepEqual(v.Start.map(x => dateInput(x, E.columns[1])), ['2026-10-26T09:00', '2026-10-26T10:00']);
  const w = rowsOnDay(notes, link, D, '2026-10-26')[3];
  assert.deepEqual([w.Start, w.End].map(l => l.map(x => dateInput(x, D.columns[1]))), [['2026-10-26', '2026-10-26'], ['2026-10-26', '2026-10-26']]);
  assert.equal(rowsOnDay(notes, link, { ...E, columns: E.columns.map(c => ({ ...c, isFormula: true })) }, '2026-10-26'), null);
});
test('les cases : ce qui tient, « +n », et un dessin sans texte brut', () => {
  assert.deepEqual(fitting([1, 2, 3], 3), { shown: [1, 2, 3], rest: 0 }); assert.deepEqual(fitting([1, 2, 3], 2), { shown: [1], rest: 2 }); assert.deepEqual(fitting([1, 2], 0), { shown: [], rest: 2 });
  assert.equal(gridOf({ w: 60, h: 24 }, 5).room, 0);
  const rows = Array.from({ length: 9 }, (_, i) => ({ id: i + 1, Title: '<b> & co', Start: at(2026, 9, 5, 9) }));
  const svg = drawMonth({ w: 700, h: 560 }, monthView(link, E, rows, new Map(), 'fr'), { esc: s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'), ink: '#000000', palette: PALETTE });
  assert.doesNotMatch(svg, /<b>|NaN|undefined/); assert.match(svg, />\+\d</);
});

// ---------- organigramme ----------
const P = { id: 'People', columns: [col('Name', 'Text'), col('Friend', 'Ref:People', { visible: 'Name' }), col('Responsable', 'Ref:People', { visible: 'Name' })] };
test('la colonne du responsable : la référence au nom parlant, sinon une autre référence, sinon un texte', () => {
  assert.equal(leaderColumn(P).id, 'Responsable'); assert.equal(leaderColumn({ ...P, columns: P.columns.slice(0, 2) }).id, 'Friend');
  assert.equal(leaderColumn({ id: 'X', columns: [col('Nom', 'Text'), col('N_1', 'Text', { label: 'N+1' })] }).id, 'N_1'); assert.equal(leaderColumn({ id: 'X', columns: [col('Nom', 'Text')] }), null);
});
test('en texte, un nom, une adresse ; deux homonymes ne désignent personne', () => {
  const rows = [{ id: 1, M: '' }, { id: 2, M: ' camille  DUPONT ' }, { id: 3, M: 'a@b.fr' }, { id: 4, M: 'Zoé' }, { id: 5, M: '' }, { id: 6, M: '' }];
  const up = parentsOf(rows, col('M', 'Text'), { titles: new Map([[1, 'Camille Dupont'], [5, 'Zoé'], [6, 'Zoé']]), emails: new Map([[2, 'a@b.fr']]) });
  assert.deepEqual([...up.values()], [null, 1, 2, null, null, null]);
});
test('une boucle se coupe, un absent se saute, personne ne se perd', () => {
  const up = new Map([[1, 3], [2, 1], [3, 2], [4, 5], [5, 6], [6, null], [7, 7]]);
  const { roots, kids } = forest([1, 2, 3], up); assert.equal(roots.length, 1); assert.equal([...kids.values()].flat().length, 2);
  assert.deepEqual(forest([4, 6], up).kids.get(6), [4]); assert.deepEqual(forest([7], up).roots, [7]);
});
test('l\'organigramme ne superpose rien, quelle que soit sa forme', () => {
  let seed = 7; const random = n => { seed = (seed * 16807) % 2147483647; return seed % n; };
  for (let run = 0; run < 40; run++) {
    const n = 1 + random(40);
    const up = new Map(Array.from({ length: n }, (_, i) => [i, i && random(6) ? random(i) : null]));
    const list = layOrg([...up.keys()].map(key => ({ key, card: { text: String(key) } })), up);
    const cards = list.filter(el => el.type === 'card'); const lines = list.filter(el => el.type === 'line');
    assert.equal(cards.length, n); assert.equal(lines.length, [...up.values()].filter(p => p !== null).length);
    const byKey = new Map(cards.map(c => [c.key, c]));
    for (const l of lines) { const [a, b] = [byKey.get(l.from), byKey.get(l.to)]; assert.equal(up.get(Number(b.text)), Number(a.text)); assert.ok(b.y >= a.y + a.h); }
    for (const [i, a] of cards.entries()) for (const b of cards.slice(i + 1)) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${a.text} et ${b.text}`);
  }
});
