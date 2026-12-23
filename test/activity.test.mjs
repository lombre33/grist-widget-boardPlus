// Sondages, quiz et classements : la définition, les réponses, les points, la mise en page ; puis leur croisement avec ce que le tableau sait déjà faire.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanValue, cloud, defOf, fold, heightFor, KINDS, latest, layoutOf, missingIn, nextRun, phaseOf, pointsFor, rankingOf, runKey, runOf, styleOf, viewOf, WIDTH, wordsOf } from '../js/core/activity.js';
import { canSuggest, IDEAS, readIdea, stamp } from '../js/core/ideas.js';
import { cloneAll, merge, normalize, TYPES } from '../js/core/model.js';
import { Store } from '../js/core/store.js';
import { fromRow, OPTIONAL, SCHEMA, TABLES, toRow } from '../js/core/rows.js';
import { estimate } from '../js/core/textfit.js';
import { toSvg } from '../js/core/svg.js';
import { fromExcalidraw, toExcalidraw } from '../js/core/excalidraw.js';
import { pack, unpack } from '../js/core/clipboard.js';
import { frameOf, resizeBox } from '../js/core/geometry.js';
import { fromTemplate } from '../js/core/templates.js';
import { missingTables } from '../js/grist/port.js';
import { createMemoryPort } from '../js/grist/memory.js';
import { TEXTS } from '../js/texts.js';
import { Boards } from '../js/grist/boards.js';
import { BoardSync } from '../js/grist/sync.js';

const options = [{ id: 'a', text: 'Oui' }, { id: 'b', text: 'Non' }, { id: 'c', text: 'Peut-être' }];
const act = (kind, style = {}, more = {}) => normalize({ key: kind, type: 'activity', text: 'On y va ?', style: { act: kind, ...(kind === 'poll' || kind === 'quiz' ? { options } : {}), ...(kind === 'quiz' ? { right: ['b'], secs: 20 } : {}), ...style }, ...more });
let id = 0;
const row = (Element, Voter, value, more = {}) => ({ id: ++id, Element, Round: 1, Voter, Name: Voter.toUpperCase(), Value: JSON.stringify(value), Elapsed: 0, ...more });
const run = { round: 1, at: 1000, open: true };
const ended = { ...run, open: false };

