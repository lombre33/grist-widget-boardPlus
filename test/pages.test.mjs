// Les pages d'un PDF : lesquelles sont demandées, où elles se posent, et ce que devient chacune avec les gestes déjà là.
import test from 'node:test';
import assert from 'node:assert/strict';
import { layPages, MOST, pagesOf } from '../js/core/pages.js';
import { boxOf, inFrame, intersects } from '../js/core/geometry.js';
import { normalize } from '../js/core/model.js';
import { Store } from '../js/core/store.js';
import { pack as writeVersion, restore, unpack as readVersion } from '../js/core/versions.js';
import { toSvg } from '../js/core/svg.js';
import { estimate } from '../js/core/textfit.js';

const some = n => Array.from({ length: n }, (_, i) => ({ key: `p${i}`, frame: `f${i}`, image: `i${i}`, n: i + 1, w: i % 3 ? 595 : 842, h: i % 3 ? 842 : 595 }));

test('les numéros de page s\'écrivent comme on les dit', () => {
  assert.deepEqual(pagesOf('', 3), [1, 2, 3]);
  assert.deepEqual(pagesOf(' 1-3, 5 ', 9), [1, 2, 3, 5]);
  assert.deepEqual(pagesOf('8-', 10), [8, 9, 10]);
  assert.deepEqual(pagesOf('-2', 10), [1, 2]);
  assert.deepEqual(pagesOf('1 – 2; 2 4', 10), [1, 2, 4], 'tiret long, point-virgule, espace, double');
  assert.deepEqual(pagesOf('3-1', 10), [1, 2, 3]);
  assert.deepEqual(pagesOf('2-99', 4), [2, 3, 4]);
  for (const bad of ['a', '-', '1-2-3', '12', '0', '1,x']) assert.equal(pagesOf(bad, 10), null, bad);
  assert.equal(pagesOf('1-999999999', 5).length, 5);
});
test('les pages ne se chevauchent pas et gardent leurs proportions', () => {
  for (const n of [1, 2, 5, 12, MOST]) {
    const list = layPages(some(n), { name: 'Plan' }).map(normalize);
    assert.equal(list.length, n);
    list.forEach((el, i) => { const p = some(n)[i]; assert.ok(Math.abs(el.w / el.h - p.w / p.h) < 0.01); for (const o of list.slice(i + 1)) assert.ok(!intersects(boxOf(el), boxOf(o))); });
    assert.equal(list[0].text, 'Plan (1)');
  }
});
test('une page par cadre : chaque cadre tient la sienne, et rien d\'autre', () => {
  const list = layPages(some(5), { name: 'Plan', frames: true, by: 'Camille' }).map(normalize);
  const frames = list.filter(el => el.type === 'frame');
  assert.equal(frames.length, 5);
  frames.forEach((f, i) => assert.deepEqual(list.filter(el => el.type === 'image' && inFrame(f, el)).map(el => el.key), [`p${i}`]));
});
test('croisé : annuler, garder une version, exporter des pages posées', () => {
  const list = layPages(some(4), { name: 'Plan', frames: true }).map(normalize);
  const s = new Store(); s.load([]);
  s.addAll(list);
  const kept = readVersion(writeVersion(s.list()));
  s.undo(); assert.equal(s.size, 0); s.redo(); assert.equal(s.size, 8);
  s.remove(['p1', 'f1']); restore(s, kept); assert.equal(s.size, 8);
  const { svg } = toSvg(s.list(), { get: k => s.get(k), measure: estimate, imageOf: el => (el.style.image ? 'data:image/webp;base64,AAAA' : null), cardOf: () => null });
  assert.equal(svg.match(/<image /g).length, 4);
});
