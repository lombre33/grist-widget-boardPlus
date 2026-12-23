// Les connecteurs : coudes posés à la main, pointes, textes aux bouts, dans chaque tracé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { linePath, straighten } from '../js/core/geometry.js';
import { cloneAll, normalize } from '../js/core/model.js';
import { CAPS, capPath, tipAt, viaMoved, viaOf } from '../js/core/route.js';
import { drawPage } from '../js/core/svg-pdf.js';
import { Pdf } from '../js/core/pdf.js';
import { closeFonts } from '../js/core/pdf-fonts.js';
import { toSvg } from '../js/core/svg.js';
import { estimate } from '../js/core/textfit.js';
import { TEXTS } from '../js/texts.js';

const A = normalize({ key: 'a', type: 'shape', x: 0, y: 0, w: 100, h: 60 });
const B = normalize({ key: 'b', type: 'shape', x: 400, y: 300, w: 100, h: 60 });
const get = k => ({ a: A, b: B })[k];
const line = style => normalize({ key: 'l', type: 'line', from: 'a', to: 'b', style });
const near = (track, [x, y]) => Math.min(...track.slice(1).map((b, i) => { const a = track[i]; const [dx, dy] = [b.x - a.x, b.y - a.y]; const l = dx * dx + dy * dy || 1; const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l)); return Math.hypot(a.x + dx * t - x, a.y + dy * t - y); }));
const tools = { measure: estimate, face: (f, b, i, base) => base(b, i), raster: async () => ({ w: 1, h: 1, rgb: new Uint8Array(3), alpha: null }) };
const VIAS = [[[250, 40]], [[250, 40], [250, 500]], [[-80, 200], [600, 100], [300, 180]], [[50, 30]]];

for (const route of ['elbow', 'curve', 'straight']) test(`${route} : le trait passe par chaque coude, garde ses deux bouts et des nombres finis`, () => {
  const plain = linePath(line({ route }), get);
  assert.equal(plain.legs.length, 1);
  for (const via of VIAS) {
    const p = linePath(line({ route, via }), get);
    assert.doesNotMatch(p.d, /NaN|undefined|Infinity/);
    assert.equal(p.legs.length, via.length + 1);
    for (const v of via) assert.ok(near(p.track, v) < 0.6, `${route} passe à ${near(p.track, v)} de ${v}`);
    for (const [x, y] of via) assert.ok(x >= p.box.x - 1 && x <= p.box.x + p.box.w + 1 && y >= p.box.y - 1 && y <= p.box.y + p.box.h + 1);
    assert.ok(Math.abs(Math.hypot(...p.dirEnd) - 1) < 1e-6 && Math.abs(Math.hypot(...p.dirStart) - 1) < 1e-6);
  }
});
test('un trait coudé n\'a que des angles droits, quels que soient les coudes', () => {
  for (const via of VIAS) { const { track } = linePath(line({ via }), get); track.slice(1).forEach((b, i) => assert.ok(Math.abs(b.x - track[i].x) < 0.6 || Math.abs(b.y - track[i].y) < 0.6, JSON.stringify(track))); }
});
test('un coude remis dans l\'alignement s\'efface, les autres restent', () => {
  const l = line({ route: 'straight' });
  const { start, end } = linePath(l, get);
  const half = [(start.x + end.x) / 2, (start.y + end.y) / 2];
  assert.deepEqual(straighten(l, [half], 0, get, 5), []);
  assert.deepEqual(straighten(l, [[half[0], half[1] + 60]], 0, get, 5), [[half[0], half[1] + 60]]);
});
test('des coudes abîmés dans le document sont ignorés, et les bons suivent la copie', () => {
  for (const via of [null, 'x', 7, [], [null, ['a', 'b'], [3]], {}]) { assert.equal(viaOf(line({ via })).length, 0); assert.doesNotMatch(linePath(line({ via }), get).d, /NaN/); }
  assert.deepEqual(viaMoved([[1, 2], [3, 4]], 10, 20), [[11, 22], [13, 24]]);
  const copy = cloneAll([A, B, line({ via: [[250, 40]] })], { dx: 24, dy: 24 }).find(el => el.type === 'line');
  assert.deepEqual(copy.style.via, [[274, 64]]);
});
test('chaque pointe se dessine, à toute épaisseur et dans tout sens, et porte un nom', () => {
  for (const kind of CAPS) {
    assert.ok(TEXTS[`cap.${kind}`], kind);
    for (const dir of [[1, 0], [0, -1], [0.6, 0.8]]) for (const w of [0.1, 1, 8]) { const c = capPath(kind, { x: 5, y: 5 }, dir, w); if (kind === 'none') assert.equal(c, null); else assert.doesNotMatch(c.d, /NaN|undefined/); }
  }
  assert.equal(capPath('inconnue', { x: 0, y: 0 }, [1, 0]), null);
});
test('image et PDF : pointes et textes aux bouts, échappés', async () => {
  for (const kind of CAPS) {
    const l = line({ start: kind, end: kind, t1: '0..* <b>', t2: '1', via: [[250, 40]] });
    const { svg, width, height } = toSvg([A, B, l], { get, measure: estimate });
    assert.ok(svg.includes('0..* &lt;b&gt;') && !svg.includes('<b>')); assert.doesNotMatch(svg, /NaN|undefined/);
    const pdf = new Pdf(); await drawPage(pdf, svg, { scale: 1, links: [], tools }); await closeFonts(pdf); assert.ok(width > 0 && height > 0 && pdf.finish().length > 500);
  }
});
test('le texte d\'un bout ne tombe jamais sur le trait', () => { for (const dir of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = tipAt({ x: 0, y: 0 }, dir, 30, 14, 2); assert.ok(dir[0] ? Math.abs(q.y) >= 8 : Math.abs(q.x) >= 16, JSON.stringify([dir, q])); } });
