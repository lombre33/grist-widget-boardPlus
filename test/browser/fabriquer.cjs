// « Télécharger » dans l'explorateur de la suite : l'app, cachée, rend le .json et le PDF d'un tableau sans rien montrer ni écrire. Chargé par run.cjs.
const assert = require('node:assert/strict');
const { suite, tab } = require('./apps.cjs');

const text = file => Buffer.from(file.bytes).toString('latin1');
module.exports = test => {
  test('fabriquer : le .json et le PDF d\'un tableau, cadre caché, graphique compris', async t => {
    const { frame: f } = await suite(t);
    await t.page.keyboard.press('Control+z');
    await tab(t, f, 'Graphique');
    // Une page entière de rapport, et un graphique à part.
    for (const i of [0, 2]) await f.locator('#bp-insert .bp-row-line input:not([disabled])').nth(i).check();
    await f.click('#bp-insert .pp-modal-primary');
    await f.waitForSelector('.bp-chart .bp-poster img');
    await t.page.waitForTimeout(900);
    await t.page.evaluate(() => { document.querySelector('iframe').style.display = 'none'; });
    const ask = (format, modele = '1', app = 'gfs') => t.page.evaluate(args => window.ask(args), { de: { app }, modele, format, nom: 'Accueil' });
    const [json, pdf] = await Promise.all([ask('json'), ask('pdf')]);
    assert.equal(json.code, undefined, json.message);
    const doc = JSON.parse(Buffer.from(json.bytes).toString());
    assert.ok(doc.elements.length > 10 && doc.elements.some(el => el.link?.kind === 'chart') && doc.elements.some(el => el.link?.kind === 'report'));
    assert.equal(pdf.code, undefined, pdf.message);
    assert.equal(pdf.type, 'application/pdf');
    assert.match(text(pdf), /^%PDF-/);
    assert.equal((text(pdf).match(/\/Type \/Page\b/g) ?? []).length, 3, 'une page par cadre');
    assert.equal((await ask('json', '999')).code, 'GFS_INTROUVABLE');
    assert.equal((await ask('png')).code, 'GFS_REFUSE');
    assert.equal((await ask('json', '1', 'publipostage')).code, 'GFS_REFUSE');
    // Le kit écrit ces trois refus dans la console : attendus, et eux seuls.
    const said = t.errors.filter(e => e.includes('fabrication demandée par GFS en échec'));
    assert.equal(said.length, 3);
    for (const e of said) t.errors.splice(t.errors.indexOf(e), 1);
  });
};
