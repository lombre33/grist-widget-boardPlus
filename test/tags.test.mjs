// Les étiquettes et les icônes : ce qui s'écrit, ce qui se compte, ce que le filtre estompe, et la place qu'elles prennent.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chipsOf, countsOf, dims, MARKS, marked, marksOf, passes, tagged, tagsOf } from '../js/core/tags.js';
import { normalize } from '../js/core/model.js';
import { veil } from '../js/core/session.js';
import { sortGroups } from '../js/core/sorting.js';
import { glyph } from '../js/core/glyphs.js';
import { TEXTS } from '../js/texts.js';

const note = (key, style = {}, more = {}) => normalize({ key, type: 'note', x: 0, y: 0, style, ...more });
const put = (el, change) => ({ ...el, style: { ...el.style, ...change.style } });

test('une étiquette se pose une fois, quelles que soient les majuscules et les espaces', () => {
  let el = put(note('a'), tagged(note('a'), '  Très   urgent ', true));
  assert.deepEqual(tagsOf(el), ['Très urgent']);
  el = put(el, tagged(el, 'TRÈS URGENT', true)); assert.equal(tagsOf(el).length, 1);
  assert.equal(tagged(el, 'très urgent', false).style.tags, undefined, 'la dernière retirée ne laisse rien dans le document');
  assert.equal(tagged(note('a'), '   ', true).style.tags, undefined);
  assert.equal(tagsOf(put(note('a'), tagged(note('a'), 'x'.repeat(90), true)))[0].length, 40);
});
test('des valeurs abîmées dans le document ne cassent rien', () => {
  for (const tags of [null, 'Urgent', 7, {}, [null, 3, '', 'Bon']]) assert.ok(tagsOf(note('a', { tags })).length <= 1);
  assert.deepEqual(marksOf(note('a', { marks: ['p1', 'inconnue', 'constructor'] })), ['p1']);
});
test('une seule priorité et un seul avancement à la fois ; les autres icônes s\'ajoutent', () => {
  let el = note('a');
  for (const m of ['p1', 'star', 'p2', 'doing', 'done']) el = put(el, marked(el, m, true));
  assert.deepEqual(marksOf(el), ['p2', 'done', 'star']);
  assert.deepEqual(marksOf(put(el, marked(el, 'star', false))), ['p2', 'done']);
});
test('chaque icône a son dessin et son nom', () => { for (const [name, m] of Object.entries(MARKS)) { assert.ok(m.sign || glyph(m.glyph), name); assert.ok(TEXTS[`mark.${name}`], name); } });
test('compter, puis filtrer : l\'une ou l\'autre dans une sorte, toutes les sortes à la fois', () => {
  const list = [note('a', { tags: ['RH', 'Urgent'], who: { name: 'Zoé' } }), note('b', { tags: ['urgent'], marks: ['p1'] }), note('c')];
  assert.deepEqual(countsOf(list).map(x => [x.key, x.n]), [['tag:rh', 1], ['tag:urgent', 2], ['mark:p1', 1], ['who:zoé', 1]]);
  const kept = filter => list.filter(el => passes(el, new Set(filter))).map(el => el.key).join('');
  assert.equal(kept(['tag:urgent']), 'ab'); assert.equal(kept(['tag:rh', 'tag:urgent']), 'ab'); assert.equal(kept(['tag:urgent', 'who:zoé']), 'a'); assert.equal(kept([]), 'abc');
  const line = normalize({ key: 'l', type: 'line', from: 'a', to: 'c' }); const get = k => list.find(el => el.key === k);
  assert.equal(dims(line, new Set(['tag:rh']), get), true); assert.equal(dims(line, new Set(), get), false);
  assert.equal(dims(normalize({ key: 'f', type: 'frame' }), new Set(['tag:rh']), get), false);
});
test('en écriture privée, les étiquettes ne trahissent rien', () => { const seen = veil(note('a', { tags: ['Secret'], marks: ['p1'] }, { text: 'x' })); assert.deepEqual([tagsOf(seen), marksOf(seen)], [[], []]); });
test('trier par étiquette range chaque élément sous sa première', () => {
  const groups = sortGroups([note('a', { tags: ['RH'] }), note('b'), note('c', { tags: ['RH', 'Zut'] })], 'tag');
  assert.equal(groups.length, 2); assert.ok(groups.some(g => g.list.length === 2));
});
test('les étiquettes qui ne tiennent pas sont comptées', () => {
  const { chips, rest } = chipsOf(note('a', { tags: ['Première', 'Deuxième', 'Troisième', 'Quatrième'] }, { w: 160, h: 80 }), (s, size) => s.length * size * 0.6);
  assert.ok(chips.length >= 1 && rest >= 1); assert.equal(chips.length + rest, 4); assert.ok(chips.at(-1).x + chips.at(-1).w <= 160);
});
