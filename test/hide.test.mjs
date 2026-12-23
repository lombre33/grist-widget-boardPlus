// L'œil : ce qui part avec un élément caché, et ce qui permet toujours de le retrouver.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hiddenHeads, hideMoves, showMoves } from '../js/core/hide.js';
import { asMaster, masterParts, unitsOf } from '../js/core/components.js';
import { cloneAll, normalize } from '../js/core/model.js';
import { settle } from '../js/core/settle.js';
import { Store } from '../js/core/store.js';

const el = (key, type, x, y, w, h, more = {}) => normalize({ key, type, x, y, w, h, ...more });
const link = (key, from, to, style = { start: 'none', end: 'none' }) => normalize({ key, type: 'line', from, to, style });
const open = list => { const s = new Store(); s.settle = settle; s.load(list); return s; };
const hide = (s, ...keys) => s.update(hideMoves(keys, s.list(), s.kin));
const show = (s, keys = null) => s.update(showMoves(keys, s.list()));
const seen = s => s.seen().map(o => o.key).sort().join(' ');
const map = () => open([el('r', 'shape', 0, 0, 100, 40), el('a', 'shape', 200, 0, 100, 40), el('b', 'shape', 400, 0, 100, 40), el('c', 'shape', 200, 90, 100, 40), link('1', 'r', 'a'), link('2', 'a', 'b'), link('3', 'r', 'c')]);

test('un sujet part avec sa branche et revient avec elle', () => {
  const s = map(); hide(s, 'a');
  assert.equal(seen(s), '3 c r'); assert.deepEqual(hiddenHeads(s.list()).map(o => o.key), ['a']);
  show(s, ['a']); assert.equal(seen(s), '1 2 3 a b c r');
});
test('un sujet que tient aussi un parent visible reste', () => { const s = map(); s.add(link('4', 'c', 'b')); hide(s, 'a'); assert.equal(seen(s), '3 4 b c r'); });
test('deux sujets reliés par une flèche : cacher l’un laisse l’autre', () => { const s = open([el('a', 'note', 0, 0, 50, 50), el('b', 'note', 100, 0, 50, 50), link('l', 'a', 'b', { end: 'arrow' })]); hide(s, 'a'); assert.equal(seen(s), 'b'); });
test('caché seul, puis avec son cadre : remontrer le cadre le laisse caché', () => {
  const s = open([el('f', 'frame', 0, 0, 500, 500), el('a', 'note', 10, 10, 50, 50), el('b', 'note', 90, 10, 50, 50)]);
  hide(s, 'a'); hide(s, 'f'); assert.equal(seen(s), ''); assert.deepEqual(hiddenHeads(s.list()).map(o => o.key).sort(), ['a', 'f']);
  show(s, ['f']); assert.equal(seen(s), 'b f');
});
test('un cadre replié et caché reste replié une fois remontré', () => {
  const s = open([el('f', 'frame', 0, 0, 500, 44, { style: { fold: true, tall: 500 } }), el('a', 'note', 10, 100, 50, 50, { style: { in: 'f' } })]);
  hide(s, 'f'); assert.equal(seen(s), ''); s.see(true); assert.equal(seen(s), 'f'); s.see(false); show(s); assert.equal(seen(s), 'f'); assert.ok(s.hidden.has('a'));
});
test('un trait se cache seul ; une tête absente ne perd personne', () => {
  const s = map(); hide(s, '1'); assert.equal(seen(s), '2 3 a b c r'); assert.deepEqual(hiddenHeads(s.list()).map(o => o.key), ['1']);
  s.set('b', { style: { hidden: 'parti' } }); assert.ok(hiddenHeads(s.list()).some(o => o.key === 'b')); show(s, ['b']); assert.ok(!s.hidden.has('b'));
});
test('la transparence n’est pas enregistrée et finit avec le tableau', () => { const s = map(); hide(s, 'c'); s.see(true); assert.ok(s.seeing && s.unseen.has('c') && !s.hidden.has('c')); assert.equal(s.get('c').style.hidden, true); s.load(s.list()); assert.ok(!s.seeing && s.hidden.has('c')); });
test('composant : cacher dans le modèle cache dans les copies ; une copie peut garder son choix', () => {
  const s = open([el('p', 'stack', 0, 0, 200, 200), el('a', 'shape', 10, 10, 80, 30, { style: { pile: 'p' } }), el('b', 'shape', 10, 60, 80, 30, { style: { pile: 'p' } })]);
  s.update(asMaster(s.list(), 'Carte', 'M'));
  s.addAll(cloneAll(masterParts('M', s.list()), { dx: 600, uses: id => masterParts(id, s.list()).length }));
  const copy = part => [...unitsOf('M', s.list()).values()].flat().find(o => o.style.part === part);
  hide(s, 'p'); assert.equal(s.seen().length, 0); assert.equal(copy('a').style.hidden, copy('p').key, 'la tête de la copie');
  show(s, [copy('p').key]); assert.ok(!copy('a').style.hidden && s.away.has('a'));
  show(s); assert.equal(s.away.size, 0);
  hide(s, copy('b').key); s.set('b', { color: 'red' }); assert.equal(copy('b').style.hidden, true); assert.equal(copy('b').color, 'red'); assert.ok(!s.away.has('b'));
});
