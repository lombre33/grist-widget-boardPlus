// Demander à Calendar+ de créer des événements : ce qui part tient dans le contrat du kit, et chaque note reçoit sa réponse.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { demandArgs } from '../kit/js/demande-message.js';
import { readingOrder } from '../js/core/geometry.js';
import { CALENDAR, EVENTS_MAX, eventsToAsk, later, nextHour, outcome, reconcile } from '../js/core/event-ask.js';

const notes = (...texts) => texts.map((text, i) => ({ key: `n${i}`, type: 'note', text }));
const ask = evenements => demandArgs({ app: CALENDAR.app, action: 'evenement.creer', valeurs: { evenements } });

test('les notes se suivent, à l\'heure de la personne, sans fuseau', () => {
  assert.deepEqual(eventsToAsk(notes('Un\n lieu', 'Deux'), { start: '2026-12-31T23:30', minutes: 45, agenda: 'Équipe' }), [
    { titre: 'Un lieu', debut: '2026-12-31T23:30', fin: '2027-01-01T00:15', agenda: 'Équipe' },
    { titre: 'Deux', debut: '2027-01-01T00:15', fin: '2027-01-01T01:00', agenda: 'Équipe' }]);
  assert.equal(nextHour(new Date(2026, 11, 2, 9, 12)), '2026-12-02T10:00');
  assert.equal(nextHour(new Date(2026, 11, 31, 23, 1)), '2027-01-01T00:00');
  assert.equal(later('2026-13-02T09:00', 5), ''); assert.equal(later(undefined, 5), '');
});
test('ce qui part est accepté par le kit : titres trop longs, emoji coupé, 200 notes, sans agenda', () => {
  const long = `${'é'.repeat(198)}😀😀 suite ${'x'.repeat(3000)}`;
  const [one] = eventsToAsk(notes(long), { start: '2026-12-02T09:00', minutes: 30 });
  assert.ok(one.titre.length <= 200 && one.titre.isWellFormed()); assert.ok(one.note.startsWith('ééé') && one.note.length <= 2000); assert.ok(!('agenda' in one));
  assert.ok(ask([one]));
  assert.ok(ask(eventsToAsk(notes(...Array(EVENTS_MAX).fill('A')), { start: '2026-12-02T09:00', minutes: 480 })));
});
test('rien ne part sans date, sans note, avec une note vide ou plus de 200', () => {
  const at = { start: '2026-12-02T09:00', minutes: 30 };
  for (const [list, to] of [[notes('A'), { ...at, start: '' }], [[], at], [notes('A', '  '), at], [notes(...Array(EVENTS_MAX + 1).fill('A')), at], [notes('A'), { ...at, minutes: 0 }]]) assert.equal(eventsToAsk(list, to), null);
});
test('chaque note a sa réponse : créée, refusée, oubliée', () => {
  const [a, b, c, d] = notes('A', 'B', 'C', 'D');
  assert.deepEqual(outcome([a, b, c, d], { crees: [{ index: 0, id: '41' }, { index: 3, id: 'x-9' }], refuses: [{ index: 1, code: 'GFS_ACCES', raison: 'Lecture seule' }] }), [
    { note: a, row: 41 }, { note: b, code: 'GFS_ACCES', reason: 'Lecture seule' }, { note: c, code: 'GFS_ECHEC', reason: '' }, { note: d, row: null }]);
});
test('après un échec incertain, les événements arrivés sont reconnus, une seule fois, et jamais un ancien', () => {
  const list = notes('A', 'A', 'B', 'C');
  const events = eventsToAsk(list, { start: '2026-12-02T09:00', minutes: 30 });
  const failed = code => list.map(note => ({ note, code, reason: '' }));
  const rows = [{ id: 1, Title: 'B' }, { id: 2, Title: 'A' }, { id: 3, Title: 'C' }];
  assert.deepEqual(reconcile(failed('GFS_ECHEC'), events, [1], rows, 'Title').map(r => r.row ?? null), [2, null, null, 3]);
  assert.ok(reconcile(failed('GFS_REFUSE'), events, [], rows, 'Title').every(r => r.code === 'GFS_REFUSE'), 'un refus franc n\'a rien écrit');
});
test('gfs.json déclare la demande que le code fait', () => {
  assert.deepEqual(JSON.parse(readFileSync(new URL('../gfs.json', import.meta.url), 'utf8')).actions.demander, [{ app: CALENDAR.app, actions: ['evenement.creer'] }]);
});
test('l\'ordre de lecture finit toujours, même pour une note sans hauteur (elle vient d\'une fenêtre, pas du tableau)', () => {
  assert.deepEqual(readingOrder([{ x: 5, y: 0 }, { x: 0, y: 0, h: 0 }, { x: 0, y: 90, h: 10 }]).map(n => [n.x, n.y]), [[0, 0], [5, 0], [0, 90]]);
});
