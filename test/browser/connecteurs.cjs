// Couder un connecteur à la main, choisir ses pointes et écrire à ses bouts. Chargé par run.cjs.
const assert = require('node:assert/strict');

const NARROW = { width: 700, height: 400, theme: 'dark', lang: 'en-US' };
const shape = async (t, x, y) => { await t.page.keyboard.press('o'); await t.page.mouse.move(x, y); await t.page.mouse.down(); await t.page.mouse.move(x + 90, y + 50, { steps: 3 }); await t.page.mouse.up(); await t.page.keyboard.press('Escape'); };
const pull = async (t, sel, dx, dy) => { const b = await t.page.locator(sel).first().boundingBox(); const [x, y] = [b.x + b.width / 2, b.y + b.height / 2]; await t.page.mouse.move(x, y); await t.page.mouse.down(); await t.page.mouse.move(x + dx / 2, y + dy / 2); await t.page.mouse.move(x + dx, y + dy, { steps: 4 }); await t.page.mouse.up(); await t.page.waitForTimeout(80); };
const path = t => t.page.locator('.bp-line-path').first().getAttribute('d');
const bends = t => t.page.locator('.bp-bend:not(.bp-bend-new)').count();
const link = async (t, a, b) => { await t.page.keyboard.press('l'); await t.page.mouse.move(...a); await t.page.mouse.down(); await t.page.mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); await t.page.mouse.move(...b, { steps: 4 }); await t.page.mouse.up(); await t.page.waitForTimeout(100); };

module.exports = test => {
  for (const [name, options, w, h] of [['clair', {}, 1200, 640], ['700 x 400 sombre anglais', NARROW, 700, 370]]) test(`connecteur ${name} : poser un coude, en ajouter, en enlever, annuler`, options, async t => {
    await t.clear();
    await shape(t, w * 0.2, h * 0.2); await shape(t, w * 0.7, h * 0.65);
    await link(t, [w * 0.2 + 45, h * 0.2 + 25], [w * 0.7 + 45, h * 0.65 + 25]);
    const before = await path(t);
    assert.equal(await bends(t), 0);
    await pull(t, '.bp-bend-new', 60, -50); assert.equal(await bends(t), 1); assert.notEqual(await path(t), before);
    await pull(t, '.bp-bend-new', 0, 70); assert.equal(await bends(t), 2);
    await t.shot(`coudes-${name}`);
    await t.page.locator('.bp-bend:not(.bp-bend-new)').first().dblclick(); assert.equal(await bends(t), 1); assert.equal(await t.count('note'), 0, 'aucune note posée dessous');
    await t.page.click('.bp-context [data-id="route"]'); await t.page.locator('.bp-panel .bp-tile[aria-label^="Losange creux"], .bp-panel .bp-tile[aria-label^="Hollow diamond"]').first().click();
    await t.page.click('.bp-context [data-id="route"]'); await t.page.locator('.bp-tip-fields input').first().fill('0..*'); await t.page.locator('.bp-tip-fields input').nth(1).fill('1'); await t.page.keyboard.press('Tab');
    await t.shot(`connecteur-volet-${name}`);
    await t.page.locator('[data-id="unbend"]').click(); assert.equal(await bends(t), 0);
    assert.deepEqual(await t.page.locator('.bp-endtext').allInnerTexts(), ['0..*', '1']); assert.equal(await t.page.locator('.bp-node .bp-cap-open').count(), 1);
    await t.shot(`connecteur-${name}`);
    for (let i = 0; i < 7; i++) await t.page.keyboard.press('Control+z');
    assert.equal(await path(t), before);
  });
  test('les coudes suivent quand les deux bouts bougent ensemble, et restent quand un seul bouge', {}, async t => {
    await t.clear();
    await shape(t, 250, 150); await shape(t, 800, 450);
    await link(t, [295, 175], [845, 475]);
    await pull(t, '.bp-bend-new', 60, -60);
    const spot = async () => { const b = await t.page.locator('.bp-bend:not(.bp-bend-new)').first().boundingBox(); return [Math.round(b.x), Math.round(b.y)]; };
    const line = () => t.page.locator('.bp-node[data-type="line"]').first().evaluate(n => n.dataset.key);
    const [x, y] = await spot(); assert.ok(await line());
    await t.page.keyboard.press('Control+a'); await t.page.keyboard.press('Shift+ArrowRight'); await t.page.keyboard.press('Escape');
    const mid = await t.page.locator('.bp-hit').first().evaluate(n => { const p = n.getPointAtLength(n.getTotalLength() * 0.3); const m = n.getScreenCTM(); return [p.x * m.a + m.e, p.y * m.d + m.f]; });
    await t.page.mouse.click(...mid); await t.page.waitForTimeout(80);
    const moved = await spot(); assert.ok(moved[0] > x + 3 && Math.abs(moved[1] - y) < 2, `${[x, y]} puis ${moved}`);
    await t.page.locator('.bp-node[data-type="shape"]').first().click(); await t.page.keyboard.press('Shift+ArrowDown'); await t.page.keyboard.press('Escape');
    await t.page.mouse.click(moved[0] + 6, moved[1] + 6); await t.page.waitForTimeout(80);
    assert.deepEqual(await spot(), moved);
  });
};