test('définition : sûre quoi qu’on lise, une sorte inconnue n’est pas devinée', () => {
  for (const kind of KINDS) assert.equal(defOf(act(kind)).kind, kind);
  assert.equal(defOf(act('hologram')), null); assert.equal(defOf(normalize({ type: 'note' })), null);
  const d = defOf(act('poll', { options: [{ id: 'a', text: 1 }, null, { id: 'a', text: 'double' }, { id: 4 }], right: ['z'], secs: 'x' }));
  assert.deepEqual(d.options, [{ id: 'a', text: '1' }]); assert.deepEqual(d.right, []); assert.equal(d.secs, 0);
});
test('ce qui manque se dit ; changer de sorte ne laisse pas de bonne réponse derrière', () => {
  const d = defOf(act('quiz'));
  assert.equal(missingIn(d), null); assert.equal(missingIn({ ...d, right: [] }), 'right'); assert.equal(missingIn({ ...d, question: '  ' }), 'question');
  assert.equal(missingIn({ ...d, options: [options[0], { id: 'x', text: ' ' }] }), 'options'); assert.equal(missingIn({ ...d, kind: 'words', options: [] }), null);
  const s = new Store(); s.load([act('quiz')]); s.set('quiz', { style: styleOf({ ...d, kind: 'poll', secs: 0 }) });
  assert.deepEqual(Object.keys(s.get('quiz').style), ['act', 'options']);
  assert.deepEqual(styleOf({ ...d, options: [...options, { id: 'v', text: '' }], right: ['b', 'v'] }).right, ['b']);
});
test('phases : brouillon, ouvert, terminé par la personne ou par le temps', () => {
  const quiz = defOf(act('quiz')); const poll = defOf(act('poll'));
  assert.equal(phaseOf(quiz, null), 'draft'); assert.equal(phaseOf(quiz, run, 19.9), 'open'); assert.equal(phaseOf(quiz, run, 20), 'closed'); assert.equal(phaseOf(poll, run, 9999), 'open'); assert.equal(phaseOf(poll, ended), 'closed');
  assert.deepEqual(nextRun(ended, 5), { round: 2, at: 5, open: true }); assert.equal(nextRun(null, 5).round, 1);
  assert.equal(runOf({ [runKey('x')]: { round: 'abc' } }, 'x'), null); assert.equal(runOf(undefined, 'x'), null);
});
test('réponses : une par personne et par manche, la dernière compte, l’invalide tombe', () => {
  const poll = defOf(act('poll'));
  const rows = [row('poll', 'a', ['a']), row('poll', 'a', ['b']), row('poll', 'b', ['zzz']), row('poll', 'c', ['a'], { Round: 2 }), row('autre', 'd', ['a']), { ...row('poll', 'e', []), Value: 'pas du JSON' }];
  const got = latest(poll, rows, 'poll', 1);
  assert.deepEqual([...got.keys()], ['a']); assert.deepEqual(got.get('a').value, ['b']);
  assert.deepEqual(latest(poll, [...rows, { ...row('poll', 'a', ['c']), id: 0 }], 'poll', 1).get('a').value, ['c'], 'une réponse en route remplace celle de Grist');
  assert.deepEqual(cleanValue(poll, ['a', 'b']), ['a']); assert.deepEqual(cleanValue({ ...poll, multi: true }, ['a', 'b', 'a']), ['a', 'b']);
  const scale = defOf(act('scale')); for (const bad of ['0', '6', '2.5', 'x']) assert.deepEqual(cleanValue(scale, [bad]), []); assert.deepEqual(cleanValue(scale, ['5']), ['5']);
  assert.equal(cleanValue(defOf(act('words')), ['a', 'b', 'c', 'd']).length, 3); assert.equal(cleanValue(defOf(act('open')), ['x'.repeat(900)])[0].length, 280); assert.deepEqual(cleanValue(defOf(act('ranking')), ['a']), []);
});
test('résultats : parts, moyenne, ce qui reste caché jusqu’à la fin', () => {
  const rows = [row('poll', 'a', ['a']), row('poll', 'b', ['a']), row('poll', 'c', ['b'])];
  const v = viewOf(act('poll'), { run, phase: 'open', rows, me: 'c' });
  assert.deepEqual(v.rows.map(r => r.n), [2, 1, 0]); assert.equal(v.rows[0].part, 2 / 3); assert.equal(v.rows[1].mine, true); assert.equal(v.shown, true); assert.equal(v.voters, null);
  assert.equal(viewOf(act('poll', { later: true }), { run, phase: 'open', rows }).shown, false); assert.equal(viewOf(act('quiz'), { run, phase: 'open' }).shown, false); assert.equal(viewOf(act('quiz'), { run: ended, phase: 'closed' }).shown, true);
  assert.equal(viewOf(act('poll', { names: true }), { run, phase: 'open', rows }).voters[0].text, 'Oui');
  const s = viewOf(act('scale'), { run, phase: 'open', rows: [row('scale', 'a', ['2']), row('scale', 'b', ['5'])] }); assert.equal(s.average, 3.5); assert.equal(s.rows.length, 5);
  assert.equal(viewOf(act('scale'), { run, phase: 'open' }).average, null);
});
test('nuage : casse et accents fondus, un mot par personne, tout reste dans la boîte', () => {
  const words = wordsOf([{ value: ['Équipe', 'equipe'] }, { value: ['Équipe !'] }, { value: ['Équipe', 'calme'] }]);
  assert.deepEqual(words, [{ text: 'Équipe', n: 3 }, { text: 'calme', n: 1 }]); assert.equal(fold('  À revoir… ').trim(), 'a revoir');
  const many = Array.from({ length: 80 }, (_, i) => ({ text: i % 9 ? `mot ${i}` : 'un mot vraiment très long pour un nuage', n: 80 - i }));
  for (const list of [words, many, [{ text: 'W'.repeat(40), n: 1 }]]) for (const box of [{ w: 328, h: 196 }, { w: 328, h: 154 }]) {
    const placed = cloud(list, box, estimate); assert.ok(placed.length > 0);
    for (const w of placed) { const half = estimate(w.text, w.size, true) / 2; assert.ok(w.x - half >= -0.5 && w.x + half <= box.w + 0.5 && w.y > 0 && w.y < box.h, JSON.stringify(w)); }
    assert.equal(placed.some(w => w.text === list[0].text), true, 'le mot le plus donné est toujours là');
  }
  assert.deepEqual(cloud([], { w: 10, h: 10 }, estimate), []);
});
test('points et classement : la vitesse compte, seuls les quiz terminés aussi', () => {
  const quiz = defOf(act('quiz'));
  assert.equal(pointsFor(quiz, ['b'], 0), 1000); assert.equal(pointsFor(quiz, ['b'], 10), 750); assert.equal(pointsFor(quiz, ['b'], 99), 500); assert.equal(pointsFor(quiz, ['a'], 0), 0); assert.equal(pointsFor({ ...quiz, secs: 0 }, ['b'], 99), 1000);
  const q = (key, phase) => ({ key, def: quiz, run: ended, phase });
  const rows = [row('q1', 'a', ['b'], { Elapsed: 10 }), row('q1', 'b', ['b']), row('q1', 'c', ['a'], { Elapsed: 3 }), row('q2', 'a', ['b'], { Elapsed: 10 }), row('q3', 'c', ['b'])];
  const { asked, list } = rankingOf([q('q1', 'closed'), q('q2', 'closed'), q('q3', 'open'), { key: 'p', def: defOf(act('poll')), run, phase: 'closed' }], rows);
  assert.equal(asked, 2); assert.deepEqual(list.map(p => [p.voter, p.points, p.rank]), [['a', 1500, 1], ['b', 1000, 2], ['c', 0, 3]]);
  const tie = rankingOf([q('q1', 'closed')], [row('q1', 'x', ['b']), row('q1', 'y', ['b'])]).list; assert.deepEqual(tie.map(p => p.rank), [1, 1]);
});

