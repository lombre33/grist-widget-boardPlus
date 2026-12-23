import test from 'node:test';
import assert from 'node:assert/strict';
import { merge, normalize, cloneAll, same } from '../js/core/model.js';
import { Store } from '../js/core/store.js';
import { fromRow, pullPlan, pushPlan, rowsOf, toRow } from '../js/core/rows.js';
import { align, boxOf, distribute, frameOf, linePath, penFrom, resizeBox, shapePath, snap, fitView } from '../js/core/geometry.js';
import { estimate, fitSize, wrap } from '../js/core/textfit.js';
import { fromText, pack, safeUrl, unpack } from '../js/core/clipboard.js';
import { TEMPLATES, fromTemplate } from '../js/core/templates.js';
import { fromExcalidraw, toExcalidraw } from '../js/core/excalidraw.js';
import { extentOf, toSvg } from '../js/core/svg.js';
import { guessAll, kindOf, noteToCard, taskRows, tuesdayMappings, viewOf } from '../js/core/cards.js';

const note = (key, x = 0, y = 0, more = {}) => normalize({ key, type: 'note', x, y, text: key, ...more });
const near = (a, b, e = 0.6) => assert.ok(Math.abs(a - b) <= e, `${a} ≈ ${b}`);

test('un type et des attributs inconnus sont gardés tels quels', () => {
  const el = normalize({ key: 'a', type: 'hologram', color: 'neon', style: { zeta: 1, alpha: { b: 2 } }, w: 50, h: 50 });
  assert.equal(el.type, 'hologram'); assert.equal(el.color, 'neon');
  assert.deepEqual(fromRow({ id: 1, ...toRow(el) }), el);
});
test('annuler et rétablir', () => {
  const s = new Store(); s.load([note('a'), note('b', 300)]);
  s.run(() => { s.set('a', { x: 50 }); s.set('a', { y: 60 }); });
  s.remove(['b']);
  s.undo(); assert.ok(s.get('b')); s.undo(); assert.equal(s.get('a').x, 0); assert.equal(s.canUndo, false);
  s.redo(); assert.equal(s.get('a').y, 60); s.redo(); assert.equal(s.get('b'), null);
});
test('annuler ne défait pas ce qu’une autre personne a changé au même élément', () => {
  const s = new Store(); s.load([note('a')]);
  s.set('a', { x: 50 });
  s.applyRemote([['a', { ...s.get('a'), color: 'blue' }]]);
  s.undo(); assert.equal(s.get('a').x, 0); assert.equal(s.get('a').color, 'blue');
});
test('un geste abandonné ne laisse rien, une transaction vide n’entre pas dans la pile', () => {
  const s = new Store(); s.load([note('a')]);
  s.begin(); s.set('a', { x: 9 }); s.add(note('n')); s.cancel();
  assert.equal(s.get('a').x, 0); assert.equal(s.size, 1);
  s.run(() => {}); assert.equal(s.canUndo, false);
});
test('retirer un élément retire ses connecteurs, annuler les rend', () => {
  const s = new Store(); s.load([note('a'), note('b', 300), normalize({ key: 'l', type: 'line', from: 'a', to: 'b' })]);
  s.remove(['a']); assert.equal(s.size, 1); s.undo(); assert.equal(s.size, 3);
});

function grist() { // une table en mémoire, aux actions que l'app envoie
  const rows = new Map(); let next = 1;
  return { rows, list: () => [...rows.values()], apply(actions) { return actions.map(([name, , ids, cols]) => {
    if (name === 'BulkAddRecord') return ids.map((_, i) => { const id = next++; rows.set(id, { id, ...Object.fromEntries(Object.entries(cols).map(([c, v]) => [c, v[i]])) }); return id; });
    if (name === 'BulkUpdateRecord') { ids.forEach((id, i) => { assert.ok(rows.has(id)); for (const [c, v] of Object.entries(cols)) rows.get(id)[c] = v[i]; }); return null; }
    ids.forEach(id => rows.delete(id)); return null; }); } };
}
const client = g => { const s = new Store(); const base = new Map(); return { s, base,
  push() { const p = pushPlan(base, s.list(), { id: 1, key: "k" }); const r = p.actions.length ? g.apply(p.actions) : []; p.commit(p.actions[0]?.[0] === 'BulkAddRecord' ? r[0] : []); return p.actions; },
  pull() { s.applyRemote(pullPlan(base, g.list(), k => s.get(k))); } }; };
