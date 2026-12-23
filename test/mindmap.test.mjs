// Les cartes mentales : lire, poser, retrouver l'arbre, écrire, relire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decode, ids, isMermaid, isOutline, readMap, readMarkdown, readMermaid } from '../js/core/mindread.js';
import { FORMATS, toFreemind, toMarkdown, toXmind } from '../js/core/mindwrite.js';
import { toElements, toMap } from '../js/core/tree.js';
import { parseXml } from '../js/core/xml.js';
import { unzip, zip } from '../js/core/zip.js';
import { hiddenOf } from '../js/core/branch.js';
import { boxOf, intersects } from '../js/core/geometry.js';
import { normalize } from '../js/core/model.js';
import { Store } from '../js/core/store.js';
import { estimate } from '../js/core/textfit.js';

const file = name => new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
const bytes = text => new TextEncoder().encode(text);
const shape = n => (n.children.length ? { [n.text]: n.children.map(shape) } : n.text);
const flat = map => map.roots.flatMap(function all(n) { return [n, ...n.children.flatMap(all)]; });
const lay = (map, more = {}) => toElements(map, { measure: estimate, ...more });

const OPML = '<?xml version="1.0"?><!DOCTYPE opml><opml version="2.0"><head><title>Projet &amp; suite</title></head><body><outline text="Un" _note="mot à mot"><outline text="Un bis" url="https://example.org/?a=1&amp;b=2"/><outline text="Piège" url="javascript:alert(1)"/></outline><outline text="Deux &#233;t&#xE9;"/></body></opml>';
const MD = '---\ntag: x\n---\n# Projet\n\nUne phrase.\n\n## Un\n- [ ] **gras** et *penché*\n    - [lien](https://example.org/a_b_c)\n\t- tabulé\n- a\\*b\\*c\n\n## Deux\n1. premier\n2. second\n```\n# pas un titre\n```\n';
const MERMAID = '---\ntitle: x\n---\n%% commentaire\nmindmap\n  root((Projet))\n    Un\n      ::icon(fa fa-book)\n      a["Un « bis »<br/>suite"]\n    b{{Deux}}\n      Trois (détail) fin\n';

