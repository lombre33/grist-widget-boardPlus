// Poser un PDF page par page : dans une fausse suite qui donne le vrai pdf.js de GFS (le navigateur vérifie son empreinte), et app seule, où l'entrée est grisée et dit pourquoi. Chargé par run.cjs.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const SMALL = { width: 700, height: 400, theme: 'dark', lang: 'en-US' };
const plain = path.join(__dirname, 'exemple.pdf');
const locked = path.join(__dirname, 'exemple-protege.pdf');
const LIB = { src: '/suite-pdfjs.js', integrite: 'sha384-c85h+cJ0v9hcBB/KCAKi9ks9OT6CpuFYABNu80MwnzkXHFq5rfH2sWL9CAMzFJ1L', forme: 'module' };
function engine() {
  const file = path.join(os.tmpdir(), 'boardplus-pdfjs-1.0.0.js');
  if (!fs.existsSync(file)) { execFileSync('curl', ['-sSfL', '-o', `${file}.part`, 'https://lombre33.github.io/grist-widget-GFS/prototype/vendor/pdfjs/1.0.0/pdfjs.js']); fs.renameSync(`${file}.part`, file); }
  return fs.readFileSync(file);
}
async function suite(t, on = true) {
  const base = new URL(t.page.url()).origin;
  await t.context.route(`${base}/suite-pdfjs.js`, r => r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: engine() }));
  await t.context.route(`${base}/suite`, r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Suite</title><body style="margin:0"><iframe src="/?gfs=1" style="border:0;width:100vw;height:100vh"></iframe>' }));
  await t.page.addInitScript(({ on, lib }) => {
    if (window.parent !== window) return;
    const src = new URL(lib.src, location.origin).href;
    const context = () => ({ contrat: 1, extensions: on ? ['pdf'] : [], bibliotheques: on ? { pdfjs: { ...lib, src } } : {} });
    window.addEventListener('message', e => {
      const m = e.data;
      if (m?.type !== 'appel' || m.id === undefined || m.id === null) return;
      if (m.nom === 'installer') { on = true; e.source.postMessage({ gfs: 1, type: 'evenement', nom: 'extensions', data: context() }, '*'); }
      const data = m.nom === 'contexte' ? context() : m.nom === 'installer' ? { actives: ['pdf'] } : null;
      e.source.postMessage(data ? { gfs: 1, type: 'reponse', id: m.id, data } : { gfs: 1, type: 'erreur', id: m.id, code: 'GFS_INCONNU', message: 'inconnu' }, '*');
    });
  }, { on, lib: LIB });
  await t.page.goto(`${base}/suite`);
  const f = await (await t.page.waitForSelector('iframe')).contentFrame();
  await f.waitForSelector('.bp-node');
  await t.page.waitForTimeout(350);
  await f.focus('.bp-stage');
  await t.clear();
  return f;
}
const give = (f, file) => f.setInputFiles('input[type="file"]', file);
const images = f => f.locator('.bp-node[data-type="image"]');

module.exports = test => {
  for (const [name, options] of [['clair', {}], ['700 x 400 sombre anglais', SMALL]]) test(`poser un PDF ${name} : choisir ses pages, une par cadre, annuler d'un geste`, options, async t => {
    const f = await suite(t);
    await give(f, plain);
    const ok = f.locator('#bp-pdf .pp-modal-primary');
    const range = f.locator('#bp-pdf input[type="text"]');
    await range.waitFor();
    assert.match(await f.locator('#bp-pdf').innerText(), /3 pages/);
    await range.fill('9');
    assert.equal(await ok.isDisabled(), true);
    await range.fill('1-2');
    await f.locator('#bp-pdf input[type="checkbox"]').check();
    await t.shot(`pdf-choix-${name}`);
    await ok.click();
    await images(f).nth(1).waitFor();
    assert.deepEqual([await images(f).count(), await f.locator('.bp-node[data-type="frame"]').count()], [2, 2]);
    await images(f).locator('img').nth(1).waitFor();
    // La page est bien dessinée : son rectangle rouge, à sa place.
    const red = await images(f).locator('img').first().evaluate(async img => { await img.decode(); const c = document.createElement('canvas'); c.width = 595; c.height = 842; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 595, 842); return [...g.getImageData(200, 150, 1, 1).data]; });
    assert.ok(red[0] > 200 && red[1] < 110 && red[2] < 90, String(red));
    await t.page.waitForTimeout(400);
    await t.shot(`pdf-pose-${name}`);
    await f.focus('.bp-stage');
    await t.page.keyboard.press('Control+z');
    assert.equal(await f.locator('.bp-node').count(), 0);
  });
  test('un PDF protégé demande son mot de passe, redemande, et se laisse abandonner', {}, async t => {
    const f = await suite(t);
    const word = f.locator('#bp-pdf input[type="password"]');
    await give(f, locked);
    await word.fill('faux');
    await t.page.keyboard.press('Enter');
    await f.getByText(/n'ouvre pas/).waitFor();
    await word.fill('sésame');
    await t.page.keyboard.press('Enter');
    await f.locator('#bp-pdf input[type="text"]').waitFor();
    await t.page.keyboard.press('Escape');
    await give(f, locked);
    await word.waitFor();
    await t.page.keyboard.press('Escape');
    await t.page.waitForTimeout(200);
    assert.equal(await f.locator('#bp-pdf').isVisible(), false);
    assert.equal(await f.locator('.bp-node').count(), 0);
    await give(f, { name: 'faux.pdf', mimeType: 'application/pdf', buffer: Buffer.from('bonjour') });
    await f.getByText(/n'est pas un PDF/).waitFor();
  });
  test('sans l\'extension : la fenêtre dit pourquoi et l\'ajoute ; seule, elle renvoie à la suite', {}, async t => {
    await t.page.locator('.bp-stage').focus();
    await t.page.keyboard.press('a');
    await t.page.getByRole('menuitem', { name: /^PDF/ }).click({ force: true });
    await t.page.getByText(/ouvrez Board\+ dans/).first().waitFor();
    await t.shot('pdf-seule');
    const f = await suite(t, false);
    await give(f, plain);
    await f.locator('#bp-pdf [data-id="extension"]').click();
    await f.locator('#bp-pdf input[type="text"]').waitFor(); // le fichier attendait
  });
};