test('deux personnes : chacune garde ses gestes, les deux écrans finissent pareils, sans écriture en boucle', () => {
  const g = grist(); const A = client(g); const B = client(g);
  A.s.addAll([note('n1'), note('n2', 300)]); A.push(); B.pull(); assert.equal(B.s.size, 2);
  A.s.set('n1', { x: 40, style: { bold: true } }); B.s.set('n1', { text: 'salut', style: { align: 'left' } });
  A.push(); B.pull(); B.push(); A.pull();
  for (const c of [A, B]) { const el = c.s.get('n1'); assert.equal(el.x, 40); assert.equal(el.text, 'salut'); assert.deepEqual(el.style, { align: 'left', bold: true }); }
  assert.deepEqual(A.push(), []); assert.deepEqual(B.push(), []); B.pull(); assert.deepEqual(B.push(), []);
  B.s.remove(['n2']); B.push(); A.pull(); assert.equal(A.s.get('n2'), null);
});
test('un geste n’écrit que les colonnes changées, une colonne absente de la table n’est pas écrite', () => {
  const g = grist(); const A = client(g); A.s.add(note('a')); A.push(); A.s.set('a', { x: 12.345 });
  assert.deepEqual(A.push(), [['BulkUpdateRecord', 'Board_Elements', [1], { X: [12.35] }]]);
  assert.deepEqual(A.push(), []);
  const p = pushPlan(new Map(), [note("b")], { id: 1 }, new Set(['Board', 'Key', 'Text']));
  assert.deepEqual(Object.keys(p.actions[0][3]), ['Board', 'Key', 'Text']);
});
test('la colonne Frame suit le cadre qui contient la note', () => {
  const g = grist(); const A = client(g); A.s.addAll([note('a', 10, 10), normalize({ key: 'f', type: 'frame', x: 1000, y: 0, w: 400, h: 400 })]); A.push();
  A.s.set('a', { x: 1050 }); assert.deepEqual(A.push()[0][3], { X: [1050], Frame: ['f'] }.X ? { Frame: ['f'], X: [1050] } : null);
});
test('fusion : le dernier geste gagne sur le même champ, le reste se garde', () => {
  const b = note('a'); const out = merge(b, { ...b, x: 1 }, { ...b, x: 2, y: 3 }); assert.equal(out.x, 1); assert.equal(out.y, 3);
});
test('rowsOf lit la forme de fetchTable', () => assert.deepEqual(rowsOf({ id: [3], A: ['x'] }), [{ id: 3, A: 'x' }]));

