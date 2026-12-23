// Le PDF : son fichier, la lecture du SVG de l'app, et la traduction de chaque sorte d'élément en tracés et en lettres, croisée avec les formes, les styles, les piles et les polices.
import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { Pdf, hexText, jpegSize } from '../js/core/pdf.js';
import { closeFonts, embeddedFace } from '../js/core/pdf-fonts.js';
import { drawPage } from '../js/core/svg-pdf.js';
import { apply, invert, outlineOf, readPath, readSvg, times, transformOf } from '../js/core/svg-read.js';
import { toSvg } from '../js/core/svg.js';
import { SHAPES, normalize } from '../js/core/model.js';
import { FONTS, FORMATS, fontOf, fontStack } from '../js/core/design.js';
import { FREE, freeIn, isFree } from '../js/core/fonts.js';
import { GLYPHS } from '../js/core/glyphs.js';
import { UI_KINDS } from '../js/core/uikit.js';
import { TEMPLATES, fromTemplate } from '../js/core/templates.js';
import { TEXTS } from '../js/texts.js';
import { toTrueType } from '../js/core/woff.js';
import { HASHES, VERSION, urlOf } from '../extensions/polices/index.js';

const measure = (text, size, bold) => text.length * size * (bold ? 0.6 : 0.54);
const el = (key, type, x, y, w, h, more = {}) => normalize({ key, type, x, y, w, h, ...more });
const PIXEL = 'data:image/png;base64,AAAA';
const context = (list, more = {}) => ({ get: k => list.find(o => o.key === k), measure, imageOf: o => (o.style.image ? PIXEL : null), cardOf: o => ({ kind: 'Lien', title: o.text || 'Carte', lines: ['une ligne'] }), ...more });
// Un PDF et ce qu'on y lit : le contenu de ses flux, décompressés.
async function make(svg, { scale = 0.75, links = [], face = (f, b, i, base) => base(b, i), pdf = new Pdf({ title: 'Été', lang: 'fr' }), rasters = [] } = {}) {
  await drawPage(pdf, svg, { scale, links, tools: { measure, face, raster: async s => { rasters.push(s); return { w: 1, h: 1, rgb: new Uint8Array(3), alpha: new Uint8Array(1) }; }, picture: async () => ({ w: 4, h: 2, rgb: new Uint8Array(24), alpha: null }) } });
  await closeFonts(pdf);
  const bytes = Buffer.from(pdf.finish());
  const raw = bytes.toString('latin1');
  const streams = [...raw.matchAll(/\/Filter \/FlateDecode \/Length (\d+) >>\nstream\n/g)].map(m => inflateSync(bytes.subarray(m.index + m[0].length, m.index + m[0].length + Number(m[1]))).toString('latin1'));
  return { raw, streams, all: streams.join('\n'), rasters };
}

