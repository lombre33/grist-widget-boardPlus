// L'œil dans le navigateur : cacher, le bouton près du zoom, la transparence, la recherche, la présentation et l'export.
const { readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
module.exports = test => {
  const note = async (t, x, y, text) => { await t.page.keyboard.press('n'); await t.page.mouse.click(x, y); await t.page.keyboard.type(text); await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Escape'); };
  const named = (t, text) => t.page.locator('.bp-node', { hasText: text });
  const eye = t => t.page.locator('.bp-zoom [data-id="hidden"]');
  for (const [name, options] of [['clair', {}], ['700 x 400 sombre anglais', { width: 700, height: 400, theme: 'dark', lang: 'en-US' }]]) test(`œil ${name} : cacher, retrouver, réafficher`, options, async t => {
    await t.clear();
    await note(t, 260, 210, 'Budget'); await note(t, 480, 210, 'Planning');
    assert.equal(await eye(t).count(), 0, 'rien de caché : pas de bouton');
    await named(t, 'Budget').click(); await t.shot(`oeil-barre-${name}`);
    await t.page.click('.bp-context [data-id="hide"]');
    assert.equal(await named(t, 'Budget').isVisible(), false); assert.equal(await named(t, 'Planning').isVisible(), true);
    assert.match(await t.page.locator('.bp-toast').last().innerText(), /tout le monde|everyone/);
    assert.equal((await eye(t).innerText()).trim(), '1');
    // Ctrl+A et une sélection au lasso ne le prennent pas.
    await t.page.keyboard.press('Control+a'); assert.equal(await t.page.locator('.bp-node.bp-selected').count(), 1);
    // Au clavier, le deuxième.
    await t.page.keyboard.press('Control+Shift+H'); assert.equal((await eye(t).innerText()).trim(), '2'); assert.equal(await named(t, 'Planning').isVisible(), false);
    assert.equal(await t.page.locator('.bp-toast').count(), 1);
    const [msg, zoom] = [await t.page.locator('.bp-toast').boundingBox(), await t.page.locator('.bp-zoom').boundingBox()]; assert.ok(msg.x + msg.width <= zoom.x || msg.y + msg.height <= zoom.y, 'le message ne couvre pas le bouton œil');
    await eye(t).click(); await t.page.waitForTimeout(150); await t.shot(`oeil-menu-${name}`);
    const m = await t.page.locator('.bp-menu').boundingBox(); const size = t.page.viewportSize();
    assert.ok(m.x >= 0 && m.y >= 0 && m.x + m.width <= size.width && m.y + m.height <= size.height, 'le menu tient dans l\'écran');
    // En transparence : visible, atteignable, et sa barre propose de le réafficher.
    await t.page.locator('.bp-menu-item', { hasText: /transparence|See through/ }).first().click();
    assert.equal(await named(t, 'Budget').isVisible(), true); assert.equal(await named(t, 'Budget').evaluate(n => getComputedStyle(n).opacity), '0.35'); assert.deepEqual(await named(t, 'Budget').evaluate(n => [getComputedStyle(n).margin, n.getAnimations().length]), ['0px', 0], 'ni décalé, ni clignotant');
    await named(t, 'Budget').click(); await t.shot(`oeil-transparence-${name}`);
    await t.page.click('.bp-context [data-id="hide"]'); assert.equal(await named(t, 'Budget').evaluate(n => getComputedStyle(n).opacity), '1');
    await eye(t).click(); await t.page.locator('.bp-menu-item', { hasText: /Planning/ }).click();
    assert.equal(await eye(t).count(), 0, 'plus rien de caché'); assert.equal(await named(t, 'Planning').evaluate(n => getComputedStyle(n).opacity), '1');
    await t.page.keyboard.press('Control+z'); assert.equal((await eye(t).innerText()).trim(), '1', 'annuler le cache de nouveau');
  });
  test('œil : le cadre emporte son contenu, la présentation et l’image l’ignorent, la recherche le montre à soi seul', async t => {
    await t.clear();
    await t.page.keyboard.press('f'); await t.drag([200, 180], [520, 460]); await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Escape');
    await t.page.keyboard.press('f'); await t.drag([600, 180], [900, 460]); await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Escape');
    await note(t, 360, 320, 'Dedans'); await note(t, 750, 320, 'Dehors');
    await t.page.mouse.click(212, 440); await t.page.keyboard.press('Control+Shift+H');
    assert.equal(await named(t, 'Dedans').isVisible(), false); assert.equal((await eye(t).innerText()).trim(), '1', 'le cadre compte pour un');
    // Ce qu'on pose là où était le cadre se voit.
    await note(t, 360, 320, 'Neuve'); assert.equal(await named(t, 'Neuve').isVisible(), true);
    await t.page.keyboard.press('Control+f'); await t.page.keyboard.type('Dedans'); await t.shot('oeil-recherche');
    assert.match(await t.page.locator('.bp-search-list').innerText(), /Caché/); await t.page.keyboard.press('Enter');
    assert.equal(await named(t, 'Dedans').isVisible(), true); assert.equal((await eye(t).innerText()).trim(), '1', 'chercher ne le remontre pas aux autres');
    // Exporter pendant qu'on voit en transparence : le caché n'y est pas.
    await t.page.keyboard.press('Escape');
    await t.page.click('[data-id="name"]'); await t.page.locator('.bp-menu-item', { hasText: 'Exporter' }).click();
    const [file] = await Promise.all([t.page.waitForEvent('download'), t.page.locator('.bp-menu-item', { hasText: /SVG/ }).click()]);
    const svg = readFileSync(await file.path(), 'utf8'); assert.ok(svg.includes('Neuve') && svg.includes('Dehors') && !svg.includes('Dedans'));
    await t.page.click('[data-id="present"]'); await t.page.waitForTimeout(600);
    assert.match(await t.page.locator('.bp-present-count').innerText(), /1 \/ 1/); assert.equal(await named(t, 'Dedans').isVisible(), false);
    await t.page.keyboard.press('Escape');
  });
};
