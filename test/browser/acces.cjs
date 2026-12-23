// Sans souris : au doigt (de vrais événements tactiles), au clavier seul, et ce qu'un lecteur d'écran entend. Chargé par run.cjs.
const assert = require('node:assert/strict');

const TOUCH = { width: 820, height: 1000, touch: true, engines: ['chromium'] }; // les doigts passent par un protocole que seul Chromium offre aux essais
const node = (t, text) => t.page.locator('.bp-node', { hasText: text }).first();
const fingers = async t => {
  const cdp = await t.context.newCDPSession(t.page);
  const send = (type, list) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: list.map(([x, y], id) => ({ x, y, id })) });
  return {
    async move(from, to, steps = 8) { await send('touchStart', from); for (let i = 1; i <= steps; i++) await send('touchMove', from.map(([x, y], k) => [x + (to[k][0] - x) * i / steps, y + (to[k][1] - y) * i / steps])); await send('touchEnd', []); await t.page.waitForTimeout(80); },
    async hold(at, ms) { await send('touchStart', [at]); await t.page.waitForTimeout(ms); await send('touchEnd', []); await t.page.waitForTimeout(80); },
  };
};
const world = t => t.page.locator('.bp-world').evaluate(n => { const m = new DOMMatrix(getComputedStyle(n).transform); return { x: m.e, y: m.f, z: m.a }; });
const put = async (t, x, y, text) => { await t.page.click('[data-id="tool-note"]'); await t.page.touchscreen.tap(x, y); await t.page.keyboard.type(text); await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Escape'); };

module.exports = test => {
  test('au doigt : poser une note, la glisser, déplacer la vue, pincer pour zoomer', TOUCH, async t => {
    const f = await fingers(t);
    await t.clear();
    await put(t, 300, 420, 'Au doigt');
    const a = await node(t, 'Au doigt').boundingBox();
    const c = [a.x + a.width / 2, a.y + a.height / 2];
    await f.move([c], [[c[0] + 120, c[1] + 60]]);
    const b = await node(t, 'Au doigt').boundingBox();
    assert.ok(Math.abs(b.x - a.x - 120) < 15 && Math.abs(b.y - a.y - 60) < 15, `glissée de ${b.x - a.x}, ${b.y - a.y}`);
    const v = await world(t);
    await f.move([[300, 800]], [[380, 760]]);
    const w = await world(t);
    assert.ok(Math.abs(w.x - v.x - 80) < 2 && Math.abs(w.y - v.y + 40) < 2, 'un doigt dans le vide déplace la vue');
    await f.move([[300, 700], [400, 700]], [[250, 700], [450, 700]]);
    assert.ok(Math.abs((await world(t)).z / w.z - 2) < 0.1, 'deux doigts zooment');
  });
  test('au doigt : un appui long ouvre le menu, sur le vide et sur une note ; un appui court non', TOUCH, async t => {
    const f = await fingers(t);
    await t.clear();
    await put(t, 300, 420, 'Appui');
    await f.hold([600, 750], 200);
    assert.equal(await t.page.locator('.bp-menu').count(), 0);
    await f.hold([600, 750], 750);
    await t.page.getByRole('menuitem', { name: /^Ajouter/ }).waitFor();
    await t.shot('appui-long');
    await t.page.getByRole('menuitem', { name: /^Ajouter/ }).tap();
    await t.page.getByRole('menuitem', { name: /^Note/ }).last().tap();
    await t.page.keyboard.press('Escape');
    assert.equal(await t.count('note'), 2);
    const b = await node(t, 'Appui').boundingBox();
    await f.hold([b.x + b.width / 2, b.y + b.height / 2], 750);
    await t.page.getByRole('menuitem', { name: /^Dupliquer/ }).waitFor();
    await t.page.keyboard.press('Escape');
  });
  test('au doigt : toucher deux fois écrit dans la note', TOUCH, async t => {
    await t.clear();
    await put(t, 300, 420, 'Deux');
    const b = await node(t, 'Deux').boundingBox();
    for (let i = 0; i < 2; i++) await t.page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await t.page.keyboard.type(' fois');
    await t.page.keyboard.press('Escape');
    assert.match(await t.page.locator('.bp-node[data-type="note"]').innerText(), /fois/);
  });
  test('au clavier seul : Tab va d\'élément en élément sans rien créer, Entrée écrit, les flèches déplacent', {}, async t => {
    const total = await t.page.locator('.bp-node').count();
    await t.page.locator('.bp-stage').focus();
    const seen = [];
    for (let i = 0; i < 6; i++) { await t.page.keyboard.press('Tab'); seen.push(await t.page.evaluate(() => document.activeElement.closest('.bp-node')?.dataset.key ?? null)); }
    assert.equal(new Set(seen.filter(Boolean)).size, 6, 'six éléments différents');
    assert.equal(await t.page.locator('.bp-node').count(), total, 'rien n\'est créé');
    await t.page.keyboard.press('Shift+Tab');
    assert.equal(await t.page.evaluate(() => document.activeElement.dataset.key), seen[4]);
    const at = () => t.page.locator(`.bp-node[data-key="${seen[4]}"]`).evaluate(n => n.style.transform);
    const before = await at();
    await t.page.keyboard.press('Shift+ArrowRight');
    assert.notEqual(await at(), before);
    assert.equal(await t.page.evaluate(() => document.activeElement.dataset.key), seen[4], 'le clavier reste sur l\'élément déplacé');
    await t.shot('clavier-seul');
    await t.page.keyboard.press('Tab');
    assert.equal(await t.page.locator('.bp-node').count(), total, 'le tour continue après un déplacement');
  });
  test('la touche O dessine une ellipse', {}, async t => {
    await t.clear();
    await t.page.keyboard.press('o');
    await t.drag([500, 300], [700, 420]);
    await t.page.keyboard.press('Escape');
    assert.match(await t.page.locator('.bp-node').getAttribute('aria-label'), /Ellipse/);
  });
  test('lecteur d\'écran : chaque élément et chaque bouton a un nom', {}, async t => {
    const mute = await t.page.evaluate(() => {
      const name = n => n.getAttribute('aria-label') || n.getAttribute('title') || n.textContent.trim() || n.labels?.[0]?.textContent.trim() || '';
      return [...document.querySelectorAll('.bp-node, button, input:not([type="file"]), select, textarea, [role="menuitem"], [role="tab"]')].filter(n => n.checkVisibility() && !name(n)).map(n => n.outerHTML.slice(0, 160));
    });
    assert.deepEqual(mute, []);
    const labels = await t.page.locator('.bp-node').evaluateAll(list => list.map(n => n.getAttribute('aria-label')));
    assert.ok(labels.every(x => /\S/.test(x ?? '')), 'type et texte');
    assert.ok(labels.some(x => /^Note : \S/.test(x)), labels.slice(0, 5).join(' | '));
  });
};
