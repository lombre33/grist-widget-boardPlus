// Le PDF joint à une ligne et la photo d'une personne, à la vraie souris. Chargé par run.cjs.
const assert = require('node:assert/strict');

const SMALL = { width: 700, height: 400, theme: 'dark', lang: 'en-US' };
const people = async t => {
  await t.clear();
  await t.page.keyboard.press('i');
  await t.page.getByRole('tab', { name: /^(Personnes|People)$/ }).click();
  const boxes = t.page.locator('#bp-insert .bp-rows .bp-row-line input');
  await boxes.nth(0).check(); await boxes.nth(1).check();
  await t.page.locator('#bp-insert .pp-modal-primary').click();
  await t.page.locator('.bp-face img').waitFor();
};
const menu = async t => { await t.page.click('[data-id="name"]'); await t.page.getByRole('menuitem', { name: /^(Exporter|Export)/ }).click(); await t.page.getByRole('menuitem', { name: /Joindre le PDF|Attach the PDF/ }).click(); await t.page.locator('#bp-attach .bp-row-line').first().waitFor(); };

module.exports = test => {
  for (const [name, options] of [['clair', {}], ['700 x 400 sombre anglais', SMALL]]) {
    test(`photo ${name} : la personne qui en a une la montre, l'autre a ses initiales`, options, async t => {
      await people(t);
      assert.equal(await t.count('card'), 2);
      assert.equal(await t.page.locator('.bp-face').count(), 2);
      assert.equal(await t.page.locator('.bp-face img').count(), 1);
      await t.shot(`photo-${name}`);
    });
    test(`joindre ${name} : choisir la table et la ligne, le PDF y va`, options, async t => {
      await menu(t);
      const ok = t.page.locator('#bp-attach .pp-modal-primary');
      assert.equal(await ok.isDisabled(), true);
      const rows = await t.page.locator('#bp-attach .bp-row-line').count();
      await t.page.locator('#bp-attach input[type="search"]').fill('zzzz');
      assert.equal(await t.page.locator('#bp-attach .bp-row-line').count(), 0);
      await t.page.locator('#bp-attach input[type="search"]').fill('');
      assert.equal(await t.page.locator('#bp-attach .bp-row-line').count(), rows);
      await t.page.locator('#bp-attach .bp-row-line input').nth(1).check();
      await t.shot(`joindre-${name}`);
      await ok.click();
      await t.page.getByText(/est joint à la ligne|is attached to the row/).waitFor();
      assert.equal(await t.page.locator('#bp-attach').isVisible(), false);
    });
  }
};