test('OPML : arbre, note, entités, adresses sûres seulement', async () => {
  const map = await readMap(bytes(OPML), 'x.opml');
  assert.deepEqual(map.roots.map(shape), [{ 'Projet & suite': [{ Un: ['Un bis', 'Piège'] }, 'Deux été'] }]);
  const [, un, bis, trap] = flat(map);
  assert.equal(un.note, 'mot à mot'); assert.equal(bis.link, 'https://example.org/?a=1&b=2'); assert.equal(trap.link, ''); assert.equal(map.ignored.links, 1);
});
test('Markdown : titres, listes, retraits, cases, liens, code, signes protégés', async () => {
  const map = await readMap(bytes(MD), 'plan.md');
  assert.deepEqual(map.roots.map(shape), [{ Projet: [{ Un: [{ '[ ] gras et penché': ['lien', 'tabulé'] }, 'a*b*c'] }, { Deux: ['premier', 'second'] }] }]);
  assert.equal(map.roots[0].note, 'Une phrase.'); assert.equal(flat(map).find(n => n.text === 'lien').link, 'https://example.org/a_b_c');
  assert.equal(flat(map).at(-1).note, '# pas un titre'); assert.deepEqual(map.ignored, {}, 'une case reste une case');
  assert.equal(readMarkdown('rien que du texte'), null);
});
test('cases et branches repliées : gardées à la lecture, sur le tableau et à l\'écriture', async () => {
  const list = await readMap(bytes('# Plan\n- [x] fait\n- [ ] reste\n    - détail\n'), 'x.md');
  const again = await readMap(bytes(toMarkdown(toMap(lay(list)))), 'y.md');
  assert.deepEqual(again.roots.map(shape), [{ Plan: ['[x] fait', { '[ ] reste': ['détail'] }] }]);
  const mm = '<map version="1.0.1"><node ID="r" TEXT="Racine"><node ID="a" TEXT="Repliée" FOLDED="true"><node ID="a1" TEXT="un"/><node ID="a2" TEXT="deux"/><node ID="a3" TEXT="trois"/></node><node ID="b" TEXT="Ouverte"><node ID="b1" TEXT="quatre"/></node><node ID="c" TEXT="Seule" FOLDED="true"/></node></map>';
  const els = lay(await readMap(bytes(mm), 'x.mm'));
  const named = text => els.find(el => el.text === text);
  assert.deepEqual(els.filter(el => el.style.fold).map(el => el.text), ['Repliée']);
  assert.deepEqual([...hiddenOf(els)].map(k => els.find(el => el.key === k).text).filter(Boolean).sort(), ['deux', 'trois', 'un']);
  assert.ok(named('Ouverte').y - named('Repliée').y - named('Repliée').h < 40, 'la carte est serrée autour du sujet replié');
  for (const [name, data] of [['z.mm', bytes(toFreemind(toMap(els)))], ['z.xmind', toXmind(toMap(els))]]) assert.deepEqual(flat(await readMap(data, name)).filter(n => n.folded).map(n => n.text), ['Repliée'], name);
});
test('Mermaid : formes, icônes, guillemets, parenthèses dans un texte', async () => {
  assert.ok(isMermaid(MERMAID)); assert.ok(!isMermaid('graph TD\nA-->B'));
  const map = await readMap(bytes(MERMAID), 'x.mmd');
  assert.deepEqual(map.roots.map(shape), [{ Projet: [{ Un: ['Un « bis »\nsuite'] }, { Deux: ['Trois (détail) fin'] }] }]);
  assert.equal(map.ignored.icons, 1);
});
test('XMind récent, écrit par son générateur : notes, relation, image, ce qui est laissé', async () => {
  const map = await readMap(file('atelier.xmind'), 'atelier.xmind');
  assert.deepEqual(map.roots.map(shape), [{ 'Ouvrir l’atelier d’été': [{ Budget: ['Outils', 'Loyer'] }, { 'Équipe': ['Accueil & caisse', 'Animation'] }, 'Lieu'] }]);
  assert.match(flat(map)[1].note, /12 mars\.\nVoir/);
  assert.deepEqual(map.relations.map(r => [r.text, ...[r.from, r.to].map(id => flat(map).find(n => n.id === id).text)]), [['dépend de', 'Outils', 'Accueil & caisse']]);
  assert.equal(map.images.size, 1); assert.ok(map.images.has(flat(map).at(-1).image));
  assert.deepEqual(map.ignored, { icons: 1, labels: 1, summaries: 1 });
});
test('XMind 8 et Freeplane, écrits par d’autres outils', async () => {
  const old = await readMap(file('atelier-8.xmind'));
  assert.deepEqual(old.roots.map(shape), [{ 'Ouvrir l’atelier d’été': [{ Budget: ['Outils'] }, { 'Équipe': ['Accueil'] }] }]);
  assert.equal(old.relations[0].text, 'dépend de'); assert.equal(flat(old)[2].link, 'https://example.org/outils');
  const mm = await readMap(file('atelier.mm'));
  assert.deepEqual(mm.roots.map(shape), [{ 'Ouvrir l’atelier d’été': [{ Budget: ['Outils & machines', 'Loyer'] }, { 'Équipe': ['Accueil'] }] }]);
  assert.match(flat(mm)[1].note, /À valider avant le 12 mars/); assert.equal(mm.relations.length, 1); assert.equal(flat(mm)[3].link, 'https://example.org/bail?a=1&b=2');
});
test('un fichier abîmé ou piégé est refusé sans rien casser', async () => {
  for (const bad of ['', 'bonjour', '<html><body>x</body></html>', '<opml><body></body></opml>', '{"a":1}']) assert.equal(await readMap(bytes(bad), 'x.opml'), null, bad);
  await assert.rejects(readMap(bytes('<opml><body><outline text="a"></body></opml>'), 'x.opml'));
  await assert.rejects(readMap(file('atelier.xmind').subarray(0, 900), 'x.xmind'));
  // Une entité qui en appelle d'autres n'est jamais dépliée.
  const bomb = `<!DOCTYPE opml [<!ENTITY a "${'x'.repeat(50)}"><!ENTITY b "&a;&a;&a;">]><opml><body><outline text="&b;"/></body></opml>`;
  const map = await readMap(bytes(bomb), 'x.opml').catch(() => null);
  assert.ok(!map || flat(map)[0].text.length < 20);
  await assert.rejects(unzip(zip([['content.json', 'x'.repeat(3000)]]), () => true, { bytes: 1000 }));
  const deep = `<opml><body>${'<outline text="a">'.repeat(900)}${'</outline>'.repeat(900)}</body></opml>`;
  assert.ok((await readMap(bytes(deep), 'x.opml')).count <= 260);
});
test('zip : écrire puis relire, accents compris', async () => {
  const back = await unzip(zip([['content.json', '{"é":1}'], ['b/c.txt', new Uint8Array([1, 2, 3])]]), () => true);
  assert.equal(decode(back.get('content.json')), '{"é":1}'); assert.deepEqual([...back.get('b/c.txt')], [1, 2, 3]);
});
test('coller : une hiérarchie est une carte, une liste plate reste des notes', () => {
  assert.ok(isOutline('- a\n  - b')); assert.ok(isOutline('# T\n- a\n- b'));
  for (const no of ['- a\n- b\n- c', 'a\nb', 'https://example.org', 'Bonjour,\n- a\n  - b', '# Titre seul', '']) assert.ok(!isOutline(no), no);
});

