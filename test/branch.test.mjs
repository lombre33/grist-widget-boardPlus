// Replier et déplier, garder un arbre rangé, cocher.
import test from 'node:test';
import assert from 'node:assert/strict';
import { below, boxLines, foldFrame, hasBoxes, hiddenOf, isTidy, kinship, layTree, movesOf, rootOf, shownText, tick } from '../js/core/branch.js';
import { frameOf } from '../js/core/geometry.js';
import { cloneAll, normalize } from '../js/core/model.js';
import { Store } from '../js/core/store.js';
import { estimate } from '../js/core/textfit.js';
import { toElements, toMap } from '../js/core/tree.js';

const node = (key, x, y, style = {}) => normalize({ key, type: 'shape', x, y, w: 100, h: 40, text: key, style });
const link = (from, to, style = {}) => normalize({ key: `${from}-${to}`, type: 'line', from, to, style: { end: 'none', route: 'curve', s1: 'e', ...style } });
const tree = (more = {}) => [node('r', 0, 0, more.r), node('a', 180, -56, more.a), node('b', 180, 56, more.b), node('a1', 360, -84), node('a2', 360, -28), link('r', 'a'), link('r', 'b'), link('a', 'a1'), link('a', 'a2')];
const names = set => [...set].filter(k => !k.includes('-')).sort();

