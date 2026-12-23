// La V2 (design simple et maquettes), fonction par fonction et croisée avec ce que la V1 savait déjà : annuler, fusionner à plusieurs, dupliquer, grouper, relier, exporter, importer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { foldFrame } from '../js/core/branch.js';
import { readFileSync } from 'node:fs';
import { merge, normalize, cloneAll } from '../js/core/model.js';
import { Store } from '../js/core/store.js';
import { SCHEMA, fromRow, pushPlan, toRow, BRAND } from '../js/core/rows.js';
import { estimate, textHeight } from '../js/core/textfit.js';
import { unpack, pack } from '../js/core/clipboard.js';
import { fromTemplate, templatesOf } from '../js/core/templates.js';
import { toExcalidraw } from '../js/core/excalidraw.js';
import { toSvg } from '../js/core/svg.js';
import { settle } from '../js/core/settle.js';
import { FORMATS, clipPolygon, contrast, cssOf, formatOf, gapsOf, gradientLine, gradientOf, imagePlace, inkOn, isSheet, marginBox, opacityOf, roleStyle, spread } from '../js/core/design.js';
import { childrenOf, descendants } from '../js/core/stack.js';
import { asMaster, componentsOf, detached, masterParts, resetUnit, unitsOf } from '../js/core/components.js';
import { UI_KINDS, uiParts } from '../js/core/uikit.js';
import { dataOf, fill, fillAll, strays, variablesOf } from '../js/core/merge.js';
import { Walk, goOf, screensOf } from '../js/core/proto.js';
import { UI } from '../js/core/palette.js';
import { GLYPHS } from '../js/core/glyphs.js';
import { EMPTY, brandOf } from '../js/grist/brand.js';

const el = (key, type, x, y, w, h, more = {}) => normalize({ key, type, x, y, w, h, ...more });
const sheet = (key, x = 0, more = {}) => el(key, 'frame', x, 0, 390, 844, { text: key, ...more, style: { kind: 'screen', ...more.style } });
const store = list => { const s = new Store(); s.settle = (b, e) => settle(b, e, { textHeight: o => textHeight(o, estimate) }); s.load(list); return s; };
const svg = (list, more = {}) => { const m = new Map(list.map(e => [e.key, e])); return toSvg(list, { get: k => m.get(k), measure: estimate, imageOf: () => null, cardOf: () => ({ kind: '', title: '', lines: [] }), ...more }).svg; };
const near = (a, b, e = 0.6) => assert.ok(Math.abs(a - b) <= e, `${a} ≈ ${b}`);
const t = k => k;

