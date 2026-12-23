// Les tables et les kanbans posés sur un tableau : ce qui se montre, ce qui s'écrit, et ce que deux personnes font en même temps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { addColumn, addLine, alignColumn, blankTable, dropColumn, dropLine, filtered, freeTable, freeView, growLine, isFree, linesOf, liveCard, liveView, newRow, readTabs, setSlot, shiftColumn, slideFree, slideLive, sorted, titleColumn, valuesIn } from '../js/core/table.js';
import { kanbanCard, kanbanView, laneChange, lanesColumns, shownIn } from '../js/core/kanban.js';
import { fromText } from '../js/core/clipboard.js';
import { merge, normalize } from '../js/core/model.js';
import { Store } from '../js/core/store.js';

const col = (id, type, more = {}) => { const [base, refTable = null] = type.split(':'); return { id, label: id, type, base, refTable: base === 'Ref' ? refTable : null, visible: base === 'Ref' ? 'Name' : null, isFormula: false, choices: [], choiceOptions: {}, ...more }; };
const T = { id: 'Tasks', columns: [col('Title', 'Text'), col('Status', 'Choice', { choices: ['À faire', 'En cours', 'Fait'], choiceOptions: { Fait: { fillColor: '#0f0' } } }), col('Who', 'Ref:People'), col('Hours', 'Numeric'), col('Due', 'Date'), col('Sum', 'Numeric', { isFormula: true }), col('gristHelper_x', 'Text')] };
const refs = new Map([['People', new Map([['Name', new Map([[1, 'Zoé'], [2, 'Ana']])]])]]);
const rows = [{ id: 1, Title: 'b', Status: 'Fait', Who: 1, Hours: 2.5, Due: 86400 }, { id: 2, Title: 'a', Status: 'À faire', Who: 2, Hours: 10 }, { id: 3, Title: '', Status: '', Who: 0, Hours: null }, { id: 4, Title: 'c', Status: 'Autre', Who: 1, Hours: 1 }];
const ids = list => list.map(r => r.id);

