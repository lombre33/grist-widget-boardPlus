// Versions, listes, tri et personnes chargées : les règles, puis de bout en bout sur des tables en mémoire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { enter, listOf, space, toList } from '../js/core/listing.js';
import { sortGroups, sortLayout } from '../js/core/sorting.js';
import { compare, pack, restore, unpack } from '../js/core/versions.js';
import { boxLines } from '../js/core/branch.js';
import { personCell, taskRows } from '../js/core/cards.js';
import { normalize } from '../js/core/model.js';
import { OPTIONAL, TABLES } from '../js/core/rows.js';
import { Store } from '../js/core/store.js';
import { Boards } from '../js/grist/boards.js';
import { createMemoryPort } from '../js/grist/memory.js';
import { missingTables } from '../js/grist/port.js';

const note = (key, more = {}) => normalize({ key, type: 'note', text: key, ...more });
test('une version : garder, comparer, restaurer en une étape, annuler', () => {
  const s = new Store();
  s.load([note('a'), note('b', { style: { fold: true, neuf: 3 } }), normalize({ key: 'l', type: 'line', from: 'a', to: 'b' }), normalize({ key: 'h', type: 'hologram', style: { beam: 3 } })]);
  const kept = unpack(pack(s.list()));
  assert.deepEqual(kept, s.list());
  s.remove(['a']); s.set('b', { x: 50, style: { neuf: undefined, plus: 1 } }); s.add(note('c'));
  const later = structuredClone(s.list());
  assert.deepEqual(compare(s.list(), kept), { back: 2, gone: 1, changed: 1 });
  restore(s, kept);
  assert.deepEqual(s.list(), kept); assert.deepEqual(compare(s.list(), kept), { back: 0, gone: 0, changed: 0 });
  s.undo(); assert.deepEqual(s.list(), later);
  for (const bad of ['', 'null', '[]', '{"v":9,"elements":[]}', '{"v":1}']) assert.equal(unpack(bad), null);
});
test('la table des versions : facultative, créée seule, retirée avec son tableau, jamais dupliquée', async () => {
  const port = createMemoryPort([]);
  const first = missingTables([]).filter(a => !OPTIONAL.includes(a[1]));
  await port.apply(first);
  assert.equal(missingTables(await port.model(), { needed: true }).length, 0, 'un ancien document s\'ouvre sans elle');
  await port.createTables(await port.model(), TABLES.versions);
  assert.deepEqual(missingTables(await port.model()).map(a => a[1]), [TABLES.answers]);
  const boards = new Boards(port, () => 'A'); const [a, b] = [await boards.create('A'), await boards.create('B')];
  for (const x of [a, b]) await port.apply([['AddRecord', TABLES.versions, null, { Board: x.id, BoardKey: x.key, Name: 'v', Data: pack([]) }]]);
  await boards.duplicate({ ...a, settings: {} }, 'Copie'); assert.equal((await port.rows(TABLES.versions)).length, 2);
  await boards.remove(a.id); assert.deepEqual((await port.rows(TABLES.versions)).map(r => r.Board), [b.id]);
});
test('listes : mettre, changer de sorte, retirer rend le texte ; les cases cochées le restent', () => {
  const text = 'pain\n\n  lait\noeufs';
  for (const kind of ['bullet', 'number', 'check']) { const l = toList(text, kind); assert.equal(listOf(l), kind); assert.equal(toList(l, null), text); for (const other of ['bullet', 'number', 'check']) assert.equal(toList(l, other), toList(text, other)); }
  assert.equal(toList(text, 'number'), '1. pain\n\n  2. lait\n3. oeufs');
  assert.equal(toList('- [x] fait\n[ ] non', 'check'), '[x] fait\n[ ] non');
  assert.equal(listOf('pain\n• lait'), null); assert.equal(listOf(''), null);
  assert.deepEqual(boxLines('• [x] a')[0], { box: true, on: true, lead: '', text: 'a' });
});
test('listes : Entrée continue, une ligne vide termine, « - » fait une puce', () => {
  assert.deepEqual(enter('• a', 3), { text: '• a\n• ', at: 6 });
  assert.deepEqual(enter('9. ab', 4), { text: '9. a\n10. b', at: 9 });
  assert.deepEqual(enter('[x] a', 5), { text: '[x] a\n[ ] ', at: 10 });
  assert.deepEqual(enter('- [x] a', 7), { text: '- [x] a\n- [ ] ', at: 14 });
  assert.deepEqual(enter('• a\n• ', 6), { text: '• a\n', at: 4 });
  assert.equal(enter('abc', 2), null); assert.equal(enter('• a', 0), null); assert.equal(enter('3.14 vaut', 9), null);
  assert.deepEqual(space('x\n-', 3), { text: 'x\n• ', at: 4 }); assert.equal(space('a -', 3), null);
});
test('trier : colonnes sans chevauchement, titres remplacés au tri suivant, votes du plus au moins', () => {
  const list = Array.from({ length: 17 }, (_, i) => note(`n${i}`, { x: i * 7, y: i * 3, color: ['red', 'yellow', 'blue'][i % 3], by: i % 2 ? 'Zoé' : '', style: i % 5 ? {} : { who: { name: 'Éric' } } }));
  for (const by of ['color', 'author', 'who', 'votes']) {
    const { moves, titles } = sortLayout(list, by, { votesOf: k => Number(k.slice(1)) });
    assert.equal(moves.length, 17);
    moves.forEach((a, i) => moves.slice(i + 1).forEach(b => assert.ok(Math.abs(a.x - b.x) >= 180 || Math.abs(a.y - b.y) >= 180)));
    assert.equal(titles.length, { color: 3, author: 2, who: 2, votes: 0 }[by]);
    if (by === 'votes') assert.equal(moves.find(m => m.x === 0 && m.y === 0).key, 'n16');
    const placed = list.map(el => ({ ...el, ...moves.find(m => m.key === el.key) }));
    assert.deepEqual(sortLayout(placed, 'color', { all: [...placed, ...titles] }).old, titles.map(x => x.key));
  }
  assert.deepEqual(sortGroups(list, 'color').map(g => g.list[0].color), ['yellow', 'red', 'blue']);
  assert.equal(sortGroups(list, 'who').at(-1).none, true);
});
test('la personne d\'une note va dans la tâche, selon la colonne', () => {
  const who = { name: 'Zoé Durand', email: 'zoe@exemple.fr' };
  const refs = new Map([['P', new Map([['Nom', new Map([[4, 'zoe durand']])]])]]);
  const col = (base, more = {}) => ({ id: 'Qui', base, choices: [], ...more });
  assert.equal(personCell(who, col('Text')), 'Zoé Durand');
  assert.equal(personCell(who, col('Choice', { choices: ['Max', 'Zoé Durand'] })), 'Zoé Durand'); assert.equal(personCell(who, col('Choice', { choices: ['Max'] })), null);
  assert.equal(personCell(who, col('Ref', { refTable: 'P', visible: 'Nom' }), refs), 4);
  const table = { id: 'T', columns: [{ id: 'Titre', base: 'Text' }, col('Ref', { refTable: 'P', visible: 'Nom' })] };
  const [, , , values] = taskRows([note('a', { style: { who } }), note('b')], table, { title: 'Titre', person: 'Qui' }, { refs });
  assert.deepEqual(values.Qui, [4, 0]);
  assert.equal('Qui' in taskRows([note('b')], table, { title: 'Titre', person: 'Qui' }, { refs })[3], false);
});