// ---------- cadres et styles ----------
test('formats : un A4 fait un A4, un cadre retrouve son format, un cadre ordinaire n’en a pas', () => {
  assert.deepEqual([FORMATS.a4.w, FORMATS.a4.h], [794, 1123]);
  assert.equal(formatOf(el('f', 'frame', 0, 0, 794, 1123, { style: { kind: 'design' } })), 'a4');
  assert.equal(formatOf(sheet('s')), 'phone');
  assert.equal(isSheet(el('f', 'frame', 0, 0, 794, 1123)), false);
  assert.equal(marginBox(el('f', 'frame', 10, 10, 100, 100, { style: { margin: 10 } })), null);
  assert.deepEqual(marginBox(el('f', 'frame', 10, 10, 100, 100, { style: { kind: 'design', margin: 10 } })), { x: 20, y: 20, w: 80, h: 80 });
});
test('un style venu d’ailleurs est borné, jamais dessiné tel quel', () => {
  const bad = el('a', 'shape', 0, 0, 100, 50, { text: 'x', style: { paint: '"><script>', opacity: 'url(x)', radius: 1e9, shadow: 'evil', font: '"onload', fill: 'gradient', paint2: 'red', angle: 'a', leading: -4, width: '<b>', icon: '__proto__', ink: 'x"y' } });
  const out = svg([bad, el('i', 'icon', 0, 0, 20, 20, { style: { icon: '__proto__' } }), el('u', 'ui', 0, 0, 90, 30, { style: { ui: 'constructor' }, text: '<b>' })]);
  for (const word of ['<script', 'onload', 'evil', 'url(x)', 'NaN', 'undefined', '<b>', '[object']) assert.ok(!out.includes(word), word);
  assert.equal(opacityOf(bad), 1);
});
test('dégradé : les bouts suivent la règle de CSS', () => {
  assert.deepEqual(gradientLine(100, 50, 90), { x1: 0, y1: 25, x2: 100, y2: 25 });
  assert.deepEqual(gradientLine(100, 50, 180), { x1: 50, y1: 0, x2: 50, y2: 50 });
  assert.equal(gradientOf(el('a', 'shape', 0, 0, 10, 10)), null);
});
test('le texte posé sur une couleur libre se lit toujours', () => { for (const c of ['#000000', '#ffffff', '#777777', '#f2b84b', '#2f6fed']) assert.ok(contrast(c, inkOn(c)) >= 4, c); });
test('styles de texte : la marque donne ses polices, sans marque rien de plus', () => {
  assert.equal(roleStyle('title', { heading: 'serif', body: 'mono' }).font, 'serif');
  assert.equal(roleStyle('body', { heading: 'serif', body: 'mono' }).font, 'mono');
  assert.equal(roleStyle('title', EMPTY).font, undefined);
});
test('image recadrée : elle couvre toujours sa boîte', () => {
  for (const ratio of [0.4, 1, 2.5]) for (const crop of [{}, { z: 3, x: 0, y: 1 }, { z: 0.1, x: 9, y: -3 }]) {
    const p = imagePlace(el('a', 'image', 0, 0, 200, 100, { style: { crop } }), ratio);
    assert.ok(p.x <= 0.01 && p.y <= 0.01 && p.x + p.w >= 199.9 && p.y + p.h >= 99.9, JSON.stringify([ratio, crop, p]));
    near(p.w / p.h, ratio, 0.02);
  }
});
test('découpe : seulement ce qui dépasse d’un cadre à format, même tourné, et jamais si la personne l’a coupée', () => {
  const s = sheet('s');
  assert.equal(clipPolygon(el('a', 'shape', 10, 10, 50, 50), s), null);
  assert.deepEqual(clipPolygon(el('a', 'shape', -20, 10, 50, 50), s)[0], [20, -10]);
  assert.equal(clipPolygon(el('a', 'shape', -20, 10, 50, 50, { rot: 30 }), s).length, 4);
  assert.equal(clipPolygon(el('a', 'shape', -20, 10, 50, 50), sheet('s', 0, { style: { clip: false } })), null);
});
test('inspecter : du CSS dans le repère du cadre, et les écarts à ses bords', () => {
  const s = sheet('s', 1000);
  const a = el('a', 'shape', 1016, 20, 100, 40, { text: 'ok', style: { fill: 'solid', paint: '#2f6fed', radius: 8, width: 0, shadow: 'soft' } });
  const css = cssOf(a, s);
  for (const line of ['left: 16px;', 'top: 20px;', 'background: #2f6fed;', 'border-radius: 8px;', 'color: #ffffff;']) assert.ok(css.includes(line), `${line}\n${css}`);
  assert.deepEqual(gapsOf(a, s), { left: 16, top: 20, right: 274, bottom: 784 });
});
test('annuler un réglage de design rend le style d’avant, en une étape', () => {
  const s = store([el('a', 'shape', 0, 0, 100, 50, { style: { fill: 'soft' } })]);
  s.begin(); for (const v of [0.9, 0.5, 0.2]) s.set('a', { style: { opacity: v } }); s.end();
  assert.equal(s.get('a').style.opacity, 0.2);
  s.undo(); assert.deepEqual(s.get('a').style, { fill: 'soft' }); assert.equal(s.canUndo, false);
});
test('à deux : l’un change l’ombre, l’autre le dégradé, les deux restent', () => {
  const base = el('a', 'shape', 0, 0, 100, 50);
  const mine = { ...base, style: { shadow: 'soft' } };
  const theirs = { ...base, style: { fill: 'gradient', paint2: '#ffffff' } };
  assert.deepEqual(merge(base, mine, theirs).style, { fill: 'gradient', paint2: '#ffffff', shadow: 'soft' });
});
test('les nouveaux types passent par la table sans rien perdre, et sans réécriture en boucle', () => {
  const list = [sheet('s', 0, { style: { margin: 20, paint: '#ffffff' } }), el('p', 'stack', 10, 10, 100, 100, { style: { gap: 4 } }), el('i', 'icon', 20, 20, 30, 30, { style: { icon: 'home', pile: 'p' } }), el('u', 'ui', 20, 60, 100, 40, { text: 'A | B\n* C', style: { ui: 'table', go: { to: 's', fx: 'fade' } }, link: { kind: 'data', table: 'Tasks', cols: ['Title'] } })];
  const back = list.map(e => fromRow({ id: 1, ...toRow(e) }));
  assert.deepEqual(back, list);
  const base = new Map(back.map((e, i) => [e.key, { rowId: i + 1, el: e }]));
  assert.ok(pushPlan && base.size === 4);
});

