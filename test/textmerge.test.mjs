// Écrire à deux dans le même texte : rien de ce qui est tapé ne se perd.
import test from 'node:test';
import assert from 'node:assert/strict';
import { edits, follow, mergeText } from '../js/core/textmerge.js';

const apply = (a, list) => { let out = ''; let at = 0; for (const e of list) { assert.ok(e.from >= at && e.to >= e.from); out += a.slice(at, e.from) + e.text; at = e.to; } return out + a.slice(at); };
let seed = 7;
const random = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
const words = ['a', 'b', ' ', 'été', '\n', '🙂', 'zz'];
const mutate = (s, times) => { let c = [...s]; for (let i = 0; i < times; i++) { const at = random(c.length + 1); if (random(3)) c.splice(at, 0, words[random(words.length)]); else c.splice(at, 1 + random(3)); } return c.join(''); };

test('les changements trouvés mènent bien de l\'un à l\'autre (2 000 textes au hasard)', () => {
  for (let i = 0; i < 2000; i++) { const a = mutate('Bonjour à tous 🙂', random(8)); const b = mutate(a, random(6)); assert.equal(apply(a, edits(a, b)), b); }
  const [a, b] = ['x'.repeat(9000), 'y'.repeat(9000)]; assert.equal(apply(a, edits(a, b)), b, 'deux longs textes sans rapport');
});
test('chacun à son bout, au même endroit, l\'un efface et l\'autre écrit', () => {
  assert.equal(mergeText('Réunion', 'La Réunion', 'Réunion lundi'), 'La Réunion lundi');
  assert.equal(mergeText('ab', 'aXb', 'aYb'), 'aYXb');
  assert.equal(mergeText('ab', 'aXb', 'aXb'), 'aXb', 'la même chose tapée deux fois compte une fois');
  assert.equal(mergeText('un deux trois', 'un trois', 'un deux trois quatre'), 'un trois quatre');
  assert.equal(mergeText('un deux trois', 'un  trois', 'un dXeux trois'), 'un X trois', 'ce qui est tapé dans un passage effacé reste');
  assert.equal(mergeText('abc', '', 'abcd'), 'd'); assert.equal(mergeText('', 'moi', 'toi'), 'toimoi');
  assert.equal(mergeText('a', 'a', 'b'), 'b'); assert.equal(mergeText('a', 'b', 'a'), 'b');
});
test('des ajouts des deux côtés sont tous dans le résultat (2 000 essais au hasard)', () => {
  const add = (s, mark) => { const c = [...s]; for (let i = 0, n = 1 + random(4); i < n; i++) c.splice(random(c.length + 1), 0, mark); return c.join(''); };
  for (let i = 0; i < 2000; i++) {
    const base = mutate('Ordre du jour', random(6)); const [l, r] = [add(base, 'L'), add(base, 'R')]; const out = mergeText(base, l, r);
    const count = c => [...out].filter(x => x === c).length;
    assert.equal(count('L'), [...l].filter(x => x === 'L').length); assert.equal(count('R'), [...r].filter(x => x === 'R').length);
    assert.equal(out.replace(/[LR]/g, ''), base);
  }
});
test('n\'importe quels changements : jamais d\'erreur, jamais de demi-signe', () => {
  for (let i = 0; i < 3000; i++) { const base = mutate('Été 🙂 fini', random(6)); assert.ok(mergeText(base, mutate(base, random(5)), mutate(base, random(5))).isWellFormed()); }
});
test('le curseur suit son texte', () => {
  assert.equal(follow(3, 'abc', 'Xabc'), 4); assert.equal(follow(1, 'abc', 'abcX'), 1); assert.equal(follow(3, 'abc', 'abcX'), 3, 'ajouté juste à sa place : devant'); assert.equal(follow(2, 'abcd', 'ad'), 1);
});
