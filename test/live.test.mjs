// À plusieurs : deux tableaux ouverts sur le même document en mémoire, avec la vraie synchronisation et la vraie présence, sans navigateur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryPort } from '../js/grist/memory.js';
import { BoardSync } from '../js/grist/sync.js';
import { Live } from '../js/grist/live.js';
import { Store } from '../js/core/store.js';
import { normalize } from '../js/core/model.js';
import { SCHEMA, TABLES } from '../js/core/rows.js';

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