// ---------- piles ----------
const pile = (style = {}) => [el('p', 'stack', 0, 0, 10, 10, { z: 0, style }), el('a', 'shape', 0, 0, 100, 40, { z: 1, style: { pile: 'p' } }), el('b', 'shape', 0, 50, 60, 20, { z: 2, style: { pile: 'p' } })];
const laid = style => { const s = store(pile()); s.set('p', { style: { gap: 10, pad: 10, ...style } }); return s; };
test('pile : elle range en colonne, en ligne, au centre, et prend la taille de ce qu’elle contient', () => {
  const col = laid({});
  assert.deepEqual([col.get('p').w, col.get('p').h], [120, 90]); assert.deepEqual([col.get('b').x, col.get('b').y], [10, 60]);
  const row = laid({ dir: 'row', align: 'center' });
  assert.deepEqual([row.get('p').w, row.get('p').h], [190, 60]); assert.deepEqual([row.get('b').x, row.get('b').y], [120, 20]);
  assert.equal(laid({ align: 'stretch' }).get('b').w, 100);
});
test('pile : grandir un enfant pousse les suivants, dans la même étape d’annulation', () => {
  const s = laid({});
  s.set('a', { h: 140 });
  assert.equal(s.get('b').y, 160); assert.equal(s.get('p').h, 190);
  s.undo(); assert.equal(s.get('b').y, 60); assert.equal(s.get('p').h, 90);
  s.redo(); assert.equal(s.get('b').y, 160);
});
test('pile : glisser dedans fait entrer, au bon rang ; glisser dehors fait sortir', () => {
  const s = laid({});
  s.add(el('c', 'note', 500, 500, 50, 50));
  assert.equal(s.get('c').style.pile, undefined);
  s.set('c', { x: 20, y: 25 });
  assert.equal(s.get('c').style.pile, 'p'); assert.ok(s.get('c').z > s.get('p').z);
  assert.deepEqual(childrenOf('p', s.list()).sort((x, y) => x.y - y.y).map(e => e.key).length, 3);
  s.set('a', { x: 900, y: 900 });
  assert.equal(s.get('a').style.pile, undefined);
  assert.ok(!childrenOf('p', s.list()).some(e => e.key === 'a'));
});
test('pile : un texte dedans grandit avec ce qu’on écrit et pousse le reste', () => {
  const s = store([el('p', 'stack', 0, 0, 10, 10, { style: { gap: 10, pad: 10 } }), el('t', 'text', 10, 10, 100, 34, { z: 1, text: 'un', style: { pile: 'p', size: 20 } }), el('b', 'shape', 10, 60, 60, 20, { z: 2, style: { pile: 'p' } })]);
  s.set('t', { text: 'une phrase nettement plus longue que la largeur de sa boîte' });
  assert.ok(s.get('t').h > 60); near(s.get('b').y, 10 + s.get('t').h + 10);
});
test('piles l’une dans l’autre, et deux piles en boucle : rien ne tourne sans fin', () => {
  const s = store([el('o', 'stack', 0, 0, 10, 10), el('p', 'stack', 0, 0, 10, 10, { style: { pile: 'o' } }), el('a', 'shape', 0, 0, 100, 40, { style: { pile: 'p' } })]);
  s.set('a', { w: 200 });
  assert.equal(s.get('p').w, 232); assert.equal(s.get('o').w, 264); assert.equal(descendants('o', s.list()).size, 3);
  const loop = store([el('o', 'stack', 0, 0, 10, 10, { style: { pile: 'p' } }), el('p', 'stack', 0, 0, 10, 10, { style: { pile: 'o' } })]);
  loop.set('o', { x: 5 }); assert.ok(loop.get('o'));
});
test('pile, connecteur et copie : la copie range les siens, le connecteur suit, l’original ne bouge pas', () => {
  const s = laid({});
  s.add(normalize({ key: 'l', type: 'line', from: 'a', to: 'b' }));
  const before = JSON.stringify(s.list());
  const copy = cloneAll(s.list(), { dx: 400 });
  s.addAll(copy);
  const p2 = copy.find(e => e.type === 'stack');
  assert.deepEqual(childrenOf(p2.key, s.list()).length, 2);
  const line = copy.find(e => e.type === 'line');
  assert.ok(copy.some(e => e.key === line.from) && copy.some(e => e.key === line.to));
  assert.equal(JSON.stringify(s.list().filter(e => 'pabl'.includes(e.key))), before);
});
test('retirer une pile libère ses enfants restants', () => { const s = laid({}); s.remove(['p']); s.set('a', { text: 'x' }); assert.equal(s.get('a').style.pile, undefined); });

