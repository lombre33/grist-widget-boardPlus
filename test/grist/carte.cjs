// La carte mentale dans un vrai Grist : le modèle, un enfant ajouté au clic, ce que les lignes portent, puis la page rouverte.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const lab = require('./lab.cjs');

const shots = path.join(__dirname, 'captures');
const until = async (what, fn, ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error(`jamais arrivé : ${what}`); await new Promise(r => { setTimeout(r, 150); }); } };
const step = name => process.stdout.write(`ok   ${name}\n`);

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const L = await lab.demarrer({ largeur: 1300, hauteur: 800 });
  const { page } = L;
  try {
    const doc = await lab.creerDocument(L, { nom: 'Carte', tables: [{ id: 'Actions', colonnes: [{ id: 'Titre', type: 'Text', isFormula: false }] }] });
    let f = await lab.ouvrir(L, doc);
    await f.locator('button:visible', { hasText: 'Carte mentale' }).first().click();
    await f.getByRole('button', { name: 'Créer les tables' }).click();
    const topic = text => f.locator('.bp-node[data-type="shape"]', { hasText: text });
    await topic('Idée 1').waitFor(); await page.waitForTimeout(500);
    await topic('Idée 1').click();
    await f.locator('.bp-add:visible').first().click();
    await page.keyboard.type('Enfant'); await page.keyboard.press('Escape');
    const rows = async () => (await doc.api.table(doc.id, 'Board_Elements')).map(r => r.fields);
    const child = await until('l\'enfant dans Grist', async () => (await rows()).find(r => r.Text === 'Enfant'));
    const all = await rows();
    const idea = all.find(r => r.Text === 'Idée 1');
    for (const c of ['X', 'Y', 'W', 'H']) assert.equal(typeof child[c], 'number', c);
    assert.ok(child.W > child.H && child.X >= idea.X + idea.W && Math.abs(child.Y + child.H / 2 - idea.Y - idea.H / 2) < 2, JSON.stringify([idea, child]));
    assert.ok(all.some(r => r.Type === 'line' && r.FromKey === idea.Key && r.ToKey === child.Key), 'relié');
    step('modèle, puis « + » : l\'enfant est écrit en entier, en face de son parent, avec son trait');
    const where = () => f.evaluate(() => document.querySelector('.bp-world').style.transform);
    const [before, s] = [await where(), await f.locator('.bp-stage').boundingBox()];
    await page.mouse.move(s.x + s.width / 2, s.y + s.height - 60); await page.mouse.down({ button: 'middle' }); await page.mouse.move(s.x + s.width / 2 + 40, s.y + s.height - 90, { steps: 4 }); await page.mouse.up({ button: 'middle' });
    assert.notEqual(await where(), before); step('la molette appuyée déplace toujours le tableau');
    await page.screenshot({ path: path.join(shots, 'carte-enfant.png') });
    await until('l\'état « Enregistré »', () => f.locator('.bp-save[data-state="saved"]').count());
    f = await lab.ouvrir(L, doc);
    await f.locator('.bp-board').first().click(); await topic('Enfant').waitFor();
    // L'œil : la branche se cache dans les lignes, reste cachée à la réouverture, et revient telle quelle.
    await topic('Idée 1').click(); await page.keyboard.press('Control+Shift+H');
    await until('la branche cachée dans Grist', async () => { const r = await rows(); return JSON.parse(r.find(x => x.Text === 'Idée 1').Style).hidden === true && JSON.parse(r.find(x => x.Text === 'Enfant').Style).hidden === idea.Key; });
    await until('l\'état « Enregistré »', () => f.locator('.bp-save[data-state="saved"]').count());
    f = await lab.ouvrir(L, doc); await f.locator('.bp-board').first().click(); await topic('Idée 2').waitFor();
    assert.equal(await topic('Enfant').isVisible(), false);
    await f.click('.bp-zoom [data-id="hidden"]'); await f.locator('.bp-menu-item', { hasText: 'Idée 1' }).click(); await topic('Enfant').waitFor();
    await until('la branche revenue dans Grist', async () => (await rows()).every(r => !(JSON.parse(r.Style || '{}').hidden)));
    step('caché, rouvert, réaffiché : les lignes de Grist suivent');
    assert.equal(await f.locator('.bp-node[data-type="line"]').count(), 5);
    assert.equal(await f.evaluate(() => [...document.querySelectorAll('.bp-stage [d]')].filter(n => /NaN/.test(n.getAttribute('d'))).length), 0);
    step('la page rouverte rend la même carte');
    assert.deepEqual(L.violations, []);
  } catch (error) { await page.screenshot({ path: path.join(shots, 'rate-carte.png') }).catch(() => {}); process.stdout.write(`RATÉ ${error.stack}\n${L.violations.join('\n')}\n`); process.exitCode = 1; }
  await L.fermer();
})();
