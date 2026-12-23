// Chaque modèle livré (tableaux, designs, maquettes), en français et en anglais, passe par chaque opération du tableau et chaque format de fichier. La liste vient de js/core/templates.js : un modèle ajouté demain est vérifié sans rien écrire ici.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TYPES, cloneAll, normalize } from '../js/core/model.js';
import { foldFrame, hiddenOf, movesOf, rootOf } from '../js/core/branch.js';
import { pack, unpack } from '../js/core/clipboard.js';
import { isSheet } from '../js/core/design.js';
import { fromExcalidraw, toExcalidraw } from '../js/core/excalidraw.js';
import { fromJson, readForeign, readSvg, WRITERS } from '../js/core/foreign/index.js';
import { align, boxOf, distribute, inFrame, linePath, readingOrder, resizeBox, tidy } from '../js/core/geometry.js';
import { hiddenHeads, hideMoves, showMoves } from '../js/core/hide.js';
import { readMap } from '../js/core/mindread.js';
import { FORMATS } from '../js/core/mindwrite.js';
import { Pdf } from '../js/core/pdf.js';
import { closeFonts } from '../js/core/pdf-fonts.js';
import { fromRow, toRow } from '../js/core/rows.js';
import { born, veil, veils } from '../js/core/session.js';
import { settle } from '../js/core/settle.js';
import { canSort, sortLayout, SORTS } from '../js/core/sorting.js';
import { descendants, layoutStacks } from '../js/core/stack.js';
import { Store } from '../js/core/store.js';
import { drawPage } from '../js/core/svg-pdf.js';
import { toSvg } from '../js/core/svg.js';
import { TEMPLATES, fromTemplate } from '../js/core/templates.js';
import { estimate } from '../js/core/textfit.js';
import { sized, toElements, toMap } from '../js/core/tree.js';
import { pack as writeVersion, restore, unpack as readVersion } from '../js/core/versions.js';
import { TEXTS } from '../js/texts.js';

const say = lang => (key, values = {}) => { assert.ok(TEXTS[key]?.[lang] !== undefined, `texte absent : ${key} (${lang})`); return String(TEXTS[key]?.[lang]).replace(/\{(\w+)\}/g, (all, k) => values[k] ?? all); };
const sinks = { measure: estimate, imageOf: () => 'data:image/png;base64,AAAA', cardOf: el => ({ kind: 'Carte', title: el.text, lines: [] }) };
const getter = list => { const map = new Map(list.map(el => [el.key, el])); return k => map.get(k); };
const open = list => { const s = new Store(); s.settle = settle; s.load(list); return s; };
const byKey = list => [...list].sort((a, b) => (a.key < b.key ? -1 : 1));

// Ce qui doit rester vrai du tableau après n'importe quelle opération.
function sound(list, when) {
  const get = getter(list);
  assert.equal(new Set(list.map(el => el.key)).size, list.length, `${when} : clés uniques`);
  for (const el of list) {
    const who = `${when} : ${el.type} « ${el.text.slice(0, 30)} »`;
    for (const f of ['x', 'y', 'w', 'h', 'rot', 'z']) assert.ok(Number.isFinite(el[f]), `${who} ${f} ${el[f]}`);
    if (el.type !== 'line') assert.ok(el.w > 0 && el.h > 0, `${who} sans taille`);
    assert.deepEqual(normalize(el), el, `${who} n'est pas sous sa forme gardée`);
    if (el.type === 'line') { for (const end of ['from', 'to']) if (el[end]) assert.ok(get(el[end]), `${who} pend dans le vide`); assert.doesNotMatch(linePath(el, get).d, /NaN|undefined|Infinity/, who); }
    if (el.style.pile) assert.equal(get(el.style.pile)?.type, 'stack', `${who} : sa pile existe`);
  }
}
// Le geste, puis « Annuler » rend l'état d'avant et « Rétablir » celui d'après.
function gesture(store, name, act, { moves = true } = {}) {
  const before = byKey(store.list());
  store.begin(); act(store); const changed = store.end();
  const after = byKey(store.list());
  sound(after, name);
  if (moves) assert.ok(changed, `${name} n'a rien fait`);
  if (!changed) return;
  store.undo(); assert.deepEqual(byKey(store.list()), before, `${name}, annulé`);
  store.redo(); assert.deepEqual(byKey(store.list()), after, `${name}, rétabli`);
  store.undo();
}

