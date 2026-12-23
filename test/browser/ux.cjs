// Le confort : ce qui se trouve sans connaître de raccourci, ce qui se lit entier, et ce qui tient sur un petit écran.
const assert = require('node:assert/strict');

const apart = (a, b) => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
module.exports = test => {
  for (const [name, options, why] of [['la démonstration', {}, /démonstration/], ['la suite', { gfs: [] }, /partage du fichier/]]) test(`droits par tableau dans ${name} : grisé, avec la raison`, options, async t => {
    await t.page.click('[data-id="name"]');
    const item = t.page.getByRole('menuitem', { name: /^Qui peut ouvrir ce tableau/ });
    assert.ok(await item.evaluate(n => n.classList.contains('gf-greyed')));
    await item.click({ force: true });
    assert.match(await t.page.locator('.bp-app').innerText() + await item.getAttribute('title').catch(() => ''), why);
    assert.equal(await t.page.locator('#bp-rights').count(), 0);
    await t.page.keyboard.press('Escape');
  });
  test('faire participer : la question se lit entière dès la première ouverture', async t => {
    await t.page.keyboard.press('q');
    await t.page.waitForSelector('.bp-act-ask');
    await t.page.waitForTimeout(200);
    const { full, seen } = await t.page.locator('.bp-act-ask').evaluate(e => ({ full: e.scrollHeight, seen: e.clientHeight }));
    assert.ok(seen >= 24 && seen >= full - 1, `${seen} px montrés sur ${full}`);
  });
  for (const [name, options] of [['clair', {}], ['700 x 400 sombre anglais', { width: 700, height: 400, theme: 'dark', lang: 'en-US' }]]) {
    test(`tableau vide ${name} : cinq départs en un clic`, options, async t => {
      const empty = async () => { await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Escape'); await t.clear(); await t.page.waitForSelector('.bp-starts', { state: 'visible' }); };
      await empty();
      await t.shot(`depart-${name}`);
      for (const clear of ['56px', '0px']) { // avec la barre de la suite à gauche, puis sans
        await t.page.evaluate(w => document.documentElement.style.setProperty('--clear-left', w), clear);
        const hint = await t.box('.bp-hint');
        for (const sel of ['.bp-toolbar', '.bp-top-left', '.bp-corner']) assert.ok(apart(hint, await t.box(sel)), `les départs recouvrent ${sel} (${clear})`);
      }
      await t.page.click('[data-id="start-note"]'); await t.page.keyboard.type('Idée'); await t.page.keyboard.press('Escape');
      assert.equal(await t.count('note'), 1, 'un clic pose une seule note');
      await empty();
      await t.page.click('[data-id="start-map"]'); await t.page.keyboard.press('Escape');
      assert.equal(await t.count('shape'), 1);
      await empty();
      await t.page.click('[data-id="start-activity"]'); await t.page.waitForSelector('#bp-activity .bp-tab');
      await empty();
      await t.page.click('[data-id="start-template"]'); await t.page.locator('#bp-templates .bp-tpl').first().click();
      assert.ok(await t.count('frame') > 0);
      await empty();
      const [chooser] = await Promise.all([t.page.waitForEvent('filechooser'), t.page.click('[data-id="start-import"]')]);
      assert.ok(chooser);
    });
  }
  test('tableau vide en lecture seule : les départs sont grisés et disent pourquoi', { gfs: [], reader: true }, async t => {
    assert.equal(await t.page.locator('.bp-start.gf-greyed').count(), 5);
    assert.ok(await t.page.locator('.bp-start').first().getAttribute('title'));
  });
  test('infobulle : le nom et la touche au survol, le titre revient ensuite', { width: 700, height: 400 }, async t => {
    const shape = t.page.locator('[data-id="tool-shape"]');
    const title = await shape.getAttribute('title');
    await shape.hover();
    await t.page.waitForSelector('.bp-tip');
    assert.equal(await t.page.locator('.bp-tip').innerText().then(s => s.replace(/\s+/g, ' ')), 'Forme R');
    assert.ok(apart(await t.box('.bp-tip'), await t.box('.bp-toolbar')), 'elle ne cache aucun outil');
    await t.shot('infobulle');
    await t.page.locator('[data-id="undo"]').hover();
    await t.page.waitForFunction(() => /Rien à annuler/.test(document.querySelector('.bp-tip')?.textContent));
    assert.equal(await shape.getAttribute('title'), title);
    await t.page.mouse.move(400, 390);
    assert.equal(await t.page.locator('.bp-tip').count(), 0);
  });
  test('accueil : chaque tableau a sa vignette', { hash: '#home' }, async t => {
    await t.page.waitForSelector('.bp-board .bp-drawn');
    const inks = await t.page.locator('.bp-board canvas').first().evaluate(c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const seen = new Set(); for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) seen.add(`${d[i] >> 5},${d[i + 1] >> 5},${d[i + 2] >> 5}`); return seen.size; });
    assert.ok(inks >= 6, `${inks} couleurs`);
    await t.shot('accueil-vignettes');
  });
  test('téléphone : les barres ne se recouvrent pas, le volet d\'un outil reste à l\'écran, l\'accueil tient en largeur', { width: 390, height: 760, touch: true }, async t => {
    const bars = await Promise.all(['.bp-top-left', '.bp-top-right', '.bp-toolbar', '.bp-corner'].map(s => t.box(s)));
    for (const [i, a] of bars.entries()) for (const b of bars.slice(i + 1)) assert.ok(apart(a, b), JSON.stringify([a, b]));
    await t.page.locator('[data-id="tool-shape"]').tap();
    const p = await t.box('.bp-panel');
    assert.ok(p.x >= 0 && p.x + p.width <= 390 && apart(p, bars[2]), JSON.stringify(p));
    await t.shot('telephone');
    await t.page.keyboard.press('Escape');
    await t.page.locator('[data-id="tool-insert"]').tap();
    await t.page.waitForSelector('.bp-rows');
    assert.ok((await t.box('.bp-rows')).width > 280);
    await t.shot('telephone-inserer');
    await t.page.keyboard.press('Escape');
    await t.page.locator('[data-id="home"]').tap();
    await t.page.waitForSelector('.bp-board');
    assert.equal(await t.page.locator('.bp-home').evaluate(e => e.scrollWidth - e.clientWidth), 0);
  });
  test('barre de la sélection : supprimer d\'un clic, et l\'annulation le rend', { width: 390, height: 760, touch: true }, async t => {
    const before = await t.count('note');
    await t.page.locator('.bp-node[data-type="note"]').first().tap();
    await t.page.locator('.bp-context [data-id="delete"]').tap();
    assert.equal(await t.count('note'), before - 1);
    await t.page.locator('[data-id="undo"]').tap();
    assert.equal(await t.count('note'), before);
  });
  test('logigramme : le bouton qui replie laisse lire « Oui » et « Non »', async t => {
    await t.page.keyboard.press('Control+a');
    await t.page.waitForTimeout(200);
    const hit = await t.page.evaluate(() => {
      const box = e => e.getBoundingClientRect();
      const words = [...document.querySelectorAll('.bp-node[data-type="line"] *')].filter(e => !e.children.length && /^(Oui|Non)$/.test(e.textContent.trim()));
      const over = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      return { words: words.length, bad: words.filter(w => [...document.querySelectorAll('.bp-fold')].some(f => over(box(w), box(f)))).map(w => w.textContent) };
    });
    assert.ok(hit.words >= 2, `${hit.words} textes`);
    assert.deepEqual(hit.bad, []);
  });
  test('ce qui défile le montre : une ombre au bord tant qu\'il reste à voir, plus rien au bout', { width: 700, height: 400 }, async t => {
    await t.page.click('[data-id="name"]');
    const menu = t.page.locator('.bp-menu');
    const edge = async () => { const b = await menu.boundingBox(); const png = await t.page.screenshot({ clip: { x: b.x + b.width / 2, y: b.y + b.height - 3, width: 1, height: 1 } }); return t.page.evaluate(async src => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas').getContext('2d'); c.drawImage(i, 0, 0); return c.getImageData(0, 0, 1, 1).data[0]; }, `data:image/png;base64,${png.toString('base64')}`); };
    const [shade] = [await edge()];
    assert.ok(await menu.evaluate(e => e.scrollHeight > e.clientHeight + 4), 'le menu dépasse bien');
    await menu.evaluate(e => e.scrollTo(0, 9999));
    await t.page.waitForTimeout(100);
    const end = await edge();
    assert.ok(end - shade > 15, `ombre ${shade}, au bout ${end}`);
  });
  for (const [name, options] of [['700 x 400', { width: 700, height: 400 }], ['téléphone', { width: 390, height: 760, touch: true }]]) {
    test(`écriture privée ${name} : la barre de la sélection ne cache pas le bandeau`, options, async t => {
      await t.page.click('[data-id="workshop"]');
      await t.page.getByText('Écrire en privé').click();
      await t.page.waitForSelector('.bp-banner button');
      const banner = await t.box('.bp-banner');
      assert.ok(banner.height < 60, `bandeau de ${banner.height} px`);
      for (const type of ['note', 'card', 'frame']) {
        await t.page.keyboard.press('Escape');
        await t.page.locator(`.bp-node[data-type="${type}"]`).first().click({ position: { x: 6, y: 6 } });
        await t.page.waitForSelector('.bp-context', { state: 'visible' });
        assert.ok(apart(await t.box('.bp-context'), await t.box('.bp-banner')), type);
      }
      await t.shot(`bandeau-${name}`);
    });
  }
  test('de loin : un sondage posé se lit, et la barre de la sélection laisse le zoom visible', { width: 700, height: 400 }, async t => {
    await t.clear();
    await t.page.click('[data-id="start-activity"]');
    await t.page.locator('#bp-activity').getByText('Proposer une idée').click();
    await t.page.locator('#bp-activity').getByText('Poser sur le tableau').click();
    const zoom = parseInt(await t.page.locator('.bp-corner').innerText(), 10);
    assert.ok(zoom < 50, `le tableau est vu de loin (${zoom} %)`);
    assert.ok((await t.box('.bp-node[data-type="activity"]')).width > 180);
    await t.clear();
    await t.page.keyboard.press('n');
    await t.page.mouse.click(450, 200);
    await t.page.keyboard.type('Une idée');
    await t.page.keyboard.press('Escape');
    assert.ok(apart(await t.box('.bp-context'), await t.box('.bp-corner')));
  });
  test('tout voir, à 700 x 400 : aucun modèle ne passe sous le zoom, et l\'ellipse de la carte d\'empathie laisse lire les titres', { width: 700, height: 400, theme: 'dark' }, async t => {
    const names = ['Rétrospective', 'Réunion animée', 'Carte d\'empathie', 'Analyse SWOT'];
    for (const name of names) {
      await t.page.keyboard.press('Escape');
      await t.clear();
      await t.page.keyboard.press('w');
      await t.page.locator('#bp-templates .bp-tpl', { hasText: name }).click();
      await t.page.keyboard.press('Escape');
      await t.page.keyboard.press('Shift+Digit1');
      await t.page.waitForTimeout(450);
      const corner = await t.box('.bp-corner');
      for (const b of await t.page.locator('.bp-node').evaluateAll(l => l.map(e => e.getBoundingClientRect().toJSON()))) assert.ok(apart(b, corner), `${name} : ${JSON.stringify(b)}`);
      if (!name.includes('empathie')) continue;
      const who = await t.box('.bp-node[data-type="shape"]');
      for (const b of await t.page.locator('.bp-frame-title').evaluateAll(l => l.map(e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().toJSON(); }))) assert.ok(apart(b, who), `titre ${JSON.stringify([b, who])}`);
      await t.shot('empathie-petit');
    }
  });
  test('commentaire en haut d\'un cadre : la pastille laisse lire le titre', { width: 700, height: 400 }, async t => {
    const f = await t.box('.bp-node[data-type="frame"]');
    await t.page.keyboard.press('c');
    await t.page.mouse.click(f.x + 30, f.y + 5);
    await t.page.keyboard.type('À revoir');
    await t.page.getByRole('button', { name: 'Envoyer' }).click();
    await t.page.waitForSelector('.bp-pin');
    assert.ok(apart(await t.box('.bp-pin'), await t.box('.bp-frame-title')));
    await t.shot('pastille-cadre');
  });
};