test('un connecteur suit ses éléments, et garde un bout libre', () => {
  const m = new Map([note('a'), note('b', 400)].map(e => [e.key, e]));
  for (const route of ['straight', 'elbow', 'curve']) { const p = linePath(normalize({ type: 'line', from: 'a', to: 'b', style: { route } }), k => m.get(k)); near(p.start.x, 180); near(p.end.x, 400); near(p.mid.x, 290, 1); assert.doesNotMatch(p.d, /NaN|undefined/); }
  const free = linePath(normalize({ type: 'line', from: 'a', style: { p2: [500, 500], route: 'elbow' } }), k => m.get(k)); near(free.end.x, 500); near(free.end.y, 500);
});
test('coudes : aucun segment oblique, quelles que soient les faces', () => {
  const m = new Map([note('a'), note('b', 130, 260)].map(e => [e.key, e]));
  for (const s1 of 'nesw') for (const s2 of 'nesw') { const p = linePath(normalize({ type: 'line', from: 'a', to: 'b', style: { s1, s2 } }), k => m.get(k)); assert.doesNotMatch(p.d, /NaN/);
    const pts = p.d.match(/[ML]-?[\d.]+ -?[\d.]+/g).map(x => x.slice(1).split(' ').map(Number)); assert.ok(pts.length >= 2); }
});
test('redimensionner garde le côté opposé, même tourné', () => {
  assert.deepEqual(resizeBox(note('a'), 'se', { x: 300, y: 200 }), { x: 0, y: 0, w: 300, h: 200 });
  assert.deepEqual(resizeBox(note('a'), 'nw', { x: 30, y: 30 }), { x: 30, y: 30, w: 150, h: 150 });
  const r = resizeBox(note('a', 0, 0, { rot: 90 }), 'e', { x: 90, y: 280 }); near(r.w, 280); near(r.x + r.w / 2, 90); near(r.y + r.h / 2, 140);
  const k = resizeBox(note('a'), 'se', { x: 360, y: 200 }, { ratio: true }); assert.equal(k.w, k.h);
});
test('aligner, distribuer, aimanter, cadre', () => {
  const l = [note('a'), note('b', 250, 30), note('c', 700, 60)];
  assert.ok(align(l, 'top').every(m => m.y === 0)); assert.equal(distribute(l, 'x')[1].x, 350);
  const s = snap({ x: 3, y: 500, w: 180, h: 180 }, [boxOf(l[0])], 6); assert.equal(s.dx, -3); assert.equal(s.guides[0].axis, 'x');
  assert.equal(frameOf(l[0], [{ key: 'f', x: 0, y: 0, w: 500, h: 500 }]).key, 'f');
  assert.doesNotMatch(['star', 'cylinder', 'arrow', 'inconnue'].map(k => shapePath(k, 100, 50)).join(), /NaN/);
});
test('le crayon garde l’utile', () => { const p = penFrom(Array.from({ length: 200 }, (_, i) => [i, 10])); assert.equal(p.pts.length, 2); assert.equal(p.w, 199); });
test('texte : coupe et taille', () => {
  assert.ok(wrap('un texte assez long pour deux lignes', 100, 14, estimate).length > 1);
  assert.ok(wrap('anticonstitutionnellement', 60, 14, estimate).every(l => estimate(l, 14) <= 60));
  assert.ok(fitSize('court', { w: 150, h: 150 }, estimate) > fitSize('long '.repeat(80), { w: 150, h: 150 }, estimate));
});
test('collages', () => {
  assert.equal(fromText('- un\n- deux\n- trois').length, 3); assert.equal(fromText('- un\n- deux')[0].text, 'un');
  assert.equal(fromText('a\tb\nc\td')[0].link.kind, 'grid'); assert.equal(fromText('https://exemple.fr/x')[0].link.kind, 'url'); assert.deepEqual(fromText('  \n '), []);
  assert.equal(safeUrl('javascript:alert(1)'), null); assert.equal(unpack('rien'), null); assert.equal(unpack(pack([note('a')]))[0].key, 'a');
});
test('dupliquer : clés neuves, connecteurs et groupes internes suivis', () => {
  const l = [note('a', 0, 0, { group: 'g' }), note('b', 300, 0, { group: 'g' }), normalize({ key: 'l', type: 'line', from: 'a', to: 'b' })];
  const c = cloneAll(l, { dx: 20, dy: 20 }); const line = c.find(e => e.type === 'line');
  assert.ok(c.every(e => !['a', 'b', 'l'].includes(e.key))); assert.ok(c.some(e => e.key === line.from)); assert.equal(new Set(c.filter(e => e.group).map(e => e.group)).size, 1);
  const alone = cloneAll([l[2]], { endpoint: () => [5, 5] })[0]; assert.equal(alone.from, ''); assert.deepEqual(alone.style.p1, [5, 5]);
});
test('modèles de départ : clés uniques, connecteurs entiers', () => {
  for (const { id } of TEMPLATES) { const l = fromTemplate(id, k => k); const keys = new Set(l.map(e => e.key)); assert.equal(keys.size, l.length); assert.ok(l.filter(e => e.type === 'line').every(e => keys.has(e.from) && keys.has(e.to)), id); }
  assert.equal(fromTemplate('inconnu', k => k), null);
});
test('Excalidraw : aller-retour', () => {
  const l = fromTemplate('flow', k => k); const m = new Map(l.map(e => [e.key, e])); const doc = toExcalidraw(l, { get: k => m.get(k) });
  const back = fromExcalidraw(JSON.parse(JSON.stringify(doc))).elements; assert.equal(back.length, l.length); assert.equal(back.filter(e => e.type === 'line' && e.from && e.to).length, l.filter(e => e.type === 'line').length);
  assert.ok(back.some(e => e.text === 'tpl.flow.start')); assert.equal(fromExcalidraw({ a: 1 }), null);
});
test('SVG : texte échappé, rien d’indéfini', () => {
  const l = [...fromTemplate('retro', k => k), note('x', 0, 0, { text: '<script>&"' })]; const m = new Map(l.map(e => [e.key, e]));
  const { svg, width } = toSvg(l, { get: k => m.get(k), measure: estimate, imageOf: () => null, cardOf: () => ({ kind: '', title: '', lines: [] }) });
  assert.ok(width > 100); assert.doesNotMatch(svg, /<script|NaN|undefined/); assert.ok(extentOf(l, k => m.get(k)).w > 0);
});

