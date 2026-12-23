// Replier et déplier, garder un arbre rangé, cocher.
import test from 'node:test';
import assert from 'node:assert/strict';
import { below, boxLines, foldBut, foldFrame, foldTo, hasBoxes, heldBy, hiddenOf, isTidy, kinship, layTree, movesOf, rootOf, shownText, sidesOf, tick } from '../js/core/branch.js';
import { frameOf } from '../js/core/geometry.js';
import { cloneAll, normalize } from '../js/core/model.js';
import { settle } from '../js/core/settle.js';
import { Store } from '../js/core/store.js';
import { estimate } from '../js/core/textfit.js';
import { sized, toElements, toMap } from '../js/core/tree.js';
import { fromTemplate } from '../js/core/templates.js';
import { SHAPES } from '../js/core/model.js';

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

// ---------- un bouton par côté ----------
// Une racine avec des branches des deux côtés : à droite a (a1, a2) et b, à gauche c (c1) et d.
const both = (more = {}) => [...tree(more), node('c', -180, -28, more.c), node('d', -180, 28, more.d), node('c1', -360, -28, more.c1), link('r', 'c', { s1: 'w', s2: 'e' }), link('r', 'd', { s1: 'w', s2: 'e' }), link('c', 'c1', { s1: 'w', s2: 'e' })];
const [RIGHT, LEFT] = [['a', 'a1', 'a2', 'b'], ['c', 'c1', 'd']];
test('chaque côté du sujet central se replie seul ; les deux ensemble font la carte entière', () => {
  assert.deepEqual(sidesOf(kinship(both()), 'r'), ['e', 'w']); assert.deepEqual(sidesOf(kinship(both()), 'a'), ['e']); assert.deepEqual(sidesOf(kinship(both()), 'c'), ['w']);
  assert.deepEqual(names(hiddenOf(both({ r: { fold: 'e' } }))), RIGHT); assert.deepEqual(names(hiddenOf(both({ r: { fold: 'w' } }))), LEFT);
  for (const fold of [true, 'ew', 'we']) assert.deepEqual(names(hiddenOf(both({ r: { fold } }))), [...RIGHT, ...LEFT].sort());
  assert.ok(hiddenOf(both({ r: { fold: 'w' } })).has('r-c') && !hiddenOf(both({ r: { fold: 'w' } })).has('r-a'), 'les traits suivent leur côté');
});
test('les boutons s\'ajoutent : replier l\'un puis l\'autre, puis en rouvrir un, ne touche jamais l\'autre côté', () => {
  const k = kinship(both()); let now = false; const press = side => { now = foldTo(k, 'r', now, null, side); return now; };
  assert.equal(press('e'), 'e'); assert.equal(press('w'), true); assert.equal(press('e'), 'w'); assert.equal(press('w'), false);
  assert.equal(foldTo(k, 'r', 'e', true), true, '« − » au clavier replie tout'); assert.equal(foldTo(k, 'r', 'e', false), false); assert.equal(foldTo(k, 'a', false, null, 'e'), true);
});
test('une branche garde son propre état quand l\'autre côté, ou sa racine, se replie et se déplie', () => {
  const s = new Store(); s.load(both({ a: { fold: true } }));
  const set = fold => s.set('r', { style: { fold: fold || undefined } });
  set('w'); assert.deepEqual(names(s.hidden), ['a1', 'a2', ...LEFT]); set('e'); assert.deepEqual(names(s.hidden), RIGHT); set(false); assert.deepEqual(names(s.hidden), ['a1', 'a2']);
});
test('un état écrit pour un côté qui n\'a plus d\'enfants ne compte pas ; un nouvel enfant n\'y naît jamais caché', () => {
  const s = new Store(); s.load(tree({ r: { fold: 'w' }, b: { fold: true } }));
  assert.equal(s.folded(s.get('r')), false); assert.equal(s.folded(s.get('b')), false); assert.equal(s.hidden.size, 0);
  const k = kinship(both()); assert.equal(foldBut(k, 'r', true, 'w'), 'e'); assert.equal(foldBut(k, 'r', 'w', 'w'), undefined); assert.equal(foldBut(kinship(tree()), 'r', true, 'w'), 'e');
});
test('replier un côté range ce côté seulement, et déplier rend exactement la même carte', () => {
  const s = new Store(); s.load(toElements(map(5), { measure: estimate, layout: 'radial' })); const root = s.list().find(el => el.text === 'Racine').key;
  s.update(movesOf(s.kin, root)); // l'import arrondit à un pixel près
  const nodes = () => s.list().filter(el => el.type !== 'line'); const middle = s.get(root).x + s.get(root).w / 2; const right = el => el.x + el.w / 2 > middle;
  const places = keep => JSON.stringify(nodes().filter(keep).map(el => [el.key, el.x, el.y]).sort()); const [all, others] = [places(() => true), places(right)];
  for (const fold of ['w', undefined]) { s.set(root, { style: { fold } }); s.update(movesOf(s.kin, root, el => s.folded(el))); assert.ok(isTidy(s.kin, root)); if (fold) { assert.equal(places(right), others); assert.ok([...s.hidden].filter(k => s.get(k).type !== 'line').every(k => !right(s.get(k)))); assert.ok(s.hidden.size); } }
  assert.equal(places(() => true), all);
});
test('un sujet passé de l\'autre côté : son trait change de bord dans la même étape, et le bouton le suit', () => {
  const s = new Store(); s.settle = settle; s.load(both());
  s.set('b', { x: -400, y: 200 }); assert.deepEqual([s.get('r-b').style.s1, s.get('r-b').style.s2], ['w', undefined]);
  assert.deepEqual(names(hiddenOf(s.list().map(el => (el.key === 'r' ? { ...el, style: { ...el.style, fold: 'w' } } : el)))), ['b', ...LEFT]);
  s.undo(); assert.equal(s.get('b').x, 180); assert.equal(s.get('r-b').style.s1, 'e', 'une seule annulation');
  s.set('c', { x: 400 }); assert.deepEqual([s.get('r-c').style.s1, s.get('r-c').style.s2], ['e', 'w']); s.undo();
  s.set('b', { y: 300 }); assert.equal(s.get('r-b').style.s1, 'e'); s.set('r', { x: 20 }); assert.equal(s.get('r-b').style.s1, 'e');
});
test('un cadre plié pour un seul écran cache aussi son contenu, sans rien écrire', () => {
  const s = new Store(); s.load([normalize({ key: 'f', type: 'frame', w: 600, h: 400 }), normalize({ key: 'n', type: 'note', x: 50, y: 50 }), normalize({ key: 'g', type: 'frame', x: 300, y: 20, w: 200, h: 200 }), normalize({ key: 'm', type: 'note', x: 320, y: 30, w: 50, h: 50 }), normalize({ key: 'out', type: 'note', x: 900 })]);
  const before = JSON.stringify(s.list()); s.peek('f', true); assert.deepEqual([...s.hidden].sort(), ['g', 'm', 'n']); assert.equal(JSON.stringify(s.list()), before);
  s.unpeek(); assert.equal(s.hidden.size, 0);
  assert.deepEqual(heldBy(s.get('f'), s.list()).sort(), ['g', 'm', 'n']); s.update(foldFrame(s.get('f'), s.list(), true)); assert.deepEqual(heldBy(s.get('f'), s.list()).sort(), ['g', 'm', 'n']);
});
test('ranger ne déplace jamais un sujet verrouillé', () => { const list = tree({ a: { locked: true } }).map(el => ({ ...el, y: el.y + (el.key === 'r' ? 200 : 0) })); const moves = movesOf(kinship(list), 'r').map(m => m.key); assert.ok(moves.includes('b') && !moves.includes('a')); });