test('replier cache la descendance et ses traits, une branche repliée dans une autre le reste', () => {
  assert.equal(hiddenOf(tree()).size, 0);
  assert.deepEqual([...hiddenOf(tree({ a: { fold: true } }))].sort(), ['a-a1', 'a-a2', 'a1', 'a2']);
  assert.deepEqual(names(hiddenOf(tree({ r: { fold: true }, a: { fold: true } }))), ['a', 'a1', 'a2', 'b']);
});
test('ce qu\'un autre parent visible tient reste visible ; une boucle ne bloque rien et ne cache pas sa tête', () => {
  const two = [...tree({ a: { fold: true } }), link('b', 'a2')];
  assert.deepEqual(names(hiddenOf(two)), ['a1']);
  const loop = [node('x', 0, 0, { fold: true }), node('y', 200, 0), link('x', 'y'), link('y', 'x')];
  assert.deepEqual(names(hiddenOf(loop)), ['y'].filter(k => hiddenOf(loop).has(k)));
  assert.ok(!hiddenOf(loop).has('x') || !hiddenOf(loop).has('y'), 'il reste toujours une poignée pour déplier');
  assert.equal(hiddenOf([node('x', 0, 0, { fold: true })]).size, 0);
});
test('le sens suit la flèche ; une relation pointillée n\'est pas une branche, la note d\'un sujet si', () => {
  const k = kinship([node('p', 0, 0), node('q', 200, 0), normalize({ key: 'n', type: 'note' }), link('q', 'p', { start: 'arrow' }), link('p', 'n', { dash: true }), link('q', 'n', { dash: true, end: 'arrow' })]);
  assert.deepEqual(k.kids.get('p').sort(), ['n', 'q']); assert.equal(k.kids.has('q'), false);
  assert.deepEqual([...below(k, 'p')].sort(), ['n', 'q']);
});
const map = n => ({ roots: [{ id: 'r', text: 'Racine', children: Array.from({ length: n }, (_, i) => ({ id: `c${i}`, text: `Sujet ${i}`, note: '', link: '', children: i % 2 ? [] : [{ id: `d${i}`, text: 'Un détail plus long que les autres', note: '', link: '', children: [] }, { id: `e${i}`, text: 'e', note: '', link: '', children: [] }] })), note: '', link: '' }], relations: [], groups: [] });
test('un arbre posé par l\'import est rangé pour nous aussi, d\'un côté et des deux', () => {
  for (const layout of ['tree', 'radial']) for (const n of [1, 2, 5]) {
    const list = toElements(map(n), { measure: estimate, layout }); const k = kinship(list); const root = rootOf(k, list.find(el => el.text === 'e')?.key ?? list.find(el => el.text === 'Racine').key);
    assert.equal(k.nodes.get(root).text, 'Racine'); assert.ok(isTidy(k, root), `${layout} ${n}`);
  }
});
test('replier rapproche les branches, déplier rend exactement la même carte ; une carte arrangée à la main se reconnaît', () => {
  const s = new Store(); s.load(toElements(map(5), { measure: estimate })); const root = s.list().find(el => el.text === 'Racine').key; const head = s.list().find(el => el.text === 'Sujet 0').key;
  const places = () => JSON.stringify(s.list().filter(el => el.type !== 'line').map(el => [el.key, el.x, el.y]).sort()); const before = places();
  const bottom = () => Math.max(...s.list().filter(el => el.type !== 'line' && !hiddenOf(s.list()).has(el.key)).map(el => el.y + el.h)); const low = bottom();
  for (const fold of [true, undefined]) { s.set(head, { style: { fold } }); s.update(movesOf(kinship(s.list()), root)); assert.ok(isTidy(kinship(s.list()), root)); if (fold) assert.ok(bottom() < low); }
  assert.equal(places(), before);
  s.set(head, { x: 900 }); assert.ok(!isTidy(kinship(s.list()), root));
});
test('la tête repliée emmène ce qu\'elle cache', () => {
  const s = new Store(); s.load(tree({ a: { fold: true } })); const at = layTree(kinship(s.list()), 'r'); const [a, a1] = ['a', 'a1'].map(k => s.get(k));
  assert.equal(at.get('a1').x - at.get('a').x, a1.x - a.x); assert.equal(at.get('a1').y - at.get('a').y, a1.y - a.y);
});
test('deux parents : pas d\'arbre à ranger', () => { const list = [...tree(), link('b', 'a2')]; assert.equal(rootOf(kinship(list), 'a1'), null); });
test('un cadre se replie avec son contenu et revient pareil ; ce qu\'on pose à sa place ensuite n\'est pas avalé', () => {
  const s = new Store(); const f = normalize({ key: 'f', type: 'frame', x: 0, y: 0, w: 600, h: 400 });
  s.load([f, normalize({ key: 'g', type: 'frame', x: 20, y: 20, w: 200, h: 200 }), normalize({ key: 'in', type: 'note', x: 30, y: 30, w: 50, h: 50 }), normalize({ key: 'n', type: 'note', x: 300, y: 200 }), normalize({ key: 'out', type: 'note', x: 900, y: 0 }), normalize({ key: 'l', type: 'line', style: { p1: [310, 20], p2: [400, 60] } })]);
  const before = JSON.stringify(s.list());
  s.update(foldFrame(s.get('f'), s.list(), true)); assert.deepEqual([...hiddenOf(s.list())].sort(), ['g', 'in', 'l', 'n']); assert.equal(s.get('f').h, 44);
  s.add(normalize({ key: 'late', type: 'note', x: 300, y: 200 })); assert.ok(!hiddenOf(s.list()).has('late'));
  assert.equal(frameOf(s.get('n'), s.frames()).key, 'f', 'il appartient toujours à son cadre'); assert.equal(frameOf(s.get('late'), s.frames()), null);
  const copies = cloneAll(s.list()); const twin = copies.find(el => el.type === 'frame' && el.style.fold); assert.equal(copies.filter(el => el.style.in === twin.key).length, 4, 'une copie garde son propre contenu');
  s.remove(['late']); s.update(foldFrame(s.get('f'), s.list(), false)); assert.equal(JSON.stringify(s.list()), before);
});
test('un cadre replié puis retiré par une autre personne rend son contenu', () => { assert.equal(hiddenOf([normalize({ key: 'n', type: 'note', style: { in: 'parti' } })]).size, 0); });
test('la carte repliée s\'exporte entière', () => { assert.equal(toMap(tree({ a: { fold: true } })).roots[0].children[0].children.length, 2); });
test('les cases : reconnues, cochées une par une, le reste du texte intact', () => {
  const text = 'Courses\n[ ] pain\n- [x] lait\n  [] sel\n[lien] non'; assert.ok(hasBoxes(text)); assert.ok(!hasBoxes('tableau[ ]'));
  assert.deepEqual(boxLines(text).map(l => (l.box ? l.on : null)), [null, false, true, false, null]);
  assert.equal(tick(text, 1), 'Courses\n[x] pain\n- [x] lait\n  [] sel\n[lien] non'); assert.equal(tick(tick(text, 2), 2), text); assert.equal(tick(text, 0), text); assert.equal(tick(text, 3), 'Courses\n[ ] pain\n- [x] lait\n  [x] sel\n[lien] non');
  assert.equal(shownText('[ ] pain\n- [x] lait'), '☐ pain\n☑ lait');
});
