// Relier un élément à un autre endroit du tableau, et reprendre la mise en forme d'un élément. Chargé par run.cjs.
const assert = require('node:assert/strict');

const NARROW = { width: 700, height: 400, theme: 'dark', lang: 'en-US' };
const note = async (t, x, y, text) => { await t.page.mouse.move(x, y); await t.page.keyboard.press('n'); await t.page.mouse.click(x, y); await t.page.keyboard.type(text); await t.page.keyboard.press('Escape'); await t.page.waitForTimeout(80); };
const named = (t, text) => t.page.locator('.bp-node', { hasText: text }).first();
const openLink = async t => { await t.page.click('[data-id="more"]'); await t.page.getByRole('menuitem', { name: /^(Lien|Link)…$/ }).click(); await t.page.waitForTimeout(80); };

module.exports = test => {
  for (const [name, options, w] of [['clair', {}, 1200], ['700 x 400 sombre anglais', NARROW, 700]]) test(`lien vers un élément ${name} : le chercher, y aller, le retirer`, options, async t => {
    await t.clear();
    await note(t, w * 0.3, 170, 'Sommaire'); await note(t, w * 0.76, 170, 'Budget');
    await named(t, 'Sommaire').click(); await openLink(t);
    await t.page.keyboard.type('bud'); await t.shot(`lien-element-${name}`); await t.page.keyboard.press('Enter');
    await t.page.keyboard.press('Escape');
    assert.match(await t.page.locator('.bp-link').getAttribute('title'), /Budget/);
    await t.page.locator('.bp-link').click(); await t.page.waitForTimeout(400);
    assert.match(await t.page.locator('.bp-node.bp-selected').innerText(), /Budget/); await t.shot(`lien-arrive-${name}`);
    // L'élément visé supprimé : la pastille reste et le dit.
    await t.page.keyboard.press('Delete'); await t.page.keyboard.press('Shift+Digit1'); await t.page.waitForTimeout(400);
    await t.page.locator('.bp-link').click(); assert.match(await t.page.locator('.bp-toast').last().innerText(), /n'est plus|no longer/);
    await named(t, 'Sommaire').click(); await openLink(t); await t.page.locator('.bp-panel button', { hasText: /Retirer|Remove/ }).click();
    assert.equal(await t.page.locator('.bp-link').count(), 0);
  });
  test('lien vers un cadre : en présentation, la pastille change d\'écran', {}, async t => {
    const frames = await t.page.locator('.bp-frame-title').allInnerTexts(); assert.ok(frames.length > 1);
    await t.page.evaluate(() => { const { store } = window.board ?? {}; return Boolean(store); });
    await t.page.locator('.bp-node[data-type="note"]').first().click(); await openLink(t);
    await t.page.locator('.bp-panel .bp-menu-item').nth(1).click(); await t.page.keyboard.press('Escape');
    const target = (await t.page.locator('.bp-link').first().getAttribute('title')).match(/«\s*(.*?)\s*»/)[1];
    await t.page.click('[data-id="present"]'); await t.page.waitForTimeout(500);
    for (let i = 0; i < 6; i++) { const b = await t.page.locator('.bp-node:not(.bp-aside) .bp-link').count(); if (b) break; await t.page.keyboard.press('ArrowRight'); await t.page.waitForTimeout(400); }
    await t.page.locator('.bp-node:not(.bp-aside) .bp-link').first().click(); await t.page.waitForTimeout(500);
    assert.equal(await t.page.locator('.bp-present-name').innerText(), target);
    await t.page.keyboard.press('Escape');
  });
  test('copier la mise en forme : au clavier et au menu, sur plusieurs éléments, défait d\'un coup', {}, async t => {
    await t.clear();
    await note(t, 350, 200, 'Un'); await note(t, 600, 200, 'Deux'); await note(t, 850, 200, 'Trois');
    await t.page.keyboard.press('Control+Alt+KeyV'); assert.match(await t.page.locator('.bp-toast').last().innerText(), /Copiez d'abord/);
    await named(t, 'Un').click(); await t.page.keyboard.press('Control+b');
    await t.page.click('.bp-context [data-id="color"]'); await t.page.locator('.bp-panel [data-color="green"]').first().click();
    await t.page.keyboard.press('Control+Alt+KeyC');
    await named(t, 'Deux').click(); await named(t, 'Trois').click({ modifiers: ['Shift'] });
    await t.page.click('[data-id="more"]'); await t.page.getByRole('menuitem', { name: /Appliquer la mise en forme/ }).click(); await t.page.waitForTimeout(80);
    const looks = () => t.page.locator('.bp-node[data-type="note"]').evaluateAll(l => l.map(n => n.dataset.color).join());
    assert.equal(await looks(), 'green,green,green'); assert.match(await named(t, 'Trois').innerText(), /Trois/);
    await t.page.keyboard.press('Control+z'); assert.equal(await looks(), 'green,yellow,yellow');
  });
};
