// Cartes mentales, liens et zoom extrême, à la vraie souris. Chargé par run.cjs.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const fixture = name => path.join(__dirname, '../fixtures', name);
const text = (name, body) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(body) });
const inputs = 'input[type="file"]';
const paste = (t, body) => t.page.evaluate(b => { const d = new DataTransfer(); d.setData('text/plain', b); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, body);
const place = async t => { await t.page.click('#bp-mind .pp-modal-actions button:last-child'); await t.page.waitForTimeout(450); };
const texts = t => t.page.locator('.bp-node[data-type="shape"] .bp-text').allTextContents();
async function exportAs(t, format) {
  await t.page.click('[data-id="name"]');
  await t.page.getByRole('menuitem', { name: 'Exporter', exact: true }).click();
  await t.page.getByRole('menuitem', { name: /Carte mentale/ }).click();
  await t.page.locator('#bp-mind select').first().selectOption(format);
  const [file] = await Promise.all([t.page.waitForEvent('download'), t.page.click('#bp-mind .pp-modal-actions button:last-child')]);
  return { name: file.suggestedFilename(), path: await file.path() };
}

module.exports = test => {
  for (const [file, topics] of [['atelier.xmind', 8], ['atelier-8.xmind', 5], ['atelier.mm', 6]]) test(`carte mentale ${file} : aperçu, pose, une seule annulation`, async t => {
    await t.clear();
    await t.page.setInputFiles(inputs, fixture(file));
    await t.page.waitForSelector('#bp-mind .bp-mind-head');
    assert.match(await t.page.locator('#bp-mind .bp-mind-head').textContent(), new RegExp(`Ouvrir l’atelier d’été${topics} sujets · 1 relation`));
    await t.shot(`carte-apercu-${file}`);
    if (file === 'atelier.xmind') await t.page.locator('#bp-mind select').selectOption('radial');
    await place(t);
    assert.equal(await t.count('shape'), topics);
    assert.equal(await t.count('image'), file === 'atelier.xmind' ? 1 : 0);
    await t.page.keyboard.press('Escape');
    await t.shot(`carte-${file}`);
    await t.page.keyboard.press('Control+z');
    assert.equal(await t.page.locator('.bp-node').count(), 0, 'annulé en une fois');
  });
  test('carte mentale : renoncer ou lire un fichier abîmé ne pose rien', async t => {
    await t.clear();
    await t.page.setInputFiles(inputs, fixture('atelier.mm'));
    await t.page.waitForSelector('#bp-mind .bp-mind-head');
    await t.page.keyboard.press('Escape');
    for (const [name, body] of [['x.opml', '<opml><body><outline text="a"></opml>'], ['y.xmind', 'PK\u0003\u0004 abîmé'], ['z.mm', 'bonjour']]) {
      await t.page.setInputFiles(inputs, text(name, body));
      await t.page.locator('.bp-toast', { hasText: name }).waitFor();
    }
    assert.equal(await t.page.locator('.bp-node').count(), 0);
    await t.page.setInputFiles(inputs, text('mot.md', 'Un mot, sans titre ni liste.'));
    await t.page.waitForSelector('.bp-node[data-type="note"]');
    assert.equal(await t.count('note'), 1);
  });
  test('carte mentale : coller un plan, l\'exporter dans chaque format, le relire', async t => {
    await t.clear();
    await paste(t, '# Projet\n- Un\n  - Un bis\n  - Un ter\n- Deux');
    await t.page.waitForSelector('#bp-mind .bp-mind-head');
    await place(t);
    const before = (await texts(t)).sort();
    assert.deepEqual(before, ['Deux', 'Projet', 'Un', 'Un bis', 'Un ter']);
    const files = [];
    for (const [format, ext] of [['opml', 'opml'], ['markdown', 'md'], ['freemind', 'mm'], ['xmind', 'xmind'], ['mermaid', 'mmd']]) { const f = await exportAs(t, format); assert.ok(f.name.endsWith(`.${ext}`), f.name); files.push(f); }
    for (const f of files) {
      await t.clear();
      await t.page.setInputFiles(inputs, { name: f.name, mimeType: '', buffer: fs.readFileSync(f.path) });
      await t.page.waitForSelector('#bp-mind .bp-mind-head');
      await place(t);
      assert.deepEqual((await texts(t)).sort(), before, f.name);
    }
    await t.page.click('[data-id="name"]');
    await t.page.getByRole('menuitem', { name: 'Exporter', exact: true }).click();
    await t.shot('export-menu');
    await t.page.getByRole('menuitem', { name: /Carte mentale/ }).click();
    await t.shot('carte-export');
  });
  test('carte mentale : une liste plate collée reste des notes', async t => {
    await t.clear();
    await paste(t, '- un\n- deux');
    await t.page.waitForTimeout(200);
    assert.equal(await t.count('note'), 2);
  });
  test('carte mentale depuis l\'accueil : un tableau neuf à son nom, rien si l\'on renonce', { hash: '#home' }, async t => {
    const before = await t.page.locator('.bp-board').count();
    await t.page.setInputFiles(inputs, fixture('atelier.xmind'));
    await t.page.waitForSelector('#bp-mind .bp-mind-head');
    await t.page.keyboard.press('Escape');
    assert.equal(await t.page.locator('.bp-board').count(), before);
    await t.page.setInputFiles(inputs, fixture('atelier.xmind'));
    await place(t);
    await t.page.waitForSelector('.bp-node[data-type="shape"]');
    assert.match(await t.page.locator('[data-id="name"]').textContent(), /atelier/);
  });
  test('lien sur une forme : posé, ouvert par sa pastille, gardé par la copie, retiré', async t => {
    await t.clear();
    await t.page.keyboard.press('n');
    await t.page.mouse.click(500, 300);
    await t.page.keyboard.type('Voir');
    await t.page.keyboard.press('Escape');
    await t.page.evaluate(() => { window.opened = []; window.open = url => { window.opened.push(url); return null; }; });
    const edit = async value => { await t.page.click('[data-id="more"]'); await t.page.getByRole('menuitem', { name: 'Lien web…' }).click(); await t.page.locator('[role="dialog"] input').fill(value); await t.page.keyboard.press('Enter'); await t.page.waitForTimeout(80); };
    await edit('example.org/page');
    await t.shot('lien');
    const link = await t.box('.bp-link');
    await t.page.mouse.click(link.cx, link.cy);
    assert.deepEqual(await t.page.evaluate(() => window.opened), ['https://example.org/page']);
    await t.page.keyboard.press('Control+d');
    assert.equal(await t.page.locator('.bp-link').count(), 2);
    await edit('');
    assert.equal(await t.page.locator('.bp-link').count(), 1);
  });
  for (const [name, wheel, percent] of [['le plus loin', 100, 1], ['le plus près', -100, 1600]]) test(`zoom ${name} (${percent} %) : créer, écrire, dessiner et relier restent possibles`, async t => {
    await t.clear();
    await t.page.mouse.move(500, 300);
    await t.page.keyboard.down('Control');
    for (let i = 0; i < 16; i++) await t.page.mouse.wheel(0, wheel);
    await t.page.keyboard.up('Control');
    await t.page.waitForTimeout(100);
    assert.equal(await t.page.locator('[data-id="zoom"]').textContent(), `${percent} %`);
    await t.page.mouse.dblclick(400, 200);
    await t.page.keyboard.type('Lisible');
    await t.page.keyboard.press('Escape');
    const note = await t.box('.bp-node[data-type="note"]');
    assert.ok(note.width > 90 && note.width < 300, `note de ${note.width} px`);
    assert.ok((await t.box('.bp-node[data-type="note"] .bp-text')).height > 14);
    await t.page.keyboard.press('Escape');
    await t.page.keyboard.press('r');
    await t.drag([650, 200], [800, 300]);
    await t.page.keyboard.type('Forme');
    await t.page.keyboard.press('Escape');
    const s = await t.box('.bp-node[data-type="shape"]');
    assert.ok(Math.abs(s.width - 150) < 6 && Math.abs(s.height - 100) < 6, `forme de ${s.width} × ${s.height}`);
    await t.page.keyboard.press('Escape');
    await t.page.keyboard.press('l');
    await t.drag([400, 200], [725, 250]);
    assert.equal(await t.count('line'), 1);
    await t.page.keyboard.press('Escape');
    await t.page.keyboard.press('p');
    await t.drag([300, 450], [600, 500]);
    await t.page.keyboard.press('Escape');
    await t.page.keyboard.press('v');
    await t.page.keyboard.press('t');
    await t.page.mouse.click(700, 450);
    await t.page.keyboard.type('Texte libre');
    await t.page.keyboard.press('Escape');
    const free = await t.box('.bp-node[data-type="text"] .bp-text');
    assert.ok(free.height > 14 && free.height < 60, `texte de ${free.height} px`);
    await t.page.keyboard.press('Escape');
    await t.shot(`zoom-${percent}`);
    await t.page.keyboard.press('Shift+1');
    await t.page.waitForTimeout(400);
    assert.ok((await t.box('.bp-node[data-type="note"]')).width > 1);
  });
  for (const [name, options] of [['clair', { width: 700, height: 400 }], ['sombre anglais', { width: 700, height: 400, theme: 'dark', lang: 'en-US' }]]) test(`carte mentale à 700 x 400, ${name}`, options, async t => {
    await t.page.setInputFiles(inputs, fixture('atelier.xmind'));
    await t.page.waitForSelector('#bp-mind .bp-mind-head');
    await t.shot(`carte-petit-${name.replace(' ', '-')}`);
    await place(t);
    const b = await t.box('.bp-selected[data-type="shape"]');
    assert.ok(b.x > 0 && b.y > 0);
    const notes = await t.page.locator('.bp-node').evaluateAll(l => l.filter(n => n.dataset.type !== 'line').map(n => ({ on: n.classList.contains('bp-selected'), r: n.getBoundingClientRect() })).map(({ on, r }) => ({ on, x: r.x, right: r.right })));
    assert.ok(Math.max(...notes.filter(n => !n.on).map(n => n.right)) < Math.min(...notes.filter(n => n.on).map(n => n.x)), 'la carte se pose à côté de ce qui est déjà là');
    await t.shot(`carte-petit-posee-${name.replace(' ', '-')}`);
  });
};
