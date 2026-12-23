// Une page entière de Grist BI dans une carte : les pages lues, la place des tuiles, les filtres, ce que chaque tuile montre, et son dessin à l'export.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lireRapport } from '../kit/js/graphique/rapport.js';
import { FORMES_DESSINEES } from '../kit/js/graphique/registre.js';
import { rowSign } from '../js/core/cards.js';
import { drawReport } from '../js/core/report-draw.js';
import * as R from '../js/core/report.js';

const col = (id, genre, libelle = id) => ({ id, libelle, type: 'Any', genre, format: null });
const source = { colonnes: [col('Site', 'text'), col('Kind', 'text', 'Sorte'), col('Hours', 'number', 'Heures'), col('Goal', 'number'), col('Day', 'date')], reglages: {}, lignes: [
  { id: 1, Site: 'Nord', Kind: 'Badge', Hours: 4, Goal: 5, Day: '2025-03-02' }, { id: 2, Site: 'Nord', Kind: 'Accès', Hours: 6, Goal: 5, Day: '2026-03-02' },
  { id: 3, Site: 'Sud', Kind: 'Badge', Hours: 10, Goal: 20, Day: '2026-04-02' }, { id: 4, Site: '', Kind: 'Badge', Hours: null, Goal: null, Day: null }] };
const model = (definition, rows = source.lignes) => R.tileModel(definition, source, rows, 'fr');
const tile = (type, more = {}) => ({ id: 't1', table: 'T', definition: { type, dimension: 'Site', measure: 'Hours', aggFn: 'sum', ...more } });

