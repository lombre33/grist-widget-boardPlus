// Étiqueter, marquer, trier et filtrer, au clavier et à la souris. Chargé par run.cjs.
const assert = require('node:assert/strict');

const NARROW = { width: 700, height: 400, theme: 'dark', lang: 'en-US' };
const note = async (t, x, y, text) => { await t.page.mouse.move(x, y); await t.page.keyboard.press('n'); await t.page.mouse.click(x, y); await t.page.keyboard.type(text); await t.page.keyboard.press('Escape'); await t.page.waitForTimeout(80); };
const named = (t, text) => t.page.locator('.bp-node', { hasText: text }).first();
const dim = (t, text) => named(t, text).evaluate(n => n.classList.contains('bp-dim'));

module.exports = test => {
  for (const [name, options, w] of [['clair', {}, 1200], ['700 x 400 sombre anglais', NARROW, 700]]) test(`étiquettes ${name} : poser, filtrer sur son écran, tout remontrer`, options, async t => {
    await t.clear();
    await note(t, w * 0.35, 170, 'Budget'); await note(t, w * 0.68, 170, 'Planning');
    await named(t, 'Budget').click();
    await t.page.keyboard.press('#');
    await t.page.keyboard.type('Urgent'); await t.page.keyboard.press('Enter'); await t.page.keyboard.type('Pharmacie'); await t.page.keyboard.press('Enter');
    await t.page.locator('.bp-mark-tiles .bp-tile').first().click(); await t.page.locator('.bp-mark-tiles .bp-tile').nth(7).click();
    await t.shot(`etiquettes-volet-${name}`);
    await t.page.keyboard.press('Escape');
    assert.deepEqual(await named(t, 'Budget').locator('.bp-tag').allInnerTexts(), ['Urgent', 'Pharmacie']);
    assert.equal(await named(t, 'Budget').locator('.bp-mark').count(), 2);
    await t.page.click('[data-id="filter"]'); await t.shot(`etiquettes-filtre-${name}`);
    await t.page.locator('.bp-menu-item', { hasText: 'Urgent' }).click(); await t.page.keyboard.press('Escape'); await t.page.waitForTimeout(250);
    await t.shot(`etiquettes-${name}`);
    assert.deepEqual([await dim(t, 'Budget'), await dim(t, 'Planning')], [false, true]);
    // Rien n'est enregistré : annuler défait la dernière icône, pas le filtre.
    await t.page.click('[data-id="filter"]'); await t.page.locator('.bp-menu-item', { hasText: /Tout montrer|Show everything/ }).click();
    assert.equal(await dim(t, 'Planning'), false);
    await t.page.keyboard.press('Control+z'); assert.equal(await named(t, 'Budget').locator('.bp-mark').count(), 1);
  });
  test('étiquettes : plusieurs éléments à la fois, trier par étiquette, choisir ce qui correspond', {}, async t => {
    await t.clear();
    await note(t, 350, 200, 'Un'); await note(t, 600, 200, 'Deux'); await note(t, 850, 200, 'Trois');
    await t.page.keyboard.press('Control+a'); await t.page.keyboard.press('#'); await t.page.keyboard.type('Lot'); await t.page.keyboard.press('Enter'); await t.page.keyboard.press('Escape');
    assert.equal(await t.page.locator('.bp-node .bp-tag').count(), 3);
    await named(t, 'Trois').click(); await t.page.keyboard.press('#'); await t.page.locator('.bp-tag-list .bp-menu-item').first().click(); await t.page.keyboard.press('Escape');
    assert.equal(await t.page.locator('.bp-node .bp-tag').count(), 2, 'un second clic retire l\'étiquette');
    await t.page.click('[data-id="filter"]'); await t.page.locator('.bp-menu-item', { hasText: 'Lot' }).click();
    await t.page.keyboard.press('Escape'); await t.page.click('[data-id="filter"]'); await t.page.locator('.bp-menu-item', { hasText: 'Choisir ce qui correspond' }).click();
    assert.equal(await t.page.locator('.bp-node.bp-selected').count(), 2);
  });
};