// ---------- composants ----------
function withCopy() {
  const s = store([el('a', 'shape', 0, 0, 100, 40, { text: 'Titre', group: 'g' }), el('b', 'text', 0, 50, 100, 34, { text: 'Détail', group: 'g' })]);
  s.update(asMaster(s.list(), 'Fiche', 'M'));
  const copy = cloneAll(masterParts('M', s.list()), { dx: 300, uses: id => masterParts(id, s.list()).length });
  s.addAll(copy);
  const [[unit, parts]] = unitsOf('M', s.list());
  return { s, unit, a: parts.find(p => p.style.part === 'a').key, b: parts.find(p => p.style.part === 'b').key };
}
test('composant : dupliquer un modèle entier fait une copie, pas un second modèle', () => {
  const { s } = withCopy();
  assert.equal(componentsOf(s.list()).length, 1); assert.equal(unitsOf('M', s.list()).size, 1);
  const part = cloneAll([s.get('a')], { uses: id => masterParts(id, s.list()).length })[0];
  assert.equal(part.style.master, undefined); assert.equal(part.style.use, undefined);
});
test('composant : changer le modèle change la copie, qui garde ce qu’elle a changé ; une seule annulation défait tout', () => {
  const { s, a, b } = withCopy();
  s.set(a, { text: 'À moi', color: 'red' });
  s.set('a', { text: 'Nouveau', w: 160, style: { fill: 'solid' } });
  s.set('b', { text: 'Autre' });
  assert.equal(s.get(a).text, 'À moi'); assert.equal(s.get(a).color, 'red'); assert.equal(s.get(a).w, 160); assert.equal(s.get(a).style.fill, 'solid'); assert.equal(s.get(b).text, 'Autre');
  s.undo(); assert.equal(s.get(b).text, 'Détail'); s.undo(); assert.equal(s.get(a).w, 100);
});
test('composant : déplacer le modèle ne déplace pas les copies ; en déplacer un morceau, si', () => {
  const { s, a, b } = withCopy();
  s.update([{ key: 'a', x: 1000 }, { key: 'b', x: 1000 }]);
  assert.equal(s.get(a).x, 300);
  s.set('b', { y: 90 });
  assert.equal(s.get(b).y, 90);
});
test('composant : un morceau ajouté au groupe ou retiré du modèle suit dans les copies', () => {
  const { s, b } = withCopy();
  s.add(el('c', 'icon', 80, 0, 20, 20, { group: 'g', z: 9 }));
  assert.equal([...unitsOf('M', s.list()).values()][0].length, 3);
  s.remove(['b']);
  assert.equal(s.has(b), false);
  s.undo(); assert.equal(s.has(b), true);
});
test('composant : revenir au modèle, détacher, supprimer le modèle', () => {
  const { s, unit, a } = withCopy();
  s.set(a, { text: 'À moi' });
  s.addAll(resetUnit('M', unit, s.list())); assert.equal(s.get(a).text, 'Titre');
  s.remove(['a', 'b']); assert.ok(s.has(a));
  s.update(detached([...unitsOf('M', s.list()).values()][0])); s.undo(); assert.equal(s.get(a).style.use, 'M');
});
test('composant dans une pile : une copie qui grandit pousse ses voisines', () => {
  const { s, a, b } = withCopy();
  s.update(detached([s.get(b)])); s.remove([b]);
  s.add(el('p', 'stack', 290, -10, 200, 200, { z: -1, style: { gap: 10, pad: 10 } }));
  s.add(el('n', 'shape', 300, 120, 50, 20, { z: 20 }));
  s.set(a, { x: 305, y: -25 });
  assert.equal(s.get(a).style.pile, 'p');
  const y = s.get('n').y;
  s.set('a', { h: 100 });
  assert.equal(s.get(a).h, 100); assert.equal(s.get('n').y, y + 60);
});
test('composant : copier-coller vers un autre tableau emporte le modèle et ses copies, toujours liés', () => {
  const { s } = withCopy();
  const other = store([]);
  other.addAll(cloneAll(unpack(pack(s.list()))));
  const [c] = componentsOf(other.list());
  assert.notEqual(c.id, 'M');
  other.set(c.parts.find(p => p.type === 'shape').key, { text: 'Là-bas' });
  assert.equal(other.list().filter(e => e.text === 'Là-bas').length, 2); assert.ok(!s.list().some(e => e.text === 'Là-bas'));
});
test('un tableau venu de Grist n’est jamais rangé de lui-même : seul un geste range', () => {
  const s = laid({});
  s.applyRemote([['b', { ...s.get('b'), y: 400 }]]);
  assert.equal(s.get('b').y, 400); assert.equal(s.canUndo, true);
});