const OPERATIONS = {
  'naît sain, sans texte oublié'(list) { sound(list, 'à la naissance'); for (const el of list) { assert.ok(TYPES.includes(el.type)); assert.doesNotMatch(el.text, /undefined|\{|^tpl\.|\btemplate\b/i); } },
  'chaque élément déplacé, agrandi, réécrit, supprimé, copié'(list) {
    const store = open(list);
    for (const el of list) {
      if (el.type !== 'line') {
        gesture(store, `déplacer ${el.type}`, s => s.set(el.key, { x: el.x + 13.337, y: el.y - 7.771 }), { moves: !el.style.pile });
        gesture(store, `agrandir ${el.type}`, s => s.set(el.key, resizeBox(el, 'se', { x: el.x + el.w + 40, y: el.y + el.h + 30 })), { moves: false });
      }
      gesture(store, `réécrire ${el.type}`, s => s.set(el.key, { text: `${el.text} neuf` }));
      gesture(store, `supprimer ${el.type}`, s => s.remove([el.key, ...(el.type === 'stack' ? descendants(el.key, s.list()) : [])]));
      gesture(store, `copier ${el.type}`, s => s.addAll(cloneAll([el], { dx: 24, dy: 24, endpoint: () => [0, 0] })));
    }
  },
  'un sujet relié à chaque élément, puis la carte rangée'(list) {
    for (const el of list.filter(o => !['line', 'frame', 'pen', 'stack'].includes(o.type))) gesture(open(list), `enfant de ${el.type}`, s => {
      const kid = s.add(sized(normalize({ type: 'shape', x: el.x + el.w + 80, y: el.y, text: 'Neuf', style: { ...el.style, pile: undefined, shape: 'round' } }), estimate, 240));
      s.add({ type: 'line', from: el.key, to: kid.key, style: { route: 'curve', end: 'none', s1: 'e', s2: 'w' } });
      const root = rootOf(s.kin, kid.key); if (root) s.update(movesOf(s.kin, root, o => s.folded(o))); // un schéma en boucle ne se range pas tout seul
    });
  },
  'tout grouper, aligner, répartir, ranger'(list) {
    const store = open(list);
    const free = store.list().filter(el => el.type !== 'line' && !el.style.pile && !el.style.locked);
    if (free.length < 2) return;
    gesture(store, 'grouper', s => s.update(free.map(el => ({ key: el.key, group: 'g' }))));
    for (const how of ['left', 'centerX', 'right', 'top', 'centerY', 'bottom']) gesture(store, how, s => s.update(align(free, how)), { moves: false });
    for (const axis of ['x', 'y']) gesture(store, axis, s => s.update(distribute(free, axis)), { moves: false });
    gesture(store, 'ranger', s => s.update(tidy(free)));
  },
  'trier de chaque façon'(list) {
    const store = open(list);
    const some = store.list().filter(canSort);
    if (some.length < 2) return;
    for (const by of SORTS) gesture(store, `trier par ${by}`, s => { const { moves, titles, old } = sortLayout(some, by, { all: s.list() }); s.remove(old); s.update(moves); s.addAll(titles); }, { moves: false });
  },
  'replier et déplier chaque cadre et chaque tête'(list) {
    for (const el of list.filter(o => o.type === 'frame')) {
      const store = open(list);
      const inside = list.filter(o => o.type !== 'line' && o.type !== 'frame' && inFrame(el, o, getter(list)) && o.x >= el.x && o.y >= el.y && o.x + o.w <= el.x + el.w && o.y + o.h <= el.y + el.h);
      gesture(store, 'plier un cadre', s => s.update(foldFrame(el, s.list(), true)));
      store.update(foldFrame(el, store.list(), true));
      for (const o of inside) assert.ok(store.hidden.has(o.key), `« ${o.text} » reste visible sur un cadre plié`);
      store.update(foldFrame(store.get(el.key), store.list(), false));
      assert.deepEqual(byKey(store.list()), byKey(list), 'déplier rend tout');
    }
    const store = open(list);
    for (const el of list.filter(o => store.kin.kids.has(o.key))) { gesture(store, 'plier une tête', s => s.set(el.key, { style: { fold: true } })); store.set(el.key, { style: { fold: true } }); if (store.kin.kids.get(el.key).every(k => store.kin.parents.get(k).length === 1)) assert.ok(hiddenOf(store.list()).size, `« ${el.text} » plié ne cache rien`); store.undo(); }
  },
  'cacher et réafficher chaque élément, puis tout'(list) {
    for (const el of list) {
      const store = open(list);
      gesture(store, 'cacher', s => s.update(hideMoves([el.key], s.list(), s.kin)));
      store.update(hideMoves([el.key], store.list(), store.kin));
      assert.ok(store.hidden.has(el.key) && hiddenHeads(store.list()).some(o => o.key === el.key), `« ${el.text} » caché et dans la liste`);
      for (const o of store.seen()) if (o.type === 'line') assert.ok(!store.hidden.has(o.from) && !store.hidden.has(o.to), 'aucun trait ne pend');
      store.update(showMoves([el.key], store.list()));
      if (!el.style.master) assert.deepEqual(byKey(store.list()), byKey(list), `« ${el.text} » revient tel quel`);
    }
    const store = open(list);
    store.update(hideMoves(list.map(el => el.key), store.list(), store.kin));
    assert.equal(store.seen().length, 0); store.update(showMoves(null, store.list())); assert.deepEqual(byKey(store.list()), byKey(list));
  },
  'la ligne de Grist, le presse-papiers, une version'(list) {
    for (const el of list) assert.deepEqual(fromRow({ id: 1, ...toRow(el) }), el);
    const copy = cloneAll(unpack(pack(list)), { dx: 500 }); sound(copy, 'collé');
    assert.deepEqual(copy.map(el => [el.type, el.text]), list.map(el => [el.type, el.text]));
    const links = l => l.filter(el => el.type === 'line').map(el => [l.findIndex(o => o.key === el.from), l.findIndex(o => o.key === el.to)]);
    assert.deepEqual(links(copy), links(list), 'les liens suivent dans la copie');
    const store = open(list); const kept = readVersion(writeVersion(store.list()));
    store.remove(list.slice(0, Math.ceil(list.length / 2)).map(el => el.key)); store.add({ type: 'note', text: 'après' }); restore(store, kept);
    assert.deepEqual(byKey(store.list()), byKey(list), 'la version rend tout');
  },
  'posé deux fois : deux tableaux qui ne se touchent pas'(list, again) {
    const store = open(list); const more = cloneAll(again(), { dy: 9000 }); store.addAll(more);
    assert.equal(store.size, list.length + more.length); sound(store.list(), 'deux fois');
    store.remove(more.map(el => el.key)); assert.deepEqual(byKey(store.list()), byKey(list));
  },
  'une séance privée cache les textes et rien d\'autre'(list) {
    const settings = { private: { id: 's1' }, anonymous: true };
    for (const el of list) { const b = born(el, settings); if (veils(b, settings, new Set())) { const seen = veil(b); if (el.text) assert.notEqual(seen.text, el.text); assert.deepEqual([seen.x, seen.y, seen.w, seen.h], [el.x, el.y, el.w, el.h]); } }
  },
  'l\'image, avec tous ses textes'(list) {
    const { svg, width, height } = toSvg(list, { get: getter(list), ...sinks });
    assert.ok(width > 0 && height > 0); assert.doesNotMatch(svg, /NaN|undefined|Infinity|\[object/);
    for (const el of list.filter(o => isSheet(o))) assert.ok(toSvg(list.filter(o => inFrame(el, o, getter(list))), { frame: el, get: getter(list), ...sinks }).svg.length > 200);
  },
  async 'le PDF, une page par cadre'(list) {
    const pdf = new Pdf(); const frames = readingOrder(list.filter(el => el.type === 'frame'));
    for (const frame of frames.length ? frames : [null]) {
      const { svg } = toSvg(frame ? list.filter(o => inFrame(frame, o, getter(list))) : list, { frame, get: getter(list), ...sinks });
      await drawPage(pdf, svg, { scale: 0.75, tools: { measure: (x, size, bold) => estimate(x, size, bold), face: (f, b, i, base) => base(b, i), raster: async () => ({ w: 1, h: 1, rgb: new Uint8Array(3), alpha: null }), picture: async () => ({ w: 2, h: 2, rgb: new Uint8Array(12), alpha: null }) } });
    }
    await closeFonts(pdf);
    assert.equal(pdf.pages.length, Math.max(1, frames.length)); assert.doesNotMatch(new TextDecoder('latin1').decode(pdf.finish()), /\bNaN\b|undefined/);
  },
  'le fichier Excalidraw, relu'(list) {
    const back = fromExcalidraw(JSON.parse(JSON.stringify(toExcalidraw(list, { get: getter(list), imageOf: sinks.imageOf, textOf: el => el.text }))));
    sound(back.elements, 'relu d\'Excalidraw');
    const words = back.elements.map(el => el.text).join('\n'); for (const el of list.filter(o => ['note', 'text', 'shape'].includes(o.type) && o.text)) assert.ok(words.includes(el.text.split('\n')[0]), `« ${el.text} » perdu`);
  },
  async 'les autres outils, relus'(list) {
    const words = list.filter(o => ['note', 'text', 'shape'].includes(o.type) && o.text);
    for (const [format, w] of Object.entries(WRITERS)) {
      const data = w.write(list, { get: getter(list), imageOf: sinks.imageOf, name: 'Essai' });
      const raw = data instanceof Uint8Array ? data : new TextEncoder().encode(typeof data === 'string' ? data : JSON.stringify(data));
      const back = format === 'canvas' ? fromJson(JSON.parse(new TextDecoder().decode(raw))) : await readForeign(raw, `x.${w.ext}`);
      if (!words.length && !back?.elements.length) continue;
      sound(back.elements, `relu de ${format}`);
      const all = back.elements.map(el => el.text).join('\n'); for (const el of words) assert.ok(all.includes(el.text.split('\n')[0]), `${format} : « ${el.text} » perdu`);
    }
    const drawn = readSvg(toSvg(list, { get: getter(list), ...sinks }).svg);
    if (drawn) sound(drawn.elements, 'relu du SVG');
  },
  async 'la carte mentale, écrite et relue dans chaque format'(list) {
    const map = toMap(list, { textOf: el => el.text || el.type, loose: 'Hors carte', title: 'Tableau' });
    for (const [name, f] of Object.entries(FORMATS)) {
      const out = f.write(map); const back = await readMap(typeof out === 'string' ? new TextEncoder().encode(out) : out, `x.${f.ext}`);
      const words = JSON.stringify(back.roots); for (const el of list.filter(o => o.type !== 'line' && o.type !== 'frame' && o.text)) assert.ok(words.includes(JSON.stringify(el.text.split('\n')[0]).slice(1, -1)), `${name} : « ${el.text} » perdu`);
      assert.ok(back.count >= map.count && back.count <= map.count + 1, name); sound(toElements(back, { measure: estimate }), name);
    }
  },
};
for (const { id } of TEMPLATES) for (const [name, run] of Object.entries(OPERATIONS)) test(`modèle ${id} × ${name}`, async () => { for (const lang of ['fr', 'en']) { const make = () => fromTemplate(id, say(lang)); await run(make(), make); } });

test('chaque modèle de chaque langue a ses propres mots', () => {
  for (const { id } of TEMPLATES) { const [fr, en] = ['fr', 'en'].map(lang => fromTemplate(id, say(lang)).map(el => el.text).filter(Boolean).join('|')); if (fr) assert.notEqual(fr, en, id); }
});
test('les piles des modèles sont déjà rangées : ouvrir ne déplace rien', () => {
  for (const { id } of TEMPLATES) { const els = new Map(fromTemplate(id, say('fr')).map(el => [el.key, el])); const moved = []; layoutStacks(els, el => { const o = els.get(el.key); if (Math.abs(o.x - el.x) + Math.abs(o.y - el.y) + Math.abs(boxOf(o).w - boxOf(el).w) + Math.abs(o.h - el.h) > 1) moved.push(`${el.type} « ${el.text} »`); els.set(el.key, el); }); assert.deepEqual(moved, [], id); }
});
