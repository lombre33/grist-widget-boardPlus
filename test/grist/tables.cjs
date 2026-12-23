// Une table et un kanban vivants dans un vrai Grist : la case corrigée, la ligne ajoutée et la carte glissée s'écrivent dans la table de la personne ; ce qui y change ailleurs se voit. Et la table libre se relit à l'identique.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const lab = require('./lab.cjs');

const shots = path.join(__dirname, 'captures');
const until = async (what, fn, ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error(`jamais arrivé : ${what}`); await new Promise(r => { setTimeout(r, 150); }); } };
const step = name => process.stdout.write(`ok   ${name}\n`);
const COLUMNS = [{ id: 'Titre', type: 'Text', isFormula: false }, { id: 'Statut', type: 'Choice', isFormula: false, widgetOptions: { choices: ['À faire', 'En cours', 'Fait'], choiceOptions: { Fait: { fillColor: '#C4FFCC' } } } }, { id: 'Heures', type: 'Numeric', isFormula: false }, { id: 'Echeance', type: 'Date', isFormula: false }, { id: 'Double', type: 'Numeric', isFormula: true, formula: '$Heures * 2' }];

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const L = await lab.demarrer({ largeur: 1300, hauteur: 800 });
  const { page } = L;
  try {
    const doc = await lab.creerDocument(L, { nom: 'Tables', tables: [{ id: 'Actions', colonnes: COLUMNS }] });
    let f = await lab.ouvrir(L, doc);
    await f.locator('button:visible', { hasText: 'Carte mentale' }).first().click();
    await f.getByRole('button', { name: 'Créer les tables' }).click();
    await f.locator('.bp-node').first().waitFor();
    await page.keyboard.press('Control+a'); await page.keyboard.press('Delete');
    const rows = async () => (await doc.api.table(doc.id, 'Actions')).map(r => ({ id: r.id, ...r.fields }));
    const insert = async (name, node) => { await f.locator('.bp-stage').focus(); await page.keyboard.press('Escape'); await page.keyboard.press('i'); await f.getByRole('tab', { name, exact: true }).click(); await f.locator('#bp-insert select').first().selectOption('Actions'); await page.waitForTimeout(150); await f.locator('.bp-insert-main .gf-btn-primary').click(); await f.locator(node).first().waitFor(); await page.waitForTimeout(300); await page.keyboard.press('Shift+Digit1'); await page.waitForTimeout(500); };
    await insert('Table', '.bp-live .bp-tab-add');
    for (const title of ['Livret', 'Badges']) { await f.locator('.bp-tab-add').click(); await f.locator('.bp-tab-input').waitFor(); await page.keyboard.type(title); await page.keyboard.press('Enter'); await until(title, async () => (await rows()).some(r => r.Titre === title)); await page.waitForTimeout(300); }
    const at = (r, c) => f.locator('.bp-live .bp-tab-row:not(.bp-tab-head)').nth(r).locator('.bp-tab-cell').nth(c);
    await at(0, 2).dblclick(); await page.keyboard.type('2,5'); await page.keyboard.press('Enter');
    await until('le nombre et sa formule', async () => (await rows())[0].Heures === 2.5 && await at(0, 4).innerText() === '5');
    await at(0, 3).dblclick(); await f.locator('input.bp-tab-input[type="date"]').fill('2026-12-24'); await page.keyboard.press('Enter');
    await until('la date', async () => (await rows())[0].Echeance === Date.UTC(2026, 11, 24) / 1000);
    await at(0, 1).dblclick(); await f.locator('select.bp-tab-input').selectOption('À faire'); await until('le choix', async () => (await rows())[0].Statut === 'À faire');
    step('table : lignes ajoutées, nombre, date et choix écrits dans la table, la formule suit');
    await page.screenshot({ path: path.join(shots, 'table.png') });
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
    await insert('Kanban', '.bp-kan-card');
    // Le kanban est posé au milieu, par-dessus la table : on le glisse à côté.
    const middle = async sel => { const b = await f.locator(sel).first().boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
    await page.mouse.move(...await middle('.bp-kan-lane:nth-child(1) .bp-kan-card')); await page.mouse.down(); const to = await middle('.bp-kan-lane:nth-child(3)'); await page.mouse.move(to[0] - 20, to[1], { steps: 5 }); await page.mouse.move(...to, { steps: 3 }); await page.mouse.up();
    await until('le statut changé', async () => (await rows())[0].Statut === 'Fait');
    await f.locator('.bp-toast-act').last().click(); await until('le statut revenu', async () => (await rows())[0].Statut === 'À faire');
    step('kanban : la carte glissée change le statut, « Annuler » le rend');
    await page.screenshot({ path: path.join(shots, 'kanban.png') });
    await page.keyboard.press('Escape'); await page.keyboard.press('g'); await page.keyboard.type('Nom'); await page.keyboard.press('Tab'); await page.keyboard.type('=2+2 « é »'); await page.keyboard.press('Escape');
    await until('l\'état « Enregistré »', () => f.locator('.bp-save[data-state="saved"]').count());
    const cells = () => f.locator('.bp-free .bp-tab-cell').allInnerTexts();
    const before = await cells();
    f = await lab.ouvrir(L, doc); await f.locator('.bp-board').first().click(); await f.locator('.bp-free').waitFor();
    assert.deepEqual(await cells(), before); assert.equal(before[1].trim(), '=2+2 « é »');
    await f.locator('.bp-kan-card').first().waitFor(); await f.locator('.bp-live .bp-tab-cell').first().waitFor();
    step('rouvert : la table libre est la même, la table et le kanban relisent Grist');
    assert.deepEqual(L.violations, []);
  } catch (error) { await page.screenshot({ path: path.join(shots, 'rate-tables.png') }).catch(() => {}); process.stdout.write(`RATÉ ${error.stack}\n${L.violations.join('\n')}\n`); process.exitCode = 1; }
  await L.fermer();
})();