for (const layout of ['tree', 'radial']) test(`poser (${layout}) : rien ne se chevauche, chaque sujet relié à son parent, retrouvable`, async () => {
  for (const map of [await readMap(file('atelier.xmind')), await readMap(bytes(MD), 'x.md'), await readMap(file('atelier.mm')), readMarkdown(`# R\n${Array.from({ length: 40 }, (_, i) => `- branche ${i}\n${'  - feuille au texte plutôt long, qui passe à la ligne\n'.repeat(i % 4)}`).join('')}`)]) {
    const els = lay(map, { layout });
    const boxes = els.filter(el => !['line', 'frame'].includes(el.type));
    for (let i = 0; i < boxes.length; i++) for (let j = 0; j < i; j++) assert.ok(!intersects(boxOf(boxes[i]), boxOf(boxes[j])), `${boxes[i].text} / ${boxes[j].text}`);
    const back = toMap(els, {});
    assert.deepEqual(back.roots.map(r => r.text), map.roots.map(r => r.text));
    assert.deepEqual(flat(back).map(n => [n.text, n.note, n.link]).sort(), flat(map).map(n => [n.text, n.note, n.link]).sort());
    assert.equal(back.relations.length, map.relations.length);
    if (layout === 'tree') assert.deepEqual(back.roots.map(shape), map.roots.map(shape));
    if (layout === 'radial') assert.ok(boxes.some(b => b.x < boxOf(boxes.find(x => x.text === map.roots[0].text)).x));
  }
});
test('poser puis annuler en une fois', async () => {
  const s = new Store(); s.load([]); s.addAll(lay(await readMap(file('atelier.xmind')))); assert.ok(s.size > 10); s.undo(); assert.equal(s.size, 0);
});

