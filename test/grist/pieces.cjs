// Les pièces jointes dans un vrai Grist : la photo d'une personne lue avec le jeton de Grist, un PDF déposé dans la cellule d'une ligne sans perdre ce qu'elle tenait, et le refus dit d'avance quand le serveur n'est pas nommé.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const lab = require('./lab.cjs');

const shots = path.join(__dirname, 'captures');
const until = async (what, fn, ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error(`jamais arrivé : ${what}`); await new Promise(r => { setTimeout(r, 150); }); } };
const step = name => process.stdout.write(`ok   ${name}\n`);
const portrait = fs.readFileSync(path.join(__dirname, '../../img/demo-portrait.png')).toString('base64');

async function essai(refuse) {
  if (refuse) process.env.BOARD_SANS_PIECES = '1';
  const L = await lab.demarrer({ largeur: 1100, hauteur: 700 });
  const { page } = L;
  try {
    const col = (id, type) => ({ id, type, isFormula: false });
    const doc = await lab.creerDocument(L, { nom: 'Pièces', tables: [{ id: 'Personnes', colonnes: [col('Nom', 'Text'), col('Courriel', 'Text'), col('Photo', 'Attachments'), col('Dossier', 'Attachments')] }] });
    const [id] = await page.evaluate(async ([d, b64]) => {
      const form = new FormData();
      form.append('upload', new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'image/png' }), 'portrait.png');
      return (await fetch(`/o/docs/api/docs/${d}/attachments`, { method: 'POST', body: form, headers: { 'X-Requested-With': 'XMLHttpRequest' } })).json();
    }, [doc.id, portrait]);
    await doc.api.actions(doc.id, [['BulkAddRecord', 'Personnes', [null, null], { Nom: ['Zoé Durand', 'Bo Martin'], Courriel: ['zoe@example.org', 'bo@example.org'], Photo: [['L', id], null], Dossier: [['L', id], null] }]]);
    const f = await lab.ouvrir(L, doc);
    await f.locator('.bp-home [data-id="new"], .bp-home button', { hasText: 'Nouveau tableau' }).first().click();
    await f.getByRole('button', { name: 'Créer les tables' }).click();
    await f.waitForSelector('.bp-stage:not([hidden])');
    await f.focus('.bp-stage'); await page.keyboard.press('i');
    await f.getByRole('tab', { name: 'Personnes' }).click();
    await f.locator('#bp-insert .bp-rows .bp-row-line').nth(1).waitFor();
    for (const box of await f.locator('#bp-insert .bp-rows .bp-row-line input').all()) await box.check();
    await f.click('#bp-insert .pp-modal-primary');
    await f.locator('.bp-face').nth(1).waitFor();
    if (!refuse) { await f.locator('.bp-face img').waitFor(); assert.equal(await f.locator('.bp-face img').count(), 1); step('la photo se lit avec le jeton de Grist ; sans photo, les initiales'); }
    else { await page.waitForTimeout(1200); assert.equal(await f.locator('.bp-face img').count(), 0); step('serveur non nommé : les initiales, sans erreur'); }
    await page.keyboard.press('Escape');
    await f.locator('.bp-node[data-type="card"]', { hasText: 'Zoé' }).click();
    await f.click('[data-id="name"]');
    await f.getByRole('menuitem', { name: /^Exporter/ }).click();
    await f.getByRole('menuitem', { name: /Joindre le PDF/ }).click();
    await f.locator('#bp-attach .bp-row-line').nth(1).waitFor();
    await f.locator('#bp-attach select').nth(1).selectOption('Dossier');
    await f.locator('#bp-attach .bp-row-line', { hasText: 'Zoé' }).locator('input').check();
    await page.screenshot({ path: path.join(shots, refuse ? 'pieces-refus.png' : 'pieces-choix.png') });
    const ok = f.locator('#bp-attach .pp-modal-primary');
    if (refuse) { assert.equal(await ok.isDisabled(), true); assert.match(await f.locator('#bp-attach').innerText(), /ne dépose un fichier que sur/); step('serveur non nommé : « Joindre » est grisé et dit pourquoi'); }
    else {
      await ok.click();
      const cell = await until('le PDF dans la cellule', async () => { const r = (await doc.api.table(doc.id, 'Personnes')).find(x => x.fields.Nom === 'Zoé Durand'); return r.fields.Dossier?.length === 3 && r.fields; });
      assert.deepEqual(cell.Dossier.slice(0, 2), ['L', id]); assert.deepEqual(cell.Photo, ['L', id]);
      const head = await page.evaluate(async ([d, n]) => (await (await fetch(`/o/docs/api/docs/${d}/attachments/${n}/download`)).text()).slice(0, 5), [doc.id, cell.Dossier[2]]);
      assert.equal(head, '%PDF-');
      step('le PDF est dans la cellule, à côté de ce qu\'elle tenait');
    }
    assert.deepEqual(L.violations, []);
  } finally { await L.fermer(); delete process.env.BOARD_SANS_PIECES; }
}
(async () => { fs.mkdirSync(shots, { recursive: true }); await essai(false); await essai(true); })().catch(error => { console.error(error); process.exit(1); });