// ---------- croisements ----------
const all = () => KINDS.map((k, i) => act(k, {}, { x: i * 400, y: 0, h: 300 }));
test('× Grist : aller-retour de chaque sorte sans perte, et l’inconnu gardé', () => {
  assert.ok(TYPES.includes('activity'));
  for (const el of [...all(), act('hologram', { later: { x: 1 } })]) assert.deepEqual(fromRow({ id: 1, ...toRow(el) }), el);
});
test('× à plusieurs : la question d’un côté, un réglage de l’autre, les deux restent', () => {
  const base = act('poll'); const out = merge(base, { ...base, text: 'Et vous ?' }, { ...base, style: { ...base.style, later: true } });
  assert.equal(out.text, 'Et vous ?'); assert.equal(out.style.later, true); assert.deepEqual(out.style.options, options);
});
test('× annuler : supprimer puis annuler rend l’activité et ses réponses ; dupliquer repart de zéro', () => {
  const s = new Store(); s.load([act('poll')]); const settings = { [runKey('poll')]: ended }; const rows = [row('poll', 'a', ['a'])];
  s.remove(['poll']); s.undo(); assert.equal(viewOf(s.get('poll'), { run: runOf(settings, 'poll'), phase: 'closed', rows }).total, 1);
  const [copy] = cloneAll([s.get('poll')]); assert.equal(runOf(settings, copy.key), null); assert.deepEqual(copy.style, s.get('poll').style);
});
test('× copier-coller, redimensionner, cadres, connecteurs', () => {
  assert.deepEqual(unpack(pack(all())).map(e => e.style), all().map(e => e.style));
  const el = act('poll', {}, { w: 360, h: 300 }); const big = resizeBox(el, 'se', { x: 720, y: 300 }, { ratio: true }); assert.equal(big.h / big.w, 300 / 360);
  assert.equal(frameOf(el, [{ key: 'f', x: -10, y: -10, w: 900, h: 900 }]).key, 'f');
  const s = new Store(); s.load([...all(), normalize({ key: 'l', type: 'line', from: 'poll', to: 'quiz' })]); s.remove(['poll']); assert.equal(s.get('l'), null);
});
test('× exports : chaque sorte se dessine à chaque phase, texte échappé, résultats cachés absents', () => {
  const get = () => null;
  const rows = [row('poll', 'a', ['a']), row('quiz', 'a', ['b']), row('words', 'a', ['<script>']), row('scale', 'a', ['4']), row('open', 'a', ['réponse secrète & <b>'])];
  const draw = (list, phase, more = {}) => toSvg(list, { get, measure: estimate, imageOf: get, cardOf: get, activityOf: el => ({ view: viewOf(el, { run, phase, rows, ranking: { asked: 1, list: [{ voter: 'a', name: '<A>', points: 1000, rank: 1 }] }, ...more }), labels: { kind: 'K', status: 'S' } }) }).svg;
  for (const phase of ['draft', 'open', 'closed']) for (const el of all()) { const svg = draw([el], phase); assert.doesNotMatch(svg, /NaN|undefined|<script|<b>|<A>/, `${el.key} ${phase}`); assert.match(svg, /On y va/); }
  assert.match(draw([act('open')], 'closed'), /secrète/); assert.doesNotMatch(draw([act('open', { later: true })], 'open'), /secrète/);
  assert.match(toSvg(all(), { get, measure: estimate, imageOf: get, cardOf: get }).svg, /On y va/, 'sans état, un aperçu de modèle');
  assert.doesNotMatch(toSvg([act('hologram')], { get, measure: estimate }).svg, /NaN|undefined/);
  const back = fromExcalidraw(toExcalidraw(all(), { get })).elements; assert.equal(back.length, KINDS.length);
});
test('mise en page : tout tient dans la hauteur annoncée, et suit la largeur', () => {
  for (const el of all()) { const d = defOf(el); const p = layoutOf(d, estimate); assert.ok(p.foot.y + p.foot.h <= p.h); for (const r of p.rows) assert.ok(r.y + r.h <= p.body.h); assert.equal(heightFor(d, estimate, WIDTH * 2), p.h * 2); }
});
test('× modèles : la réunion animée est prête à lancer', () => {
  const list = fromTemplate('meeting', k => k).filter(e => e.type === 'activity'); assert.deepEqual(new Set(list.map(e => e.style.act)), new Set(KINDS));
  for (const el of list) assert.equal(missingIn(defOf(el)), null); const frames = fromTemplate('meeting', k => k).filter(e => e.type === 'frame'); for (const el of list) assert.ok(frames.some(f => el.y + el.h <= f.y + f.h), el.text);
});

