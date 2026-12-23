// Les composants communs du kit (consigne 002 de GFS) : un seul rendu du grisé, lisible ; un seul bleu plein par écran ; plus de bouton `disabled`. Mesurés sur les vrais écrans, à la largeur du panneau de Grist.
const assert = require('node:assert/strict');

// Ce que la page montre : les grisés (bord, transparence, contraste, raison) et les boutons bleus de l'écran du dessus (une fenêtre ouverte cache ce qu'elle a derrière).
function measure() {
  const rgb = text => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); c.fillStyle = text; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
  const light = c => { const [r, g, b] = c.map(v => { const x = v / 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
  const seen = el => el.checkVisibility({ visibilityProperty: true }) && el.getBoundingClientRect().width > 0;
  const under = el => { for (let n = el; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c[3] === 255) return c; } return [255, 255, 255, 255]; };
  const windows = [...document.querySelectorAll('.pp-modal')].filter(seen);
  const top = windows.at(-1) ?? document.querySelector('.bp-app');
  const blue = getComputedStyle(document.documentElement).getPropertyValue('--accent-solid').trim();
  const solid = rgb(blue).join();
  const greys = [...document.querySelectorAll('button[aria-disabled="true"], .gf-greyed')].filter(seen).map(el => {
    const s = getComputedStyle(el);
    const [a, b] = [light(rgb(s.color).slice(0, 3)), light(under(el).slice(0, 3))].sort((x, y) => y - x);
    let see = 1; for (let n = el; n; n = n.parentElement) see *= Number(getComputedStyle(n).opacity);
    return { name: el.textContent.trim().slice(0, 40) || el.getAttribute('aria-label'), line: s.borderTopStyle, wide: parseFloat(s.borderTopWidth) > 0, see, ratio: el.innerText.trim() || el.querySelector('svg') ? (a + .05) / (b + .05) : 21, // une pastille de couleur n'a pas de texte
      why: Boolean(el.title) };
  });
  return {
    greys,
    blues: [...top.querySelectorAll('button')].filter(el => seen(el) && !el.closest('.bp-node, .bp-colors, .bp-swatch') && rgb(getComputedStyle(el).backgroundColor).join() === solid).map(el => el.className),
    dead: [...document.querySelectorAll('button:disabled')].map(el => el.className),
  };
}

module.exports = test => {
  for (const [theme, lang] of [['light', 'fr-FR'], ['dark', 'en-US']]) {
    const options = { width: 700, height: 400, theme, lang };
    const check = async (t, where, { grey = 0 } = {}) => {
      await t.page.waitForTimeout(250);
      const { greys, blues, dead } = await t.page.evaluate(measure);
      assert.ok(blues.length <= 1, `${where} : ${blues.length} bleus pleins, ${blues.join(' | ')}`);
      assert.deepEqual(dead, [], `${where} : un bouton muet`);
      assert.ok(greys.length >= grey, `${where} : ${greys.length} grisés`);
      for (const g of greys) assert.ok(g.line === 'dashed' && g.wide && g.see === 1 && g.ratio >= 4.5 && g.why, `${where} : ${JSON.stringify(g)}`);
    };
    test(`composants ${theme} : un bleu plein par écran, un seul grisé, lisible`, options, async t => {
      await check(t, 'le tableau', { grey: 3 });
      await t.page.click('[data-id="name"]'); await check(t, 'le menu du tableau'); await t.page.keyboard.press('Escape');
      await t.page.click('[data-id="workshop"]'); await check(t, 'l\'atelier', { grey: 4 });
      await t.page.locator('.bp-menu-item').nth(1).click(); await t.page.waitForTimeout(200); await t.page.locator('#pp-dialog-modal .pp-modal-primary:visible').click(); await check(t, 'un vote'); await t.page.click('[data-id="endvote"]'); await check(t, 'les résultats du vote');
      await t.page.keyboard.press('Escape');
      await t.tool('insert');
      for (let i = 0; i < await t.page.locator('.bp-insert-side .bp-tab').count(); i++) { await t.page.locator('.bp-insert-side .bp-tab').nth(i).click(); await check(t, `insérer ${i}`); }
      await t.page.keyboard.press('Escape');
      await t.tool('activity'); await check(t, 'faire participer', { grey: 1 });
      assert.ok((await t.box('.bp-act-ask')).height >= 30, 'la question se lit dès l\'ouverture');
      await t.page.keyboard.press('Escape');
      await t.page.click('[data-id="home"]'); await t.page.waitForSelector('.bp-board'); await check(t, 'l\'accueil', { grey: 4 });
    });
    test(`composants ${theme} : le studio et les réglages`, { ...options, gfs: ['design'] }, async t => {
      await t.tool('studio'); await t.page.waitForSelector('.bp-studio');
      for (const id of ['models', 'frames', 'items', 'text', 'ui', 'components', 'layers', 'brand']) { await t.page.click(`[data-id="tab-${id}"]`); if (await t.page.locator('.bp-side:visible').count() === 0) await t.page.click(`[data-id="tab-${id}"]`); await check(t, `studio ${id}`, { grey: 1 }); }
    });
    test(`composants ${theme} : en lecture seule, tout ce qui écrit est grisé et dit pourquoi`, { ...options, gfs: [], reader: true }, async t => {
      await check(t, 'le tableau', { grey: 10 });
      const note = t.page.locator('[data-id="tool-note"]');
      await note.click({ force: true }); await t.page.waitForSelector('.bp-toast');
      assert.equal(await note.getAttribute('aria-pressed'), 'false', 'le clic explique, il ne choisit pas l\'outil');
    });
  }
};
