// Le cadre « calendrier » et l'organigramme, à la vraie souris. Chargé par run.cjs.
const assert = require('node:assert/strict');

const put = async (t, x, y, text) => { await t.page.mouse.move(x, y); await t.page.keyboard.press('n'); await t.page.mouse.click(x, y); await t.page.keyboard.type(text); await t.page.keyboard.press('Escape'); };
const pose = async (t, table) => {
  await t.clear();
  await t.page.keyboard.press('i');
  await t.page.getByRole('tab', { name: /^(Calendrier|Calendar)$/ }).click();
  if (table) await t.page.locator('#bp-insert select').first().selectOption(table);
  await t.page.waitForTimeout(120);
};
const place = async t => { await t.page.locator('.bp-insert-main .gf-btn-primary').click(); await t.page.locator('.bp-calendar').waitFor(); await t.page.waitForTimeout(400); };
const drag = async (t, from, to, shot) => { await t.page.mouse.move(from.x, from.y); await t.page.mouse.down(); await t.page.mouse.move(from.x + 12, from.y + 9); await t.page.mouse.move(to.x, to.y, { steps: 6 }); if (shot) await t.shot(shot); await t.page.mouse.up(); await t.page.waitForTimeout(350); };
const mid = b => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
// Deux mois plus loin, la démonstration n'a aucun événement : les essais ne dépendent pas du jour où ils passent.
const later = async t => { for (let i = 0; i < 2; i++) await t.page.click('[data-id="cal-next"]'); };
const now = new Date();
const month = new Date(Date.UTC(now.getFullYear(), now.getMonth() + 2, 1)).toISOString().slice(0, 7);
const day = n => `.bp-cal-day[data-day="${month}-${String(n).padStart(2, '0')}"]`;
const low = b => ({ x: b.x + b.width / 2, y: b.y + b.height - 6 });

