// Le vrai presse-papiers du navigateur, au clavier : les autres essais collent par un événement fabriqué. Chargé par run.cjs.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

module.exports = test => {
  test('le vrai presse-papiers : Ctrl+C, Ctrl+V, Ctrl+X, et le texte collé dans une note', async t => {
    await t.clear();
    await t.page.keyboard.press('n');
    await t.page.mouse.click(500, 300);
    await t.page.keyboard.type('Copie');
    await t.page.keyboard.press('Escape');
    await t.page.keyboard.press('Control+c');
    await t.page.keyboard.press('Control+v');
    await t.page.waitForFunction(() => document.querySelectorAll('.bp-node[data-type="note"]').length === 2);
    await t.page.keyboard.press('Control+x');
    await t.page.waitForFunction(() => document.querySelectorAll('.bp-node[data-type="note"]').length === 1);
    await t.page.keyboard.press('Control+v');
    await t.page.waitForFunction(() => document.querySelectorAll('.bp-node[data-type="note"]').length === 2);
    assert.deepEqual(await t.page.locator('.bp-node[data-type="note"] .bp-text').allTextContents(), ['Copie', 'Copie']);
    await t.page.keyboard.press('Enter');
    await t.page.keyboard.press('Control+a');
    await t.page.keyboard.press('Control+c');
    await t.page.keyboard.press('End');
    await t.page.keyboard.press('Control+v');
    await t.page.keyboard.press('Escape');
    assert.ok((await t.page.locator('.bp-node[data-type="note"] .bp-text').allTextContents()).includes('CopieCopie'), 'le texte se colle dans la note');
  });
  test('coller une image', async t => {
    await t.page.setInputFiles('input[type="file"]', { name: 'x.jpg', mimeType: 'image/jpeg', buffer: fs.readFileSync(path.join(__dirname, '../../img/grist-factory-logo.jpg')) });
    await t.page.waitForSelector('.bp-node[data-type="image"] img');
    assert.equal(await t.count('image'), 1);
  });
};