const col = (id, type, more = {}) => ({ id, label: id, type, base: type.split(':')[0], refTable: type.split(':')[1] ?? null, isFormula: false, ...more });
const tasks = { id: 'Taches', columns: [col('Titre', 'Text'), col('Statut', 'Choice', { choices: ['À faire', 'Terminé'], choiceOptions: { 'À faire': { fillColor: '#eee', textColor: '#111' } } }), col('Responsable', 'Ref:Equipe', { visible: 'Nom' }), col('Echeance', 'Date')] };
test('cartes : sorte de table, colonnes, vue', () => {
  assert.equal(kindOf(tasks), 'task'); assert.equal(kindOf({ id: 'Equipe', columns: [col('Nom', 'Text'), col('Email', 'Text')] }), 'person');
  assert.equal(kindOf({ id: 'Calendrier_Events', columns: [col('Title', 'Text'), col('Start', 'DateTime:Europe/Paris'), col('End', 'DateTime:Europe/Paris')] }), 'event');
  const cols = guessAll(tasks, 'task'); assert.deepEqual(cols, { title: 'Titre', status: 'Statut', person: 'Responsable', due: 'Echeance' });
  const v = viewOf({ as: 'task', cols }, tasks, { id: 1, Titre: 'Relire', Statut: 'À faire', Responsable: 2, Echeance: 1700000000 }, new Map([['Equipe', new Map([['Nom', new Map([[2, 'Inès']])]])]]));
  assert.equal(v.title, 'Relire'); assert.equal(v.person, 'Inès'); assert.equal(v.status.fill, '#eee'); assert.equal(v.late, true); assert.equal(viewOf({ as: 'task', name: 'x' }, tasks, null).missing, true);
});
test('notes vers tâches : jamais une colonne absente ni une formule', () => {
  assert.deepEqual(taskRows([note('a'), note('b')], tasks, { title: 'Titre', status: 'Absente', person: 'Responsable' }, { status: 'X', person: 2 }), ['BulkAddRecord', 'Taches', [null, null], { Titre: ['a', 'b'], Responsable: [2, 2] }]);
  assert.equal(taskRows([note('a')], tasks, { title: 'Rien' }), null);
  const c = normalize({ ...note('a'), ...noteToCard(note('a'), { kind: 'row' }) }); assert.equal(c.key, 'a'); assert.equal(c.type, 'card');
  assert.equal(tuesdayMappings([{ Name: 'P', Source: 'Taches', ColTitle: 'Titre', ColDue: 'Perdue' }], [tasks]).get('Taches').cols.due, undefined);
});