test('fichier : chaque objet est à l\'adresse que dit la table, aucun ne manque, le titre et la langue y sont', async () => {
  const list = [el('a', 'shape', 0, 0, 100, 60, { text: 'Un' })];
  const { svg } = toSvg(list, context(list));
  const { raw } = await make(svg);
  const start = Number(raw.match(/startxref\n(\d+)/)[1]);
  assert.equal(raw.slice(start, start + 4), 'xref');
  const places = [...raw.matchAll(/(\d{10}) 00000 n/g)];
  places.forEach((m, i) => assert.ok(raw.slice(Number(m[1])).startsWith(`${i + 1} 0 obj`)));
  for (const [, n] of raw.matchAll(/(\d+) 0 R/g)) assert.ok(Number(n) <= places.length && Number(n) > 0);
  assert.doesNotMatch(raw, /0 obj\nnull/);
  assert.ok(raw.includes(hexText('Été')) && raw.includes('/Lang (fr)'));
});
test('fichier : une page en image tient encore, un JPEG ordinaire y entre tel quel', async () => {
  const pdf = new Pdf();
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, 0, 20, 0, 30, 3, 0, 0, 0]);
  assert.deepEqual(jpegSize(jpeg), { h: 20, w: 30 });
  await pdf.photo({ ...jpegSize(jpeg), jpeg }, 300, 200);
  assert.match(Buffer.from(pdf.finish()).toString('latin1'), /\/MediaBox \[0 0 300 200\]/);
  assert.equal(jpegSize(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 4, 0, 0, 0xff, 0xc0, 0, 17, 8, 0, 20, 0, 30, 3])), null, 'une photo peut-être tournée se redessine');
  assert.equal(jpegSize(new Uint8Array(20)), null);
});
test('lecture : textes échappés, transformations, et une balise inconnue se dit', () => {
  const root = readSvg('<svg viewBox="0 0 1 1"><g transform="translate(5 6) scale(2)"><text x="1">a &lt; b &amp; &#39;c&#39;</text></g></svg>');
  assert.equal(root.children[0].children[0].children[0], 'a < b & \'c\'');
  assert.deepEqual(apply(transformOf('translate(5 6) scale(2)'), 1, 1), [7, 8]);
  const turn = transformOf('rotate(90 10 10)');
  assert.deepEqual(apply(turn, 10, 0).map(Math.round), [20, 10]);
  assert.deepEqual(times(turn, invert(turn)).map(v => Math.round(v * 1e6) / 1e6 + 0), [1, 0, 0, 1, 0, 0]);
  assert.throws(() => transformOf('skewX(3)'));
  assert.throws(() => readSvg('<svg><g></svg>'));
});
test('tracés : relatifs, compacts, arcs et courbes ; tous les pictogrammes et toutes les formes se lisent', () => {
  assert.deepEqual(readPath('m1 2h3v4l-1-1z'), [['M', 1, 2], ['L', 4, 2], ['L', 4, 6], ['L', 3, 5], ['Z']]);
  assert.equal(readPath('M0 0a5 5 0 0110 0').at(-1).at(-2), 10, 'des drapeaux collés');
  const half = readPath('M0 5A5 5 0 0 1 10 5');
  assert.ok(half.every(([, ...p]) => p.every(Number.isFinite)) && Math.abs(half[1].at(-1)) < 0.01, 'le sommet du demi-cercle');
  for (const d of Object.values(GLYPHS)) for (const [, ...p] of readPath(d)) for (const v of p) assert.ok(v > -4 && v < 28, d);
  assert.equal(outlineOf({ tag: 'g', attrs: {}, children: [] }), null);
  assert.throws(() => readPath('M0 0 X 3'));
});

