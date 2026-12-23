// La fiche d'une ligne, le rangement par colonnes et les notes en événements.
import test from 'node:test';
import assert from 'node:assert/strict';
import { changes, dateInput, eventRows, fieldsOf, fromField, groupings, groupRows, layGroups, parseDate, toField } from '../js/core/record.js';

const col = (id, type, more = {}) => { const [base, ...arg] = type.split(':'); return { id, label: id, type, base, refTable: base.startsWith('Ref') ? arg[0] : null, visible: null, isFormula: false, choices: [], choiceOptions: {}, ...more }; };
const paris = col('Start', 'DateTime:Europe/Paris');
const table = { id: 'T', columns: [col('Autre', 'Text'), col('Titre', 'Text'), col('Statut', 'Choice', { choices: ['À faire', 'En cours', 'Fait'] }), col('Qui', 'Ref:P', { visible: 'Nom' }), col('Fin', 'Date'), col('Total', 'Numeric', { isFormula: true }), col('Fichiers', 'Attachments'), col('N', 'Int'), col('Ok', 'Bool')] };
const cols = { title: 'Titre', status: 'Statut', person: 'Qui', due: 'Fin' };
const refs = new Map([['P', new Map([['Nom', new Map([[1, 'Zoé'], [2, 'Ana']])]])]]);

