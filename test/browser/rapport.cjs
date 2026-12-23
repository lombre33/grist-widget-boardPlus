// Une page entière de Grist BI sur le tableau : posée, filtrée, triée, feuilletée, exportée ; et l'image d'une page de Publipostage+ qui se refait. Chargé par run.cjs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { suite, tab } = require('./apps.cjs');

const PAGE = '.bp-node.bp-report';
async function place(t, f, page = 'Demandes') {
  await tab(t, f, 'Graphique');
  await f.locator('#bp-insert .bp-row-line', { hasText: `${page} ·` }).click();
  await f.click('#bp-insert .pp-modal-primary');
  await f.waitForSelector(`${PAGE} .bp-rep-tile`);
}
const inTile = (f, name) => f.locator('.bp-rep-tile', { has: f.locator('h4', { hasText: new RegExp(`^${name}$`) }) });
const value = async f => (await inTile(f, 'Demandes').locator('.bp-rep-value').innerText()).trim();
// Tous les graphiques sont dessinés : chaque toile porte des points de couleur.
const drawn = (f, n) => f.waitForFunction(want => { const small = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); const painted = c => { small.clearRect(0, 0, 60, 60); small.drawImage(c, 0, 0, 60, 60); return small.getImageData(0, 0, 60, 60).data.some(v => v); }; const list = [...document.querySelectorAll('.bp-rep-plot canvas')]; return list.length === want && list.every(c => c.width > 40 && painted(c)); }, n);

