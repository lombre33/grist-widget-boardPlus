// Travailler avec les données des autres apps depuis le tableau : modifier une fiche, ranger des lignes, créer des événements. Chargé par run.cjs.
const assert = require('node:assert/strict');

const paste = (t, body) => t.page.evaluate(b => { const d = new DataTransfer(); d.setData('text/plain', b); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, body);
async function insert(t, tab) {
  await t.page.keyboard.press('Escape');
  await t.page.keyboard.press('i');
  await t.page.getByRole('tab', { name: tab }).click();
  await t.page.waitForSelector('#bp-insert .bp-row-line');
}
module.exports = test => {
  for (const [name, options] of [['clair', {}], ['700 x 400 sombre', { width: 700, height: 400, theme: 'dark' }]]) test(`fiches ${name} : tout cocher, ranger par statut, une seule annulation`, options, async t => {
    await t.clear();
    await insert(t, 'Tâches');
    const rows = await t.page.locator('#bp-insert .bp-row-line').count();
    await t.page.getByLabel('Tout cocher').check();
    await t.page.getByLabel('Ranger', { exact: true }).selectOption('status');
    await t.shot(`ranger-${name}`);
    await t.page.click('#bp-insert .pp-modal-primary');
    await t.page.waitForTimeout(400);
    assert.equal(await t.count('card'), rows);
    assert.ok(await t.count('frame') >= 2);
    await t.shot(`range-${name}`);
    await t.page.keyboard.press('Control+z');
    assert.equal(await t.page.locator('.bp-node').count(), 0);
  });
  test('fiche : corriger une tâche depuis sa carte ; rien d\'écrit quand on renonce', async t => {
    await t.clear();
    await insert(t, 'Tâches');
    await t.page.locator('#bp-insert .bp-row-line').first().click();
    await t.page.click('#bp-insert .pp-modal-primary');
    await t.page.waitForTimeout(300);
    const before = await t.page.locator('.bp-card-title').innerText();
    await t.page.click('[data-id="record"]');
    const input = t.page.locator('#bp-record .bp-input').first();
    await input.waitFor();
    assert.ok(await t.page.locator('#bp-record .pp-modal-primary').isDisabled(), 'rien à enregistrer');
    await t.shot('fiche');
    await input.fill('Titre abandonné');
    await t.page.keyboard.press('Escape');
    assert.equal(await t.page.locator('.bp-card-title').innerText(), before);
    await t.page.click('[data-id="record"]');
    await input.waitFor();
    await input.fill('Titre corrigé');
    await t.page.keyboard.press('Enter');
    await t.page.waitForTimeout(300);
    assert.equal(await t.page.locator('.bp-card-title').innerText(), 'Titre corrigé');
  });
  test('notes en événements : l\'ordre de lecture donne l\'ordre du jour', async t => {
    await t.clear();
    await paste(t, 'Accueil\nVisite\nBilan');
    await t.page.waitForTimeout(300);
    await t.page.click('[data-id="events"]');
    await t.page.waitForSelector('#bp-events .bp-field');
    await t.page.locator('#bp-events input[type="datetime-local"]').fill('2027-03-01T09:00');
    await t.page.locator('#bp-events select').last().selectOption('45');
    assert.deepEqual(await t.page.locator('#bp-events li b').allInnerTexts(), ['09:00', '09:45', '10:30']);
    await t.shot('evenements');
    await t.page.click('#bp-events .pp-modal-primary');
    await t.page.waitForTimeout(300);
    assert.equal(await t.count('card'), 3);
    assert.match(await t.page.locator('.bp-node[data-type="card"]', { hasText: 'Bilan' }).innerText(), /1 mars 2027.*10:30 – 11:15/s);
  });
};
