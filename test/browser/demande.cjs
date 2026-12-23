// Dans la suite, Board+ demande à Calendar+ de créer les événements : ce qui part, ce qui est créé, refusé, annulé ou incertain, depuis des notes et depuis le cadre « calendrier ». Chargé par run.cjs.
const assert = require('node:assert/strict');

const put = async (t, x, y, text) => { await t.page.mouse.move(x, y); await t.page.keyboard.press('n'); await t.page.mouse.click(x, y); await t.page.keyboard.type(text); await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Escape'); };
const answer = (t, source) => t.page.evaluate(code => { window.gfsPlay.answers.demander = new Function('args', code); }, source);
const told = t => t.page.evaluate(() => window.gfsPlay.told.demander);
const lines = t => t.page.locator('#bp-events li').allInnerTexts();
const small = { width: 700, height: 400, theme: 'dark', lang: 'en-US', gfs: ['design'] };
const go = t => t.page.click('#bp-events .pp-modal-primary');
async function three(t) {
  await t.clear();
  const { width, height } = t.page.viewportSize();
  for (const [i, text] of ['Atelier', 'Visite', 'Bilan'].entries()) await put(t, width * (0.3 + i * 0.22), height * 0.45, text);
  await t.page.keyboard.press('Control+a');
  await t.page.click('.bp-context [data-id="events"]');
  await t.page.locator('#bp-events li').first().waitFor();
}

module.exports = test => {
  for (const [name, options] of [['clair', { gfs: ['design'] }], ['700 x 400 sombre anglais', small]]) test(`demander à Calendar+ ${name} : ce qui part se lit, deux créés deviennent des cartes, un refusé reste une note et repart`, options, async t => {
    await three(t);
    assert.equal(await t.page.locator('#bp-events select').first().inputValue(), 'Calendrier_Events');
    assert.match(await t.page.locator('#bp-events .bp-muted').innerText(), /3 (événements seront créés|events will be created)/);
    assert.equal((await lines(t)).length, 3);
    await t.shot(`demande-${name}`);
    await answer(t, "return { crees: [{ index: 0, id: '1' }, { index: 2, id: '2' }], refuses: [{ index: 1, code: 'GFS_ACCES', raison: 'Cet agenda est en lecture seule' }] };");
    await go(t);
    await t.page.locator('#bp-events [role="alert"]').waitFor();
    const { app, action, valeurs } = await told(t);
    assert.deepEqual([app, action, valeurs.evenements.map(e => e.titre)], ['calendrier', 'evenement.creer', ['Atelier', 'Visite', 'Bilan']]);
    assert.equal(valeurs.evenements[1].debut, valeurs.evenements[0].fin); assert.ok(!('agenda' in valeurs.evenements[0]));
    assert.match(await t.page.locator('#bp-events [role="alert"]').innerText(), /^2 (créés, 1 refusé|created, 1 refused).*Cet agenda est en lecture seule$/);
    assert.deepEqual([(await lines(t)).length, await t.count('card'), await t.count('note')], [1, 2, 1]);
    await t.shot(`demande-refus-${name}`);
    await answer(t, "return { crees: [{ index: 0, id: '3' }], refuses: [] };");
    await go(t);
    await t.page.locator('#bp-events').waitFor({ state: 'hidden' });
    assert.deepEqual([await t.count('card'), await t.count('note')], [3, 0]);
    await t.page.keyboard.press('Control+z'); assert.equal(await t.count('note'), 1);
  });
  test('demander : refus entier, annulation et doute se disent ; les notes restent', { gfs: ['design'] }, async t => {
    await three(t);
    await answer(t, "return { code: 'GFS_REFUSE', message: 'Calendar+ ne reçoit pas encore cette demande' };");
    await go(t);
    await t.page.locator('#bp-events [role="alert"]', { hasText: 'Calendar+ ne reçoit pas encore cette demande' }).waitFor();
    assert.equal(await t.page.locator('#bp-events').getByRole('button', { name: 'Ouvrir Calendar+' }).count(), 1);
    assert.doesNotMatch(await t.page.locator('#bp-events [role="alert"]').innerText(), /vérifiez/);
    await t.shot('demande-refuse');
    await answer(t, "return { code: 'GFS_REFUSE', message: 'l\\'app « calendrier » ne déclare pas l\\'action evenement.creer dans actions.accepte.' };");
    await go(t);
    await t.page.locator('#bp-events [role="alert"]', { hasText: 'cette version de Calendar+ ne reçoit pas encore' }).waitFor();
    await answer(t, "return { code: 'GFS_ECHEC', message: 'Pas de réponse' };");
    await go(t);
    await t.page.locator('#bp-events [role="alert"]', { hasText: 'vérifiez votre agenda' }).waitFor();
    await answer(t, "return { code: 'GFS_ANNULE', message: 'Annulé' };");
    await go(t);
    await t.page.locator('.bp-toast', { hasText: 'Rien n\'a été créé' }).waitFor();
    assert.deepEqual([await t.count('note'), await t.count('card'), (await lines(t)).length], [3, 0, 3]);
  });
  test('demander : pendant l\'attente un seul envoi, la fenêtre se ferme, le résultat arrive quand même', { gfs: ['design'] }, async t => {
    await three(t);
    await answer(t, "window.sent = (window.sent ?? 0) + 1; return new Promise(r => { window.free = () => r({ crees: [0, 1, 2].map(index => ({ index, id: String(index + 1) })), refuses: [] }); });");
    await go(t);
    await t.page.waitForFunction(() => window.free);
    await t.page.click('#bp-events .pp-modal-primary', { force: true });
    await t.shot('demande-attente');
    await t.page.locator('#bp-events').getByRole('button', { name: 'Fermer', exact: true }).last().click();
    await t.page.evaluate(() => window.free());
    await t.page.locator('.bp-toast', { hasText: '3 événements créés dans Calendar+' }).waitFor();
    assert.deepEqual([await t.count('card'), await t.page.evaluate(() => window.sent)], [3, 1]);
  });
  test('calendrier dans la suite : une note lâchée sur un jour et « Ajouter un événement » passent par Calendar+ ; déplacer reste refusé', { gfs: ['design'] }, async t => {
    await t.clear();
    await t.page.keyboard.press('i');
    await t.page.getByRole('tab', { name: 'Calendrier', exact: true }).click();
    await t.page.locator('#bp-insert select').first().selectOption('Calendrier_Events');
    await t.page.locator('.bp-insert-main .gf-btn-primary').click();
    await t.page.locator('.bp-calendar .bp-cal-event').first().waitFor();
    assert.ok(!(await t.page.locator('[data-id="cal-add"]').getAttribute('aria-disabled')));
    const cal = await t.box('.bp-calendar');
    await t.page.keyboard.press('Escape');
    const x = cal.x + cal.width + 90;
    const y = cal.y + 160;
    await put(t, x, y, 'Visite du site');
    const cell = t.page.locator('.bp-cal-day:not(.bp-cal-out)').nth(9);
    const day = await cell.getAttribute('data-day');
    const to = await cell.boundingBox();
    await t.page.mouse.move(x, y); await t.page.mouse.down(); await t.page.mouse.move(x - 20, y + 9);
    await t.page.mouse.move(to.x + to.width / 2, to.y + to.height - 6, { steps: 6 });
    assert.equal(await t.page.locator('.bp-land-over').count(), 1);
    await t.page.mouse.up();
    await t.page.locator('#bp-events li').waitFor();
    assert.equal(await t.page.locator('#bp-events input[type="datetime-local"]').inputValue(), `${day}T09:00`);
    await answer(t, "return { crees: [{ index: 0, id: '1' }], refuses: [] };");
    await go(t);
    await t.page.locator('#bp-events').waitFor({ state: 'hidden' });
    const [event] = (await told(t)).valeurs.evenements;
    assert.deepEqual([event.titre, event.debut, event.fin, await t.count('note')], ['Visite du site', `${day}T09:00`, `${day}T10:00`, 0]);
    // Le bouton de la barre : un titre, puis la même fenêtre, sans case à cocher (aucune note à changer).
    await t.page.mouse.click(cal.x + 40, cal.y + 14);
    await t.page.click('[data-id="cal-add"]');
    await t.page.keyboard.type('Point'); await t.page.keyboard.press('Enter');
    await t.page.locator('#bp-events li', { hasText: 'Point' }).waitFor();
    assert.equal(await t.page.locator('#bp-events input[type="checkbox"]').count(), 0);
    await go(t);
    await t.page.locator('#bp-events').waitFor({ state: 'hidden' });
    // D'un jour à l'autre : la raison, et la table n'a pas bougé.
    const held = await t.page.locator('.bp-calendar .bp-cal-event').first().boundingBox();
    await t.page.mouse.move(held.x + 8, held.y + 6); await t.page.mouse.down(); await t.page.mouse.move(held.x + 30, held.y + 20);
    await t.page.mouse.move(to.x + to.width / 2, to.y + to.height - 6, { steps: 6 }); await t.page.mouse.up();
    await t.page.locator('.bp-toast', { hasText: 'seule Calendar+ écrit' }).waitFor();
  });
};
