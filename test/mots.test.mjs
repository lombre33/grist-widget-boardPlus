// Quelques mots mis en forme : la plage suit le texte, se fusionne à deux, se mesure et s'exporte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dressed, followed, mergeSpans, piecesOf, spansOf, wears } from '../js/core/rich.js';
import { merge } from '../js/core/model.js';
import { wrap } from '../js/core/textfit.js';

const shown = (text, spans) => piecesOf(text, spans).map(p => `${p.b ? '*' : ''}${p.i ? '/' : ''}${p.u ? '@' : ''}${p.c ?? ''}[${p.text}]`).join('');
test('poser, croiser et retirer une marque', () => {
  const text = 'un mot en gras';
  const one = dressed(undefined, text.length, 3, 6, 'b', true);
  assert.equal(shown(text, one), '[un ]*[mot][ en gras]');
  const two = dressed(one, text.length, 5, 9, 'c', 'red');
  assert.equal(shown(text, two), '[un ]*[mo]*red[t]red[ en][ gras]');
  assert.equal(wears(text, two, 3, 6, 'b'), true);
  assert.equal(wears(text, two, 3, 9, 'b'), undefined);
  assert.equal(dressed(dressed(two, text.length, 0, 14, 'b'), text.length, 0, 14, 'c'), undefined);
});
test('la mise en forme suit ce qui est tapé, collé ou effacé', () => {
  const b = [{ a: 3, z: 6, b: true }];
  assert.equal(shown('et un mot', followed(b, 'un mot', 'et un mot')), '[et un ]*[mot]');
  assert.equal(shown('un mots', followed(b, 'un mot', 'un mots')), '[un ]*[mots]');
  assert.equal(followed(b, 'un mot', 'un '), undefined);
  assert.equal(followed(b, 'un mot', ''), undefined);
  const u = [{ a: 3, z: 6, u: 'https://grist.fr' }];
  assert.equal(shown('un mot ici', followed(u, 'un mot', 'un mot ici')), '[un ]@[mot][ ici]');
  assert.equal(shown('un m0t', followed(u, 'un mot', 'un m0t')), '[un ]@[m0t]');
});
test('ce qui vient d\'ailleurs est vérifié : bornes, couleur et adresse', () => {
  assert.deepEqual(spansOf([{ a: -4, z: 99, b: true, c: 'constructor', u: 'javascript:alert(1)' }, null, { a: 'x' }], 3), [{ a: 0, z: 3, b: true }]);
  assert.deepEqual(spansOf('non', 3), []);
});
test('deux personnes à la fois : le texte de l\'une, la mise en forme de l\'autre', () => {
  const base = { key: 'n', type: 'note', text: 'un mot', style: {} };
  const one = { ...base, text: 'voici un mot' };
  const two = { ...base, style: { spans: [{ a: 3, z: 6, b: true }] } };
  for (const [local, remote] of [[one, two], [two, one]]) { const out = merge(base, local, remote); assert.equal(shown(out.text, out.style.spans), '[voici un ]*[mot]'); }
  const three = { ...base, style: { spans: [{ a: 0, z: 2, i: true }] } };
  assert.deepEqual(mergeSpans(base, two, three, base.text), [{ a: 0, z: 2, i: true }, { a: 3, z: 6, b: true }]);
  assert.equal(merge(two, two, base).style.spans, undefined, 'retirée par l\'autre, elle s\'en va');
});
test('un mot gras prend sa vraie largeur, et le texte se coupe comme avant sans mise en forme', () => {
  const measure = (s, size, bold) => s.length * size * (bold ? 1 : 0.5);
  assert.deepEqual(wrap('aaaa bbbb', 50, 10, measure), ['aaaa bbbb']);
  assert.deepEqual(wrap('aaaa bbbb', 50, 10, measure, false, [{ a: 0, z: 4, b: true }]), ['aaaa', 'bbbb']);
  assert.deepEqual(wrap('aaaaaaaaaaaa  b\n\nc ', 25, 10, measure), ['aaaaa', 'aaaaa', 'aa  b', '', 'c']);
});
