// Les droits par tableau dans un vrai Grist (`BOARD_COMPTES=1 sh test/grist/start-grist.sh`), attaqués par l'API sous le compte de chacun : ce qui n'est pas ouvert ne se lit ni ne s'écrit, et tout se retire.
const assert = require('node:assert/strict');
const { session, sharedDoc, mail } = require('./comptes.cjs');

const step = name => process.stdout.write(`ok   ${name}\n`);
const META = ['_grist_Tables', '_grist_Tables_column', '_grist_ACLResources', '_grist_ACLRules'];

(async () => {
  const { documentModel, missingTables } = await import('../../js/grist/port.js');
  const R = await import('../../js/core/rights.js');
  const { TABLES } = await import('../../js/core/rows.js');
  const columnar = rows => ({ id: rows.map(r => r.id), ...Object.fromEntries(Object.keys(rows[0] ?? {}).filter(k => k !== 'id').map(k => [k, rows.map(r => r[k])])) });
  const [owner, ed, ann, bob, vic] = await Promise.all(['owner', 'ed', 'ann', 'bob', 'vic'].map(session));
  const doc = await sharedDoc(owner, 'Droits', { ed: 'editors', ann: 'editors', bob: 'editors', vic: 'viewers' });
  const must = async (who, actions) => { const r = await who.apply(doc, actions); assert.ok(r.ok, `${who.name} : ${r.why}`); return r.made; };
  const refused = async (who, actions, what) => { const r = await who.apply(doc, actions); assert.ok(!r.ok, `${who.name} aurait dû être refusé : ${what}`); return r.why; };
  const names = async (who, table = TABLES.boards, col = 'Name') => ((await who.rows(doc, table)) ?? []).map(r => r[col]).sort();
  const read = async (who = owner) => {
    const [t, c, resources, rules] = await Promise.all(META.map(m => who.rows(doc, m)));
    return { model: documentModel(columnar(t), columnar(c)), resources: resources ?? [], rules: rules ?? [], boards: (await who.rows(doc, TABLES.boards)) ?? [] };
  };

  // ---------- un document d'avant, avec une règle à lui ----------
  await must(owner, missingTables([], {}));
  await must(owner, [['AddTable', 'Salaires', [{ id: 'Nom', type: 'Text' }]], ['AddRecord', 'Salaires', null, { Nom: 'x' }],
    ['AddRecord', '_grist_ACLResources', 50, { tableId: 'Salaires', colIds: '*' }], ['AddRecord', '_grist_ACLRules', 50, { resource: 50, aclFormula: 'user.Access not in [OWNER]', permissionsText: '-CRUD', rulePos: 1, memo: 'à moi' }]]);
  const [b1, b2] = (await must(owner, [['BulkAddRecord', TABLES.boards, [null, null], { Name: ['Ouvert', 'Fermé'], Key: ['k1', 'k2'], BoardType: ['tableau', 'tableau'] }]]))[0];
  const fill = (id, key) => [
    ['AddRecord', TABLES.elements, null, { Board: id, BoardKey: key, Key: `e${key}`, Type: 'note', Text: `secret ${key}` }], ['AddRecord', TABLES.images, null, { Board: id, BoardKey: key, Key: `i${key}`, Data: 'x' }],
    ['AddRecord', TABLES.comments, null, { Board: id, BoardKey: key, Key: `c${key}`, Text: 'x' }], ['AddRecord', TABLES.votes, null, { Board: id, BoardKey: key, Voter: 'x' }], ['AddRecord', TABLES.live, null, { Board: id, BoardKey: key, Client: `l${key}` }],
    ['AddRecord', TABLES.answers, null, { Board: id, BoardKey: key, Voter: 'x' }], ['AddRecord', TABLES.versions, null, { Board: id, BoardKey: key, Name: 'v', Data: 'x' }]];
  await must(owner, [...fill(b1, 'k1'), ...fill(b2, 'k2')]);
  const before = await read();
  assert.equal(R.rightsState(before).state, 'off');
  assert.equal(R.rightsState(await read(ed)).state, 'off', 'un éditeur aussi voit que rien n\'est posé');

  // ---------- activer ----------
  const plan = R.plan(before);
  assert.match(await refused(ed, plan.actions, 'activer sans être propriétaire'), /owner|access rules|permission|blocked/i);
  await must(owner, plan.actions);
  const after = await read();
  assert.equal(R.rightsState(after).state, 'on');
  for (const who of [ed, vic]) assert.equal(R.rightsState(await read(who)).state, 'on', `${who.name} voit que les droits sont posés`);
  for (const table of Object.values(TABLES)) for (const who of [owner, ed]) assert.equal((await who.rows(doc, table)).length, 2, `${who.name} lit toujours ${table}`);
  assert.equal((await vic.rows(doc, TABLES.elements)).length, 2, 'un lecteur lit toujours');
  await must(ed, [['UpdateRecord', TABLES.elements, 1, { Text: 'changé' }]]);
  assert.ok(after.rules.some(r => r.memo === 'à moi'), 'la règle d\'avant est là');
  assert.equal(((await ed.rows(doc, 'Salaires')) ?? []).length, 0, 'et elle vaut toujours');
  step(`activer ne change rien pour personne (${plan.rules} règles, ${plan.columns.length} colonnes), seul un propriétaire le peut`);

  // ---------- à des personnes choisies ----------
  await must(owner, [['UpdateRecord', TABLES.boards, b2, R.writeRights({ mode: 'people', people: [{ email: mail('ann'), right: 'write' }, { email: 'Bob@Example.com', right: 'read' }, { email: mail('vic'), right: 'write' }] })]]);
  for (const table of Object.values(TABLES)) {
    assert.equal((await ed.rows(doc, table)).length, 1, `${table} : fermé à un autre éditeur`);
    assert.equal((await ann.rows(doc, table)).length, 2, `${table} : ouvert à ann`);
    assert.equal((await bob.rows(doc, table)).length, table === TABLES.versions ? 1 : 2, `${table} : lu par bob`);
  }
  const line = async table => (await owner.rows(doc, table)).find(r => (r.Board ?? r.id) === b2).id;
  for (const table of Object.values(TABLES).filter(t => t !== TABLES.boards)) {
    const id = await line(table);
    for (const who of [ed, bob, vic]) {
      if (who !== vic) await refused(who, [['UpdateRecord', table, id, { BoardKey: 'z' }]], `modifier ${table}`);
      if (who !== vic) await refused(who, [['RemoveRecord', table, id]], `supprimer ${table}`);
      if (who !== vic) await refused(who, [['AddRecord', table, null, { Board: b2, BoardKey: 'k2' }]], `ajouter à ${table}`);
    }
    await must(ann, [['UpdateRecord', table, id, { BoardKey: 'k2' }]]);
  }
  for (const who of [ed, bob]) { await refused(who, [['UpdateRecord', TABLES.boards, b2, { Name: 'pris' }]], 'renommer'); await refused(who, [['RemoveRecord', TABLES.boards, b2]], 'supprimer'); }
  await refused(ann, [['UpdateRecord', TABLES.elements, 1, { Board: b2, Text: 'x' }], ['UpdateRecord', TABLES.boards, b2, { Writers: ['L', '@editors'] }]], 'ouvrir le tableau d\'un autre');
  await refused(ed, [['UpdateRecord', TABLES.elements, 1, { Board: b2 }]], 'déplacer une note vers un tableau fermé');
  step('un tableau à des personnes choisies : lu et écrit par elles seules, dans les huit tables, adresses en capitales comprises');
  process.stdout.write(`     (lecteur du document nommé en écriture : ${(await vic.apply(doc, [['AddRecord', TABLES.elements, null, { Board: b2, BoardKey: 'k2', Key: 'v' }]])).why ?? 'accepté'})\n`);

  // ---------- par rôle ----------
  const mode = m => must(owner, [['UpdateRecord', TABLES.boards, b2, R.writeRights({ mode: m, people: [] })]]);
  await mode('read');
  assert.deepEqual([(await names(ed)).length, (await names(vic)).length], [2, 2]);
  await refused(ed, [['UpdateRecord', TABLES.elements, 2, { Text: 'x' }]], 'écrire en lecture');
  await mode('editors');
  assert.deepEqual([(await names(ed)).length, (await names(vic)).length], [2, 1]);
  await must(ed, [['UpdateRecord', TABLES.elements, 2, { Text: 'x' }]]);
  await mode('people');
  assert.deepEqual([(await names(ed)).length, (await names(vic)).length, (await names(owner)).length], [1, 1, 2]);
  step('par rôle : tous en lecture, éditeurs seulement, propriétaires seulement');

  // ---------- l'auteur ----------
  const [mine] = await must(ed, [['AddRecord', TABLES.boards, null, { Name: 'À moi', Key: 'k3', BoardType: 'tableau' }]]);
  const row = (await ed.rows(doc, TABLES.boards)).find(r => r.id === mine);
  assert.deepEqual(R.readRights(row), { mode: 'document', people: [], author: mail('ed') });
  await must(ed, fill(mine, 'k3'));
  await must(ed, [['UpdateRecord', TABLES.boards, mine, R.writeRights({ mode: 'people', people: [] })]]);
  assert.ok((await names(ed)).includes('À moi') && !(await names(ann)).includes('À moi'));
  await must(ed, [['UpdateRecord', TABLES.boards, mine, { Name: 'Toujours à moi' }]]);
  await refused(ed, [['UpdateRecord', TABLES.boards, mine, { CreatedBy: mail('ann') }]], 'changer l\'auteur');
  await refused(ed, [['AddRecord', TABLES.boards, null, { Name: 'faux', CreatedBy: mail('ann') }]], 'créer au nom d\'une autre personne');
  const live = (await ed.rows(doc, TABLES.live)).find(r => r.BoardKey === 'k3');
  assert.deepEqual([live.Access, live.Email], ['editors', mail('ed')]);
  const { Boards } = await import('../../js/grist/boards.js');
  await new Boards({ rows: table => ed.rows(doc, table), apply: actions => must(ed, actions) }, () => 'ed').remove(mine);
  assert.ok(!(await names(owner)).includes('À moi'));
  step('la personne qui crée un tableau le garde, règle ses droits, et ne peut pas en changer l\'auteur');

  // ---------- contourner ----------
  await refused(ed, [['AddTable', 'Fuite', [{ id: 'X', type: 'Any', isFormula: true, formula: 'Board_Elements.all.Text' }]]], 'lire par une formule');
  await refused(ed, [['ModifyColumn', TABLES.elements, 'BoardReaders', { formula: '["@editors"]' }]], 'réécrire une liste');
  assert.ok(!(await ed.call('GET', `/docs/${doc}/sql?q=${encodeURIComponent('select Text from Board_Elements')}`)).ok, 'ni par SQL');
  assert.ok(!(await ed.call('GET', `/docs/${doc}/download`)).ok, 'ni en téléchargeant le document');
  step('ni formule, ni SQL, ni téléchargement ne contournent');

  // ---------- retirer, reposer ----------
  await must(owner, R.unplan(await read()).actions);
  const back = await read();
  const bare = x => x.rules.map(r => [r.aclFormula, r.permissionsText, r.memo]);
  assert.deepEqual(bare(back), bare(before), 'les règles sont celles d\'avant');
  assert.deepEqual(back.resources.map(r => [r.tableId, r.colIds]), before.resources.map(r => [r.tableId, r.colIds]));
  for (const who of [owner, ed]) assert.equal(R.rightsState(await read(who)).state, 'off');
  assert.ok(!back.model.find(t => t.id === TABLES.elements).columns.some(c => c.id.startsWith('Board') && c.id !== 'Board' && c.id !== 'BoardKey'), 'les colonnes calculées sont parties');
  assert.equal((await names(ed)).length, 2, 'tout est rouvert');
  await must(owner, R.plan(back).actions);
  assert.equal((await names(ed)).length, 1, 'reposer retrouve les choix d\'avant');
  step('retirer rend le document à ses règles d\'avant ; reposer retrouve les choix');
  process.stdout.write('\nDroits : tout passe.\n');
})().catch(error => { console.error(error); process.exit(1); });