test('une forme sans taille de texte se mesure quand même : celles des modèles et de la barre d\'outils n\'en ont pas', () => {
  for (const shape of SHAPES) for (const text of ['', 'Un sujet']) for (const style of [{ shape }, { shape, bold: true }, { shape, size: 20 }]) { const s = sized(normalize({ type: 'shape', text, style }), estimate, 240); assert.ok(s.w >= 70 && s.h >= 40 && Number.isFinite(s.w + s.h), `${shape} ${JSON.stringify(style)} ${s.w} ${s.h}`); }
});
test('un calcul raté ne rend jamais un élément impossible à placer', () => { const s = new Store(); s.load([node('a', 10, 20)]); s.set('a', { x: NaN, y: 30, w: undefined, h: Infinity }); const { x, y, w, h } = s.get('a'); assert.deepEqual([x, y, w, h], [10, 30, 100, 40]); });
test('le modèle de carte mentale est un arbre déjà rangé, sans chevauchement', () => {
  const list = fromTemplate('mindmap', k => k); const kin = kinship(list); const root = rootOf(kin, list.find(el => el.text === 'tpl.mindmap.root').key);
  assert.equal(kin.kids.get(root).length, 4); assert.deepEqual(sidesOf(kin, root), ['e', 'w']); assert.ok(isTidy(kin, root));
  const boxes = list.filter(el => el.type === 'shape'); boxes.forEach((a, i) => boxes.slice(i + 1).forEach(b => assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y)));
});