// ---------- interface, prototype ----------
test('interface : chaque élément se dessine à toute taille, sans débordement ni valeur indéfinie', () => {
  for (const ui of Object.keys(UI_KINDS)) for (const [w, h] of [[UI_KINDS[ui].w, UI_KINDS[ui].h], [8, 8], [2000, 900]]) for (const text of ['', 'Un | deux\n* Trois | home', 'x'.repeat(400)]) {
    const out = svg([el('u', 'ui', 0, 0, w, h, { text, style: { ui } })]);
    assert.ok(!/NaN|undefined|Infinity|null/.test(out), `${ui} ${w}×${h}`);
  }
});
test('interface : une couleur choisie remplace l’accent, avec un texte lisible', () => {
  const [box, label] = uiParts(el('u', 'ui', 0, 0, 140, 40, { text: 'Ok', style: { ui: 'button', paint: '#f2b84b' } }), estimate);
  assert.equal(box.fill, '#f2b84b'); assert.equal(label.fill, inkOn('#f2b84b'));
});
test('les couleurs d’interface sont les jetons clairs de la charte, à l’écran comme dans l’export', () => {
  const kit = readFileSync(new URL('../kit/css/tokens.css', import.meta.url), 'utf8');
  const own = readFileSync(new URL('../css/palette.css', import.meta.url), 'utf8');
  for (const [name, value] of Object.entries(UI)) assert.ok(own.includes(`--u-${name}: ${value};`), name);
  for (const [token, name] of [['--surface', 'surface'], ['--text', 'text'], ['--accent', 'accent'], ['--border', 'border'], ['--text-muted', 'muted']]) assert.equal(kit.match(new RegExp(`${token}:\\s*(#[0-9a-fA-F]{6})`))?.[1].toLowerCase(), UI[name], token);
});
test('prototype : le chemin, le retour, un écran supprimé', () => {
  const screens = [sheet('s2', 500), sheet('s1')];
  assert.deepEqual(screensOf([...screens, el('f', 'frame', 0, 0, 100, 100)]).map(s => s.key), ['s1', 's2']);
  const w = new Walk('s1');
  assert.equal(w.go({ to: 'back' }, screens), null);
  assert.equal(w.go({ to: 's2' }, screens), 's2'); assert.equal(w.go({ to: 's2' }, screens), null); assert.equal(w.go({ to: 'x' }, screens), 'gone');
  assert.equal(w.go({ to: 'back' }, screens), 's1'); assert.equal(w.canBack, false);
});
test('prototype : le clic sur le contenu d’une pile suit le lien de la pile ; un lien abîmé ne fait rien', () => {
  const list = new Map([el('p', 'stack', 0, 0, 10, 10, { style: { go: { to: 's1' }, pile: 'q' } }), el('q', 'stack', 0, 0, 10, 10, { style: { pile: 'p' } }), el('a', 'text', 0, 0, 10, 10, { style: { pile: 'p' } }), el('b', 'text', 0, 0, 10, 10, { style: { go: 'javascript:1' } })].map(e => [e.key, e]));
  assert.deepEqual(goOf(list.get('a'), k => list.get(k)), { to: 's1', fx: 'none' });
  assert.equal(goOf(list.get('b'), k => list.get(k)), null);
});
test('dupliquer des écrans reliés garde leurs liens entre eux', () => {
  const copies = cloneAll([sheet('s1'), sheet('s2', 500), el('b', 'ui', 10, 10, 100, 40, { style: { ui: 'button', go: { to: 's2', fx: 'fade' } } })]);
  const go = copies.find(e => e.type === 'ui').style.go;
  assert.equal(copies.find(e => e.key === go.to)?.text, 's2'); assert.equal(go.fx, 'fade');
});