const deepMap = () => readMarkdown('# Projet « été » & <suite>\n- Un\n  - [lien](https://example.org/x?a=1&b=(2))\n  - 1\\. pas une liste\n- a\\*b\\* "cité"\n  - \\# dièse\n  - fin');
for (const [name, f] of Object.entries(FORMATS)) test(`${name} : écrire puis relire rend le même arbre`, async () => {
  const map = deepMap();
  map.title = 'Projet'; map.roots[0].children[0].note = 'Une note\nsur deux lignes'; map.roots[0].children[0].color = 'green';
  map.relations = [{ from: ids(map.roots[0])[2], to: ids(map.roots[0])[5], text: 'aide' }];
  const out = f.write(map);
  const back = await readMap(typeof out === 'string' ? bytes(out) : out, `x.${f.ext}`);
  assert.deepEqual(back.roots.map(shape), map.roots.map(shape));
  if (f.notes) assert.equal(flat(back)[1].note, 'Une note\nsur deux lignes');
  assert.equal(back.relations.length, f.relations ? 1 : 0);
  if (name !== 'mermaid') assert.equal(flat(back)[2].link, flat(map)[2].link.replace('(2)', name === 'markdown' ? '%282%29' : '(2)'));
});
test('XMind écrit : les pièces que ses lecteurs demandent', async () => {
  const files = await unzip(toXmind(deepMap()), () => true);
  assert.deepEqual([...files.keys()].sort(), ['content.json', 'manifest.json', 'metadata.json']);
  const [sheet] = JSON.parse(decode(files.get('content.json')));
  assert.equal(sheet.rootTopic.class, 'topic'); assert.ok(sheet.id && sheet.title); assert.ok(sheet.rootTopic.children.attached.every(x => x.id && x.title));
  assert.equal(parseXml(toFreemind(deepMap())).name, 'map');
});

const el = (key, x, y, more = {}) => normalize({ key, type: 'shape', x, y, w: 100, h: 50, text: key, ...more });
const link = (from, to, style = {}, text = '') => normalize({ type: 'line', from, to, style, text });
test('retrouver l’arbre d’un dessin fait à la main', () => {
  const list = [el('b', 200, 100), el('a', 200, 0), el('r', 0, 50), el('c', 400, 0, { type: 'note' }), link('r', 'b'), link('r', 'a'), link('a', 'c', { end: 'none' }), link('b', 'c', { dash: true }, 'voir')];
  const map = toMap(list, {});
  assert.deepEqual(map.roots.map(shape), [{ r: [{ a: ['c'] }, 'b'] }]);
  assert.deepEqual(map.relations.map(r => [r.from, r.to, r.text]), [['b', 'c', 'voir']]);
});
test('sens des flèches, boucles, racine choisie, isolés, tout en tirets', () => {
  assert.equal(toMap([el('a', 0, 0), el('b', 200, 0), link('a', 'b', { start: 'arrow', end: 'none' })], {}).roots[0].text, 'b');
  const loop = [el('a', 0, 0), el('b', 200, 0), el('c', 400, 0), link('a', 'b'), link('b', 'c'), link('c', 'a')];
  const m = toMap(loop, {}); assert.equal(m.count, 3); assert.equal(m.relations.length, 1);
  assert.equal(toMap(loop, { rootKey: 'b' }).roots[0].text, 'b');
  const alone = [...loop, el('seul', 0, 300)];
  assert.equal(toMap(alone, {}).lost.alone, 1);
  assert.deepEqual(shape(toMap(alone, { loose: 'Hors carte' }).roots[0].children.at(-1)), { 'Hors carte': ['seul'] });
  assert.deepEqual(toMap([el('a', 0, 0), el('b', 200, 0), link('a', 'b', { dash: true })], {}).roots.map(shape), [{ a: ['b'] }]);
  const two = toMap([el('a', 0, 0), el('b', 200, 0), el('c', 0, 200), el('d', 200, 200), link('a', 'b'), link('c', 'd')], { title: 'Tableau' });
  assert.equal(two.roots.length, 2); assert.match(toMarkdown(two), /^# Tableau\n\n- a\n {2}- b\n- c\n {2}- d\n$/);
  assert.equal(toMap([el('x', 0, 0)], {}).roots.length, 0);
});
test('une carte de mille sujets se pose et se retrouve vite', () => {
  const src = `# R\n${Array.from({ length: 1000 }, (_, i) => `${'  '.repeat(i % 5)}- sujet ${i}`).join('\n')}`;
  const t0 = performance.now();
  const map = readMarkdown(src); const back = toMap(lay(map, { layout: 'radial' }), {});
  assert.equal(back.count, 1001); assert.ok(performance.now() - t0 < 1500, `${performance.now() - t0} ms`);
});
test('Mermaid lu sans texte autour', () => { assert.equal(readMermaid('mindmap\n'), null); });
