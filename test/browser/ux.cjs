// Le confort : ce qui se trouve sans connaître de raccourci, ce qui se lit entier, et ce qui tient sur un petit écran.
const assert = require('node:assert/strict');

const apart = (a, b) => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
module.exports = test => {
  test('faire participer : la question se lit entière dès la première ouverture', async t => {
    await t.page.keyboard.press('q');
    await t.page.waitForSelector('.bp-act-ask');
    await t.page.waitForTimeout(200);
    const { full, seen } = await t.page.locator('.bp-act-ask').evaluate(e => ({ full: e.scrollHeight, seen: e.clientHeight }));
    assert.ok(seen >= 24 && seen >= full - 1, `${seen} px montrés sur ${full}`);
  });
  for (const [name, options] of [['clair', {}], ['700 x 400 sombre anglais', { width: 700, height: 400, theme: 'dark', lang: 'en-US' }]]) {
    test(`tableau vide ${name} : cinq départs en un clic`, options, async t => {
      const empty = async () => { await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Escape'); await t.clear(); await t.page.waitForSelector('.bp-starts', { state: 'visible' }); };
      await empty();
      await t.shot(`depart-${name}`);
      const hint = await t.box('.bp-hint');
      for (const sel of ['.bp-toolbar', '.bp-top-left', '.bp-corner']) assert.ok(apart(hint, await t.box(sel)), `les départs recouvrent ${sel}`);
      await t.page.click('[data-id="start-note"]'); await t.page.keyboard.type('Idée'); await t.page.keyboard.press('Escape');
      assert.equal(await t.count('note'), 1, 'un clic pose une seule note');
      await empty();
      await t.page.click('[data-id="start-map"]'); await t.page.keyboard.press('Escape');
      assert.equal(await t.count('shape'), 1);
      await empty();
      await t.page.click('[data-id="start-activity"]'); await t.page.waitForSelector('#bp-activity .bp-tab');
      await empty();
      await t.page.click('[data-id="start-template"]'); await t.page.locator('#bp-templates .bp-tpl').first().click();
      assert.ok(await t.count('frame') > 0);
      await empty();
      const [chooser] = await Promise.all([t.page.waitForEvent('filechooser'), t.page.click('[data-id="start-import"]')]);
      assert.ok(chooser);
    });
  }
  test('tableau vide en lecture seule : les départs sont grisés et disent pourquoi', { gfs: [], reader: true }, async t => {
    assert.equal(await t.page.locator('.bp-start.gf-greyed').count(), 5);
    assert.ok(await t.page.locator('.bp-start').first().getAttribute('title'));
  });
  test('infobulle : le nom et la touche au survol, le titre revient ensuite', { width: 700, height: 400 }, async t => {
    const shape = t.page.locator('[data-id="tool-shape"]');
    const title = await shape.getAttribute('title');
    await shape.hover();
    await t.page.waitForSelector('.bp-tip');
    assert.equal(await t.page.locator('.bp-tip').innerText().then(s => s.replace(/\s+/g, ' ')), 'Forme R');
    assert.ok(apart(await t.box('.bp-tip'), await t.box('.bp-toolbar')), 'elle ne cache aucun outil');
    await t.shot('infobulle');
    await t.page.locator('[data-id="undo"]').hover();
    await t.page.waitForFunction(() => /Rien à annuler/.test(document.querySelector('.bp-tip')?.textContent));
    assert.equal(await shape.getAttribute('title'), title);
    await t.page.mouse.move(400, 390);
    assert.equal(await t.page.locator('.bp-tip').count(), 0);
  });
  test('accueil : chaque tableau a sa vignette', { hash: '#home' }, async t => {
    await t.page.waitForSelector('.bp-board .bp-drawn');
    const inks = await t.page.locator('.bp-board canvas').first().evaluate(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const seen = new Set(); for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) seen.add(`${d[i] >> 5},${d[i + 1] >> 5},${d[i + 2] >> 5}`); return seen.size; });
    assert.ok(inks >= 6, `${inks} couleurs`);
    await t.shot('accueil-vignettes');
  });
  test('téléphone : les barres ne se recouvrent pas, le volet d\'un outil reste à l\'écran, l\'accueil tient en largeur', { width: 390, height: 760, touch: true }, async t => {
    const bars = await Promise.all(['.bp-top-left', '.bp-top-right', '.bp-toolbar', '.bp-corner'].map(s => t.box(s)));
    for (const [i, a] of bars.entries()) for (const b of bars.slice(i + 1)) assert.ok(apart(a, b), JSON.stringify([a, b]));
    await t.page.locator('[data-id="tool-shape"]').tap();
    const p = await t.box('.bp-panel');
    assert.ok(p.x >= 0 && p.x + p.width <= 390 && apart(p, bars[2]), JSON.stringify(p));
    await t.shot('telephone');
    await t.page.keyboard.press('Escape');
    await t.page.locator('[data-id="tool-insert"]').tap();
    await t.page.waitForSelector('.bp-rows');
    assert.ok((await t.box('.bp-rows')).width > 280);
    await t.shot('telephone-inserer');
    await t.page.keyboard.press('Escape');
    await t.page.locator('[data-id="home"]').tap();
    await t.page.waitForSelector('.bp-board');
    assert.equal(await t.page.locator('.bp-home').evaluate(e => e.scrollWidth - e.clientWidth), 0);
  });
};