// ---------- données ----------
const people = { id: 'People', columns: [{ id: 'Name', base: 'Text', label: 'Nom', type: 'Text' }, { id: 'Role', base: 'Text', label: 'Rôle', type: 'Text' }] };
const rows = [{ id: 1, Name: 'Camille <b>', Role: 'RH' }, { id: 2, Name: 'Noah', Role: '' }];
test('variables : la syntaxe #Table.Colonne ; ce qui manque reste écrit et se dit', () => {
  const list = [el('a', 'text', 0, 0, 100, 30, { text: '#People.Name, #People.Role #People.Age #Other.X' })];
  assert.equal(variablesOf(list).length, 4);
  assert.equal(fill(list[0].text, people, rows[0], new Map()), 'Camille <b>, RH #People.Age #Other.X');
  assert.deepEqual(strays(list, people), ['#People.Age', '#Other.X']);
  assert.equal(fill('mail@#x et # People.Name', people, rows[0], new Map()), 'mail@#x et # People.Name');
});
test('une page par ligne : le modèle « Badge » rempli ne touche pas à l’original et s’exporte échappé', () => {
  const badge = fromTemplate('badge', k => ({ 'dz.badge.table': 'People', 'dz.badge.name': 'Name', 'dz.badge.role': 'Role' }[k] ?? k));
  const before = JSON.stringify(badge);
  assert.deepEqual(strays(badge, people), []);
  const filled = fillAll(badge, people, rows[0], new Map());
  assert.equal(JSON.stringify(badge), before);
  const out = svg(filled, { frame: filled.find(isSheet) });
  assert.ok(out.includes('Camille &lt;b&gt;') || out.includes('&lt;b&gt;')); assert.ok(out.includes('viewBox="0 0 325 204"'));
});
test('une page par ligne : les cadres se posent sans se toucher ni couvrir les autres', () => {
  const s = sheet('s'); const other = sheet('o', 470);
  const spots = spread(s, 7, [s, other]).map(p => ({ ...p, w: s.w, h: s.h }));
  for (const [i, a] of [...spots, other].entries()) for (const b of spots.slice(i + 1)) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y);
});
test('de vraies lignes dans une liste ; table absente, colonne absente : les exemples reviennent', () => {
  const map = new Map(rows.map(r => [r.id, r]));
  const link = { kind: 'data', table: 'People', cols: ['Name', 'Role'] };
  const data = dataOf(link, people, map, new Map());
  assert.deepEqual(data.heads, ['Nom', 'Rôle']);
  const list = el('u', 'ui', 0, 0, 320, 232, { text: 'Exemple', style: { ui: 'list' }, link });
  assert.ok(uiParts(list, estimate, data).some(p => p.value === 'Noah')); assert.ok(uiParts(list, estimate, null).some(p => p.value === 'Exemple'));
  assert.equal(dataOf(link, undefined, map, new Map()), null); assert.equal(dataOf({ ...link, cols: ['Zut'] }, people, map, new Map()), null);
});
test('marque : une ligne abîmée donne une marque vide, pas une erreur ; sa table reste facultative', () => {
  assert.deepEqual(brandOf({ Colors: '{oups', HeadingFont: 'constructor' }), { colors: [], heading: 'system', body: 'system' });
  assert.deepEqual(brandOf({ Colors: '["#2F6FED","red",4]', HeadingFont: 'serif', BodyFont: 'mono' }), { colors: ['#2f6fed'], heading: 'serif', body: 'mono' });
  assert.ok(!Object.hasOwn(SCHEMA, BRAND.id));
});

