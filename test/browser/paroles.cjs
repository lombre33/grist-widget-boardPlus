// Citer une personne dans un commentaire, préparer une présentation, parler avec des notes et un laser. Chargé par run.cjs.
const assert = require('node:assert/strict');

const NARROW = { width: 700, height: 400, theme: 'dark', lang: 'en-US' };
const note = async (t, x, y, text) => { await t.page.mouse.move(x, y); await t.page.keyboard.press('n'); await t.page.mouse.click(x, y); await t.page.keyboard.type(text); await t.page.keyboard.press('Escape'); await t.page.waitForTimeout(80); };
const app = (t, fn, arg) => t.page.evaluate(`(${fn})(window.bpApp, ${JSON.stringify(arg)})`);

module.exports = test => {
  for (const [name, options, w] of [['clair', {}, 1200], ['700 x 400 sombre anglais', NARROW, 700]]) test(`citer quelqu'un ${name} : la liste au clavier, le nom mis en avant`, options, async t => {
    await t.clear(); await note(t, w * 0.4, 180, 'Budget');
    await t.page.keyboard.press('c'); await t.page.mouse.click(w * 0.4 + 30, 200);
    await t.page.keyboard.type('Vu avec @'); await t.page.locator('.bp-cite-list button').first().waitFor(); await t.page.waitForTimeout(250);
    await t.shot(`citer-${name}`);
    const first = (await t.page.locator('.bp-cite-list .bp-menu-label').nth(1).innerText()).trim();
    await t.page.keyboard.press('ArrowDown'); await t.page.keyboard.press('Enter');
    assert.equal(await t.page.locator('.bp-compose textarea').inputValue(), `Vu avec @${first} `, 'Entrée choisit la personne, et n\'envoie pas');
    await t.page.keyboard.type('demain'); await t.page.keyboard.press('Enter');
    await t.page.click('.bp-pin'); await t.page.locator('.bp-thread').waitFor();
    assert.equal(await t.page.locator('.bp-cite').innerText(), `@${first}`); assert.equal((await t.page.locator('.bp-message p').innerText()).trim(), `Vu avec @${first} demain`);
    // Échap ferme la liste, pas le commentaire.
    await t.page.locator('.bp-thread textarea').click(); await t.page.keyboard.type('@'); await t.page.locator('.bp-cite-list button').first().waitFor(); await t.page.keyboard.press('Escape');
    assert.equal(await t.page.locator('.bp-cite-list').isVisible(), false); assert.equal(await t.page.locator('.bp-thread').isVisible(), true);
    await t.shot(`citer-fil-${name}`);
  });
  for (const [name, options] of [['clair', {}], ['700 x 400 sombre anglais', NARROW]]) test(`préparer la présentation ${name} : ordre, écran passé, notes, laser`, options, async t => {
    await t.page.click('[data-id="name"]'); await t.page.getByRole('menuitem', { name: /Préparer la présentation|Prepare the presentation/ }).click();
    const titles = () => t.page.locator('.bp-slide .bp-menu-label').evaluateAll(l => l.map(n => n.firstChild.textContent));
    const was = await titles(); assert.ok(was.length >= 3);
    await t.page.locator('.bp-slide').nth(2).locator('[data-id="up"]').click();
    assert.deepEqual((await titles()).slice(0, 3), [was[0], was[2], was[1]]);
    await t.page.locator('.bp-slide').nth(0).locator('[data-id="skip"]').click();
    await t.page.locator('.bp-slide .bp-menu-item').nth(1).click(); await t.page.waitForTimeout(350);
    await t.page.locator('.bp-panel textarea').fill('Rappeler la date du comité'); await t.shot(`preparer-${name}`);
    await t.page.locator('.bp-panel [data-id="present-from"]').click(); await t.page.waitForTimeout(500);
    assert.equal(await t.page.locator('.bp-present-name').innerText(), was[2]);
    assert.match(await t.page.locator('.bp-present-count').innerText(), new RegExp(`^1 / ${was.length - 1}$`));
    await t.page.keyboard.press('n'); assert.equal(await t.page.locator('.bp-present-notes').innerText(), 'Rappeler la date du comité');
    await t.page.keyboard.press('l'); await t.page.mouse.move(300, 200); await t.page.mouse.move(360, 180, { steps: 5 }); await t.page.waitForTimeout(40);
    assert.ok(Math.abs(Number(await t.page.locator('.bp-laser circle').getAttribute('cx')) - 360) < 2); await t.shot(`laser-${name}`);
    await t.page.keyboard.press('ArrowRight'); await t.page.waitForTimeout(400);
    assert.equal(await t.page.locator('.bp-present-notes').isVisible(), false, 'l\'écran suivant n\'a pas de notes');
    await t.page.keyboard.press('Escape'); await t.page.waitForTimeout(200);
    assert.equal(await t.page.locator('.bp-laser').isVisible(), false);
  });
  test('on vous cite : un message, le nombre sur le bouton, puis plus rien une fois répondu', {}, async t => {
    const push = await app(t, async a => { await a.ensureBoard(); const el = a.store.list().find(x => x.type === 'note'); await a.sync.write([['AddRecord', 'Board_Comments', null, { Key: 'autre1', ReplyTo: '', Element: el.key, X: 0, Y: 0, Board: a.board.id, BoardKey: a.board.key, Text: `Ton avis @[${a.me.name}] ?`, Author: 'Ana Costa', CreatedAt: 1790000000, Resolved: false }]]); return a.comments.rows.length; });
    assert.ok(push >= 1);
    await t.page.locator('.bp-toast', { hasText: 'Ana Costa' }).waitFor();
    assert.equal((await t.page.locator('.bp-top [data-id="comments"]').innerText()).trim(), '1'); await t.shot('citer-message');
    await t.page.locator('.bp-toast button', { hasText: 'Voir' }).click(); await t.page.locator('.bp-thread .bp-cite-me').waitFor();
    await t.page.locator('.bp-thread textarea').fill('Oui'); await t.page.keyboard.press('Enter');
    await t.page.waitForFunction(() => !document.querySelector('.bp-top [data-id="comments"]').innerText.trim());
  });
};
