// Versions, listes, personnes chargées et tri : à la vraie souris et au vrai clavier. Chargé par run.cjs.
const assert = require('node:assert/strict');

const notes = t => t.page.locator('.bp-node[data-type="note"]');
async function put(t, x, y, text) { await t.page.mouse.move(x, y); await t.page.keyboard.press('n'); await t.page.mouse.click(x, y); await t.page.keyboard.type(text); await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Escape'); }
module.exports = test => {
  for (const [name, options] of [['clair', {}], ['700 x 400 sombre anglais', { width: 700, height: 400, theme: 'dark', lang: 'en-US' }]]) test(`versions ${name} : garder, voir, restaurer, annuler`, options, async t => {
    const total = await t.page.locator('.bp-node').count();
    const open = async () => { await t.page.click('[data-id="name"]'); await t.page.getByRole('menuitem', { name: 'Versions' }).click(); await t.page.locator('#bp-versions .bp-empty-state, #bp-versions .bp-version').first().waitFor(); };
    await open();
    await t.shot(`versions-vide-${name}`);
    await t.page.locator('#bp-versions input').fill('Avant l\'atelier'); await t.page.keyboard.press('Enter');
    const ok = t.page.getByRole('button', { name: /^(Ajouter|Créer|Add|Create)/ }); // l'accord pour la table, si la démonstration ne l'a pas
    await Promise.race([t.page.locator('.bp-version').waitFor(), ok.last().waitFor().catch(() => {})]);
    if (!(await t.page.locator('.bp-version').count())) await ok.last().click();
    await t.page.locator('.bp-version').waitFor();
    await t.page.keyboard.press('Escape');
    await t.clear();
    assert.ok(await t.page.locator('.bp-node').count() < total);
    await open();
    await t.page.locator('.bp-version').first().click();
    await t.page.locator('.bp-version-view img').waitFor();
    await t.page.waitForTimeout(150);
    await t.shot(`versions-${name}`);
    const box = await t.page.locator('#bp-versions .pp-modal-box, #bp-versions > *').first().boundingBox(); const size = t.page.viewportSize();
    assert.ok(box.y >= 0 && box.y + box.height <= size.height);
    await t.page.getByRole('button', { name: /^(Restaurer|Restore)$/ }).click();
    await t.page.waitForTimeout(150);
    assert.equal(await t.page.locator('.bp-node').count(), total);
    await t.page.locator('.bp-toast-act').last().click();
    assert.ok(await t.page.locator('.bp-node').count() < total, '« Annuler » défait la restauration');
  });
  test('listes : « - » fait une puce, Entrée continue puis termine, le bouton change de sorte', async t => {
    await t.clear();
    await t.page.keyboard.press('n'); await t.page.mouse.click(500, 350);
    for (const x of ['- pain', 'Enter', 'lait', 'Enter', 'Enter', 'fin']) { if (x === 'Enter') await t.page.keyboard.press(x); else await t.page.keyboard.type(x); }
    await t.page.keyboard.press('Escape');
    assert.equal(await notes(t).locator('.bp-text').innerText(), '• pain\n• lait\nfin');
    await t.page.click('[data-id="size"]'); await t.page.getByRole('button', { name: 'Cases à cocher' }).click();
    assert.equal(await notes(t).locator('.bp-tick').count(), 3);
    await t.shot('liste');
    await t.page.click('[data-id="size"]'); await t.page.getByRole('button', { name: 'Cases à cocher' }).click();
    assert.equal(await notes(t).locator('.bp-text').innerText(), 'pain\nlait\nfin');
  });
  test('confier une note, la retrouver, trier en colonnes par personne', async t => {
    await t.clear();
    await put(t, 400, 300, 'Un'); await put(t, 700, 300, 'Deux'); await put(t, 550, 520, 'Trois');
    await t.page.mouse.click(400, 300);
    await t.page.click('[data-id="more"]'); await t.page.getByRole('menuitem', { name: /^Confier à/ }).click();
    await t.page.waitForTimeout(150);
    await t.shot('confier');
    await t.page.keyboard.type('Zoé Durand'); await t.page.keyboard.press('Enter');
    assert.equal(await t.page.locator('.bp-who').innerText(), 'ZD');
    await t.page.keyboard.press('Control+a');
    await t.page.click('[data-id="arrange"]'); await t.shot('trier'); await t.page.getByRole('button', { name: 'Par personne' }).click();
    await t.page.waitForTimeout(350);
    assert.deepEqual(await t.page.locator('.bp-node[data-type="text"] .bp-text').allInnerTexts(), ['Zoé Durand', 'Personne']);
    const [a, b, c] = [await t.box('.bp-node[data-type="note"]', 0), await t.box('.bp-node[data-type="note"]', 1), await t.box('.bp-node[data-type="note"]', 2)];
    assert.ok(a.x + a.width < b.x && Math.abs(b.x - c.x) < 1 && b.y + b.height < c.y);
    await t.shot('trie');
    await t.page.click('[data-id="arrange"]'); await t.page.getByRole('button', { name: 'Par couleur' }).click();
    assert.deepEqual(await t.page.locator('.bp-node[data-type="text"] .bp-text').allInnerTexts(), ['Jaune']);
    await t.page.keyboard.press('Control+z');
    assert.equal(await t.count('text'), 2, 'un tri s\'annule en une fois');
  });
};
