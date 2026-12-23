// Citer quelqu'un, et préparer une présentation : ce qui s'écrit, ce qui attend une réponse, l'ordre des écrans.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cites, mark, partsOf, plain, typing, waiting } from '../js/core/mentions.js';
import { moveSlide, notesOf, shownSlides, slidesOf } from '../js/core/slides.js';
import { normalize } from '../js/core/model.js';

test('une citation s\'écrit, se relit et se reconnaît, accents et majuscules compris', () => {
  const text = mark('Merci @Zoé Martin, vois avec @Zoé.', ['Zoé', 'Zoé Martin']);
  assert.equal(text, 'Merci @[Zoé Martin], vois avec @[Zoé].');
  assert.deepEqual(partsOf(text), ['Merci ', { who: 'Zoé Martin' }, ', vois avec ', { who: 'Zoé' }, '.']);
  assert.equal(plain(text), 'Merci @Zoé Martin, vois avec @Zoé.');
  assert.ok(cites(text, 'zoe martin') && !cites(text, 'Martin') && !cites(text, ''));
  assert.equal(mark('@Zoéline et @a+b (x)', ['Zoé', 'a+b (x)']), '@Zoéline et @[a+b (x)]');
  assert.deepEqual(partsOf(null), []); assert.equal(plain('@[] @[a'), '@[] @[a');
});
test('« @ » ouvre la liste en début de mot, jamais dans une adresse', () => {
  assert.deepEqual(typing('Bonjour @zo', 11), { from: 8, query: 'zo' });
  assert.deepEqual(typing('@', 1), { from: 0, query: '' });
  assert.deepEqual(typing('@Zoé Mar', 8), { from: 0, query: 'Zoé Mar' });
  for (const [text, at] of [['nom@site', 8], ['@Zoé ici', 2 - 2], ['a @ b', 5], ['@[Zoé] ', 7]]) assert.equal(typing(text, at), null, text);
});
test('ce qui attend une réponse : cité, fil ouvert, rien écrit depuis', () => {
  const row = (id, Key, ReplyTo, Author, Text, Resolved = false) => ({ id, Key, ReplyTo, Author, Text, Resolved });
  const rows = [row(1, 'a', '', 'Ana', 'Ton avis @[Zoé] ?'), row(2, 'b', '', 'Ana', 'Rien'), row(3, 'c', 'b', 'Ana', 'Et toi @[zoe] ?'), row(4, 'd', '', 'Ana', '@[Zoé] réglé', true), row(5, 'e', '', 'Zoé', 'Je me note @[Zoé]')];
  assert.deepEqual(waiting(rows, 'Zoé').map(r => r.id), [1, 3]);
  assert.deepEqual(waiting([...rows, row(6, 'f', 'a', 'Zoé', 'Oui')], 'Zoé').map(r => r.id), [3]);
  assert.deepEqual(waiting(rows, ''), []); assert.deepEqual(waiting(rows, 'Ana'), []);
});
const frame = (key, x, style = {}) => normalize({ key, type: 'frame', x, y: 0, w: 100, h: 100, style });
test('l\'ordre des écrans : celui de lecture, puis celui que l\'on choisit ; un cadre neuf vient à la fin', () => {
  let list = [frame('a', 0), frame('b', 200), frame('c', 400)];
  const keys = l => slidesOf(l).map(f => f.key).join('');
  const apply = moves => { list = list.map(f => { const m = moves.find(x => x.key === f.key); return m ? { ...f, style: { ...f.style, ...m.style } } : f; }); };
  assert.equal(keys(list), 'abc');
  apply(moveSlide(list, 'c', -1)); assert.equal(keys(list), 'acb');
  apply(moveSlide(list, 'c', -1)); assert.equal(keys(list), 'cab');
  assert.deepEqual(moveSlide(list, 'c', -1), []); assert.deepEqual(moveSlide(list, 'zzz', 1), []);
  assert.equal(keys([...list, frame('n', -500)]), 'cabn');
  assert.equal(shownSlides(list.map(f => (f.key === 'a' ? { ...f, style: { ...f.style, skip: true } } : f))).map(f => f.key).join(''), 'cb');
  assert.equal(notesOf(frame('a', 0, { notes: 7 })), ''); assert.equal(keys([frame('a', 0, { order: 'x' }), frame('b', 200, { order: null })]), 'ab');
});