const text = r => r.streams.join('\n').match(/<[0-9a-f]+> Tj/g)?.length ?? 0;
test('chaque forme, chaque composant d\'interface et chaque icône : des tracés, des lettres, aucune image', async () => {
  const list = [...SHAPES.map((shape, i) => el(`s${i}`, 'shape', i * 120, 0, 100, 80, { text: 'Été', style: { shape, fill: ['soft', 'solid', 'gradient', 'none'][i % 4], dash: i % 2 === 0 } })),
    ...Object.entries(UI_KINDS).map(([ui, size], i) => el(`u${i}`, 'ui', i * 300, 200, size.w, size.h, { text: 'Un\nDeux', style: { ui } })), el('i', 'icon', 0, 900, 40, 40, { style: { icon: 'star' } }),
    el('t', 'text', 0, 1000, 300, 40, { text: 'Prix : 12 € l’unité' }), el('p', 'pen', 0, 1100, 50, 50, { style: { pts: [[0, 0], [20, 30], [50, 50]] } }), el('l', 'line', 0, 0, 0, 0, { from: 's0', to: 's3', text: 'lien' })];
  const r = await make(toSvg(list, context(list)).svg);
  assert.equal(r.rasters.length, 0);
  assert.doesNotMatch(r.raw, /Subtype \/Image/);
  assert.ok(text(r) >= SHAPES.length + 2);
  assert.doesNotMatch(r.all, /NaN|undefined|Infinity|e-\d/);
  assert.match(r.raw, /ShadingType 2/);
});
test('chaque modèle se traduit, dans les deux langues, à la vraie taille de sa page', async () => {
  for (const { id } of TEMPLATES) for (const lang of ['fr', 'en']) {
    const list = fromTemplate(id, k => TEXTS[k][lang]);
    const frame = list.find(o => o.type === 'frame' && o.style.kind) ?? null;
    const r = await make(toSvg(list, context(list, { frame })).svg);
    assert.doesNotMatch(r.all, /NaN|undefined|Infinity/, `${id} ${lang}`);
    assert.equal(r.rasters.filter(s => !s.includes('id="only"') && s.includes('<text')).length, 0, `${id} ${lang} : aucun texte en image`);
    if (frame) assert.ok(r.raw.includes(`/MediaBox [0 0 ${Math.round(frame.w * 750) / 1000} ${Math.round(frame.h * 750) / 1000}]`), id);
  }
});
test('opacité × rotation × ombre × pile : un groupe pâli d\'un bloc, une ombre en image dessous, le texte toujours en lettres', async () => {
  const list = [el('p', 'stack', 0, 0, 300, 200, { style: { paint: '#ffffff', shadow: 'strong' } }), el('n', 'note', 20, 20, 120, 120, { rot: 20, text: 'Net', style: { opacity: 0.4, shadow: 'soft', pile: 'p' } })];
  const r = await make(toSvg(list, context(list)).svg);
  assert.equal(r.rasters.length, 2, 'une ombre chacun');
  assert.ok(r.rasters.every(s => s.includes('SourceAlpha')));
  assert.match(r.raw, /\/Group << \/S \/Transparency >>/);
  assert.match(r.raw, /\/ca 0.4 \/CA 0.4/);
  assert.equal(text(r), 1);
});
test('un signe hors de l\'alphabet : la ligne passe en image, son texte reste cherchable', async () => {
  const list = [el('t', 'text', 0, 0, 400, 40, { text: 'Fini 😀' }), el('u', 'text', 0, 60, 400, 40, { text: 'Suite' })];
  const r = await make(toSvg(list, context(list)).svg);
  assert.equal(r.rasters.length, 1);
  assert.match(r.all, /3 Tr/);
  assert.ok(r.all.includes('D83DDE00'), 'l\'émoji se copie');
});
test('image recadrée, retouchée, répétée : une seule fois dans le fichier, et par page de même', async () => {
  const list = [0, 1, 2].map(i => el(`i${i}`, 'image', i * 200, 0, 150, 100, { style: { image: 'k', ...(i === 2 ? { gray: 1 } : {}) } }));
  const { svg } = toSvg(list, context(list, { ratioOf: () => 2 }));
  const pdf = new Pdf();
  await drawPage(pdf, svg, { scale: 1, tools: { measure, face: () => null, raster: async () => ({ w: 1, h: 1, rgb: new Uint8Array(3), alpha: null }), picture: async () => ({ w: 4, h: 2, rgb: new Uint8Array(24), alpha: null }) } });
  const r = await make(svg, { pdf, scale: 1 });
  assert.equal(r.raw.match(/Subtype \/Image/g).length, 2, 'la photo, et la photo grise');
  assert.equal(r.raw.match(/\/Type \/Page\b/g).length, 2);
});
test('un lien reste cliquable, à sa place, sans rien laisser échapper', async () => {
  const list = [el('c', 'card', 0, 0, 200, 100, { text: 'Site', link: { kind: 'url', url: 'https://example.org/' } })];
  const { svg } = toSvg(list, context(list, { padding: 0 }));
  const r = await make(svg, { scale: 1, links: [{ x: 0, y: 0, w: 200, h: 100, url: 'https://example.org/a(b)é' }] });
  assert.match(r.raw, /\/Rect \[0 0 200 100\]/);
  assert.ok(r.raw.includes('/URI (https://example.org/a\\(b\\)%C3%A9)'));
});
test('ce que la traduction ne connaît pas se dit, au lieu de se dessiner faux', async () => {
  for (const inner of ['<foreignObject></foreignObject>', '<rect width="1" height="1" fill="red"/>', '<image width="1" height="1" href="https://example.org/a.png"/>', '<g filter="url(#rien)"></g>']) await assert.rejects(make(`<svg viewBox="0 0 10 10">${inner}</svg>`), undefined, inner);
});