const memory = (without = []) => createMemoryPort(Object.entries(SCHEMA).filter(([t]) => !without.includes(t)).map(([t, cols]) => ({ id: t, columns: cols.map(c => [c.id, c.type]), rows: [] })));
test('× documents d’avant : sans Board_Answers, tout s’ouvre, se copie et se supprime ; la table s’ajoute seule', async () => {
  const port = memory(OPTIONAL); const model = await port.model();
  assert.equal(missingTables(model, { needed: true }).length, 0); assert.deepEqual(missingTables(model, { only: TABLES.answers }).map(a => a[1]), [TABLES.answers]);
  const boards = new Boards(port, () => 'A'); const b = await boards.create('T', [act('poll')]); const store = new Store(); const sync = new BoardSync(port, store);
  await sync.open(b, model); assert.equal(store.size, 1); assert.deepEqual(sync.answers, []);
  await sync.saveSettings({ [runKey('poll')]: run, background: 'grid' }); assert.equal(sync.board.settings[runKey('poll')].round, 1, 'un sondage lancé ailleurs ne casse pas la lecture');
  await port.createTables(model, TABLES.answers); const { id: _, ...cells } = row('poll', 'a', ['a']); await sync.write([['AddRecord', TABLES.answers, null, { Board: b.id, BoardKey: b.key, ...cells }]]);
  assert.equal(sync.answers.length, 1, 'la table créée par une autre personne est trouvée');
  const copy = await boards.duplicate((await boards.list()).find(x => x.id === b.id), 'C'); assert.deepEqual(copy.settings, { background: 'grid' });
  await boards.remove(b.id); assert.equal((await port.rows(TABLES.answers)).length, 0);
  const old = new Boards(memory(OPTIONAL), () => 'A'); await old.remove((await old.create('X')).id); assert.equal((await old.list()).length, 0);
});

test('idées : chacune est complète dans les deux langues, et ne remplace jamais ce qui est écrit', () => {
  for (const kind of KINDS.filter(k => k !== 'ranking')) for (let n = 1; n <= IDEAS; n++) for (const lang of ['fr', 'en']) {
    const idea = readIdea(kind, TEXTS[`activity.idea.${kind}.${n}`][lang]);
    const options = (idea.options ?? []).map((o, i) => ({ id: `o${i}`, text: o.text }));
    const right = (idea.options ?? []).flatMap((o, i) => (o.right ? [`o${i}`] : []));
    assert.equal(missingIn({ kind, question: idea.question, options, right }), null, `${kind} ${n} ${lang}`);
    assert.equal(right.length, kind === 'quiz' ? 1 : 0);
    if (kind === 'scale') assert.ok(idea.low && idea.high);
  }
  const blank = { kind: 'poll', question: '', options: [{ id: 'a', text: '' }], low: '', high: '' };
  assert.equal(canSuggest(blank, null), true);
  const given = { ...blank, question: 'Une idée ?' };
  assert.equal(canSuggest(given, stamp(given)), true, 'une idée en remplace une autre');
  assert.equal(canSuggest({ ...given, kind: 'words' }, stamp(given)), true, 'aussi en changeant de sorte');
  assert.equal(canSuggest({ ...given, question: 'Ma question ?' }, stamp(given)), false);
  assert.equal(canSuggest({ ...blank, low: 'Froid' }, null), false);
});
