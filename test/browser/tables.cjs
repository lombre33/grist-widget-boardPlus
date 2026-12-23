// Les tables et le kanban posés sur le tableau, à la vraie souris et au vrai clavier. Chargé par run.cjs.
const assert = require('node:assert/strict');

const NARROW = { width: 700, height: 400, theme: 'dark', lang: 'en-US' };
const tab = async (t, name) => { await t.clear(); await t.page.keyboard.press('i'); await t.page.getByRole('tab', { name, exact: true }).click(); await t.page.waitForTimeout(120); };
const place = async (t, node) => { await t.page.locator('.bp-insert-main .gf-btn-primary').click(); await t.page.locator(node).first().waitFor(); await t.page.waitForTimeout(400); };
const table = async (t, name) => { await tab(t, 'Table'); if (name) { await t.page.locator('#bp-insert select').first().selectOption(name); await t.page.waitForTimeout(80); } await place(t, '.bp-live'); };
const board = async t => { await tab(t, 'Kanban'); await place(t, '.bp-kanban .bp-kan-card'); };
const mid = async (t, sel) => { const b = await t.box(sel); return [b.x + b.width / 2, b.y + b.height / 2]; };
const pull = async (t, from, to, shot) => { await t.page.mouse.move(...from); await t.page.mouse.down(); await t.page.mouse.move(from[0] + 12, from[1] + 9); await t.page.mouse.move(...to, { steps: 6 }); if (shot) await t.shot(shot); await t.page.mouse.up(); await t.page.waitForTimeout(350); };
const cells = t => t.page.locator('.bp-live .bp-tab-row:not(.bp-tab-head)').evaluateAll(l => l.map(r => [...r.querySelectorAll('.bp-tab-cell')].map(c => c.innerText.trim())));
const free = t => t.page.locator('.bp-free .bp-tab-row').evaluateAll(l => l.map(r => [...r.querySelectorAll('.bp-tab-cell')].map(c => c.innerText.trim())));
const undoToast = async t => { await t.page.locator('.bp-toast-act').last().click(); await t.page.waitForTimeout(350); };
const note = async (t, x, y, text) => { await t.page.mouse.move(x, y); await t.page.keyboard.press('n'); await t.page.mouse.click(x, y); await t.page.keyboard.type(text); await t.page.keyboard.press('Escape'); };
const lane = n => `.bp-kan-lane:nth-child(${n})`;
const titles = (t, n) => t.page.locator(`${lane(n)} .bp-kan-card b`).allInnerTexts();