test('pages : lues dans leur ordre, une tuile refusée garde sa raison, la page demandée ou celle du rapport', () => {
  const pages = R.pagesOf(lireRapport({ table: 'T', config: JSON.stringify({ currentPageId: 'b', pages: [{ id: 'a', name: 'Une', tiles: [{ id: 'x', type: 'bar', dimension: 'Site', measure: 'Hours', aggFn: 'sum', title: ' Total ' }, { id: 'y', type: 'kpi', measure: 'Hours', aggFn: 'sum' }] }, { id: 'b', name: 'Deux', tiles: [] }] }) }), FORMES_DESSINEES);
  assert.deepEqual(pages.map(p => [p.id, p.name, p.current, p.tiles.length]), [['a', 'Une', false, 2], ['b', 'Deux', true, 0]]);
  assert.deepEqual(pages[0].tiles.map(x => [x.name, x.table, x.why]), [['Total', 'T', null], ['', 'T', null]]);
  assert.equal(R.pageOf(pages, 'a').id, 'a'); assert.equal(R.pageOf(pages, 'partie').id, 'b'); assert.equal(R.pageOf([], 'a'), null);
  assert.deepEqual(R.pagesOf(lireRapport('nimporte'), FORMES_DESSINEES), []);
});
test('place : rien ne se chevauche ni ne sort de la largeur, quel que soit le nombre de tuiles', () => {
  for (const w of [280, 700, 960, 1600]) for (let n = 0; n <= 14; n++) for (const small of [0, 1, 3, 7]) {
    const tiles = [...Array(n + small).keys()].map(i => ({ id: `t${i}`, definition: { type: i < small ? 'kpi' : 'bar' } }));
    const { boxes, h } = R.placeTiles(tiles, w, 600);
    const list = [...boxes.values()];
    assert.equal(list.length, tiles.length);
    for (const [i, a] of list.entries()) {
      assert.ok(a.x >= 0 && a.x + a.w <= w + 0.01 && a.y + a.h <= h + 0.01 && a.w > 0 && a.h > 0);
      for (const b of list.slice(i + 1)) assert.ok(a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y + 0.01 || b.y + b.h <= a.y + 0.01, `${w} ${n} ${small}`);
    }
  }
});
test('filtres : le même clic retire, une autre valeur remplace, une autre colonne s\'ajoute ; la tuile cliquée reste entière', () => {
  const nord = R.filterOf(tile('bar'), { categorie: 'Nord' });
  let f = R.toggleFilter([], nord);
  assert.deepEqual(R.filterRows(source.lignes, f).map(r => r.id), [1, 2]);
  assert.deepEqual(R.toggleFilter(f, nord), []);
  f = R.toggleFilter(f, R.filterOf(tile('bar'), { categorie: 'Sud' }));
  assert.deepEqual(f.map(x => x.value), ['Sud']);
  f = R.toggleFilter(f, { table: 'T', from: 't2', column: 'Kind', value: 'Badge', label: 'Badge' });
  assert.deepEqual(R.filterRows(source.lignes, f).map(r => r.id), [3]);
  assert.deepEqual(R.filtersFor(tile('bar'), f).map(x => x.column), ['Kind']);
  assert.deepEqual(R.filtersFor({ id: 'z', table: 'Autre' }, f), []);
  assert.deepEqual(R.pickedIn(tile('bar'), f).map(x => x.value), ['Sud']);
  const pair = [{ table: 'T', from: 'p', column: 'Site', value: 'Nord' }, { table: 'T', from: 'p', column: 'Kind', value: 'Badge' }];
  assert.equal(R.toggleBoth([], pair).length, 2); assert.deepEqual(R.toggleBoth(pair, pair), []); assert.equal(R.toggleBoth([pair[0]], pair).length, 2);
  assert.equal(R.filterOf(tile('radar'), { categorie: 'Nord' }), null);
  const span = R.filterOf(tile('histogram'), { categorie: '4 à 6', plage: { min: 4, max: 6, maxExclusif: true } });
  assert.deepEqual(R.filterRows(source.lignes, [span]).map(r => r.id), [1]);
  assert.deepEqual(R.filterRows(source.lignes, [{ table: 'T', column: 'Site', value: '' }]).map(r => r.id), [4], 'le vide se choisit aussi');
  assert.deepEqual(R.filterRows(source.lignes, [{ table: 'T', column: 'Day.Annee', value: '2026' }]).map(r => r.id), [2, 3], 'une année dérivée d\'une date');
  assert.deepEqual(R.valuesOf(source, 'Kind'), [{ value: 'Badge', n: 3 }, { value: 'Accès', n: 1 }]);
  assert.deepEqual(R.filterColumns(source).map(c => c.id), ['Site', 'Kind']);
});
test('tuiles : un chiffre et son objectif, une jauge, une progression, un tableau, un croisé, un texte ; une colonne perdue se dit', () => {
  const kpi = model({ type: 'kpi', measure: 'Hours', aggFn: 'sum', targetColumn: 'Goal' });
  assert.equal(kpi.value, '20'); assert.equal(kpi.goal.level, 'warn'); assert.equal(Math.round(kpi.goal.pct), 67);
  assert.equal(model({ type: 'kpi', measure: 'Hours', aggFn: 'sum', target: 10, targetDir: 'atMost' }).goal.level, 'bad');
  const gauge = model({ type: 'gauge', measure: 'Hours', aggFn: 'sum', gaugeMax: 40 });
  assert.equal(gauge.scale.part, 0.5);
  const bars = model({ type: 'progress', dimension: 'Site', measure: 'Hours', aggFn: 'sum', targetColumn: 'Goal' });
  assert.deepEqual(bars.rows.map(r => [r.name, r.goal?.level ?? null]).slice(0, 2), [['Nord', 'good'], ['Sud', 'bad']]);
  const grid = model({ type: 'table', columns: ['Site', 'Hours', 'Partie'] });
  assert.deepEqual(grid.cols.map(c => c.name), ['Site', 'Heures']); assert.equal(grid.rows.length, 4);
  assert.equal(model({ type: 'table', columns: ['Day'] }).rows[1][0], '02/03/2026');
  const cross = model({ type: 'pivot', dimension: 'Site', columnDimension: 'Kind', measure: 'Hours', aggFn: 'sum', pivotHeat: true });
  assert.deepEqual(cross.rows[0].cells.map(c => c.text), ['4', '6']); assert.equal(cross.rows[1].cells[1].text, '–'); assert.equal(cross.rows[1].cells[0].heat, 1);
  assert.equal(R.tileModel({ type: 'text', text: '## Titre\n**Gras**\n- un' }, null, [], 'fr').text, 'Titre\nGras\n• un');
  assert.deepEqual(model({ type: 'kpi', measure: 'Partie', aggFn: 'sum' }), { why: 'colonne' });
  assert.deepEqual(model({ type: 'pivot', dimension: 'Site', columnDimension: 'Kind', measure: 'Hours', aggFn: 'sum' }, []), { why: 'vide' });
  const many = Array.from({ length: 500 }, (_, i) => ({ id: i, Site: `S${i}`, Hours: i }));
  assert.deepEqual(model({ type: 'table', columns: ['Site'] }, many).cut, { n: R.MOST_ROWS, total: 500 });
});
test('trier un tableau : montant, descendant, puis l\'ordre d\'origine ; les vides en dernier', () => {
  let sort = R.nextSort(null, 'Hours');
  assert.deepEqual(R.sortRows(source.lignes, sort).map(r => r.id), [1, 2, 3, 4]);
  sort = R.nextSort(sort, 'Hours');
  assert.deepEqual(R.sortRows(source.lignes, sort).map(r => r.id), [3, 2, 1, 4]);
  assert.equal(R.nextSort(sort, 'Hours'), null); assert.deepEqual(R.nextSort(sort, 'Site'), { id: 'Site', down: false });
  assert.equal(R.sortRows(source.lignes, null), source.lignes);
});
test('nommer une tuile sans titre : l\'agrégat, la mesure, et par quoi', () => {
  assert.deepEqual(R.subjectOf({ type: 'bar', measure: 'Hours', aggFn: 'avg', dimension: 'Day.Mois' }, source), { agg: 'avg', measure: 'Heures', by: { name: 'Day', part: 'Mois' } });
  assert.equal(R.subjectOf({ type: 'kpi', measure: 'Hours', aggFn: 'sum' }, source).by, null);
});
test('la carte garde l\'adresse du rapport et de sa page ; l\'export échappe tout et s\'arrête au bord', () => {
  const card = R.reportCard({ id: 3, name: 'Suivi' }, 'p2', 'Camille');
  assert.deepEqual([card.type, card.w, card.h, card.link], ['card', 960, 640, { kind: 'report', app: 'bi', id: '3', type: 'rapport', name: 'Suivi', page: 'p2' }]);
  assert.ok(R.isReport(card.link)); assert.equal(R.isReport(null), false);
  const tools = { esc: s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'), ink: '#111111', measure: (s, size) => String(s).length * size * 0.5 };
  const tiles = [{ type: 'gauge', measure: 'Hours', aggFn: 'sum' }, { type: 'progress', dimension: 'Site', measure: 'Hours', aggFn: 'sum', target: 5 }, { type: 'table', columns: ['Site', 'Hours'] }, { type: 'heatmap', dimension: 'Site', columnDimension: 'Kind', measure: 'Hours', aggFn: 'sum' }].map((d, i) => ({ x: 12, y: 12 + i * 140, w: 300, h: 130, title: `<b>${i}`, model: model(d) }));
  const out = drawReport(card, { title: 'A & B', note: '', tiles: [...tiles, { x: 12, y: 9000, w: 300, h: 130, title: 'Dehors', why: 'x' }] }, tools);
  assert.doesNotMatch(out, /<b>|NaN|undefined|Dehors/); assert.match(out, /A &amp; B/); assert.match(out, /Nord/);
});
test('l\'empreinte d\'une ligne change avec une valeur, pas avec l\'ordre des colonnes', () => {
  assert.equal(rowSign({ id: 1, A: 'x', B: 2 }), rowSign({ B: 2, A: 'x', id: 1 }));
  assert.notEqual(rowSign({ id: 1, A: 'x' }), rowSign({ id: 1, A: 'y' }));
  assert.notEqual(rowSign({ id: 1, A: '1' }), rowSign({ id: 1, A: 1 }));
});