module.exports = test => {
  for (const [name, options] of [['clair', {}], ['700 x 400 sombre', { width: 700, height: 400, theme: 'dark' }]]) test(`rapport ${name} : une page entière, vivante ; un clic sur une barre filtre les autres tuiles`, options, async t => {
    const { frame: f } = await suite(t);
    await place(t, f);
    await drawn(f, 3);
    await t.page.waitForTimeout(500);
    await t.shot(`rapport-${name}`);
    assert.equal(await f.locator('.bp-rep-tile').count(), 9);
    assert.equal(await value(f), '96');
    const spot = await inTile(f, 'Heures par sorte').locator('canvas').boundingBox();
    // Une barre : la première colonne, près de son pied.
    for (const part of [0.3, 0.25, 0.2]) { await t.page.mouse.click(spot.x + spot.width * part, spot.y + spot.height * 0.72); await t.page.waitForTimeout(120); if (await f.locator('.bp-rep-chip, [data-id="rep-filter"]:has-text("(1)")').count()) break; }
    const left = Number(await value(f));
    assert.ok(left > 0 && left < 96, `filtré : ${left}`);
    await t.page.waitForTimeout(500);
    await t.shot(`rapport-filtre-${name}`);
    assert.equal(await f.locator(PAGE).evaluate(n => n.classList.contains('bp-selected')), true, 'la carte reste choisie');
    await f.click('[data-id="rep-filter"]');
    await t.page.waitForTimeout(100);
    await t.shot(`rapport-menu-${name}`);
    await f.getByRole('menuitem', { name: 'Tout montrer' }).click();
    assert.equal(await value(f), '96');
  });
  test('rapport : une case du tableau croisé filtre deux colonnes, une ligne de progression une seule ; le tableau se trie ; rien ne s\'enregistre', async t => {
    const { frame: f } = await suite(t);
    await place(t, f);
    await drawn(f, 3);
    await inTile(f, 'Où passe le temps').locator('tbody td button').first().click();
    assert.equal(await f.locator('.bp-rep-chip').count(), 2);
    const both = Number(await value(f));
    await f.locator('.bp-rep-chip').first().click();
    assert.ok(Number(await value(f)) >= both);
    await f.locator('.bp-rep-chip').first().click();
    await inTile(f, 'Objectif par site').locator('.bp-rep-line').first().click();
    assert.equal(await f.locator('.bp-rep-line[aria-pressed="true"]').count(), 1);
    await inTile(f, 'Objectif par site').locator('.bp-rep-line').first().click();
    assert.equal(await f.locator('.bp-rep-chip').count(), 0);
    const hours = () => inTile(f, 'Toutes les demandes').locator('tbody td:last-child').allInnerTexts();
    const head = inTile(f, 'Toutes les demandes').getByRole('button', { name: /^Heures/ });
    await head.click();
    const up = (await hours()).map(Number);
    assert.deepEqual(up, [...up].sort((a, b) => a - b));
    await head.click();
    assert.equal(Number((await hours())[0]), Math.max(...up));
    // Filtrer sans graphique, par le menu ; la page suivante du rapport.
    await f.click('[data-id="rep-filter"]');
    await f.getByRole('menuitem', { name: 'Site' }).click();
    await f.getByRole('menuitemcheckbox', { name: /Entrepôt/ }).or(f.getByRole('menuitem', { name: /Entrepôt/ })).click();
    assert.ok(Number(await value(f)) < 96);
    await f.click('[data-id="rep-page"]');
    await f.getByRole('menuitemcheckbox', { name: 'Accueil' }).or(f.getByRole('menuitem', { name: 'Accueil' })).first().click();
    await drawn(f, 2);
    assert.equal(await f.locator('.bp-rep-tile').count(), 3);
    await t.page.keyboard.press('Control+z');
    assert.equal(await f.locator(PAGE).count(), 0, 'annuler retire la carte : les filtres ne sont pas des changements du tableau');
  });
  test('rapport : au zoom, le clic tombe juste ; la molette défile dans une carte choisie ; un autre outil annote par-dessus', async t => {
    const { frame: f } = await suite(t);
    await place(t, f);
    await drawn(f, 3);
    await f.focus('.bp-stage');
    const wheel = async (sel, dy) => { const b = await inTile(f, sel).locator('.bp-rep-in').boundingBox(); await t.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await t.page.mouse.wheel(0, dy); await t.page.waitForTimeout(150); };
    await wheel('Toutes les demandes', 120);
    assert.ok(await inTile(f, 'Toutes les demandes').locator('.bp-rep-in').evaluate(n => n.scrollTop) > 0);
    // Une note posée sur un graphique : l'outil garde la main, rien n'est filtré.
    await f.focus('.bp-stage');
    await t.page.keyboard.press('n');
    const b = await inTile(f, 'Heures par sorte').boundingBox();
    await t.page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    await t.page.keyboard.type('À voir');
    await t.page.keyboard.press('Escape');
    assert.equal(await f.locator('.bp-node[data-type="note"]').count(), 1);
    assert.equal(await f.locator('.bp-rep-chip').count(), 0);
    // La carte se déplace par son en-tête.
    const h0 = await f.locator('.bp-rep-title').boundingBox();
    await t.drag([h0.x + 20, h0.y + 8], [h0.x + 80, h0.y + 48]);
    const h1 = await f.locator('.bp-rep-title').boundingBox();
    assert.ok(Math.abs(h1.x - h0.x - 60) < 12 && Math.abs(h1.y - h0.y - 40) < 12);
  });
  test('rapport seul, sans l\'extension : les chiffres et les tableaux vivent, les graphiques disent pourquoi', async t => {
    await t.clear();
    await place(t, t.page);
    assert.equal(await value(t.page), '96');
    assert.match(await inTile(t.page, 'Heures par sorte').innerText(), /extension/);
    await inTile(t.page, 'Objectif par site').locator('.bp-rep-line').first().click();
    assert.ok(Number(await value(t.page)) < 96);
    await t.shot('rapport-seul');
  });
  test('rapport : exporté tel qu\'on le voit, filtres compris', async t => {
    const { frame: f } = await suite(t);
    await place(t, f);
    await drawn(f, 3);
    await inTile(f, 'Objectif par site').locator('.bp-rep-line').first().click();
    const seen = await value(f);
    await f.click('[data-id="name"]');
    await f.getByRole('menuitem', { name: 'Exporter', exact: true }).click();
    const [file] = await Promise.all([t.page.waitForEvent('download'), f.getByRole('menuitem', { name: /SVG/ }).click()]);
    const svg = fs.readFileSync(await file.path(), 'utf8');
    if (process.env.SHOTS) fs.writeFileSync(`${__dirname}/captures/rapport.svg`, svg);
    assert.equal((svg.match(/<image /g) ?? []).length, 3);
    assert.ok(svg.includes(`>${seen}<`) && /Site : /.test(svg));
  });
  test('page de Publipostage+ : sa ligne change, l\'image le dit ; un clic la refait à la même place', async t => {
    const { frame: f, calls } = await suite(t);
    await tab(t, f, 'Fichier de la suite');
    await f.locator('#bp-insert .bp-row-line', { hasText: 'Lettre de bienvenue' }).click();
    await f.click('#bp-insert .pp-modal-primary');
    await f.click('.bp-context [data-id="content"]');
    await f.getByRole('menuitem', { name: /Image d'une page remplie/ }).click();
    await f.waitForSelector('#bp-page .bp-field:nth-child(2) select');
    await f.click('#bp-page .pp-modal-primary');
    await f.waitForSelector('.bp-node[data-type="image"] img');
    assert.equal(await f.locator('.bp-stale').count(), 0);
    const box = await f.locator('.bp-node[data-type="image"]').boundingBox();
    const src = await f.locator('.bp-node[data-type="image"] img').getAttribute('src');
    // La tâche de cette ligne change de statut, depuis sa carte.
    await tab(t, f, 'Tâches');
    await f.locator('#bp-insert .bp-row-line').first().click();
    await f.click('#bp-insert .pp-modal-primary');
    await f.waitForSelector('.bp-pill');
    await t.page.keyboard.press('Escape');
    await f.locator('.bp-pill').first().click();
    await f.getByRole('menuitemcheckbox', { name: 'Terminé' }).or(f.getByRole('menuitem', { name: 'Terminé' })).first().click();
    await f.waitForSelector('.bp-stale');
    await t.page.waitForTimeout(100);
    await t.shot('page-a-refaire');
    await f.click('.bp-stale');
    await f.waitForFunction(() => !document.querySelector('.bp-stale'));
    assert.equal(calls.filter(c => c.nom === 'fabriquer').length, 2);
    const after = await f.locator('.bp-node[data-type="image"]').boundingBox();
    assert.deepEqual([Math.round(after.x), Math.round(after.y), Math.round(after.width)], [Math.round(box.x), Math.round(box.y), Math.round(box.width)]);
    assert.ok(src);
    await f.locator('.bp-node[data-type="image"]').click();
    await f.waitForSelector('.bp-context [data-id="fresh"]');
    await f.click('.bp-context [data-id="source"]');
    await t.page.waitForTimeout(100);
    assert.ok(calls.some(c => /ouvrir/i.test(c.nom) && JSON.stringify(c.args).includes('publipostage')), JSON.stringify(calls.map(c => c.nom)));
  });
  test('rapport : agrandi, les graphiques se redessinent nets et le clic tombe toujours juste ; l\'infobulle parle', async t => {
    const { frame: f } = await suite(t);
    await place(t, f);
    await drawn(f, 3);
    const before = await inTile(f, 'Heures par sorte').locator('canvas').evaluate(c => c.width);
    const b = await inTile(f, 'Heures par sorte').boundingBox();
    await t.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await t.page.keyboard.down('Control');
    for (let i = 0; i < 4; i++) await t.page.mouse.wheel(0, -30);
    await t.page.keyboard.up('Control');
    await f.waitForFunction(w => [...document.querySelectorAll('.bp-rep-plot canvas')].some(c => c.width > w * 1.5), before);
    await t.page.waitForTimeout(500);
    const c = await inTile(f, 'Heures par sorte').locator('canvas').boundingBox();
    await t.page.mouse.move(c.x + c.width * 0.27, c.y + c.height * 0.6);
    await t.page.waitForTimeout(400);
    await t.shot('rapport-agrandi');
    await t.page.mouse.click(c.x + c.width * 0.27, c.y + c.height * 0.6);
    assert.equal(await f.locator('.bp-rep-chip').innerText(), 'Sorte : Badge');
  });
};
