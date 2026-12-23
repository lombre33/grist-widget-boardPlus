// Replier, déplier, ajouter au clavier et au clic droit : à la vraie souris et au vrai clavier. Chargé par run.cjs.
const assert = require('node:assert/strict');

const seen = t => t.page.locator('.bp-node[data-type="shape"]:visible').count();
const named = (t, text) => t.page.locator('.bp-node[data-type="shape"]', { hasText: text });
const boxOf = async n => { const b = await n.boundingBox(); return { ...b, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }; };
// Une carte tapée au clavier : Plan → (Avant → (Salle, Badges), Pendant, Après).
async function map(t) {
  await t.clear();
  await t.page.mouse.move(420, 380);
  const k = t.page.keyboard;
  await k.press('d');
  await k.press('Control+a'); await k.type('Plan');
  await k.press('Tab'); await k.type('Avant');
  await k.press('Enter'); await k.press('Enter'); await k.type('Pendant');
  await k.press('Enter'); await k.press('Enter'); await k.type('Après');
  await k.press('Enter'); await k.press('Escape');
  const a = await boxOf(named(t, 'Avant'));
  await t.page.mouse.click(a.cx, a.cy);
  await k.press('Tab'); await k.type('Salle');
  await k.press('Enter'); await k.press('Enter'); await k.type('Badges');
  await k.press('Enter'); await k.press('Escape');
}
module.exports = test => {
  test('carte au clavier : Tab un enfant, Entrée un frère, l\'arbre reste rangé, rien ne se chevauche', async t => {
    await map(t);
    assert.equal(await seen(t), 6);
    assert.equal(await t.count('line'), 5);
    const all = {};
    for (const n of ['Plan', 'Avant', 'Pendant', 'Après', 'Salle', 'Badges']) all[n] = await boxOf(named(t, n));
    assert.ok(all.Avant.cy < all.Pendant.cy && all.Pendant.cy < all['Après'].cy, 'les frères dans l\'ordre');
    assert.ok(all.Salle.x > all.Avant.x + all.Avant.width && all.Salle.cy < all.Badges.cy);
    const list = Object.values(all);
    list.forEach((a, i) => list.slice(i + 1).forEach(b => assert.ok(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y, 'aucun chevauchement')));
    await t.shot('carte-clavier');
    // Un sujet laissé vide ne reste pas.
    await t.page.mouse.click(all.Badges.cx, all.Badges.cy);
    await t.page.keyboard.press('Enter'); await t.page.keyboard.press('Escape');
    assert.equal(await seen(t), 6);
  });
  test('boutons − et + : la branche se cache et se compte, les autres se rapprochent, le clavier et « Annuler » suivent', async t => {
    await map(t);
    const gap = async () => (await boxOf(named(t, 'Pendant'))).cy - (await boxOf(named(t, 'Avant'))).cy;
    const wide = await gap();
    const b = await boxOf(named(t, 'Avant').locator('.bp-fold'));
    await t.page.mouse.click(b.cx, b.cy);
    assert.equal(await seen(t), 4);
    assert.equal(await named(t, 'Avant').locator('.bp-fold').innerText(), '2');
    assert.ok(await gap() < wide, 'la place se referme');
    await t.shot('carte-repliee');
    // Déplacer la tête repliée emmène sa branche.
    const a = await boxOf(named(t, 'Avant'));
    await t.drag([a.cx, a.cy], [a.cx + 60, a.cy - 120]);
    await t.page.keyboard.press('+');
    assert.equal(await seen(t), 6);
    const [head, kid] = [await boxOf(named(t, 'Avant')), await boxOf(named(t, 'Salle'))];
    assert.ok(kid.x > head.x + head.width && Math.abs(kid.cy - head.cy) < 80, 'la branche a suivi');
    await t.page.keyboard.press('-');
    assert.equal(await seen(t), 4);
    await t.page.keyboard.press('Control+z');
    assert.equal(await seen(t), 6);
    // Une recherche déplie ce qu'elle trouve.
    await t.page.keyboard.press('-');
    await t.page.click('[data-id="search"]'); await t.page.keyboard.type('badges'); await t.page.keyboard.press('Enter');
    await t.page.waitForTimeout(250);
    assert.ok(await named(t, 'Badges').isVisible());
    // Supprimer une tête repliée emporte ce qu'elle cache.
    await t.page.keyboard.press('Escape');
    const h2 = await boxOf(named(t, 'Avant')); await t.page.mouse.click(h2.cx, h2.cy);
    await t.page.keyboard.press('-'); await t.page.keyboard.press('Delete');
    assert.equal(await t.page.locator('.bp-node[data-type="shape"]').count(), 3);
  });
  test('cadre : il se replie avec son contenu en un bandeau, et revient', async t => {
    await t.clear();
    await t.page.keyboard.press('f'); await t.drag([300, 200], [800, 560]); await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Escape');
    await t.page.keyboard.press('n'); await t.page.mouse.click(500, 380); await t.page.keyboard.type('Dedans'); await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Escape');
    const note = t.page.locator('.bp-node[data-type="note"]');
    const fold = async () => { const b = await boxOf(t.page.locator('.bp-frame .bp-fold')); await t.page.mouse.click(b.cx, b.cy); };
    await fold();
    assert.ok(!(await note.isVisible()));
    assert.ok((await boxOf(t.page.locator('.bp-frame'))).height < 80);
    await t.shot('cadre-replie');
    await fold();
    assert.ok(await note.isVisible());
    assert.ok((await boxOf(t.page.locator('.bp-frame'))).height > 300);
  });
  test('liste à cocher : un clic coche, sans ouvrir ni déplacer la note', async t => {
    await t.clear();
    await t.page.keyboard.press('n'); await t.page.mouse.click(500, 380);
    await t.page.keyboard.type('[ ] pain'); await t.page.keyboard.press('Shift+Enter'); await t.page.keyboard.type('[ ] lait'); await t.page.keyboard.press('Escape');
    const boxes = t.page.locator('.bp-tick');
    assert.equal(await boxes.count(), 2);
    const b = await boxOf(boxes.nth(1)); await t.page.mouse.click(b.cx, b.cy);
    assert.deepEqual(await boxes.allInnerTexts(), ['☐', '☑']);
    assert.equal(await t.page.locator('.bp-editing').count(), 0);
    await t.shot('cases');
    await t.page.keyboard.press('Control+z');
    assert.deepEqual(await boxes.allInnerTexts(), ['☐', '☐']);
  });
  for (const [name, options] of [['clair', {}], ['700 x 400 sombre anglais', { width: 700, height: 400, theme: 'dark', lang: 'en-US' }]]) test(`clic droit ${name} : le deuxième volet s'ouvre au survol et pose à cet endroit`, options, async t => {
    await t.clear();
    const at = [380, 200];
    await t.page.mouse.click(...at, { button: 'right' });
    const add = t.page.locator('.bp-menu-item', { hasText: /^(Ajouter|Add)/ }).first();
    const a = await boxOf(add); await t.page.mouse.move(a.cx, a.cy, { steps: 4 });
    const sub = t.page.locator('.bp-menu-sub'); await sub.waitFor();
    await t.page.waitForTimeout(100);
    const s = await sub.boundingBox(); const size = t.page.viewportSize();
    assert.ok(s.x >= 0 && s.y >= 0 && s.x + s.width <= size.width && s.y + s.height <= size.height, 'le volet tient dans l\'écran');
    await t.shot(`ajouter-${name}`);
    await sub.locator('[data-shape="diamond"]').click();
    assert.equal(await t.page.locator('.bp-float').count(), 0);
    const d = await boxOf(t.page.locator('.bp-node[data-type="shape"]'));
    assert.ok(Math.abs(d.cx - at[0]) < 4 && Math.abs(d.cy - at[1]) < 4, 'posée sous le clic');
    await t.page.keyboard.press('Escape');
    // Au clavier, et sur un élément : enfant d'abord.
    await t.page.mouse.click(...at, { button: 'right' });
    await t.page.keyboard.press('ArrowRight');
    assert.match(await t.page.evaluate(() => document.activeElement.textContent), /enfant|child/i);
    await t.page.keyboard.press('Escape');
    assert.equal(await sub.count(), 0); assert.equal(await t.page.locator('.bp-menu').count(), 1, 'Échap ferme un volet à la fois');
    await t.page.keyboard.press('ArrowRight'); await t.page.keyboard.press('Enter');
    assert.equal(await seen(t), 2);
  });
  test('en présentation, replier ne vaut que pour l\'écran : en sortant, la carte est comme avant', async t => {
    await map(t);
    await t.page.keyboard.press('f'); await t.drag([300, 200], [800, 560]); await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Escape');
    await t.page.click('[data-id="present"]'); await t.page.waitForTimeout(700);
    const b = await boxOf(named(t, 'Avant').locator('.bp-fold')); await t.page.mouse.click(b.cx, b.cy);
    await t.page.waitForTimeout(100);
    assert.equal(await seen(t), 4); assert.match(await t.page.locator('.bp-present-count').innerText(), /1 \/ 1/, 'le clic ne change pas d\'écran');
    await t.shot('replier-presenter');
    await t.page.keyboard.press('Escape'); await t.page.waitForTimeout(500);
    assert.equal(await seen(t), 6);
  });
  test('raccourcis d\'ajout : A ouvre tout au clavier, K, W, J et D posent sous le pointeur', async t => {
    await t.clear();
    await t.page.mouse.move(640, 400);
    await t.page.keyboard.press('a');
    assert.ok(await t.page.locator('.bp-menu .bp-menu-tiles').isVisible());
    await t.page.keyboard.press('Enter');
    const n = await boxOf(t.page.locator('.bp-node[data-type="note"]'));
    assert.ok(Math.abs(n.cx - 640) < 4 && Math.abs(n.cy - 400) < 4);
    await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Escape');
    await t.page.mouse.move(900, 250);
    await t.page.keyboard.press('k');
    await t.page.locator('#bp-insert input[type="url"]').fill('https://example.org/x'); await t.page.keyboard.press('Enter');
    const c = await boxOf(t.page.locator('.bp-node[data-type="card"]'));
    assert.ok(Math.abs(c.cx - 900) < 4 && Math.abs(c.cy - 250) < 4, 'la carte sous le pointeur');
    await t.page.keyboard.press('Escape');
    for (const [key, what] of [['w', '.pp-modal .bp-tpls'], ['j', '#bp-insert .bp-row-line']]) { await t.page.keyboard.press(key); await t.page.locator(what).first().waitFor(); await t.page.keyboard.press('Escape'); await t.page.waitForTimeout(200); }
  });
};
