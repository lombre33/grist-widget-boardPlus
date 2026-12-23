// Sondages et quiz dans un vrai Grist : un document créé avant eux s'ouvre et reçoit la table des réponses avec accord ; deux fenêtres se répondent ; la lecture seule se dit.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const lab = require('./lab.cjs');

const shots = path.join(__dirname, 'captures');
const until = async (what, fn, ms = 12000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error(`jamais arrivé : ${what}`); await new Promise(r => { setTimeout(r, 150); }); } };
const step = name => process.stdout.write(`ok   ${name}\n`);

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const L = await lab.demarrer({ largeur: 1300, hauteur: 800 });
  const { page } = L;
  const origin = new URL(L.widget).origin;
  const { toRow } = await import('../../js/core/rows.js');
  const { missingTables } = await import('../../js/grist/port.js');
  const { normalize } = await import('../../js/core/model.js');
  const frameOf = p => until('le cadre du widget', () => p.frames().find(f => f.url().startsWith(origin)));
  try {
    // Le document tel que la 0.2.0 le laissait : six tables, un tableau, une note.
    const doc = await lab.creerDocument(L, { nom: 'Avant', tables: [{ id: 'Actions', colonnes: [{ id: 'Titre', type: 'Text', isFormula: false }] }] });
    const { api } = doc;
    await api.actions(doc.id, missingTables([], { needed: true }));
    const [board] = await api.actions(doc.id, [['AddRecord', 'Board_Boards', null, { Name: 'Avant', Key: 'k1', BoardType: 'tableau' }]]);
    await api.actions(doc.id, [['AddRecord', 'Board_Elements', null, { Board: board, BoardKey: 'k1', ...toRow(normalize({ key: 'n1', type: 'note', x: 0, y: 500, text: 'Ancienne note' })) }]]);
    const f = await lab.ouvrir(L, doc);
    await f.click('.bp-board-open');
    await f.waitForSelector('.bp-node[data-type="note"]');
    assert.ok(!(await api.tables(doc.id)).includes('Board_Answers'));
    step('un document d\'avant s\'ouvre sans rien demander');

    await f.click('[data-id="tool-activity"]');
    await f.click('#bp-activity [data-kind="quiz"]');
    await f.locator('#bp-activity textarea').fill('Capitale de l\'Italie ?');
    for (const [i, text] of ['Milan', 'Rome', 'Turin'].entries()) await f.locator('.bp-act-option input[type="text"]').nth(i).fill(text);
    await f.locator('.bp-act-option input[type="checkbox"]').nth(1).check();
    await f.locator('#bp-activity [data-name="secs"] input[value="60"]').check();
    await f.click('#bp-activity .pp-modal-primary');
    await f.click('.bp-act [data-id="launch"]');
    await f.getByRole('button', { name: 'Créer les tables' }).click();
    await f.waitForSelector('.bp-act[data-phase="open"]');
    assert.ok((await api.tables(doc.id)).includes('Board_Answers'));
    const quiz = (await until('le quiz dans Grist', async () => (await api.table(doc.id, 'Board_Elements')).find(r => r.fields.Type === 'activity'))).fields;
    step('lancer un quiz ajoute la table des réponses, avec accord');

    const second = await L.contexte.newPage();
    await second.goto(`${lab.GRIST}/o/docs/${doc.id}/x/p/${doc.vue}`);
    const g = await frameOf(second);
    await g.click('.bp-board-open');
    await g.waitForSelector('.bp-act[data-phase="open"]');
    await second.bringToFront();
    await g.locator('button.bp-act-row').nth(1).click();
    const answer = await until('la réponse dans Grist', async () => (await api.table(doc.id, 'Board_Answers'))[0]);
    assert.equal(answer.fields.Answer, 'Rome');
    assert.equal(answer.fields.Board, board);
    assert.equal(answer.fields.Element, quiz.Key);
    assert.ok(answer.fields.Voter && answer.fields.Name, 'signée');
    const other = { ...answer.fields, Voter: 'autre@example.test', Name: 'Autre', Value: JSON.stringify([JSON.parse(quiz.Style).options[0].id]), Answer: 'Milan', Elapsed: 5 };
    await api.actions(doc.id, [['AddRecord', 'Board_Answers', null, other]]);
    await page.bringToFront();
    await until('les deux réponses dans la première fenêtre', async () => /2 participants/.test(await f.locator('.bp-act-status').innerText()), 20000);
    assert.equal(await f.locator('.bp-act-right').count(), 0);
    const t0 = Date.now();
    await f.click('[data-id="finish"]');
    await second.bringToFront();
    await g.waitForSelector('.bp-act-right');
    step(`deux fenêtres : la réponse arrive, et la solution s'affiche chez l'autre (${Date.now() - t0} ms)`);
    assert.match(await g.locator('.bp-act-status').innerText(), /Bonne réponse, \+\d+ · 2 participants/);
    await second.screenshot({ path: path.join(shots, 'quiz.png') });
    await second.close();

    await page.bringToFront();
    await f.click('.bp-act [data-id="launch"]');
    await f.getByRole('button', { name: 'Relancer' }).last().click();
    await f.waitForSelector('.bp-act[data-phase="open"]');
    assert.match(await f.locator('.bp-act-status').innerText(), /^0 /);
    assert.equal((await api.table(doc.id, 'Board_Answers')).length, 2, 'les réponses de la première manche restent dans la table');
    await f.locator('button.bp-act-row').first().click();
    await until('la seconde manche', async () => (await api.table(doc.id, 'Board_Answers')).some(r => r.fields.Round === 2 && r.fields.Answer === 'Milan'));
    step('relancer ouvre une manche neuve et garde la première');

    await api.appeler(`/docs/${doc.id}/access`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ delta: { users: { 'lecture@example.test': 'viewers' } } }) });
    await page.goto(`${lab.GRIST}/o/docs/${doc.id}/x/p/${doc.vue}?aclAsUser_=lecture@example.test`);
    const r = await frameOf(page);
    await r.click('.bp-board-open');
    await until('la lecture seule dite', () => r.locator('.bp-save[data-state="readonly"]').count());
    await until('les réponses grisées', () => r.locator('button.bp-act-row[aria-disabled="true"]').count());
    await r.locator('button.bp-act-row').first().click({ force: true });
    assert.match(await r.locator('.bp-toast').last().innerText(), /pas le modifier/);
    step('en lecture seule : la question se lit, répondre dit pourquoi c\'est impossible');
    assert.deepEqual(L.violations, []);
  } catch (error) { await page.screenshot({ path: path.join(shots, 'rate-activity.png') }).catch(() => {}); process.stdout.write(`RATÉ ${error.stack}\n${L.violations.join('\n')}\n`); process.exitCode = 1; }
  await L.fermer();
})();
