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
    assert.match(await t.page.evaluate(() => document.activeElement.textContent), /sous-sujet|subtopic/i);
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
  // Une carte à deux côtés, à la souris seulement : le « + » en pointillé de chaque bord du sujet central.
  const add = (t, side) => t.page.locator(`.bp-add.bp-anchor-${side}`);
  const pick = async (t, text) => { const b = await boxOf(named(t, text)); await t.page.mouse.click(b.cx, b.cy); };
  const press = async n => { const b = await boxOf(n); await n.page().mouse.click(b.cx, b.cy); };
  const write = async (t, text) => { await t.page.keyboard.type(text); await t.page.keyboard.press('Escape'); };
  async function sides(t) {
    await t.clear();
    await t.page.mouse.move(...(t.page.viewportSize().width < 900 ? [360, 220] : [640, 380])); await t.page.keyboard.press('d');
    await t.page.keyboard.press('Control+a'); await write(t, 'Centre');
    for (const [side, text] of [['e', 'Droite 1'], ['e', 'Droite 2'], ['w', 'Gauche 1'], ['w', 'Gauche 2']]) { await pick(t, 'Centre'); await press(add(t, side)); await write(t, text); }
  }
  const visible = async t => (await t.page.locator('.bp-node[data-type="shape"]:visible .bp-text').allInnerTexts()).map(s => s.trim()).sort();
  for (const [name, options] of [['clair', {}], ['700 x 400 sombre', { width: 700, height: 400, theme: 'dark' }]]) test(`carte à la souris ${name} : un « + » de chaque côté du sujet, et un bouton − par côté qui ne replie que le sien`, options, async t => {
    await sides(t);
    const at = {};
    for (const n of ['Centre', 'Droite 1', 'Droite 2', 'Gauche 1', 'Gauche 2']) at[n] = await boxOf(named(t, n));
    assert.ok(at['Droite 1'].x > at.Centre.x + at.Centre.width && at['Gauche 1'].x + at['Gauche 1'].width < at.Centre.x);
    assert.ok(at['Droite 1'].cy < at['Droite 2'].cy && at['Gauche 1'].cy < at['Gauche 2'].cy);
    await pick(t, 'Centre'); await t.shot(`carte-deux-cotes-${name}`);
    const fold = side => named(t, 'Centre').locator(`.bp-fold-${side}`);
    assert.equal(await named(t, 'Centre').locator('.bp-fold').count(), 2);
    const bar = await boxOf(t.page.locator('.bp-context')); for (const side of ['e', 'w']) assert.ok((await boxOf(add(t, side))).y >= bar.y + bar.height || (await boxOf(add(t, side))).y + 22 <= bar.y, 'la barre laisse voir les « + »');
    // Le bouton qui plie et celui qui ajoute ne se touchent pas.
    for (const side of ['e', 'w']) { const [f, a] = [await boxOf(fold(side)), await boxOf(add(t, side))]; assert.ok(a.y + a.height <= f.y || (side === 'e' ? a.x >= f.x + f.width : a.x + a.width <= f.x), `${side} : ${JSON.stringify([f, a])}`); for (const n of ['Droite 1', 'Droite 2', 'Gauche 1', 'Gauche 2']) { const o = at[n]; assert.ok(a.x + a.width <= o.x || o.x + o.width <= a.x || a.y + a.height <= o.y || o.y + o.height <= a.y, `le + couvre ${n}`); } }
    await press(fold('w')); assert.deepEqual(await visible(t), ['Centre', 'Droite 1', 'Droite 2']);
    assert.equal(await fold('w').innerText(), '2'); assert.equal(await fold('e').getAttribute('aria-expanded'), 'true');
    await t.shot(`carte-un-cote-replie-${name}`);
    await press(fold('e')); assert.deepEqual(await visible(t), ['Centre']);
    await press(fold('w')); assert.deepEqual(await visible(t), ['Centre', 'Gauche 1', 'Gauche 2']);
    // Ajouter du côté replié le rouvre, sans toucher l'autre ; une seule annulation.
    await press(fold('w')); await pick(t, 'Centre'); await press(add(t, 'e')); await write(t, 'Droite 3');
    assert.deepEqual(await visible(t), ['Centre', 'Droite 1', 'Droite 2', 'Droite 3']);
  });
  test('le « + » d\'un sujet pousse vers l\'extérieur ; la barre ajoute un sujet à côté, juste après lui', async t => {
    await sides(t);
    await pick(t, 'Gauche 1');
    assert.equal(await add(t, 'e').count(), 0, 'pas de « + » vers le parent');
    await press(add(t, 'w')); await write(t, 'Détail');
    const [a, b] = [await boxOf(named(t, 'Détail')), await boxOf(named(t, 'Gauche 1'))]; assert.ok(a.x + a.width < b.x && Math.abs(a.cy - b.cy) < 3, 'en face de son parent');
    // La barre de la sélection ne cache aucun sujet voisin.
    for (const n of ['Centre', 'Droite 2', 'Gauche 1', 'Gauche 2']) { await pick(t, n); const bar = await boxOf(t.page.locator('.bp-context')); for (const o of await Promise.all((await named(t, '').all()).map(boxOf))) assert.ok(bar.x + bar.width <= o.x || o.x + o.width <= bar.x || bar.y + bar.height <= o.y || o.y + o.height <= bar.y, `la barre de ${n} couvre un sujet`); }
    await pick(t, 'Droite 1'); await t.shot('carte-barre'); await t.page.click('.bp-context [data-id="sibling"]'); await write(t, 'Entre deux');
    const [d1, mid, d2] = [await boxOf(named(t, 'Droite 1')), await boxOf(named(t, 'Entre deux')), await boxOf(named(t, 'Droite 2'))];
    assert.ok(d1.cy < mid.cy && mid.cy < d2.cy, 'entre les deux, pas après le suivant');
    // Le point du dessus ajoute avant ; Ctrl et une flèche font pareil.
    await pick(t, 'Entre deux'); assert.ok(!(await t.page.locator('.bp-anchor-n').isVisible()), 'pas de point posé sur le sujet voisin');
    await pick(t, 'Droite 1'); await press(t.page.locator('.bp-anchor-n')); await write(t, 'Avant tout');
    assert.ok((await boxOf(named(t, 'Avant tout'))).cy < (await boxOf(named(t, 'Droite 1'))).cy);
    await pick(t, 'Droite 2'); await t.page.keyboard.press('Control+ArrowRight'); await write(t, 'Au clavier');
    assert.ok((await boxOf(named(t, 'Au clavier'))).x > (await boxOf(named(t, 'Droite 2'))).x);
    assert.equal(await t.count('line'), 8); assert.equal(await t.page.locator('.bp-node[data-type="line"] .bp-cap').count(), 0, 'aucune flèche dans la carte');
    await pick(t, 'Centre'); await t.page.click('.bp-context [data-id="child"]'); await write(t, 'Par la barre'); assert.equal(await seen(t), 10);
  });
  test('tirer le « + » relie toujours ; un sujet passé de l\'autre côté change de bouton', async t => {
    await sides(t);
    const b = await boxOf(named(t, 'Droite 2')); await t.drag([b.cx, b.cy], [b.cx - 420, b.cy + 160]);
    await pick(t, 'Centre'); await press(named(t, 'Centre').locator('.bp-fold-w'));
    assert.deepEqual(await visible(t), ['Centre', 'Droite 1']);
    await t.page.keyboard.press('+'); assert.equal(await seen(t), 5);
    const n = await boxOf(add(t, 'e')); await t.drag([n.cx, n.cy], [n.cx + 60, n.cy - 220]);
    assert.equal(await t.count('note'), 1);
  });
  test('en lecture ou en présentation, chaque côté se plie seul aussi, pour l\'écran', async t => {
    await sides(t);
    await t.page.keyboard.press('Escape'); await t.page.keyboard.press('f'); await t.drag([240, 180], [1040, 620]); await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Escape');
    await t.page.click('[data-id="present"]'); await t.page.waitForTimeout(700);
    await press(named(t, 'Centre').locator('.bp-fold-e')); assert.deepEqual(await visible(t), ['Centre', 'Gauche 1', 'Gauche 2']);
    await t.page.keyboard.press('Escape'); await t.page.waitForTimeout(500); assert.equal(await seen(t), 5);
  });
  test('un organigramme fléché garde un départ de connecteur libre à côté de son bouton −', async t => {
    await t.clear();
    await t.page.keyboard.press('r'); await t.drag([300, 300], [440, 380]); await t.page.keyboard.type('Un'); await t.page.keyboard.press('Escape');
    await t.page.keyboard.press('Control+ArrowRight'); await write(t, 'Deux');
    await pick(t, 'Un'); const [f, a] = [await boxOf(named(t, 'Un').locator('.bp-fold')), await boxOf(t.page.locator('.bp-anchor-e'))]; assert.ok(a.x >= f.x + f.width, JSON.stringify([f, a]));
    await press(t.page.locator('.bp-anchor-e')); await write(t, 'Trois'); assert.equal(await seen(t), 3);
  });
  test('supprimer un sujet referme sa place ; annuler rend la carte d\'avant', async t => {
    await map(t);
    const gap = async () => (await boxOf(named(t, 'Après'))).cy - (await boxOf(named(t, 'Avant'))).cy;
    const wide = await gap();
    await pick(t, 'Pendant'); await t.page.keyboard.press('Delete'); assert.ok(await gap() < wide - 10, 'la place se referme');
    await t.page.keyboard.press('Control+z'); assert.equal(await seen(t), 6); assert.ok(Math.abs(await gap() - wide) < 1);
  });
  test('une branche repliée suit sa tête : alignée avec d\'autres, ou emmenée par son cadre', async t => {
    await map(t);
    const offset = async () => { const [a, s] = [await boxOf(named(t, 'Avant')), await boxOf(named(t, 'Salle'))]; return [s.cx - a.cx, s.cy - a.cy].map(Math.round); };
    const was = await offset(); const near = async why => { const now = await offset(); assert.ok(Math.abs(now[0] - was[0]) <= 2 && Math.abs(now[1] - was[1]) <= 2, `${why} : ${was} puis ${now}`); };
    await pick(t, 'Avant'); await t.page.keyboard.press('-');
    const a = await boxOf(named(t, 'Avant'));
    // Un cadre autour de la tête seule, puis on le tire par son titre.
    await t.page.keyboard.press('Escape'); await t.page.keyboard.press('f'); await t.drag([a.x - 12, a.y - 12], [a.x + a.width + 12, a.y + a.height + 12]); await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Escape');
    const title = await boxOf(t.page.locator('.bp-frame-title')); await t.drag([title.cx, title.cy], [title.cx + 30, title.cy - 90]);
    assert.ok((await boxOf(named(t, 'Avant'))).cy < a.cy - 60, 'la tête a suivi le cadre');
    await pick(t, 'Avant'); await t.page.keyboard.press('+'); await near('avec le cadre');
    await t.page.keyboard.press('-'); const p = await boxOf(named(t, 'Pendant')); await t.page.keyboard.down('Shift'); await t.page.mouse.click(p.cx, p.cy); await t.page.keyboard.up('Shift');
    await t.page.click('.bp-context [data-id="arrange"]'); await t.page.locator('.bp-float .bp-btn, .bp-panel .bp-btn').first().click(); await t.page.keyboard.press('Escape');
    await pick(t, 'Avant'); await t.page.keyboard.press('+'); await near('alignée');
  });
  test('déplacer un cadre emmène les cadres qu\'il contient, leur contenu et ses traits libres', async t => {
    await t.clear();
    const frame = async (from, to) => { await t.page.keyboard.press('f'); await t.drag(from, to); await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Escape'); };
    await frame([200, 200], [800, 600]); await frame([300, 300], [560, 540]);
    await t.page.keyboard.press('n'); await t.page.mouse.click(430, 420); await write(t, 'Dedans');
    const note = await boxOf(t.page.locator('.bp-node[data-type="note"]')); const inner = await boxOf(t.page.locator('.bp-frame').nth(1));
    await t.page.keyboard.press('Escape'); const title = await boxOf(t.page.locator('.bp-frame-title').first()); await t.drag([title.cx, title.cy], [title.cx + 150, title.cy + 60]);
    const [n2, i2] = [await boxOf(t.page.locator('.bp-node[data-type="note"]')), await boxOf(t.page.locator('.bp-frame').nth(1))];
    assert.ok(Math.abs(n2.x - note.x - 150) < 12 && Math.abs(i2.x - inner.x - 150) < 12, JSON.stringify([note.x, n2.x, inner.x, i2.x]));
  });
  test('le commentaire d\'un sujet replié part avec lui, et la liste y ramène', async t => {
    await map(t);
    await pick(t, 'Salle'); await t.page.click('.bp-context [data-id="comment"]'); await t.page.keyboard.type('À réserver'); await t.page.keyboard.press('Enter');
    const pin = t.page.locator('.bp-pin'); await pin.waitFor(); await t.page.keyboard.press('Escape');
    const many = await pin.count();
    await pick(t, 'Avant'); await t.page.keyboard.press('-'); assert.equal(await seen(t), 4); assert.equal(await pin.count(), many - 1);
    await t.page.click('[data-id="comments"]'); await t.page.locator('.bp-menu-item', { hasText: 'À réserver' }).click(); await t.page.waitForTimeout(500);
    assert.ok(await named(t, 'Salle').isVisible()); assert.equal(await pin.count(), many);
  });
  test('en lecture seule, un cadre se replie avec son contenu, pour l\'écran', { gfs: [], reader: true }, async t => {
    const inside = () => t.page.locator('.bp-node:not([data-type="line"]):visible').count();
    const all = await inside(); const button = t.page.locator('.bp-frame > .bp-fold').first();
    await press(button); assert.ok(await inside() < all, `${await inside()} sur ${all}`);
    await press(button); assert.equal(await inside(), all);
  });
  // ---------- ajouter, depuis chaque sorte de sujet et par chaque chemin ----------
  const DRAWN = `[...document.querySelectorAll('.bp-stage [d], .bp-stage [style]')].filter(n => /NaN|undefined|Infinity/.test((n.getAttribute('d') ?? '') + (n.getAttribute('style') ?? ''))).length`;
  // Un sujet qu'on vient d'ajouter : à l'écran, à la bonne taille, choisi, relié à son parent par un trait dont les deux bouts les touchent, sans rien recouvrir.
  async function healthy(t, parent, add, text, why) {
    const count = await seen(t); const lines = await t.count('line');
    await add(); await t.page.waitForTimeout(350);
    const during = t.page.locator('.bp-editing'); assert.equal(await during.count(), 1, `${why} : on écrit tout de suite`);
    const near = async when => { const [n, s] = [await boxOf(t.page.locator('.bp-node.bp-selected')), await boxOf(t.page.locator('.bp-sel'))]; for (const k of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(n[k] - s[k]) < 4, `${why}, ${when} : le cadre bleu est sur le sujet (${k} ${n[k]} et ${s[k]})`); };
    await near('en écrivant');
    await write(t, text); await t.page.waitForTimeout(350); await near('après');
    assert.equal(await seen(t), count + 1, why); assert.equal(await t.count('line'), lines + 1, why); assert.equal(await t.page.evaluate(DRAWN), 0, `${why} : aucun tracé impossible`);
    const [p, c] = [await boxOf(parent), await boxOf(named(t, text))];
    assert.ok(c.width > c.height, `${why} : ${c.width} x ${c.height}`);
    const line = await t.page.evaluate(() => { const all = [...document.querySelectorAll('.bp-node[data-type="line"] .bp-line-path')]; return all.map(n => { const m = n.getScreenCTM(); return [0, n.getTotalLength()].map(l => { const q = n.getPointAtLength(l).matrixTransform(m); return [q.x, q.y]; }); }); });
    const on = (b, [x, y]) => x > b.x - 6 && x < b.x + b.width + 6 && y > b.y - 6 && y < b.y + b.height + 6;
    assert.ok(line.some(([a, b]) => (on(p, a) && on(c, b)) || (on(p, b) && on(c, a))), `${why} : un trait les relie (${JSON.stringify([p, c, line])})`);
    for (const o of await Promise.all((await t.page.locator('.bp-node[data-type="shape"]:visible').all()).map(boxOf))) if (Math.abs(o.x - c.x) + Math.abs(o.y - c.y) > 1) assert.ok(c.x + c.width <= o.x + 1 || o.x + o.width <= c.x + 1 || c.y + c.height <= o.y + 1 || o.y + o.height <= c.y + 1, `${why} : il ne recouvre rien`);
  }
  // Le tableau reste vivant : la molette appuyée déplace tout, depuis le fond comme depuis un sujet ou son « + » ; le zoom agrandit sujets et traits ensemble, et revient pareil.
  async function alive(t, why) {
    await t.page.waitForTimeout(350);
    const { width, height } = t.page.viewportSize(); const centre = named(t, '').first();
    const spots = { fond: [width * 0.6, height - 40], sujet: await boxOf(centre).then(b => [b.cx, b.cy]) }; const plus = t.page.locator('.bp-add:visible').first(); if (await plus.count()) { const b = await boxOf(plus); if (await t.page.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest('.bp-add')), [b.cx, b.cy])) spots['+'] = [b.cx, b.cy]; } // un volet peut passer devant
    for (const spot of Object.keys(spots)) for (const way of [1, -1]) {
      const [x, y] = spots[spot];
      const was = await boxOf(centre); await t.page.mouse.move(x, y); await t.page.mouse.down({ button: 'middle' }); await t.page.mouse.move(x + 20 * way, y + 12 * way, { steps: 3 }); await t.page.mouse.up({ button: 'middle' });
      const now = await boxOf(centre); assert.ok(Math.abs(now.x - was.x - 20 * way) < 1.5 && Math.abs(now.y - was.y - 12 * way) < 1.5, `${why} : la molette appuyée déplace le tableau, depuis ${spot}`);
      if (spot !== 'fond') { spots[spot][0] += 20 * way; spots[spot][1] += 12 * way; }
    }
    const size = async () => [(await boxOf(centre)).width, (await boxOf(t.page.locator('.bp-node[data-type="line"] .bp-line-path').first())).width]; const was = await size(); const z = await t.page.locator('[data-id="zoom"]').innerText();
    await t.page.click('[data-id="zoom-in"]'); await t.page.waitForTimeout(350); const big = await size(); big.forEach((n, i) => assert.ok(n > was[i] * 1.1, `${why} : le zoom agrandit tout (${was} puis ${big})`));
    await t.page.click('[data-id="zoom-out"]'); await t.page.waitForTimeout(350); assert.equal(await t.page.locator('[data-id="zoom"]').innerText(), z); (await size()).forEach((n, i) => assert.ok(Math.abs(n - was[i]) < 1.5, `${why} : revenu pareil`));
    assert.equal(await t.page.evaluate(DRAWN), 0); assert.deepEqual(t.errors, [], why);
  }
  const WAYS = {
    'le + en pointillé': t => press(t.page.locator('.bp-add:visible').first()), 'la barre': t => t.page.click('.bp-context [data-id="child"]'), Tab: t => t.page.keyboard.press('Tab'),
    'le clic droit': async (t, n) => { const b = await boxOf(n); await t.page.mouse.click(b.cx, b.cy, { button: 'right' }); await t.page.keyboard.press('ArrowRight'); await t.page.keyboard.press('Enter'); },
  };
  for (const [name, options] of [['clair', {}], ['700 x 400 sombre', { width: 700, height: 400, theme: 'dark' }]]) test(`modèle de carte mentale ${name} : chaque chemin ajoute un enfant entier et relié`, { hash: '#home', ...options }, async t => {
    await t.page.locator('.bp-tpl, .bp-home button', { hasText: 'Carte mentale' }).first().click(); await t.page.waitForSelector('.bp-node'); await t.page.waitForTimeout(400);
    let i = 0;
    for (const [way, add] of Object.entries(WAYS)) { const idea = named(t, `Idée ${i + 1}`); await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Shift+Digit1'); await t.page.waitForTimeout(350); await pick(t, `Idée ${i + 1}`); i += 1; await healthy(t, idea, () => add(t, idea), `Enfant ${i}`, `Idée ${i}, ${way}`); }
    await t.shot(`modele-carte-${name}`); await alive(t, 'après quatre ajouts');
    await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Shift+Digit1'); await t.page.waitForTimeout(350);
    await pick(t, 'Enfant 1'); await healthy(t, named(t, 'Enfant 1'), () => t.page.keyboard.press('Tab'), 'Petit', 'enfant d\'un enfant');
    await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Shift+Digit1'); await t.page.waitForTimeout(350);
    await pick(t, 'Idée 2'); await healthy(t, named(t, 'Sujet central'), () => t.page.click('.bp-context [data-id="sibling"]'), 'Voisin', 'sujet à côté');
  });
  for (const shape of ['rect', 'round', 'ellipse', 'diamond', 'hexagon']) test(`forme ${shape} tracée à la main : Tab en fait une carte, puis chaque chemin y ajoute`, async t => {
    await t.clear(); await t.page.mouse.click(640, 400, { button: 'right' }); await t.page.keyboard.press('ArrowRight'); await t.page.locator(`.bp-menu-sub [data-shape="${shape}"]`).click(); await write(t, 'Départ');
    const n = named(t, 'Départ');
    await pick(t, 'Départ'); await healthy(t, n, () => t.page.keyboard.press('Tab'), 'Premier', `${shape}, Tab`);
    let i = 0; for (const [way, add] of Object.entries(WAYS)) { i += 1; await pick(t, 'Premier'); await healthy(t, named(t, 'Premier'), () => add(t, named(t, 'Premier')), `Suite ${i}`, `${shape}, ${way}`); } await alive(t, shape);
  });
  test('taille du texte sur « Auto » : le sujet pousse toujours des enfants entiers', async t => {
    await sides(t);
    await pick(t, 'Droite 1'); await t.page.click('.bp-context [data-id="size"]'); await t.page.getByRole('button', { name: 'Taille automatique' }).click(); await t.page.keyboard.press('Escape');
    await pick(t, 'Droite 1'); await healthy(t, named(t, 'Droite 1'), () => t.page.keyboard.press('Tab'), 'Sous auto', 'taille automatique'); await alive(t, 'taille automatique');
  });
};
