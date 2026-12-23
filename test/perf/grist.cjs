// 2 000 éléments dans un vrai Grist : le temps d'enregistrer tout, puis de rouvrir, puis d'enregistrer un seul geste. `node test/perf/grist.cjs`, avec le Grist de test/grist/start-grist.sh.
const lab = require('../grist/lab.cjs');

const N = Number(process.env.N) || 2000;
const until = async (what, fn, ms = 60000) => { const start = Date.now(); for (;;) { const v = await fn().catch(() => null); if (v) return Date.now() - start; if (Date.now() - start > ms) throw new Error(`jamais arrivé : ${what}`); await new Promise(r => { setTimeout(r, 60); }); } };
(async () => {
  const { normalize } = await import('../../js/core/model.js');
  const { pack } = await import('../../js/core/clipboard.js');
  const side = Math.ceil(Math.sqrt(N));
  const list = Array.from({ length: N }, (_, i) => normalize({ key: `p${i}`, type: i % 2 ? 'note' : 'shape', x: (i % side) * 220, y: Math.floor(i / side) * 220, w: 170, h: 170, z: i, text: `Idée ${i} à relire` }));
  const L = await lab.demarrer({ largeur: 1100, hauteur: 700 });
  try {
    const doc = await lab.creerDocument(L, { nom: 'Grand', tables: [{ id: 'Rien', colonnes: [{ id: 'A', type: 'Text', isFormula: false }] }] });
    let f = await lab.ouvrir(L, doc);
    await f.locator('.bp-home button', { hasText: 'Nouveau tableau' }).first().click();
    await f.getByRole('button', { name: 'Créer les tables' }).click();
    await f.waitForSelector('.bp-stage:not([hidden])');
    const rows = async () => (await doc.api.table(doc.id, 'Board_Elements')).length;
    await f.evaluate(text => { const d = new DataTransfer(); d.setData('application/x-boardplus', text); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, pack(list));
    console.log(`enregistrer ${N} éléments : ${await until('toutes les lignes', async () => await rows() >= N)} ms`);
    await L.page.waitForTimeout(1500);
    const start = Date.now();
    f = await lab.ouvrir(L, doc);
    const card = f.locator('.bp-board').first();
    await card.waitFor();
    const home = Date.now() - start;
    const open = Date.now();
    await card.locator('button').first().click();
    await until('tout à l\'écran', async () => await f.locator('.bp-node').count() >= N);
    console.log(`revenir à l'accueil, Grist compris : ${home} ms ; ouvrir le tableau : ${Date.now() - open} ms`);
    await L.page.waitForTimeout(1000);
    await f.focus('.bp-stage');
    await L.page.keyboard.press('Control+a');
    const first = async () => JSON.stringify((await doc.api.table(doc.id, 'Board_Elements')).map(r => r.fields.X));
    const was = await first();
    await L.page.keyboard.press('Shift+ArrowRight');
    console.log(`déplacer les ${N} : ${await until('les lignes déplacées', async () => await first() !== was)} ms`);
    console.log('erreurs :', L.violations.length);
  } finally { await L.fermer(); }
})().catch(error => { console.error(error); process.exit(1); });
