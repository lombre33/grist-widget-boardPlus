// Venir d'un autre outil et y repartir, à la vraie souris : fichiers déposés seuls ou ensemble, ce qui manque est dit, export relu, guide. Chargé par run.cjs. Contenus inventés.
const assert = require('node:assert/strict');
const fs = require('node:fs');

const inputs = 'input[type="file"]';
const file = (name, body, mimeType = '') => ({ name, mimeType, buffer: Buffer.isBuffer(body) ? body : Buffer.from(body) });
const toast = t => t.page.locator('.bp-toast').last().textContent();
const settle = async (t, ms = 500) => { await t.page.waitForTimeout(ms); };
const give = async (t, ...files) => { await t.page.setInputFiles(inputs, files); await settle(t); };
const links = t => t.page.evaluate(() => { const s = window.bpApp.store; return s.list().filter(el => el.type === 'line').map(l => `${s.get(l.from)?.text ?? '?'} > ${s.get(l.to)?.text ?? '?'}`).sort(); });
const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="800" height="400">${body}</svg>`;
const PLAN = svg('<rect x="20" y="20" width="180" height="80" fill="#dae8fc" stroke="#6c8ebf"/><text x="110" y="65" text-anchor="middle" font-size="14">Inviter</text><ellipse cx="420" cy="60" rx="90" ry="40" fill="#0f7d85"/><text x="420" y="65" text-anchor="middle" font-size="14" fill="#fff">Accueillir</text><path d="M200 60H328" stroke="#333" fill="none"/><path d="M320 54l10 6-10 6z" fill="#333"/><path d="M600 40C640 120 660 0 690 70L620 110Z" fill="#c33" onload="window.hacked=1"/><script>window.hacked=1</script>');
// Un export de Lucid : chaque lettre est un dessin réutilisé.
function lucid() {
  const ids = [];
  const write = (text, x, y) => [...text].map((c, i) => { if (c === ' ') return ''; if (!ids.includes(c)) ids.push(c); return `<use xlink:href="#g${ids.indexOf(c)}" transform="translate(${x + i * 7} ${y})"/>`; }).join('');
  const [a, b] = ['Collecter les besoins', 'Rendre compte aux équipes'];
  const body = `<path d="M0 0h240v80h-240z" fill="#0f7d85"/><g fill="#fff">${write(a, 45, 45)}</g><path d="M400 0h240v80h-240z" fill="#2f4a80"/><g fill="#fff">${write(b, 430, 45)}</g><path d="M240 40H390" stroke="#111" fill="none"/><path d="M388 34l12 6-12 6z" fill="#111"/>`;
  const defs = `<defs>${ids.map((c, i) => `<path id="g${i}" d="M0 0C${i % 7} -9 5 -8 5 0L${2 + i / 20} -3Z"/>`).join('')}</defs>`;
  return { a, b, drawing: svg(defs + body), csv: `Id,Name,Shape Library,Page ID,Contained By,Group,Line Source,Line Destination,Source Arrow,Destination Arrow,Status,Text Area 1\n1,Page,,,,,,,,,,Page 1\n3,Process,Flowchart Shapes,1,,,,,,,,${a}\n4,Process,Flowchart Shapes,1,,,,,,,,${b}\n5,Line,,1,,,3,4,None,Arrow,,\n` };
}
async function exported(t, name) {
  await t.page.click('[data-id="name"]');
  await t.page.getByRole('menuitem', { name: 'Exporter', exact: true }).click();
  const [got] = await Promise.all([t.page.waitForEvent('download'), t.page.getByRole('menuitem', { name }).click()]);
  return file(got.suggestedFilename(), fs.readFileSync(await got.path()));
}

module.exports = test => {
  test('échanges : un schéma en SVG devient modifiable, une annulation, ou reste une image', async t => {
    await t.clear();
    await give(t, file('plan.svg', PLAN, 'image/svg+xml'));
    assert.equal(await t.count('shape'), 2); assert.deepEqual(await links(t), ['Inviter > Accueillir']); assert.equal(await t.count('image'), 1);
    assert.equal(await t.page.evaluate(() => window.hacked), undefined);
    await t.page.keyboard.press('Escape'); await t.shot('echange-svg');
    // La forme importée s'écrit et entraîne sa flèche, comme une forme d'ici.
    await t.page.locator('.bp-node[data-type="shape"]').first().dblclick(); await t.page.keyboard.press('Control+a'); await t.page.keyboard.type('Convier'); await t.page.keyboard.press('Escape');
    assert.deepEqual(await links(t), ['Convier > Accueillir']);
    await t.clear();
    await give(t, file('plan.svg', PLAN, 'image/svg+xml'));
    await t.page.getByRole('button', { name: 'Garder l\'image telle quelle' }).last().click(); await settle(t);
    assert.equal(await t.count('shape'), 0); assert.equal(await t.count('image'), 1);
    await t.clear();
    await give(t, file('logo.svg', svg('<path d="M10 10C40 90 60 -40 90 30L20 80Z" fill="#c00"/>'), 'image/svg+xml'));
    assert.equal(await t.count('image'), 1); assert.equal(await t.page.locator('.bp-node').count(), 1, 'un logo reste une image');
  });
  test('échanges : SVG de Lucid seul, puis avec son CSV', async t => {
    const { a, b, drawing, csv } = lucid();
    await t.clear();
    await give(t, file('tableau.svg', drawing, 'image/svg+xml'));
    assert.equal(await t.count('image'), 2); assert.match(await toast(t), /lettre par lettre/);
    await t.clear();
    await give(t, file('tableau.svg', drawing, 'image/svg+xml'), file('tableau.csv', csv, 'text/csv'));
    assert.deepEqual(await links(t), [`${a} > ${b}`]); assert.equal(await t.page.locator('.bp-node[data-type="shape"]').count(), 2, 'le CSV n\'est pas posé en double'); assert.equal(await t.count('image'), 0);
    await t.page.keyboard.press('Escape'); await t.shot('echange-lucid');
    await t.clear();
    await give(t, file('tableau.csv', csv, 'text/csv'));
    assert.deepEqual(await links(t), [`${a} > ${b}`]); assert.match(await toast(t), /ni les places ni les couleurs/);
  });
  test('échanges : ce qui manque et ce qui est fermé se disent, avec le guide au bout', async t => {
    await t.clear();
    await give(t, file('sauvegarde.rtb', 'x'));
    assert.match(await toast(t), /seul Miro/); assert.equal(await t.page.locator('.bp-node').count(), 0);
    await t.page.getByRole('button', { name: 'Voir comment faire' }).last().click();
    assert.equal(await t.page.locator('#bp-guide .bp-howtos section').count(), 9);
    await t.shot('echange-guide');
    const [pick] = await Promise.all([t.page.waitForEvent('filechooser'), t.page.locator('#bp-guide').getByRole('button', { name: 'Choisir un fichier' }).click()]);
    await pick.setFiles([file('x.excalidraw', JSON.stringify({ type: 'excalidraw', elements: [{ id: '1', type: 'rectangle', x: 0, y: 0, width: 100, height: 60, strokeColor: '#1e1e1e', backgroundColor: 'transparent' }, { id: '2', type: 'image', x: 0, y: 0, width: 10, height: 10, fileId: 'z' }], files: {} }))]);
    await settle(t);
    assert.equal(await t.count('shape'), 1); assert.match(await toast(t), /Non repris\s: 1 image/);
    for (const [name, body] of [['cassé.drawio', '<mxfile><diagram>'], ['cassé.vsdx', 'PK\u0003\u0004zz'], ['vide.csv', '']]) { await t.clear(); await give(t, file(name, body)); assert.equal(await t.page.locator('.bp-node').count(), 0, name); assert.equal(await t.page.locator('.bp-toast-bad').count() > 0, true, name); }
  });
  for (const [format, ext] of [[/^Schéma draw\.io/, 'drawio'], [/^Schéma Visio/, 'vsdx'], [/^Tableur CSV/, 'csv'], [/^Canevas Obsidian/, 'canvas']]) test(`échanges : exporter en ${ext}, le relire`, async t => {
    await t.clear();
    await give(t, file('plan.svg', PLAN, 'image/svg+xml'));
    const got = await exported(t, format);
    assert.ok(got.name.endsWith(`.${ext}`));
    await t.clear();
    await give(t, got);
    const seen = await t.page.locator('.bp-node .bp-text').allTextContents();
    for (const word of ['Inviter', 'Accueillir']) assert.ok(seen.includes(word), `${ext} : ${word} dans ${seen}`);
    if (ext !== 'csv') assert.deepEqual(await links(t), ['Inviter > Accueillir']);
    if (['drawio', 'vsdx'].includes(ext)) assert.equal(await t.count('image'), 1, 'le dessin voyage en PNG');
  });
  test('échanges : un long texte sur plusieurs lignes part entier dans Excalidraw', async t => {
    await t.clear();
    await t.page.mouse.dblclick(500, 300); await t.page.keyboard.insertText(`Première ligne\n${'mot '.repeat(60)}fin`); await t.page.keyboard.press('Escape');
    const got = await exported(t, /^Fichier Excalidraw/);
    await t.clear(); await give(t, got);
    assert.ok(await t.page.evaluate(() => window.bpApp.store.list().some(el => /^Première ligne\n(mot ){60}fin$/.test(el.text))));
  });
  test('échanges : le menu d\'export et le guide tiennent dans un petit cadre sombre', { width: 700, height: 400, theme: 'dark' }, async t => {
    await t.page.click('[data-id="name"]');
    await t.page.getByRole('menuitem', { name: 'Exporter', exact: true }).click();
    await t.shot('echange-menu-sombre'); await t.page.keyboard.press('Escape');
    await t.page.click('[data-id="name"]');
    await t.page.getByRole('menuitem', { name: 'Venir d\'un autre outil' }).click();
    const [box, wide] = await t.page.evaluate(() => { const b = document.querySelector('#bp-guide .pp-modal-body, #bp-guide'); return [b.clientWidth, b.scrollWidth]; });
    assert.ok(wide <= box + 1, 'rien ne déborde'); assert.ok(await t.page.evaluate(() => { const w = document.querySelector('#bp-guide .bp-howtos').getBoundingClientRect(); const d = document.querySelector('#bp-guide dd').getBoundingClientRect(); return d.top > w.top && d.right <= w.right + 1; }), 'le texte est dans la fenêtre');
    await t.shot('echange-guide-sombre');
  });
  test('échanges : un fichier choisi depuis l\'accueil ouvre un tableau à son nom', { hash: '#home' }, async t => {
    await t.page.setInputFiles(inputs, [file('atelier.svg', PLAN, 'image/svg+xml')]);
    await t.page.waitForSelector('.bp-node[data-type="shape"]'); await settle(t);
    assert.match(await t.page.locator('[data-id="name"]').textContent(), /atelier/); assert.equal(await t.count('shape'), 2);
  });
};