test('polices libres : mêmes graisses dans la liste et les empreintes, un repli sur le poste, un nom qui revient', () => {
  assert.deepEqual(Object.keys(HASHES).sort(), Object.keys(FREE).sort());
  for (const [id, f] of Object.entries(FREE)) {
    assert.deepEqual(Object.keys(HASHES[id]).sort().join(''), [...f.styles].sort().join(''), id);
    for (const [s, hash] of Object.entries(HASHES[id])) { assert.match(hash, /^sha384-[A-Za-z0-9+/]{64}$/); assert.match(urlOf(id, s), new RegExp(`^https://cdn\\.jsdelivr\\.net/npm/@fontsource/${id}@${VERSION}/files/${id}-latin-\\d00-(normal|italic)\\.woff$`)); }
    assert.ok(FONTS[f.like] && fontStack(id).endsWith(FONTS[f.like]), id);
    assert.equal(fontOf(fontStack(id)), id);
  }
  for (const id of Object.keys(FONTS)) assert.equal(fontOf(fontStack(id)), id);
  assert.equal(isFree('toString'), false);
  assert.equal(fontStack('inconnue'), fontStack('system'));
  assert.deepEqual(freeIn([{ style: { font: 'lora' } }, { style: { font: 'serif' } }, { style: {} }, { style: { font: 'lora' } }]), ['lora']);
});
// Une petite police fabriquée : A et B, à deux largeurs.
function tiny() {
  const tables = { cmap: [0, 0, 0, 1, 0, 3, 0, 1, 0, 0, 0, 12, 0, 4, 0, 32, 0, 0, 0, 4, 0, 4, 0, 1, 0, 0, 0, 66, 0xff, 0xff, 0, 0, 0, 65, 0xff, 0xff, 0xff, 0xc0, 0, 1, 0, 0, 0, 0], glyf: [0, 0, 0, 0], head: Array(54).fill(0), hhea: Array(36).fill(0), hmtx: [1, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0], maxp: [0, 0, 0x50, 0, 0, 3] };
  tables.head[18] = 4; // 1024 unités
  tables.hhea[35] = 3;
  const names = Object.keys(tables);
  const at = 12 + names.length * 16;
  const out = [0, 1, 0, 0, 0, names.length, 0, 0, 0, 0, 0, 0];
  let offset = at;
  const body = [];
  for (const n of names) { const b = tables[n]; out.push(...[...n].map(c => c.charCodeAt(0)), 0, 0, 0, 0, 0, 0, offset >> 8, offset & 255, 0, 0, 0, b.length); body.push(...b, ...Array((4 - b.length % 4) % 4).fill(0)); offset = at + body.length; }
  return new Uint8Array([...out, ...body]);
}
test('police incluse × gras × signe absent : ses lettres dans le fichier, la ligne qu\'elle ne sait pas écrire en image', async () => {
  const list = [el('a', 'text', 0, 0, 400, 40, { text: 'ABBA', style: { font: 'lora' } }), el('b', 'text', 0, 60, 400, 40, { text: 'ABC', style: { font: 'lora', italic: true } }), el('c', 'text', 0, 120, 400, 40, { text: 'Système' })];
  const pdf = new Pdf();
  const face = (family, bold, italic, base) => (fontOf(family) === 'lora' ? embeddedFace(pdf, 'lora-n', tiny(), { slant: italic }) : base(bold, italic));
  const r = await make(toSvg(list, context(list)).svg, { pdf, face });
  assert.match(r.all, /<0001000200020001> Tj/);
  assert.equal(r.rasters.length, 1, 'le C manque');
  assert.match(r.raw, /\/FontFile2/);
  assert.match(r.raw, /\/W \[1 \[500\] 2 \[750\]\]/);
  assert.ok(r.all.includes('<0001> <0041>'));
  await assert.rejects(toTrueType(tiny()), /WOFF/);
});