module.exports = test => {
  for (const [name, options] of [['clair', {}], ['700 x 400 sombre anglais', NARROW]]) test(`table de Grist ${name} : la poser, la trier, la filtrer, changer de page`, options, async t => {
    await tab(t, 'Table');
    await t.shot(`table-choix-${name}`);
    await t.page.locator('#bp-insert select').first().selectOption('Requests'); await t.page.waitForTimeout(80);
    await place(t, '.bp-live');
    await t.shot(`table-${name}`);
    const first = (await cells(t))[0];
    assert.equal((await cells(t)).length, 10); assert.equal(first.length, 6);
    await t.page.locator('.bp-tab-turn[data-act="tab-next"]').click();
    assert.match(await t.page.locator('.bp-tab-count').innerText(), /^11 .* 96$/);
    await t.page.locator('.bp-tab-name').first().click(); await t.page.waitForTimeout(80);
    await t.shot(`table-menu-${name}`);
    await t.page.locator('.bp-menu-item').first().click(); await t.page.waitForTimeout(100);
    const kinds = (await cells(t)).map(r => r[0]); assert.deepEqual(kinds, [...kinds].sort((a, b) => a.localeCompare(b)));
    await t.page.click('[data-id="tab-filter"]'); await t.page.locator('.bp-menu-item').first().click(); await t.page.locator('.bp-menu-sub .bp-menu-item').nth(1).click(); await t.page.waitForTimeout(100);
    assert.equal(new Set((await cells(t)).map(r => r[0])).size, 1); assert.match(await t.page.locator('.bp-tab-top').innerText(), /Filt(re|er)/);
    await t.page.keyboard.press('Control+z'); await t.page.keyboard.press('Control+z'); await t.page.waitForTimeout(100);
    assert.deepEqual((await cells(t))[0], first, 'annuler rend le tri et le filtre d\'avant');
  });
  test('une case corrigée s\'écrit dans Grist, et se défait ; une colonne calculée et un nombre raté disent pourquoi', async t => {
    await table(t, 'Tasks');
    const at = (r, c) => t.page.locator('.bp-live .bp-tab-row:not(.bp-tab-head)').nth(r).locator('.bp-tab-cell').nth(c);
    await at(0, 0).dblclick(); await t.page.keyboard.press('Control+a'); await t.page.keyboard.type('Livret relu'); await t.shot('table-ecrire'); await t.page.keyboard.press('Enter'); await t.page.waitForTimeout(300);
    assert.equal(await at(0, 0).innerText(), 'Livret relu');
    const kept = () => t.page.evaluate(() => window.bpApp.port.rows('Tasks').then(r => r[0].Title)); assert.equal(await kept(), 'Livret relu');
    assert.ok(await at(1, 0).evaluate(n => n.classList.contains('bp-tab-at')), 'Entrée descend');
    await undoToast(t); assert.notEqual(await kept(), 'Livret relu');
    // Un choix, une référence, au clavier.
    await at(0, 1).dblclick(); await t.page.locator('select.bp-tab-input').selectOption('Terminé'); await t.page.waitForTimeout(300); assert.equal(await at(0, 1).innerText(), 'Terminé');
    await t.page.keyboard.press('ArrowRight'); await t.page.keyboard.press('Enter'); assert.equal(await t.page.locator('select.bp-tab-input').count(), 1); await t.page.keyboard.press('Escape'); assert.equal(await t.page.locator('.bp-tab-input').count(), 0);
    await at(0, 4).dblclick(); assert.equal(await t.page.locator('.bp-tab-input').count(), 0); assert.equal(await t.page.locator('.bp-toast-bad').count(), 1);
    await table(t, 'Requests'); await at(0, 4).dblclick(); await t.page.keyboard.press('Control+a'); await t.page.keyboard.type('beaucoup'); await t.page.keyboard.press('Enter'); await t.page.waitForTimeout(200);
    assert.equal(await t.page.locator('.bp-toast-bad').count() > 0, true); assert.notEqual(await at(0, 4).innerText(), 'beaucoup');
  });
  test('ajouter une ligne, y lâcher une note, sortir une ligne en carte, ouvrir sa fiche', async t => {
    await table(t, 'Tasks');
    const n = (await cells(t)).length;
    await t.page.locator('.bp-tab-add').click(); await t.page.locator('.bp-tab-input').waitFor(); await t.page.keyboard.type('Neuve'); await t.page.keyboard.press('Escape'); await t.page.waitForTimeout(150);
    assert.equal((await cells(t)).length, n + 1); await undoToast(t); assert.equal((await cells(t)).length, n);
    const b = await t.box('.bp-live'); await t.page.keyboard.press('Escape');
    const low = [b.x + b.width / 2, b.y + b.height + 60];
    await note(t, ...low, 'Depuis une note');
    await pull(t, low, [b.x + 200, b.y + 120], 'table-lacher');
    assert.equal((await cells(t)).at(-1)[0], 'Depuis une note'); assert.equal(await t.count('note'), 0);
    await undoToast(t); assert.equal(await t.count('note'), 1);
    await pull(t, await mid(t, '.bp-tab-grip'), [b.x + 400, b.y + b.height + 70]);
    assert.equal(await t.count('card'), 2);
    await t.page.keyboard.press('Escape');
    await t.page.mouse.click(...await mid(t, '.bp-tab-grip')); await t.page.locator('#bp-record .bp-field').first().waitFor();
  });
  test('colonnes : en cacher une, en remettre, la largeur se tire', async t => {
    await table(t, 'Tasks');
    const heads = () => t.page.locator('.bp-tab-name').allInnerTexts();
    const before = await heads();
    await t.page.click('[data-id="tab-columns"]'); await t.page.locator('.bp-panel .bp-tab-pick button').nth(1).click(); assert.equal(await t.page.locator('.bp-panel').count(), 1, 'le volet reste ouvert pour en cocher d\'autres'); await t.shot('table-colonnes'); await t.page.keyboard.press('Escape');
    assert.equal((await heads()).length, before.length - 1);
    const w = (await t.box('.bp-tab-name')).width; const s = await mid(t, '.bp-tab-split'); await pull(t, s, [s[0] + 40, s[1]]);
    assert.ok(Math.abs((await t.box('.bp-tab-name')).width - w - 40) < 3); await t.page.keyboard.press('Control+z'); await t.page.keyboard.press('Control+z'); assert.deepEqual(await heads(), before);
  });
  for (const [name, options] of [['clair', {}], ['700 x 400 sombre anglais', NARROW]]) test(`table libre ${name} : écrire au clavier, lignes et colonnes`, options, async t => {
    await t.clear(); await t.page.keyboard.press('g'); await t.page.locator('.bp-free').waitFor();
    for (const x of ['Nom', 'Rôle', 'Jour']) { await t.page.keyboard.type(x); await t.page.keyboard.press('Tab'); }
    await t.page.keyboard.type('Zoé'); await t.page.keyboard.press('Enter'); await t.page.waitForTimeout(100);
    assert.deepEqual((await free(t)).slice(0, 2), [['Nom', 'Rôle', 'Jour'], ['Zoé', '', '']]);
    await t.page.click('[data-id="tab-line"]'); await t.page.click('[data-id="tab-column"]'); await t.page.waitForTimeout(100);
    assert.deepEqual([(await free(t)).length, (await free(t))[0].length], [5, 4]);
    await t.shot(`table-libre-${name}`);
    await t.page.click('[data-id="tab-cell"]'); await t.page.locator('.bp-menu-item', { hasText: /^(Supprimer la colonne|Delete the column)/ }).click();
    assert.deepEqual((await free(t))[0], ['Nom', 'Rôle', 'Jour']);
    const h = await t.page.evaluate(() => window.bpApp.store.list()[0].h);
    await t.page.locator('.bp-free .bp-tab-cell').nth(4).dblclick(); await t.page.keyboard.type('Un texte assez long pour que la case déborde de sa ligne, et la fasse donc grandir un peu'); await t.page.keyboard.press('Enter'); await t.page.waitForTimeout(100);
    assert.ok(await t.page.evaluate(() => window.bpApp.store.list()[0].h) > h);
    assert.ok(await t.page.locator('.bp-free .bp-tab-cell').nth(4).evaluate(n => n.scrollHeight <= n.clientHeight + 1), 'le texte tient dans sa case');
    for (let i = 0; i < 20 && await t.page.locator('.bp-free').count(); i++) await t.page.keyboard.press('Control+z');
    assert.equal(await t.page.locator('.bp-node').count(), 0);
  });
  test('un tableau collé devient une table, puis des notes ; copiée, elle garde ses tabulations', async t => {
    await t.clear();
    await t.page.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', 'Nom\tVille\nZoé\tBordeaux'); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }); await t.page.waitForTimeout(150);
    assert.deepEqual(await free(t), [['Nom', 'Ville'], ['Zoé', 'Bordeaux']]);
    assert.equal(await t.page.evaluate(() => { const d = new DataTransfer(); document.dispatchEvent(new ClipboardEvent('copy', { clipboardData: d, bubbles: true, cancelable: true })); return d.getData('text/plain'); }), 'Nom\tVille\nZoé\tBordeaux');
    await undoToast(t); assert.equal(await t.count('note'), 4); await t.page.keyboard.press('Control+z'); assert.equal(await t.count('card'), 1);
  });
  for (const [name, options] of [['clair', {}], ['700 x 400 sombre anglais', NARROW]]) test(`kanban ${name} : glisser une carte change son statut`, options, async t => {
    await tab(t, 'Kanban'); await t.shot(`kanban-choix-${name}`); await place(t, '.bp-kanban .bp-kan-card');
    await t.shot(`kanban-${name}`);
    const [title] = await titles(t, 1);
    await pull(t, await mid(t, `${lane(1)} .bp-kan-card`), await mid(t, lane(3)), `kanban-glisser-${name}`);
    assert.ok((await titles(t, 3)).includes(title)); assert.ok(!(await titles(t, 1)).includes(title));
    assert.equal(await t.page.evaluate(x => window.bpApp.port.rows('Tasks').then(r => r.find(y => y.Title === x).Status), title), name === 'clair' ? 'Terminé' : 'Done');
    await undoToast(t); assert.ok((await titles(t, 1)).includes(title));
  });
  test('kanban : une note y devient une ligne, une carte en sort, « Ajouter » demande un titre, ranger autrement', async t => {
    await board(t);
    const b = await t.box('.bp-kanban'); await t.page.keyboard.press('Escape');
    const side = [b.x + b.width + 80, b.y + 120];
    await note(t, ...side, 'Une idée'); await pull(t, side, await mid(t, lane(2)));
    assert.ok((await titles(t, 2)).includes('Une idée')); assert.equal(await t.count('note'), 0);
    await pull(t, await mid(t, `${lane(1)} .bp-kan-card`), side); assert.equal(await t.count('card'), 2);
    // La carte sortie, lâchée sur une autre colonne, range sa ligne.
    const [title] = await titles(t, 1); await pull(t, side, await mid(t, lane(3))); assert.ok((await titles(t, 3)).includes(title)); assert.equal(await t.count('card'), 2);
    await t.page.locator(`${lane(1)} .bp-kan-add`).click(); await t.page.keyboard.type('À la main'); await t.page.keyboard.press('Enter'); await t.page.waitForTimeout(300); assert.ok((await titles(t, 1)).includes('À la main'));
    await t.page.locator('[data-id="kan-by"]').click(); await t.page.locator('.bp-menu-item').nth(1).click(); await t.page.waitForTimeout(100); assert.ok((await t.page.locator('.bp-kan-name').allInnerTexts()).length >= 3);
  });
  test('en lecture seule, la page de lignes tourne encore ; écrire dit pourquoi non', async t => {
    await table(t, 'Requests');
    await t.page.evaluate(() => window.bpApp.setReadOnly(true)); await t.page.waitForTimeout(150);
    await t.page.locator('.bp-tab-turn[data-act="tab-next"]').click(); assert.match(await t.page.locator('.bp-tab-count').innerText(), /^11 /);
    await t.page.locator('.bp-live .bp-tab-cell').first().dblclick(); assert.equal(await t.page.locator('.bp-tab-input').count(), 0);
  });
};