test('une table de Grist montre ses colonnes, triées et filtrées, page par page', () => {
  const el = liveCard(T);
  assert.deepEqual(el.link.cols, ['Title', 'Status', 'Who', 'Hours', 'Due', 'Sum']);
  const view = liveView(el, T, rows, refs, 'fr');
  assert.deepEqual(view.rows[0].cells.map(c => c.text), ['b', 'Fait', 'Zoé', '2,5', '2 janv. 1970', '']); assert.equal(view.rows[0].cells[1].fill, '#0f0');
  assert.ok(Math.abs(view.columns.reduce((n, c) => n + c.w, 0) - (el.w - 28)) < 0.01);
  assert.deepEqual(ids(sorted(rows, T, { id: 'Status' }, refs, 'fr')), [2, 1, 4, 3], 'l\'ordre des choix, puis les valeurs inconnues, puis le vide');
  assert.deepEqual(ids(sorted(rows, T, { id: 'Hours', down: true }, refs, 'fr')), [2, 1, 4, 3], 'le vide reste à la fin'); assert.deepEqual(ids(sorted(rows, T, { id: 'Who' }, refs, 'fr')), [2, 1, 4, 3]);
  assert.deepEqual(ids(filtered(rows, T, { id: 'Who', value: 'Zoé' }, refs)), [1, 4]); assert.deepEqual(ids(filtered(rows, T, { id: 'Gone', value: 'x' }, refs)), [1, 2, 3, 4]);
  assert.deepEqual(valuesIn(rows, T, 'Who', refs), [{ value: 'Zoé', n: 2 }, { value: '', n: 1 }, { value: 'Ana', n: 1 }]);
  const many = Array.from({ length: 25 }, (_, i) => ({ id: i + 1, Title: `t${i}` }));
  const small = { ...el, h: 36 + 28 + 32 + 28 * 10 };
  assert.deepEqual([0, 10, 20, 90].map(from => { const v = liveView(small, T, many, refs, 'fr', from); return [v.from, v.rows.length, v.total]; }), [[0, 10, 25], [10, 10, 25], [20, 5, 25], [20, 5, 25]]);
});
test('une colonne disparue ou une table absente ne casse rien', () => {
  const el = normalize({ type: 'card', w: 300, h: 200, link: { kind: 'table', table: 'X', cols: ['a', 'b'] } });
  assert.deepEqual([liveView(el, null, [], refs).rows, liveView({ ...el, link: { ...el.link, cols: ['Title', 'Gone'] } }, T, rows, refs).columns.length], [[], 1]);
  assert.equal(liveView({ ...el, link: { kind: 'table', table: 'X' } }, T, rows, refs).columns.length, 0);
});
test('une ligne neuve porte le filtre ; largeurs, ordre et titre', () => {
  const link = { kind: 'table', table: 'Tasks', cols: ['Hours', 'Title', 'Status'] };
  assert.deepEqual([undefined, { id: 'Who', value: 'Ana' }, { id: 'Status', value: 'Fait' }, { id: 'Hours', value: '3' }, { id: 'Sum', value: '3' }, { id: 'Due', value: '1 janv.' }].map(filter => newRow({ ...link, filter }, T, refs)), [{}, { Who: 2 }, { Status: 'Fait' }, { Hours: 3 }, null, null]);
  assert.equal(titleColumn(link, T).id, 'Title'); assert.equal(titleColumn({ cols: ['Hours'] }, T).id, 'Title');
  assert.deepEqual(shiftColumn(link, 'Title', -1).cols, ['Title', 'Hours', 'Status']); assert.equal(shiftColumn(link, 'Hours', -1), link);
  const el = normalize({ type: 'card', w: 328, h: 200, link });
  const { widths } = slideLive(el, liveView(el, T, rows, refs), 0, 30).link; assert.deepEqual(widths, { Hours: 130, Title: 70, Status: 100 });
  assert.equal(slideLive(el, liveView(el, T, rows, refs), 0, 500).link.widths.Title, 40);
});
test('une table libre : lignes, colonnes, largeurs, une ligne qui grandit', () => {
  let el = freeTable([['Nom', 'Rôle'], ['Zoé', 'Accueil']]);
  assert.ok(isFree(el)); assert.deepEqual(linesOf(el), [['Nom', 'Rôle'], ['Zoé', 'Accueil']]); assert.equal(el.h, 88);
  const apply = patch => { const { made, ...p } = patch; const s = new Store(); s.load([el]); s.set(el.key, p); el = s.get(el.key); return made; };
  const line = apply(addLine(el, 1)); assert.deepEqual(linesOf(el)[1], ['', '']); assert.equal(el.h, 132);
  const first = freeView(el).columns[0].id;
  apply(setSlot(line, first, 'Léo')); assert.equal(linesOf(el)[1][0], 'Léo');
  const wide = el.w; const column = apply(addColumn(el, 1)); assert.equal(freeView(el).columns[1].id, column); assert.ok(el.w > wide);
  apply(alignColumn(el, column, 'right')); assert.equal(freeView(el).columns[1].align, 'right');
  apply(growLine(el, line, 90)); assert.ok(Math.abs(freeView(el).rows[1].h - 90) < 0.1); assert.ok(Math.abs(el.h - 178) < 0.1); assert.equal(growLine(el, line, 20), null);
  const total = el.w; apply(slideFree(el, 0, 25)); assert.equal(el.w, total);
  apply(dropColumn(el, first)); assert.equal(Object.keys(el.style).some(k => k.endsWith(`.${first}`)), false, 'les cases d\'une colonne supprimée partent avec elle');
  apply(dropColumn(el, column)); assert.equal(dropColumn(el, freeView(el).columns[0].id), null);
  apply(dropLine(el, line)); assert.deepEqual(linesOf(el), [['Rôle'], ['Accueil']]); assert.equal(dropLine(el, 'nulle'), null);
  assert.deepEqual([blankTable(4, 3).w, blankTable(4, 3).h, freeView(blankTable(4, 3)).head], [480, 176, true]);
});
test('deux personnes écrivent dans deux cases : les deux textes restent', () => {
  const base = freeTable([['a', 'b']]); const v = freeView(base); const [r, [c1, c2]] = [v.rows[0].id, v.columns.map(c => c.id)];
  const write = (el, c, text) => ({ ...el, style: { ...el.style, ...setSlot(r, c, text).style } });
  assert.deepEqual(linesOf(merge(base, write(base, c1, 'moi'), write(base, c2, 'elle'))), [['moi', 'elle']]);
});
test('un collage de tableur devient une table', () => {
  assert.deepEqual(readTabs('a\tb\nc\t'), [['a', 'b'], ['c', '']]); assert.deepEqual(readTabs('"deux\nlignes"\tb\n"dit ""oui"""\t\tc\n'), [['deux\nlignes', 'b'], ['dit "oui"', '', 'c']]); assert.equal(readTabs('a b'), null);
  assert.deepEqual(readTabs('"mal fermé\tb\nc\td'), [['"mal fermé', 'b'], ['c', 'd']]); assert.deepEqual(readTabs('\tb\n\n1\t2'), [['', 'b'], [''], ['1', '2']]);
  const [el] = fromText('Nom\tVille\nZoé\tBordeaux'); assert.deepEqual(linesOf(el), [['Nom', 'Ville'], ['Zoé', 'Bordeaux']]);
  assert.equal(linesOf(freeTable(Array.from({ length: 500 }, () => ['x'])))?.length, 200);
});
test('un kanban : les choix dans leur ordre, puis les valeurs inconnues, puis sans valeur', () => {
  assert.deepEqual(lanesColumns(T).map(c => c.id), ['Status', 'Who']);
  const cols = { title: 'Title', status: 'Status', person: 'Who', due: 'Due' };
  const { link } = kanbanCard(T, cols, 'Status', 3);
  const view = kanbanView(link, T, rows, refs, 'fr', 0);
  assert.deepEqual(view.lanes.map(l => [l.value, l.cards.map(c => c.row)]), [['À faire', [2]], ['En cours', []], ['Fait', [1]], ['Autre', [4]], ['', [3]]]);
  assert.equal(view.lanes[2].cards[0].person, 'Zoé');
  const who = kanbanView({ ...link, by: 'Who' }, T, rows, refs); assert.deepEqual(who.lanes.map(l => [l.value, l.label]), [[2, 'Ana'], [1, 'Zoé'], [0, '']]); assert.equal(who.lanes[0].cards[0].person, '');
  assert.deepEqual(kanbanView({ ...link, by: 'Gone' }, T, rows, refs).lanes, []);
  assert.deepEqual([laneChange(rows[0], T.columns[1], 'Fait'), laneChange(rows[0], T.columns[1], ''), laneChange(rows[2], T.columns[2], 0), laneChange(rows[2], T.columns[2], 1)], [null, { Status: '' }, null, { Who: 1 }]);
  assert.deepEqual([shownIn([1, 2, 3], 3).rest, shownIn([1, 2, 3, 4], 3)], [0, { shown: [1, 2], rest: 2 }]);
});