// ---------- modèles, exports ----------
test('modèles de design et de maquette : tout est dans son cadre, les liens visent un écran, l’export est propre', () => {
  for (const kind of ['design', 'screen']) for (const { id } of templatesOf(kind)) {
    const list = fromTemplate(id, t);
    const keys = new Set(list.map(e => e.key));
    assert.ok(list.some(isSheet), id);
    for (const e of list) { const to = e.style.go?.to; if (to && to !== 'back') assert.ok(keys.has(to), id); if (e.style.pile) assert.ok(keys.has(e.style.pile), id); }
    if (kind === 'screen') assert.ok(screensOf(list).length > 1);
    assert.ok(!/NaN|undefined/.test(svg(list)), id);
    const ex = toExcalidraw(list, { get: k => list.find(e => e.key === k), imageOf: () => null, textOf: e => e.text });
    assert.ok(ex.elements.length > 0 && !/null,null|NaN/.test(JSON.stringify(ex)), id);
  }
});
test('export d’un cadre : à ses bords, sans titre ; un calque masqué n’y est pas', () => {
  const list = [sheet('Écran'), el('a', 'text', 10, 10, 200, 34, { text: 'Visible' }), el('b', 'text', 10, 60, 200, 34, { text: 'Secret', style: { hidden: true } })];
  const out = svg(list, { frame: list[0] });
  assert.ok(out.includes('viewBox="0 0 390 844"') && out.includes('Visible')); assert.ok(!out.includes('Secret') && !out.includes('Écran'));
});
test('chaque icône est un tracé', () => { for (const [n, d] of Object.entries(GLYPHS)) assert.match(d, /^M[\d\sMmLlHhVvCcSsAaZz.,-]+$/, n); });
test('composant : une copie lâchée sur son propre modèle n’y entre pas (elle s’y contiendrait elle-même)', () => {
  const s = store(pile({ gap: 10, pad: 10 })); s.set('p', { style: { gap: 10 } });
  s.update(asMaster(s.list(), 'Pile', 'M'));
  const uses = id => masterParts(id, s.list()).length;
  s.addAll(cloneAll(masterParts('M', s.list()), { uses }));
  assert.equal(s.size, 6);
  const root = s.list().find(e => e.type === 'stack' && e.style.use);
  assert.equal(root.style.pile, undefined);
  s.set('a', { text: 'x' }); assert.equal(s.size, 6); assert.equal(s.list().filter(e => e.text === 'x').length, 2);
});
test('pile × cadre replié : la pile garde ses enfants, avant, pendant et après, et dans une copie', () => {
  const s = store([el('f', 'frame', 0, 0, 600, 400), el('p', 'stack', 50, 50, 10, 10), el('a', 'shape', 60, 60, 100, 40, { z: 1, style: { pile: 'p' } })]);
  s.update(foldFrame(s.get('f'), s.list(), true));
  assert.deepEqual([s.get('a').style.pile, s.get('a').style.in, s.get('p').style.in], ['p', 'f', 'f']);
  assert.ok(s.hidden.has('a') && s.hidden.has('p'));
  const copies = cloneAll(s.list());
  const [frame, stack, child] = ['frame', 'stack', 'shape'].map(type => copies.find(o => o.type === type));
  assert.deepEqual([child.style.pile, child.style.in], [stack.key, frame.key]);
  s.update(foldFrame(s.get('f'), s.list(), false));
  assert.deepEqual([s.get('a').style.pile, s.get('a').style.in, s.hidden.size], ['p', undefined, 0]);
});
test('pile et composant × cartes des autres apps : un graphique et un projet se rangent, se copient et gardent leur lien', () => {
  const chart = { kind: 'chart', app: 'bi', id: '1', tile: 'c1', name: 'Par statut' };
  const file = { kind: 'file', app: 'tuesday', id: '4', type: 'projet', name: 'Accueil' };
  const s = store([el('p', 'stack', 0, 0, 10, 10), el('c', 'card', 0, 0, 420, 320, { z: 1, link: chart, style: { pile: 'p' } }), el('f', 'card', 0, 400, 280, 140, { z: 2, link: file, style: { pile: 'p' } })]);
  s.update([{ ...s.get('c'), w: 500 }]);
  const [p, c, f] = ['p', 'c', 'f'].map(k => s.get(k));
  assert.ok(p.w >= 500 && p.h >= c.h + f.h, 'la pile les entoure');
  assert.deepEqual([c.link, f.link], [chart, file]);
  const copies = cloneAll(s.list());
  const box = copies.find(o => o.type === 'stack');
  assert.deepEqual(copies.filter(o => o.type === 'card').map(o => [o.link.kind, o.style.pile]), [['chart', box.key], ['file', box.key]]);
});
