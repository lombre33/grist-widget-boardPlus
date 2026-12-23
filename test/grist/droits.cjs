// Les droits par tableau, dans un vrai Grist et avec deux comptes (BOARD_COMPTES=1 sh test/grist/start-grist.sh) : Ana possède le document, Bob n'a que ce qu'elle lui donne.
// Les règles d'accès ont la forme de celles du partage de GFS. Avec BOARD_GFS=<dossier prototype d'une copie de GFS>, ce sont celles que GFS pose lui-même.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const lab = require('./lab.cjs');

const shots = path.join(__dirname, 'captures');
const ANA = 'ana@example.test';
const BOB = 'bob@example.test';
const until = async (what, fn, ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error(`jamais arrivé : ${what}`); await new Promise(r => { setTimeout(r, 150); }); } };
const step = name => process.stdout.write(`ok   ${name}\n`);
const LINKED = JSON.parse(fs.readFileSync(path.join(__dirname, '../../gfs.json'), 'utf8')).fichiers[0].partage.liees.map(l => l.table);

// Nos règles : deux listes d'adresses sur le tableau, recopiées par formule sur ses tables liées.
async function handMade(api, doc) {
  const there = await api.tables(doc);
  const linked = LINKED.filter(t => there.includes(t)); // une table facultative encore absente n'a pas de règle, comme chez GFS
  const list = id => ({ id, type: 'Text', isFormula: false });
  await api.actions(doc, [['AddColumn', 'Board_Boards', 'Readers', list('Readers')], ['AddColumn', 'Board_Boards', 'Writers', { ...list('Writers'), formula: 'user.Email', recalcWhen: 0 }], // qui crée un tableau y écrit
    ...linked.flatMap(t => ['Readers', 'Writers'].map(id => ['AddColumn', t, id, { type: 'Text', isFormula: true, formula: `$Board.${id}` }]))]);
  let ref = 0;
  const rules = ['Board_Boards', ...linked].flatMap(t => {
    ref--;
    const rule = (aclFormula, permissionsText) => ['AddRecord', '_grist_ACLRules', null, { resource: ref, aclFormula, permissionsText }];
    return [['AddRecord', '_grist_ACLResources', ref, { tableId: t, colIds: '*' }], rule('user.Access == OWNER', 'all'), rule('user.Email in rec.Writers and user.Email in newRec.Writers', '+RUD'), rule('user.Email in rec.Readers', '+R'),
      rule(t === 'Board_Boards' ? 'user.Access in [EDITOR]' : 'user.Email in newRec.Writers', '+C'), rule('', 'none')];
  });
  await api.actions(doc, rules);
  return (id, right) => api.actions(doc, [['UpdateRecord', 'Board_Boards', id, { Readers: right === 'aucun' ? '' : BOB, Writers: right === 'ecriture' ? BOB : '' }]]);
}
// Celles de GFS, posées par son propre code.
async function byGfs(api, doc, root) {
  const load = f => import(pathToFileURL(path.join(root, 'js', f)).href);
  const [m, { filesColumns }] = [await load('sharing/sharing-model.js'), await load('files/gfs-files.js')];
  const rows = async t => (await api.table(doc, t)).map(r => ({ id: r.id, ...r.fields }));
  const [resources, rules, tables, columns] = [await rows('_grist_ACLResources'), await rows('_grist_ACLRules'), await rows('_grist_Tables'), await rows('_grist_Tables_column')];
  const plan = m.planSharing({ resources, rules, tables, columns }, filesColumns(), m.targetsOf([JSON.parse(fs.readFileSync(path.join(__dirname, '../../gfs.json'), 'utf8'))]));
  assert.ok(plan.ok, plan.reason);
  await api.actions(doc, plan.actions);
  const target = id => `board:${id}`;
  const drop = async test => { const ids = (await rows(m.SHARES_TABLE)).filter(test).map(r => r.id); if (ids.length) await api.actions(doc, [['BulkRemoveRecord', m.SHARES_TABLE, ids]]); };
  await drop(() => true); // l'activation laisse les tableaux déjà là ouverts à tous
  return async (id, right) => { await drop(r => r.Target === target(id)); if (right !== 'aucun') await api.actions(doc, [['AddRecord', m.SHARES_TABLE, null, m.shareRecord({ target: target(id), who: BOB, right })]]); };
}

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const A = await lab.demarrer({ largeur: 1300, hauteur: 800, compte: ANA });
  const B = await lab.demarrer({ largeur: 1300, hauteur: 800, compte: BOB });
  const { page } = B;
  try {
    const { SCHEMA } = await import(pathToFileURL(path.join(__dirname, '../../js/core/rows.js')).href);
    const table = id => ['AddTable', id, SCHEMA[id].map(c => ({ ...c, isFormula: false }))];
    const doc = await lab.creerDocument(A, { nom: 'Droits', tables: [{ id: 'Actions', colonnes: [{ id: 'Titre', type: 'Text', isFormula: false }] }] });
    const { api } = doc;
    const access = role => api.appeler(`/docs/${doc.id}/access`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ delta: { users: { [BOB]: role } } }) });
    await api.actions(doc.id, Object.keys(SCHEMA).filter(id => id !== 'Board_Answers').map(table));
    const names = ['À lire', 'À écrire', 'Fermé'];
    const [ids] = await api.actions(doc.id, [['BulkAddRecord', 'Board_Boards', [null, null, null], { Name: names, Key: ['k1', 'k2', 'k3'], BoardType: names.map(() => 'tableau'), Settings: names.map(() => '{}') }]]);
    const own = i => ({ Board: ids[i], BoardKey: `k${i + 1}` });
    await api.actions(doc.id, ids.flatMap((id, i) => [['AddRecord', 'Board_Elements', null, { ...own(i), Key: `n${i + 1}`, Type: 'note', Text: `note ${i + 1}`, X: 0, Y: 0, W: 160, H: 160, Style: '{}' }], ['AddRecord', 'Board_Versions', null, { ...own(i), Name: `v${i + 1}`, Count: 1, Data: '[]' }]]));

    // ---------- le document entier en lecture, sans aucune règle
    B.widget = A.widget;
    await access('viewers');
    let f = await lab.ouvrir(B, doc);
    const board = name => f.locator('.bp-board', { hasText: name }).locator('.bp-board-open');
    const status = want => until(`l'état ${want}`, () => f.locator(`.bp-save[data-state="${want}"]`).count(), 40000);
    const told = text => until(`« ${text} »`, async () => (await f.locator('body').innerText()).replace(/[\u00a0\u202f]/g, ' ').includes(text), 40000);
    await f.locator('.bp-board').first().waitFor();
    assert.equal(await f.locator('[data-id="new"]').getAttribute('aria-disabled'), 'true');
    const done = await api.actionsFaites(doc.id);
    await page.reload(); f = await lab.ouvrir(B, doc); await f.locator('.bp-board').first().waitFor();
    assert.deepEqual(await api.actionsFaites(doc.id), done, 'demander ses droits n\'écrit rien');
    step('document en lecture seule : l\'accueil le dit avant le premier geste, sans rien écrire');

    // ---------- des droits par tableau
    await access('editors');
    const give = process.env.BOARD_GFS ? await byGfs(api, doc.id, process.env.BOARD_GFS) : await handMade(api, doc.id);
    const [read, write, shut] = ids;
    await give(read, 'lecture'); await give(write, 'ecriture'); await give(shut, 'aucun');
    f = await lab.ouvrir(B, doc);
    await board(names[0]).waitFor();
    assert.deepEqual(await f.locator('.bp-board b').allInnerTexts().then(l => l.sort()), [names[0], names[1]].sort());
    step('l\'accueil ne montre que les tableaux ouverts à la personne');

    await board(names[0]).click(); await f.locator('.bp-node').waitFor(); await status('readonly');
    await f.locator('[data-id="home"]').first().click(); await board(names[1]).waitFor();
    assert.equal(await f.locator('[data-id="new"]').getAttribute('aria-disabled'), null);
    await board(names[1]).click(); await f.locator('.bp-node', { hasText: 'note 2' }).waitFor(); await page.waitForTimeout(1500);
    await status('saved');
    assert.equal(await f.locator('[data-id="tool-note"]').getAttribute('aria-disabled'), null);
    step('la lecture seule d\'un tableau s\'arrête quand on le quitte : le suivant s\'écrit');

    const write1 = async text => { await page.keyboard.press('n'); const s = await f.locator('.bp-stage').boundingBox(); await page.mouse.click(s.x + s.width / 2, s.y + 120); await page.keyboard.type(text); await page.keyboard.press('Escape'); };
    const texts = async () => (await api.table(doc.id, 'Board_Elements')).map(r => r.fields.Text);
    await f.locator('.bp-stage').focus();
    await write1('de Bob'); await until('la note de Bob dans Grist', async () => (await texts()).includes('de Bob'));
    await give(write, 'lecture');
    await status('readonly'); step('un droit d\'écrire retiré se voit sans attendre un geste');
    await give(write, 'ecriture');
    await told('Vous pouvez maintenant modifier ce tableau.'); await status('saved');
    await f.locator('.bp-stage').focus(); await write1('encore Bob'); await until('la seconde note', async () => (await texts()).includes('encore Bob'));
    step('un droit rendu se voit seul, et l\'on écrit aussitôt');

    // Un geste fait juste après le retrait : gardé à l'écran, il part quand le droit revient.
    await give(write, 'lecture'); await write1('en attente'); await status('readonly');
    assert.ok(!(await texts()).includes('en attente'));
    await give(write, 'ecriture'); await until('le geste gardé, enregistré', async () => (await texts()).includes('en attente'), 40000);
    step('un geste refusé reste à l\'écran et part quand le droit revient');

    await give(write, 'aucun');
    await told('Ce tableau n\'est plus accessible : il a été supprimé, ou son accès vous a été retiré.');
    await board(names[0]).waitFor(); await page.screenshot({ path: path.join(shots, 'droits-retire.png') });
    assert.equal(await board(names[1]).count(), 0); assert.equal((await texts()).filter(x => /Bob|attente|note 2/.test(x)).length, 4, 'rien n\'est effacé');
    step('un accès perdu se dit comme tel, et rien n\'est effacé dans Grist');

    await f.locator('[data-id="new"]').click(); await f.locator('.bp-hint').waitFor(); await write1('chez Bob');
    await until('le tableau de Bob', async () => (await texts()).includes('chez Bob')); step('Bob crée son tableau à côté de ceux qu\'il ne fait que lire');

    if (process.env.BOARD_GFS) {
      await f.locator('[data-id="board"], [data-id="name"]').first().click(); await f.getByRole('menuitem', { name: 'Versions' }).click();
      await told('Les versions ne suivent pas le partage'); await page.screenshot({ path: path.join(shots, 'droits-versions.png') }); step('la fenêtre des versions dit qui peut les lire');
      // Ce que GFS seul peut fermer : noté, pas exigé. Voir GFS-ETAT.md.
      await api.actions(doc.id, [table('Board_Answers'), ['AddRecord', 'Board_Answers', null, { ...own(2), Answer: 'réponse' }]]);
      const bob = lab.api(page);
      for (const t of ['Board_Versions', 'Board_Answers']) process.stdout.write(`note ${t} : Bob lit ${(await bob.table(doc.id, t)).filter(r => r.fields.Board === shut).length} ligne(s) du tableau fermé\n`);
    }
    assert.deepEqual(B.violations, []);
    step('aucune erreur de page, aucune violation de la politique de sécurité');
  } catch (error) { await page.screenshot({ path: path.join(shots, 'rate.png') }).catch(() => {}); process.stdout.write(`RATÉ ${error.stack}\n${B.violations.join('\n')}\n`); process.exitCode = 1; }
  await A.fermer(); await B.fermer();
})();
