// Travailler ensemble dans un vrai Grist : deux fenêtres tapent au vrai clavier dans la même note, au même moment ; rien ne se perd, chaque curseur reste à sa place, et le délai se mesure.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const lab = require('./lab.cjs');

const shots = path.join(__dirname, 'captures');
const wait = ms => new Promise(r => { setTimeout(r, ms); });
const until = async (what, fn, ms = 12000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error(`jamais arrivé : ${what}`); await wait(20); } };
const step = name => process.stdout.write(`ok   ${name}\n`);

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const L = await lab.demarrer({ largeur: 1300, hauteur: 800 });
  const { page } = L;
  const origin = new URL(L.widget).origin;
  const { toRow } = await import('../../js/core/rows.js');
  const { missingTables } = await import('../../js/grist/port.js');
  const { normalize } = await import('../../js/core/model.js');
  let texts = async () => [];
  try {
    const doc = await lab.creerDocument(L, { nom: 'Ensemble', tables: [{ id: 'Actions', colonnes: [{ id: 'Titre', type: 'Text', isFormula: false }] }] });
    const { api } = doc;
    await api.actions(doc.id, missingTables([], {}));
    const [board] = await api.actions(doc.id, [['AddRecord', 'Board_Boards', null, { Name: 'Ensemble', Key: 'k1', BoardType: 'tableau' }]]);
    await api.actions(doc.id, [['AddRecord', 'Board_Elements', null, { Board: board, BoardKey: 'k1', ...toRow(normalize({ key: 'n1', type: 'note', x: 0, y: 0, w: 420, h: 300, text: 'debut fin' })) }]]);
    const f = await lab.ouvrir(L, doc);
    await f.click('.bp-board-open');
    const second = await L.contexte.newPage();
    await second.goto(`${lab.GRIST}/o/docs/${doc.id}/x/p/${doc.vue}`);
    const g = await until('le cadre du widget', () => second.frames().find(x => x.url().startsWith(origin)));
    await g.click('.bp-board-open');
    for (const x of [f, g]) { await x.waitForSelector('.bp-node[data-key="n1"]'); await until('l\'autre personne', () => x.locator('.bp-avatar').count()); }
    texts = () => Promise.all([f, g].map(x => x.locator('.bp-node[data-key="n1"] .bp-text').innerText()));

    // Le délai : une fenêtre tape un mot, on attend qu'il se voie dans l'autre. Dix fois.
    const edit = async (p, x, key) => { await p.bringToFront(); const b = await x.locator('.bp-node[data-key="n1"]').boundingBox(); await p.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2); await x.waitForSelector('.bp-editing'); await p.keyboard.press(key); };
    await edit(second, g, 'Control+End');
    const delays = [];
    for (let i = 0; i < 10; i++) {
      await second.keyboard.type(` ${i}`);
      const t0 = Date.now();
      await until('le mot', async () => (await f.locator('.bp-node[data-key="n1"] .bp-text').innerText()).endsWith(` ${i}`));
      delays.push(Date.now() - t0);
      await wait(130);
    }
    delays.sort((a, b) => a - b);
    step(`un mot tapé se voit chez l'autre en ${delays[5]} ms (médiane de dix, de ${delays[0]} à ${delays[9]} ms)`);

    // Tous les deux au clavier, dans la même note : l'un au début, l'autre à la fin.
    await edit(page, f, 'Control+Home');
    const [mine, theirs] = ['Ana ecrit au debut pendant que ', ' et Bob ecrit a la fin sans attendre personne'];
    await Promise.all([page.keyboard.type(mine, { delay: 45 }), second.keyboard.type(theirs, { delay: 38 })]);
    const whole = `${mine}debut fin 0 1 2 3 4 5 6 7 8 9${theirs}`;
    await until('le même texte partout', async () => (await texts()).every(t => t === whole));
    await until('le texte dans Grist', async () => (await api.table(doc.id, 'Board_Elements')).find(r => r.fields.Key === 'n1').fields.Text === whole);
    await page.screenshot({ path: path.join(shots, 'ensemble.png') });
    step('deux personnes tapent en même temps dans la même note : tout y est, dans l\'ordre, et chaque curseur est resté à sa place');

    // Annuler défait sa propre frappe, pas celle de l'autre.
    await page.bringToFront();
    await page.keyboard.press('Escape');
    await page.keyboard.press('Control+z');
    await until('l\'annulation', async () => (await texts()).every(t => t === whole.slice(mine.length)));
    step('annuler retire ce que l\'on a tapé soi-même, et laisse le reste');
    // Un déplacement se voit chez l'autre pendant le geste, sans attendre qu'il finisse.
    await second.bringToFront();
    await second.keyboard.press('Escape');
    const place = x => x.locator('.bp-node[data-key="n1"]').evaluate(e => e.style.transform);
    const from = await place(f);
    const b = await g.locator('.bp-node[data-key="n1"]').boundingBox();
    await second.mouse.move(b.x + 40, b.y + b.height - 20);
    await second.mouse.down();
    let during = false;
    for (let i = 1; i <= 25; i++) { await second.mouse.move(b.x + 40 + i * 6, b.y + b.height - 20); await wait(40); during ||= (await place(f)) !== from; }
    await second.mouse.up();
    const t0 = Date.now();
    await until('le déplacement', async () => (await place(f)) === (await place(g)));
    assert.ok(during, 'vu pendant le geste');
    step(`un déplacement se voit pendant le geste ; sa fin arrive en ${Date.now() - t0} ms`);
    assert.deepEqual(L.violations, []);
  } catch (error) { process.stdout.write(`RATÉ ${error.stack}\n${JSON.stringify(await texts().catch(() => []))}\n${L.violations.join('\n')}\n`); await page.screenshot({ path: path.join(shots, 'rate-ensemble.png') }).catch(() => {}); process.exitCode = 1; }
  await L.fermer();
})();
