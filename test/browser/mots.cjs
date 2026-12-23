// Mettre en forme quelques mots pendant qu'on écrit : gras, couleur, lien, au clavier et à la barre. Chargé par run.cjs.
const assert = require('node:assert/strict');

const NARROW = { width: 700, height: 400, theme: 'dark', lang: 'en-US' };
const only = t => t.page.evaluate(() => { const { store } = window.bpApp; const el = [...store.list()].find(e => e.type !== 'frame'); return { key: el.key, text: el.text, h: el.h, spans: el.style.spans ?? null, bold: el.style.bold ?? null }; });
const back = async (t, n) => { for (let i = 0; i < n; i++) await t.page.keyboard.press('Shift+ArrowLeft'); await t.page.waitForTimeout(60); };

module.exports = test => {
  for (const [name, options, w] of [['clair', {}, 1200], ['700 x 400 sombre anglais', NARROW, 700]]) test(`quelques mots ${name} : gras, couleur et lien, puis écrire à la suite`, options, async t => {
    await t.clear();
    await t.page.mouse.move(w / 2, 230); await t.page.keyboard.press('n'); await t.page.mouse.click(w / 2, 230);
    await t.page.keyboard.type('Relire le budget');
    assert.equal(await t.page.locator('.bp-context [data-id="word-link"]').count(), 0, 'sans mot choisi, pas de lien de mots');
    await back(t, 6);
    await t.page.keyboard.press('Control+b');
    assert.deepEqual((await only(t)).spans, [{ a: 10, z: 16, b: true }]);
    assert.equal((await only(t)).bold, null, 'le reste de la note ne change pas');
    assert.equal(await t.page.evaluate(() => getSelection().toString()), 'budget', 'les mots restent choisis');
    assert.equal(await t.page.locator('.bp-context [data-id="bold"]').getAttribute('aria-pressed'), 'true');
    await t.page.click('.bp-context [data-id="color"]'); await t.page.locator('.bp-panel .bp-tile:has([data-color="red"])').first().click();
    assert.equal((await only(t)).spans[0].c, 'red');
    // À la suite d'un mot gras, on écrit en gras ; au début, non.
    await t.page.keyboard.press('ArrowRight'); await t.page.keyboard.type('s');
    assert.deepEqual((await only(t)).spans, [{ a: 10, z: 17, b: true, c: 'red' }]);
    await t.page.keyboard.press('Control+Home'); await t.page.keyboard.type('Bien ');
    assert.equal((await only(t)).text, 'Bien Relire le budgets'); assert.equal((await only(t)).spans[0].a, 15);
    await t.page.keyboard.down('Shift'); for (let i = 0; i < 5; i++) await t.page.keyboard.press('ArrowLeft'); await t.page.keyboard.up('Shift'); await t.page.waitForTimeout(60);
    await t.page.click('.bp-context [data-id="word-link"]');
    await t.page.keyboard.type('grist.numerique.gouv.fr');
    await t.shot(`mots-lien-${name}`);
    await t.page.keyboard.press('Enter'); await t.page.waitForTimeout(100);
    const now = await only(t);
    assert.deepEqual(now.spans.find(s => s.u), { a: 0, z: 5, u: 'https://grist.numerique.gouv.fr/' });
    await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Escape');
    await t.shot(`mots-${name}`);
    // Un clic sur les mots du lien l'ouvre, sans toucher au tableau.
    await t.page.evaluate(() => { window.opened = []; window.open = url => { window.opened.push(url); return null; }; });
    await t.page.locator('.bp-word-u').click();
    assert.deepEqual(await t.page.evaluate(() => window.opened), ['https://grist.numerique.gouv.fr/']);
  });
  test('quelques mots : tout choisir vaut pour l\'élément, une liste et un double clic gardent la mise en forme', {}, async t => {
    await t.clear();
    await t.page.mouse.move(500, 250); await t.page.keyboard.press('n'); await t.page.mouse.click(500, 250);
    await t.page.keyboard.type('un deux'); await t.page.keyboard.press('Control+a'); await t.page.keyboard.press('Control+b');
    let el = await only(t); assert.deepEqual([el.bold, el.spans], [true, null]);
    await t.page.keyboard.press('Control+b'); await t.page.keyboard.press('End'); await back(t, 4); await t.page.keyboard.press('Control+i');
    await t.page.keyboard.press('ArrowRight'); await t.page.keyboard.press('Shift+Enter'); await t.page.keyboard.type('trois');
    el = await only(t); assert.equal(el.text, 'un deux\ntrois'); assert.equal(el.spans[0].a, 3); assert.equal(el.spans[0].i, true);
    await t.page.keyboard.press('Escape');
    await t.page.keyboard.press('Control+z');
    assert.equal(await t.page.evaluate(() => [...window.bpApp.store.list()].length), 0, 'une séance d\'écriture reste une étape');
    await t.page.keyboard.press('Control+y');
    assert.equal((await only(t)).spans[0].a, 3);
  });
};