module.exports = test => {
  for (const [name, options] of [['clair', {}], ['700 x 400 sombre anglais', { width: 700, height: 400, theme: 'dark', lang: 'en-US' }]]) test(`calendrier ${name} : poser un mois, le tourner`, options, async t => {
    await pose(t);
    await t.shot(`calendrier-choix-${name}`);
    await place(t);
    assert.equal(await t.page.locator('.bp-cal-today').count(), 1);
    await t.shot(`calendrier-${name}`);
    const title = await t.page.locator('.bp-cal-head b').innerText();
    await t.page.click('[data-id="cal-next"]');
    assert.notEqual(await t.page.locator('.bp-cal-head b').innerText(), title);
    await t.page.locator('.bp-cal-nav[data-act="month-back"]').click();
    assert.equal(await t.page.locator('.bp-cal-head b').innerText(), title);
  });
  test('une note glissée sur un jour y devient un événement ; reliée, elle reste en carte ; annuler défait tout', async t => {
    await pose(t, 'Events');
    await place(t);
    await later(t);
    const cal = await t.box('.bp-calendar');
    await t.page.keyboard.press('Escape');
    const side = { x: cal.x + cal.width + 90, y: cal.y + 160 };
    await put(t, side.x, side.y, 'Visite du site');
    const count = () => t.page.locator('.bp-cal-event', { hasText: 'Visite du site' }).count();
    await drag(t, side, low(await t.box(day(12))), 'calendrier-glisser');
    assert.equal(await count(), 1); assert.equal(await t.count('note'), 0);
    assert.equal(await t.page.locator(`${day(12)} .bp-cal-event`, { hasText: '09:00' }).count(), 1);
    await t.shot('calendrier-depose');
    // D'un jour à l'autre, à la même heure.
    await drag(t, mid(await t.box(`${day(12)} .bp-cal-event`)), low(await t.box(day(14))), 'calendrier-tenir');
    assert.equal(await t.page.locator(`${day(14)} .bp-cal-event`, { hasText: '09:00 Visite du site' }).count(), 1);
    await t.page.locator('.bp-toast-act').last().click(); await t.page.waitForTimeout(300);
    assert.equal(await t.page.locator(`${day(12)} .bp-cal-event`).count(), 1, 'annuler remet le jour');
    // Hors du calendrier : une carte, à jour.
    await drag(t, mid(await t.box(`${day(12)} .bp-cal-event`)), side);
    assert.equal(await t.count('card'), 2);
    // Une note reliée garde sa place, en carte d'événement.
    await put(t, side.x, side.y + 220, 'Reliée');
    await t.page.keyboard.press('Control+ArrowDown'); await t.page.keyboard.press('Escape');
    await drag(t, { x: side.x, y: side.y + 220 }, low(await t.box(day(20))));
    assert.equal(await t.page.locator('.bp-cal-event', { hasText: 'Reliée' }).count(), 1);
    assert.equal(await t.page.locator('.bp-node[data-type="card"]:not(.bp-calendar)', { hasText: 'Reliée' }).count(), 1); assert.equal(await t.count('line'), 1);
    await t.page.locator('.bp-toast-act').last().click(); await t.page.waitForTimeout(300);
    assert.equal(await t.page.locator('.bp-cal-event', { hasText: 'Reliée' }).count(), 0); assert.equal(await t.page.locator('.bp-node[data-type="note"]', { hasText: 'Reliée' }).count(), 1);
  });
  test('double clic sur un jour : un titre, un événement ; un clic sur l\'événement ouvre sa fiche', async t => {
    await pose(t, 'Events');
    await place(t);
    await later(t);
    const spot = low(await t.box(day(11)));
    await t.page.mouse.dblclick(spot.x, spot.y);
    await t.page.keyboard.type('Point d\'équipe'); await t.page.keyboard.press('Enter');
    await t.page.locator(`${day(11)} .bp-cal-event`).waitFor();
    await t.page.locator(`${day(11)} .bp-cal-event`).click();
    await t.page.locator('#bp-record .bp-field').first().waitFor();
    assert.equal(await t.page.locator('#bp-record input').first().inputValue(), 'Point d\'équipe');
  });
  for (const [name, options] of [['clair', {}], ['700 x 400 sombre anglais', { width: 700, height: 400, theme: 'dark', lang: 'en-US' }]]) test(`séance privée ${name} : le bandeau, les siens restent lisibles, sans nom`, options, async t => {
    await t.clear();
    const choose = async text => { await t.page.click('[data-id="workshop"]'); await t.page.waitForTimeout(100); if (text === 0) await t.shot(`atelier-prive-${name}`); await t.page.locator('.bp-menu-item').filter({ hasText: text || /^(Notes sans nom|Notes without names)/ }).first().click(); await t.page.waitForTimeout(300); };
    await choose(0); await choose(/^(Écrire en privé|Write privately)/);
    assert.equal(await t.page.locator('.bp-banner [data-id="reveal"]').count(), 1);
    await t.page.keyboard.press('Escape');
    const size = t.page.viewportSize();
    await put(t, size.width / 2, size.height * 0.25, 'Mon idée');
    assert.equal(await t.page.locator('.bp-veiled').count(), 0); assert.equal(await t.page.locator('.bp-by').count(), 0);
    await t.shot(`prive-${name}`);
    await t.page.click('[data-id="reveal"]'); await t.page.waitForTimeout(300);
    assert.equal(await t.page.locator('.bp-banner [data-id="reveal"]').count(), 0); assert.match(await t.page.locator('.bp-node[data-type="note"]').innerText(), /Mon idée/);
  });
  for (const [name, options] of [['clair', {}], ['700 x 400 sombre anglais', { width: 700, height: 400, theme: 'dark', lang: 'en-US' }]]) test(`organigramme ${name}, d'après la colonne qui désigne le responsable`, options, async t => {
    await t.clear();
    await t.page.keyboard.press('i');
    await t.page.getByRole('tab', { name: /^(Personnes|People)$/ }).click();
    await t.page.locator('.bp-insert-main .bp-row-tools input').check();
    await t.page.locator('.bp-row-tools select').selectOption('org');
    await t.shot(`organigramme-choix-${name}`);
    await t.page.locator('#bp-insert .pp-modal-primary').click();
    await t.page.waitForTimeout(400);
    assert.deepEqual([await t.count('card'), await t.count('line')], [6, 5]);
    await t.shot(`organigramme-${name}`);
    await t.page.keyboard.press('Control+z');
    assert.equal(await t.page.locator('.bp-node').count(), 0);
  });
};
