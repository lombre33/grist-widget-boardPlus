// Chaque modèle livré dans un vrai Grist : posé, changé, enregistré, relu depuis les tables. Ce qui revient est exactement ce qui était à l'écran, et Grist a une ligne par élément. La liste vient de js/core/templates.js.
const assert = require('node:assert/strict');
const lab = require('./lab.cjs');
const screen = require('../browser/ecran.cjs');

(async () => {
  const { TEMPLATES } = await import('../../js/core/templates.js');
  const L = await lab.demarrer({ largeur: 1300, hauteur: 800 });
  try {
    await screen.lend(L.page.context());
    const doc = await lab.creerDocument(L, { nom: 'Modèles', tables: [{ id: 'Actions', colonnes: [{ id: 'Titre', type: 'Text', isFormula: false }] }] });
    const f = await lab.ouvrir(L, doc);
    await f.locator('button:visible', { hasText: 'Carte mentale' }).first().click();
    await f.getByRole('button', { name: 'Créer les tables' }).click();
    await f.locator('.bp-node').first().waitFor();
    for (const { id } of TEMPLATES) {
      const [before, after, board] = await f.evaluate(async name => {
        const app = window.bpApp;
        const { fromTemplate } = await import('./js/core/templates.js');
        const state = () => JSON.stringify([...app.store.list()].sort((a, b) => (a.key < b.key ? -1 : 1)));
        await app.newBoard();
        app.commands.drop(fromTemplate(name, app.t));
        const [el, other] = app.store.list().filter(o => o.type !== 'line' && !o.style.pile);
        app.store.set(el.key, { x: el.x + 10.337, text: `${el.text} é « ' " 日本 🙂\n=2+2` });
        if (other) { app.store.remove([other.key]); app.store.undo(); }
        if (!await app.autosave.flush()) throw new Error('pas enregistré');
        const kept = state();
        await app.openId(app.board.id);
        app.fit(null, false);
        return [kept, state(), app.board.id];
      }, id);
      const [then, now] = [JSON.parse(before), JSON.parse(after)];
      assert.deepEqual(now, then, `${id} : relu autrement`);
      const rows = (await doc.api.table(doc.id, 'Board_Elements')).filter(r => r.fields.Board === board);
      assert.equal(rows.length, then.length, `${id} : une ligne par élément`);
      await L.page.waitForTimeout(150);
      assert.deepEqual(await screen.faults(f), [], `${id} : écran`);
      process.stdout.write(`ok   ${id} : ${then.length} éléments enregistrés et relus à l'identique\n`);
    }
    assert.deepEqual(L.violations, []);
  } catch (error) { process.stdout.write(`RATÉ ${error.stack.slice(0, 1500)}\n${L.violations.join('\n')}\n`); process.exitCode = 1; }
  await L.fermer();
})();
