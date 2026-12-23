// À plusieurs : deux tableaux ouverts sur le même document en mémoire, avec la vraie synchronisation et la vraie présence, sans navigateur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryPort } from '../js/grist/memory.js';
import { BoardSync } from '../js/grist/sync.js';
import { Live, PACE } from '../js/grist/live.js';
import { Store } from '../js/core/store.js';
import { normalize } from '../js/core/model.js';
import { SCHEMA, TABLES, unguarded } from '../js/core/rows.js';

globalThis.document ??= { hidden: false };
const wait = ms => new Promise(r => { setTimeout(r, ms); });
const until = async (fn, ms = 3000) => { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return Date.now() - t; await wait(5); } throw new Error('trop long'); };
async function person(port, board, name) {
  const store = new Store();
  const sync = new BoardSync(port, store);
  let owed = 0;
  sync.onOwed = () => { owed++; };
  const live = new Live({ port, sync, me: { name, email: '' }, state: () => ({ c: null, s: [] }), onPeers: () => {}, onIdentity: () => {}, onDenied: e => { throw e; } });
  sync.stamp = () => live.stamp();
  await sync.open({ ...board, settings: {} }, await port.model());
  await live.start(board.id);
  return { store, sync, live, owed: () => owed };
}
test('une écriture arrive chez l\'autre en moins d\'une demi-seconde, l\'annonce part avec elle, et seul on n\'annonce rien', async () => {
  const port = createMemoryPort(Object.entries(SCHEMA).map(([id, cols]) => ({ id, columns: cols.map(c => [c.id, c.type]), rows: [] })));
  const [id] = await port.apply([['AddRecord', TABLES.boards, null, { Name: 'x', Key: 'k', Settings: '{}' }]]);
  const sent = [];
  const apply = port.apply.bind(port);
  port.apply = actions => { sent.push(actions.map(a => `${a[0]} ${a[1]}`)); return apply(actions); };
  const A = await person(port, { id, key: 'k', name: 'x' }, 'Ana');
  assert.equal(A.live.stamp(), null, 'seule');
  const B = await person(port, { id, key: 'k', name: 'x' }, 'Bob');
  try {
    await until(() => A.live.peers.length === 1 && B.live.peers.length === 1, 5000);
    A.store.add(normalize({ key: 'n', type: 'note', text: 'Bonjour' }));
    sent.length = 0;
    await A.sync.push();
    assert.deepEqual(sent.find(s => s.some(x => x.includes('Board_Elements'))), ['BulkAddRecord Board_Elements', 'UpdateRecord Board_Boards', 'UpdateRecord Board_Live']);
    assert.ok(await until(() => B.store.has('n')) < 500);
    await wait(300);
    // Au même instant, dans la même note.
    A.store.set('n', { text: 'Bonjour Ana' }); B.store.set('n', { text: 'Bob, Bonjour' });
    await Promise.all([A.sync.push(), B.sync.push()]);
    await until(() => A.owed() + B.owed() > 0);
    await Promise.all([A.sync.push(), B.sync.push()]);
    await until(() => [A, B].every(p => p.store.get('n').text === 'Bob, Bonjour Ana'));
  } finally { await A.live.stop(); await B.live.stop(); }
});

test('droits : un refus fait taire la présence, un droit rendu se redemande et se dit, et une lecture seule sûre ne redemande rien', async () => {
  const port = createMemoryPort(Object.entries(SCHEMA).map(([id, cols]) => ({ id, columns: cols.map(c => [c.id, c.type]), rows: [] })));
  const [id] = await port.apply([['AddRecord', TABLES.boards, null, { Name: 'x', Key: 'k', Settings: '{}' }]]);
  let open = false;
  let asked = 0;
  let may = true;
  const said = [];
  const apply = port.apply.bind(port);
  port.apply = actions => { if (actions[0][0] === 'AddRecord') asked++; return open ? apply(actions) : Promise.reject(new Error('Blocked by row create access rules')); };
  const live = new Live({ port, sync: { cost: 0, pull: async () => {} }, me: { name: 'Bob' }, state: () => ({}), onPeers: () => {}, onIdentity: () => {}, onDenied: () => { said.push('refus'); return true; }, onGranted: () => said.push('droit'), mayAsk: () => may });
  const real = Date.now;
  let ahead = 0;
  Date.now = () => real() + ahead;
  try {
    await live.start(id);
    assert.deepEqual(said, ['refus']);
    await wait(300); assert.equal(asked, 1, 'pas à chaque battement');
    may = false; ahead += PACE.ask + 1000; await wait(PACE.alone + 100); assert.equal(asked, 1);
    may = true; open = true; await until(() => said.includes('droit'), 5000);
    assert.equal(asked, 2);
    open = false; ahead += PACE.beat + 1000; await until(() => said.length === 3, 5000);
    assert.deepEqual(said, ['refus', 'droit', 'refus'], 'un droit retiré se voit au battement suivant');
    open = true; ahead += PACE.ask + 1000; await until(() => said.length === 4, 5000);
    assert.equal(said[3], 'droit'); assert.equal(asked, 2, 'la même ligne sert encore');
    live.refused(); ahead += PACE.ask + 1000; await until(() => said.length === 5, 5000);
    assert.equal((await port.rows(TABLES.live)).length, 1);
  } finally { Date.now = real; open = true; await live.stop(); }
});
test('partage de la suite : une table sans ses colonnes d\'aide n\'est pas protégée, absente non plus ; sans partage, rien à dire', () => {
  const t = (id, ...cols) => ({ id, columns: cols.map(c => ({ id: c })) });
  assert.equal(unguarded([t(TABLES.boards, 'Name'), t(TABLES.versions, 'Data')], TABLES.versions), false);
  for (const mark of ['GFS_Writers', 'GFS_Ecrivains']) {
    const boards = t(TABLES.boards, 'Name', mark);
    assert.equal(unguarded([boards, t(TABLES.versions, 'Data')], TABLES.versions), true);
    assert.equal(unguarded([boards], TABLES.answers), true);
    assert.equal(unguarded([boards, t(TABLES.answers, mark)], TABLES.answers), false);
  }
});
