// Le PDF net et les polices libres, joués par run.cjs avec les autres : ce qu'on lit dans le fichier, ce qu'il emporte, et ce qui se passe sans l'extension ou quand un fichier de police est changé.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFile, execFileSync } = require('node:child_process');
const { promisify } = require('node:util');

const shots = path.join(__dirname, 'captures');
// Les vrais fichiers, pris une fois et gardés hors du dépôt : la page vérifie elle-même leur empreinte.
// Sans bloquer l'essai : un message de quelques secondes passerait pendant un chargement lent.
async function fontFile(url) {
  const file = path.join(os.tmpdir(), `boardplus-${path.basename(url)}`);
  if (!fs.existsSync(file)) { await promisify(execFile)('curl', ['-sSfL', '-o', `${file}.part`, url]); fs.renameSync(`${file}.part`, file); }
  return fs.readFileSync(file);
}
const serveFonts = (t, change = b => b) => t.context.route('https://cdn.jsdelivr.net/**', async r => r.fulfill({ contentType: 'font/woff', headers: { 'access-control-allow-origin': '*' }, body: change(await fontFile(r.request().url())) }));
const download = async (t, run, keep) => { const [d] = await Promise.all([t.page.waitForEvent('download'), run()]); const data = fs.readFileSync(await d.path()); if (process.env.SHOTS && keep) { fs.mkdirSync(shots, { recursive: true }); fs.writeFileSync(path.join(shots, keep), data); } return data; };
// Le texte que lirait un lecteur de PDF ; null sans l'outil (poppler).
function read(data) {
  const file = path.join(os.tmpdir(), `boardplus-${process.pid}-${Date.now()}.pdf`);
  fs.writeFileSync(file, data);
  try { return execFileSync('pdftotext', ['-layout', file, '-'], { stdio: ['ignore', 'pipe', 'pipe'] }).toString(); } catch (error) { if (error.code === 'ENOENT') return null; throw error; } finally { fs.unlinkSync(file); }
}
const exporting = async (t, name) => { await t.page.click('[data-id="name"]'); await t.page.getByRole('menuitem', { name: 'Exporter', exact: true }).click(); await t.page.getByRole('menuitem', { name }).click(); };

module.exports = test => {
  test('PDF : le tableau de démonstration en lettres et en tracés, ses textes se lisent', async t => {
    const pdf = await download(t, () => exporting(t, /Document PDF/), 'pdf-tableau.pdf');
    const raw = pdf.toString('latin1');
    assert.match(raw, /\/BaseFont \/Helvetica/);
    assert.equal((raw.match(/\/Type \/Page\b/g) ?? []).length, 3, 'une page par cadre');
    const text = read(pdf);
    if (text !== null) for (const word of ['Désigner un', 'Badge prêt', 'Commander les badges', 'Oui']) assert.ok(text.includes(word), word);
  });
  const design = { gfs: ['design', 'polices'] };
  const openText = async t => { await t.clear(); await t.tool('studio'); await t.page.waitForSelector('.bp-studio'); await t.page.click('[data-id="tab-frames"]'); await t.page.getByRole('button', { name: 'A4 portrait' }).click(); await t.page.waitForTimeout(350); await t.page.click('[data-id="tab-text"]'); await t.page.waitForTimeout(200); };
  test('polices libres : un titre prêt, la police à l\'écran, dans le PDF et dans le SVG', design, async t => {
    await serveFonts(t);
    await openText(t);
    await t.page.locator('.bp-pair', { hasText: 'La nouvelle saison' }).click();
    await t.page.waitForFunction(() => [...document.fonts].some(f => f.family.includes('Board Playfair Display') && f.status === 'loaded'));
    await t.page.waitForTimeout(400);
    await t.shot('polices-titres');
    assert.match(await t.page.locator('.bp-node[data-type="text"] .bp-text').first().evaluate(n => getComputedStyle(n).fontFamily), /^"?Board Playfair Display"?,/);
    const pdf = await download(t, () => exporting(t, /Document PDF/), 'pdf-polices.pdf');
    const raw = pdf.toString('latin1');
    assert.match(raw, /BOARDP\+playfair-display-b/);
    assert.match(raw, /BOARDP\+lato-n/);
    assert.doesNotMatch(raw, /Subtype \/Image/);
    const text = read(pdf);
    if (text !== null) assert.match(text, /La nouvelle\s+saison\s+Ouverture le 3 septembre/);
    const svg = (await download(t, () => exporting(t, /Dessin SVG/), 'polices.svg')).toString();
    assert.match(svg, /@font-face\{font-family:'Board Playfair Display';font-weight:700/);
    await download(t, () => exporting(t, /Image PNG/), 'polices.png');
  });
  test('polices libres : choisir dans les réglages, un fichier changé est refusé et cela se dit', design, async t => {
    await serveFonts(t, b => { const c = Buffer.from(b); c[c.length - 1] ^= 1; return c; });
    await t.clear();
    await t.page.keyboard.press('t');
    await t.page.mouse.click(500, 300);
    await t.page.keyboard.type('Bonjour');
    await t.page.keyboard.press('Escape');
    await t.page.click('[data-id="props"]');
    await t.page.locator('.bp-props [data-id="font"]').selectOption({ label: 'Lora' });
    await t.page.getByText('La police Lora n\'a pas pu être chargée').waitFor();
    assert.equal(await t.page.evaluate(() => [...document.fonts].filter(f => f.family.includes('Lora')).length), 0);
    assert.equal(await t.page.locator('.bp-props [data-id="font"]').inputValue(), 'lora', 'le choix reste, dans la police du poste qui lui ressemble');
  });
  test('polices libres : sans l\'extension, grisées, et un bouton mène à elle', { gfs: ['design'] }, async t => {
    await openText(t);
    const pair = t.page.locator('.bp-pair', { hasText: 'La nouvelle saison' });
    assert.equal(await pair.getAttribute('aria-disabled'), 'true', 'grisée');
    assert.match(await pair.getAttribute('title'), /Polices libres/);
    await t.page.click('.bp-role-title');
    if (!(await t.page.locator('.bp-props:visible').count())) await t.page.click('[data-id="props"]');
    const options = t.page.locator('.bp-props [data-id="font"] optgroup').nth(1).locator('option');
    assert.equal(await options.count(), 23);
    assert.ok(await options.evaluateAll(list => list.every(o => o.disabled)));
    await t.shot('polices-sans');
    await t.page.locator('.bp-props [data-id="fonts-add"]').click();
    await t.page.waitForTimeout(80);
    assert.deepEqual(await t.page.evaluate(() => window.gfsPlay.told.installer), { extension: 'polices' });
  });
};