test('écrire au même instant dans la même note : la seconde écriture recouvre la première, qui revient', () => {
  const g = grist(); const A = client(g); const B = client(g);
  A.s.add(note('n', 0, 0)); A.s.set('n', { text: 'Jour' }); A.push(); B.pull();
  A.s.set('n', { text: 'Ordre du Jour' }); B.s.set('n', { text: 'Jour J', style: { bold: true } });
  A.push(); B.push(); // B n'a pas lu A
  assert.equal(g.list()[0].Text, 'Jour J', 'Grist a gardé la dernière');
  A.pull(); assert.equal(A.s.get('n').text, 'Ordre du Jour J'); assert.equal(A.s.get('n').style.bold, true);
  A.push(); B.pull(); assert.equal(B.s.get('n').text, 'Ordre du Jour J'); assert.deepEqual(B.push(), []); A.pull(); assert.deepEqual(A.push(), []);
});
for (const people of [2, 3]) test(`${people} personnes tapent dans la même note, dans n'importe quel ordre : rien ne se perd et les écrans finissent pareils`, () => {
  let seed = 11; const random = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
  for (let round = 0; round < 300; round++) {
    const g = grist(); const all = Array.from({ length: people }, () => client(g));
    all[0].s.add(note('n')); all[0].s.set('n', { text: '-----' }); all[0].push(); for (const c of all) c.pull();
    const typed = all.map(() => 0);
    for (let i = 0; i < 25; i++) {
      const who = random(people); const c = all[who]; const what = random(4);
      if (what < 2) { const t = c.s.get('n').text; const at = random(t.length + 1); c.s.set('n', { text: t.slice(0, at) + 'ABC'[who] + t.slice(at) }); typed[who]++; } else if (what === 2) c.push(); else c.pull();
    }
    for (let i = 0; i < 6; i++) for (const c of all) { c.pull(); c.push(); }
    const texts = all.map(c => c.s.get('n').text);
    assert.equal(new Set([...texts, g.list()[0].Text]).size, 1);
    // À deux, le compte est exact ; à trois au même instant, une lettre peut, rarement, revenir deux fois.
    typed.forEach((n, i) => { const got = texts[0].split('ABC'[i]).length - 1; assert.ok(people === 2 ? got === n : got >= n, `${'ABC'[i]} : ${got} pour ${n}, ${texts[0]}`); });
  }
});
test('annuler sa frappe laisse ce que l\'autre a écrit entre-temps dans la même note', () => {
  const g = grist(); const A = client(g); const B = client(g);
  A.s.add(note('n')); A.s.set('n', { text: 'Base' }); A.push(); B.pull();
  A.s.begin(); A.s.set('n', { text: 'Base moi' }); B.s.set('n', { text: 'toi Base' }); B.push(); A.pull(); assert.equal(A.s.get('n').text, 'toi Base moi');
  A.s.set('n', { text: 'toi Base moi !' }); A.s.end(); A.s.undo(); assert.equal(A.s.get('n').text, 'toi Base'); A.s.redo(); assert.equal(A.s.get('n').text, 'toi Base moi !');
  B.s.set('n', { text: 'toi Base, fin' }); B.push(); A.pull(); A.s.undo(); assert.equal(A.s.get('n').text, 'toi Base, fin');
});
test('une ancienne version de l\'app, sans tours, se lit et s\'écrit comme avant', () => {
  const g = grist(); const A = client(g); A.s.add(note('n')); A.push(); A.s.set('n', { text: 'un' }); A.push();
  g.list()[0].Text = 'un deux'; A.pull(); assert.equal(A.s.get('n').text, 'un deux');
  g.list()[0].Style = '{"bold":true}'; g.list()[0].Text = 'trois'; A.pull(); assert.equal(A.s.get('n').text, 'trois'); assert.deepEqual(A.s.get('n').style, { bold: true }); assert.deepEqual(A.push(), []);
});

test('annuler devient possible dès la fin du premier changement, et la barre est prévenue à ce moment', () => {
  const s = new Store();
  const seen = [];
  s.onHistory = () => seen.push(s.canUndo);
  s.add(normalize({ type: 'note', key: 'n1' }));
  assert.deepEqual(seen, [true]);
  s.run(x => { x.set('n1', { text: 'a' }); x.set('n1', { text: 'b' }); });
  assert.deepEqual(seen, [true, true], 'un geste, un avis');
  s.set('n1', { text: 'b' });
  assert.equal(seen.length, 2, 'rien de changé, rien de dit');
});

test('tout voir : le coin du zoom reste libre, et sans lui le cadrage est centré', () => {
  const rect = { width: 700, height: 400 };
  const avoid = { left: 545, top: 358 };
  const pad = [60, 24, 24, 64];
  for (const [w, h] of [[1400, 740], [1100, 1100], [400, 2400], [5000, 300], [100, 100]]) {
    const box = { x: -30, y: 12, w, h };
    const at = fitView(rect, box, { pad, avoid });
    const [left, top, right, bottom] = [at.x + box.x * at.z, at.y + box.y * at.z, at.x + (box.x + w) * at.z, at.y + (box.y + h) * at.z];
    assert.ok(left >= 63.9 && top >= 59.9 && right <= 676.1 && bottom <= 376.1, `${w} x ${h} : tout se voit`);
    assert.ok(right <= avoid.left || bottom <= avoid.top, `${w} x ${h} : ${right}, ${bottom}`);
  }
  const plain = fitView(rect, { x: 0, y: 0, w: 612, h: 100 }, { pad });
  assert.deepEqual([plain.x, plain.z], [64, 1]);
});