test('les champs : ceux de la carte d\'abord, une formule et un type inconnu restent lisibles seulement', () => {
  const f = fieldsOf({ cols }, table);
  assert.deepEqual(f.map(x => x.column.id), ['Titre', 'Statut', 'Qui', 'Fin', 'Autre', 'Total', 'Fichiers', 'N', 'Ok']);
  assert.deepEqual(f.filter(x => x.locked).map(x => [x.column.id, x.locked]), [['Total', 'formula'], ['Fichiers', 'type']]);
  assert.deepEqual(fieldsOf({ cols: { title: 'Disparue' } }, table).length, 9, 'une colonne retirée ne casse rien');
});
test('les dates : lues et écrites dans le fuseau de la colonne, été, hiver et changement d\'heure', () => {
  for (const [text, iso] of [['2026-01-15T09:30', '2026-01-15T08:30Z'], ['2026-07-15T09:30', '2026-07-15T07:30Z'], ['2026-03-29T01:30', '2026-03-29T00:30Z'], ['2026-03-29T03:30', '2026-03-29T01:30Z'], ['2026-10-25T12:00', '2026-10-25T11:00Z'], ['2027-01-01T00:00', '2026-12-31T23:00Z']]) {
    assert.equal(parseDate(text, paris), Date.parse(iso) / 1000, text);
    assert.equal(dateInput(parseDate(text, paris), paris), text);
  }
  const day = col('D', 'Date');
  assert.equal(parseDate('2026-12-23', day), Date.UTC(2026, 11, 23) / 1000); assert.equal(dateInput(Date.UTC(2026, 11, 23) / 1000, day), '2026-12-23');
  assert.equal(parseDate('', day), null); assert.equal(dateInput(null, day), '');
});
test('seul ce qui a changé s\'écrit, et une saisie qui ne se comprend pas ne s\'écrit pas', () => {
  const fields = fieldsOf({ cols }, table);
  const row = { id: 1, Titre: 'A', Statut: 'Fait', Qui: 2, Fin: 0, N: 3, Ok: false, Autre: '', Total: 5 };
  assert.deepEqual(changes(fields, row, { Titre: 'A', Statut: 'Fait', Qui: '2', N: '3', Ok: false, Autre: '' }), { values: {}, bad: [] });
  assert.deepEqual(changes(fields, row, { Titre: 'B', Qui: '', Fin: '', N: '4', Ok: true, Total: '9' }), { values: { Titre: 'B', Qui: 0, Fin: null, N: 4, Ok: true }, bad: [] });
  assert.deepEqual(changes(fields, row, { N: '4,5', Titre: 'C' }), { values: { Titre: 'C' }, bad: ['N'] });
  assert.equal(fromField('1 234,5', { kind: 'number', column: { base: 'Numeric' } }), 1234.5);
  assert.equal(toField(['E', 'TypeError'], { kind: 'text', column: table.columns[0] }), '', 'une erreur de formule ne se recopie pas');
});
test('ranger : l\'ordre des choix, des noms et des mois, sans valeur à la fin', () => {
  const item = (id, Statut, Qui, Fin) => ({ row: { id, Statut, Qui, Fin }, card: { link: { kind: 'row', row: id } } });
  const jan = Date.UTC(2027, 0, 5) / 1000; const dec = Date.UTC(2026, 11, 5) / 1000;
  const items = [item(1, 'Fait', 1, jan), item(2, '', 2, null), item(3, 'À faire', 1, dec), item(4, 'Inventé', 0, dec)];
  const by = how => groupRows(items, how, { table, cols, refs, lang: 'fr' }).map(g => [g.label, g.cards.length]);
  assert.deepEqual(by('status'), [['À faire', 1], ['Fait', 1], ['Inventé', 1], ['', 1]]);
  assert.deepEqual(by('person'), [['Ana', 1], ['Zoé', 2], ['', 1]]);
  assert.deepEqual(by('month'), [['décembre 2026', 2], ['janvier 2027', 1], ['', 1]]);
  assert.deepEqual(groupings(cols), ['status', 'person', 'month']); assert.deepEqual(groupings({ title: 'x' }), []);
});
test('les cadres d\'un rangement contiennent leurs cartes, sans se chevaucher, même à 200 lignes', () => {
  for (const sizes of [[1], [3, 1, 0], [200, 5], [9, 8, 7]]) {
    const list = layGroups(sizes.map((n, i) => ({ label: i ? `G${i}` : '', cards: Array.from({ length: n }, (_, r) => ({ link: { kind: 'row', table: 'T', row: r } })) })), { none: 'Sans valeur' });
    const frames = list.filter(el => el.type === 'frame');
    assert.equal(frames.length, sizes.length); assert.equal(list.length - frames.length, sizes.reduce((a, b) => a + b, 0)); assert.equal(frames[0].text, 'Sans valeur');
    frames.forEach((f, i) => { assert.ok(f.w > 0 && (!i || f.x >= frames[i - 1].x + frames[i - 1].w)); });
    for (const c of list.filter(el => el.type === 'card')) assert.ok(frames.some(f => c.x >= f.x && c.y >= f.y && c.x + c.w <= f.x + f.w && c.y + c.h <= f.y + f.h), 'dans un cadre');
  }
});
test('notes en événements : l\'une après l\'autre ; sans heure, un jour chacune ; une formule n\'est pas écrite', () => {
  const t = { id: 'E', columns: [col('Title', 'Text'), paris, col('End', 'DateTime:Europe/Paris'), col('Agenda', 'Ref:Calendrier_Agendas')] };
  const c = { title: 'Title', start: 'Start', end: 'End' };
  const notes = [{ text: 'Accueil\ncafé' }, { text: 'Tour' }];
  assert.deepEqual(eventRows(notes, t, c, { start: 3600, minutes: 15, extra: { Agenda: 4, Absente: 1 } }), ['BulkAddRecord', 'E', [null, null], { Title: ['Accueil café', 'Tour'], Start: [3600, 4500], End: [4500, 5400], Agenda: [4, 4] }]);
  const d = { id: 'D', columns: [col('Title', 'Text'), col('Start', 'Date'), col('End', 'Date', { isFormula: true })] };
  assert.deepEqual(eventRows(notes, d, c, { start: 86400, minutes: 15 })[3], { Title: ['Accueil café', 'Tour'], Start: [86400, 172800] });
  assert.equal(eventRows(notes, t, { title: 'Title' }, { start: 1, minutes: 5 }), null); assert.equal(eventRows(notes, t, c, { start: null, minutes: 5 }), null);
});
