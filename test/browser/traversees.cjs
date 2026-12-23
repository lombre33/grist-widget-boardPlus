// Chaque modèle livré traverse les fonctions du tableau entier : exports relus, versions, présentation, tri, séance privée, vote, commentaires, repli, thème, langue, petit écran, lecture seule. À la vraie souris, dans les vrais menus. Chargé par run.cjs. FEATURE=vote ne joue que la fonction dont le nom contient le mot ; SLOW=1 dit le temps de chacune.
// Une fonction neuve qui touche tout le tableau s'ajoute à FEATURES ; un modèle neuf entre tout seul (la liste vient de js/core/templates.js).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { ACTIONS, BORN, sameBoard, state, travel } = require('./croisements.cjs');

const esc = async (t, n = 1) => { for (let i = 0; i < n; i++) await t.page.keyboard.press('Escape'); };
const wait = (t, ms = 150) => t.page.waitForTimeout(ms);
const size = t => t.page.evaluate(() => window.bpApp.store.size);
const quiet = t => t.page.evaluate(() => { document.querySelectorAll('.bp-toast-close').forEach(b => b.click()); window.bpApp.closeMenus(); });
async function menu(t, id, ...names) {
  await quiet(t);
  await t.page.click(`.bp-top [data-id="${id}"]`);
  for (const name of names) await t.page.locator('.bp-menu-item', { hasText: name }).first().click();
}
const accept = async t => { const ok = t.page.locator('.pp-modal:visible:not(#bp-versions) .pp-modal-primary'); await wait(t); if (await ok.count()) { await ok.last().click(); await wait(t); } };
// Le fichier que la personne reçoit, par le menu « Exporter ».
async function file(t, name) {
  const got = t.page.waitForEvent('download', { timeout: 20000 });
  got.catch(() => {}); // un menu introuvable parle avant le fichier absent
  await menu(t, 'name', /^Exporter/, name);
  const d = await got;
  const path = await d.path();
  return { path, data: fs.readFileSync(path), name: d.suggestedFilename() };
}

const FEATURES = {
  async 'images et PDF'(t) {
    const { data: png } = await file(t, /^Image PNG/);
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    const { data: jpg } = await file(t, /^Image JPG/);
    assert.deepEqual([...jpg.subarray(0, 3)], [0xff, 0xd8, 0xff]);
    // L'image n'est pas vide : elle a plus d'une couleur.
    const colors = await t.page.evaluate(async b64 => { const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode(); const c = document.createElement('canvas'); c.width = 60; c.height = 60; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 60, 60); return new Set(new Uint32Array(g.getImageData(0, 0, 60, 60).data.buffer)).size; }, png.toString('base64'));
    assert.ok(colors > 3, `image presque vide (${colors} couleurs)`);
    const { data: svg } = await file(t, /^Dessin SVG/);
    assert.doesNotMatch(svg.toString(), /NaN|undefined|Infinity|\[object/);
    assert.equal(await t.page.evaluate(x => new DOMParser().parseFromString(x, 'image/svg+xml').querySelectorAll('parsererror').length, svg.toString()), 0);
    const { data: pdf } = await file(t, /^Document PDF/);
    const text = pdf.toString('latin1');
    assert.ok(text.startsWith('%PDF-') && text.trimEnd().endsWith('%%EOF'));
    const frames = await t.page.evaluate(() => window.bpApp.store.frames().length);
    assert.equal((text.match(/\/Type\s*\/Page\b/g) ?? []).length, Math.max(1, frames), 'une page par cadre');
  },
  async 'fichiers relus dans un tableau neuf'(t) {
    const kinds = () => t.page.evaluate(() => window.bpApp.store.list().map(el => `${el.type} ${el.text}`).sort());
    const before = await kinds();
    for (const [name, same] of [[/^Fichier Board\+/, true], [/Excalidraw/, false], [/^Schéma draw\.io/, false], [/^Schéma Visio/, false]]) {
      const got = await file(t, name);
      await t.clear();
      const pick = t.page.waitForEvent('filechooser');
      await menu(t, 'name', /^Importer un fichier/);
      await (await pick).setFiles({ name: got.name, mimeType: 'application/json', buffer: got.data });
      await wait(t, 100);
      await t.page.waitForFunction(() => window.bpApp.store.size > 0);
      await wait(t);
      if (same) assert.deepEqual(await kinds(), before, 'le fichier Board+ rend tout');
      else { const texts = await t.page.evaluate(() => window.bpApp.store.list().map(el => el.text).join('\n')); for (const k of before) { const [, type, text] = /^(\w+) ([^\n]*)/.exec(k) ?? []; if (['note', 'text', 'shape'].includes(type)) assert.ok(texts.includes(text), `« ${text} » perdu dans ${got.name}`); } if (/excalidraw$/.test(got.name)) assert.ok(await size(t) >= before.length, 'rien ne manque au retour d\'Excalidraw'); }
      await t.check(`relu de ${got.name}`);
      if (!same) { await travel(t, 'Control+z', '[]', 'l\'import s\'annule'); await t.page.keyboard.press('Control+z'); await wait(t); assert.deepEqual(await kinds(), before, 'le tableau d\'avant revient'); continue; }
    }
  },
  async 'tout cacher, en transparence, tout réafficher'(t, start) {
    const eye = async name => { await quiet(t); await t.page.click('.bp-zoom [data-id="hidden"]'); await t.page.locator('.bp-menu-item', { hasText: name }).first().click(); await wait(t); };
    const shown = () => t.page.evaluate(() => [...document.querySelectorAll('.bp-stage .bp-node')].filter(n => n.checkVisibility()).length);
    const all = await shown();
    await t.page.keyboard.press('Control+a'); await t.page.keyboard.press('Control+Shift+h'); await wait(t);
    assert.equal(await shown(), 0, 'tout est caché'); await t.check('tout caché');
    await eye(/en transparence/); assert.equal(await shown(), all, 'tout se voit en transparence'); await t.check('en transparence');
    await eye(/^Tout réafficher/); assert.equal(await shown(), all); assert.equal(await t.page.locator('.bp-zoom [data-id="hidden"]').count(), 0);
    sameBoard(await state(t), start, 'réafficher rend tout'); await t.check('réaffiché');
  },
  async 'version gardée, tout effacé, restaurée'(t, start) {
    await menu(t, 'name', /^Versions/);
    await t.page.locator('#bp-versions .gf-empty, #bp-versions .bp-version').first().waitFor();
    await t.page.locator('#bp-versions input').fill('Avant'); await t.page.keyboard.press('Enter');
    await accept(t);
    await t.page.locator('.bp-version').first().waitFor();
    await esc(t);
    await t.clear();
    assert.equal(await size(t), 0);
    await menu(t, 'name', /^Versions/);
    await t.page.locator('.bp-version', { hasText: 'Avant' }).first().click();
    await t.page.locator('.bp-version-view img').waitFor();
    await t.page.locator('#bp-versions .pp-modal-primary').click();
    await t.page.waitForFunction(() => window.bpApp.store.size > 0);
    sameBoard(await state(t), start, 'la version rend tout');
    await t.check('restauré');
  },
  async 'présenté du premier au dernier cadre'(t, start) {
    await t.page.click('.bp-top [data-id="present"]');
    await wait(t, 200);
    const frames = await t.page.evaluate(() => window.bpApp.store.frames().length);
    if (!frames) { assert.ok(await t.page.locator('.pp-modal:visible').count(), 'sans cadre, la fenêtre propose d\'en dessiner un'); await esc(t); return; }
    for (let i = 1; i <= frames; i++) {
      assert.equal(await t.page.locator('.bp-present-count').innerText(), `${i} / ${frames}`);
      await wait(t, 350);
      const seen = await t.page.evaluate(() => { const app = window.bpApp; const el = app.store.get(app.presenter.slides[app.presenter.index]); const a = app.camera.toScreen(el); return { a, w: el.w * app.camera.z, h: el.h * app.camera.z, rect: [app.camera.rect.width, app.camera.rect.height] }; });
      assert.ok(seen.a.x >= -1 && seen.a.y >= -1 && seen.a.x + seen.w <= seen.rect[0] + 1 && seen.a.y + seen.h <= seen.rect[1] + 1, `le cadre ${i} tient à l'écran`);
      if (i < frames) await t.page.keyboard.press('ArrowRight');
    }
    await esc(t);
    await wait(t, 350);
    await t.page.waitForFunction(() => window.bpApp.mode === 'edit'); // quitter le plein écran prend un instant
    assert.ok(await t.page.locator('.bp-present').isHidden(), 'la barre de présentation part avec elle');
    sameBoard(await state(t), start, 'présenter ne change rien');
    await t.check('après la présentation');
  },
  async 'tout choisi, rangé et trié de chaque façon'(t, start) {
    await quiet(t);
    await t.page.keyboard.press('Control+a');
    const b = t.page.locator('.bp-context [data-id="arrange"]');
    if (!(await b.count())) return;
    await b.click();
    const buttons = t.page.locator('.bp-float').last().locator('button');
    const n = await buttons.count();
    assert.ok(n > 5);
    await esc(t);
    for (let i = 0; i < n; i++) {
      await quiet(t);
      await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Control+a');
      await t.page.locator('.bp-context [data-id="arrange"]').click();
      const one = buttons.nth(i);
      if (await one.getAttribute('aria-disabled') === 'true') continue;
      const name = await one.getAttribute('aria-label') ?? await one.innerText();
      await one.click();
      await wait(t, 60);
      await t.check(name);
      const after = await state(t);
      if (after === start) continue;
      await travel(t, 'Control+z', start, `${name}, annulé`);
      await t.check(`${name}, annulé`);
    }
  },
  async 'séance privée, vote et commentaire sur un élément'(t, start) {
    await menu(t, 'workshop', /^Écrire en privé|^Séance privée|privé/);
    await accept(t);
    assert.ok(await t.page.evaluate(() => Boolean(window.bpApp.board.settings?.private)), 'la séance est ouverte');
    await t.check('en séance privée');
    await menu(t, 'workshop', /^Révéler/); await accept(t);
    assert.ok(!(await t.page.evaluate(() => window.bpApp.board.settings?.private)), 'la séance est finie');
    await menu(t, 'workshop', /^(Lancer|Ouvrir|Démarrer) (un|le) vote|^Voter/); await accept(t);
    assert.ok(await t.page.evaluate(() => Boolean(window.bpApp.workshop.voting)), 'le vote est ouvert');
    await t.check('pendant un vote');
    const k = await t.page.evaluate(() => { const app = window.bpApp; const el = app.store.seen().find(o => o.type !== 'line'); app.comments.compose({ x: el.x + 5, y: el.y + 5 }, el.key); return el.key; });
    await t.page.locator('.bp-compose textarea').fill('À revoir'); await t.page.keyboard.press('Enter');
    await accept(t);
    await t.page.waitForFunction(() => window.bpApp.comments.rows.length > 0);
    const spot = () => t.page.evaluate(() => { const c = window.bpApp.comments.threads()[0]; return c && [Math.round(c.at.x), Math.round(c.at.y)]; });
    const [was, dx] = [await spot(), 40];
    await t.page.evaluate(([key, d]) => { const s = window.bpApp.store; s.set(key, { x: s.get(key).x + d }); }, [k, dx]);
    const now = await spot();
    if (!JSON.parse(start).find(el => el.key === k).style.pile) assert.equal(now[0] - was[0], dx, 'le commentaire suit son élément');
    await t.page.keyboard.press('Control+z');
    await t.check('avec un commentaire');
    await menu(t, 'workshop', /^(Terminer|Arrêter|Clore|Finir) le vote/);
    await t.page.locator('#bp-votes').waitFor(); await esc(t);
    sameBoard(await state(t), start, 'l\'atelier ne touche pas aux éléments');
  },
  async 'chaque cadre replié puis déplié'(t, start) {
    for (const key of await t.page.evaluate(() => window.bpApp.store.frames().map(f => f.key))) {
      await quiet(t);
      await t.page.evaluate(k => window.bpApp.select([k]), key);
      await t.page.keyboard.press('-'); await t.check('replié');
      await t.page.keyboard.press('+'); await t.check('déplié');
      sameBoard(await state(t), start, 'déplier rend tout');
    }
  },
  async 'sombre, anglais, petit écran'(t, start) {
    await t.page.emulateMedia({ colorScheme: 'dark' });
    const alone = !BORN[`modèle ${t.name}`].options; // dans GFS, la langue vient de la suite
    if (alone) await menu(t, 'name', /^Affichage/, /^English/);
    await t.page.setViewportSize({ width: 700, height: 400 });
    await wait(t, 250);
    await t.page.evaluate(() => window.bpApp.fit(null, false));
    await t.check('en 700 × 400');
    // Écrit et fond ne se confondent jamais.
    const faint = await t.page.evaluate(() => {
      const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const rgb = v => { c.clearRect(0, 0, 1, 1); c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
      const lum = ([r, g, b]) => [r, g, b].map(v => v / 255).map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
      return [...document.querySelectorAll('.bp-node[data-type="note"] .bp-text')].filter(n => n.innerText.trim()).filter(n => { const box = [n, n.parentElement, n.closest('.bp-node')].map(x => rgb(getComputedStyle(x).backgroundColor)).find(v => v[3] > 200); if (!box) return false; const [a, b] = [lum(rgb(getComputedStyle(n).color)), lum(box)].sort((x, y) => y - x); return (a + 0.05) / (b + 0.05) < 4.5; }).map(n => n.innerText);
    });
    assert.deepEqual(faint, [], 'texte peu lisible en sombre');
    await t.page.keyboard.press('Control+a');
    const bar = await t.page.evaluate(() => { const n = document.querySelector('.bp-context'); const r = n?.getBoundingClientRect(); return r && !n.hidden && r.width ? [r.left, r.top, r.right, r.bottom].map(Math.round) : null; });
    if (bar) assert.ok(bar[0] >= 0 && bar[1] >= 0 && bar[2] <= 700 && bar[3] <= 400, `la barre sort de l'écran : ${bar}`);
    await esc(t);
    await t.shot(`traversee-${t.name}`);
    if (alone) await menu(t, 'name', /^Display/, /^Français/);
    await t.page.setViewportSize({ width: 1280, height: 800 });
    await t.page.emulateMedia({ colorScheme: 'light' });
    sameBoard(await state(t), start, 'l\'affichage ne change pas le tableau');
  },
  // En dernier : la lecture seule ne se quitte pas.
  async 'lecture seule : aucune action ne change rien'(t, start) {
    await t.page.evaluate(() => window.bpApp.setReadOnly(true));
    t.page.setDefaultTimeout(300); // un bouton grisé ne se clique pas : inutile de l'attendre
    const some = await t.page.evaluate(() => { const seen = new Map(); for (const el of window.bpApp.store.seen()) if (el.type !== 'line' && !seen.has(el.type)) seen.set(el.type, el.key); return [...seen]; });
    for (const [type, k] of some) for (const [name, act] of Object.entries(ACTIONS)) {
      if (['couleur', 'forme changée', 'taille du texte'].includes(name) && !(await t.page.locator(`.bp-context [data-id]`).count())) continue;
      await quiet(t);
      await t.page.evaluate(key => { const app = window.bpApp; app.select([key]); app.fit([app.store.get(key)], false); app.stage.focus({ preventScroll: true }); }, k);
      try { await act(t); } catch (error) { if (!/Timeout/.test(error.message)) throw error; } // un bouton grisé ne se clique pas
      await esc(t);
      sameBoard(await state(t), start, `en lecture seule, ${type} « ${name} » a changé le tableau`);
    }
    t.page.setDefaultTimeout(5000);
    await t.check('en lecture seule');
  },
};

const only = process.env.FEATURE; // FEATURE=vote : cette seule fonction
module.exports = test => {
  for (const [born, make] of Object.entries(BORN).filter(([n]) => n.startsWith('modèle '))) test(`traversée : ${born} × chaque fonction du tableau`, { height: 800, ...make.options }, async t => {
    t.page.setDefaultTimeout(5000);
    t.name = born.replace('modèle ', '');
    const bad = [];
    for (const [name, run] of Object.entries(FEATURES)) {
      if (only && !name.includes(only)) continue;
      const since = Date.now();
      await quiet(t); await esc(t, 2);
      await t.clear(); await make(t); await esc(t, 2);
      try { await run(t, await state(t)); } catch (error) { bad.push(`${name} : ${error.message.split('\n').slice(0, 14).join(' ').slice(0, 900)}`); await t.page.setViewportSize({ width: 1280, height: 800 }); await esc(t, 3); await t.page.evaluate(() => { const app = window.bpApp; if (app.mode !== 'edit') app.presenter.stop(); document.querySelectorAll('.pp-modal-cancel').forEach(b => b.click()); }); }
      if (process.env.SLOW) process.stdout.write(`     ${t.name} ${name} : ${Date.now() - since} ms\n`);
    }
    assert.deepEqual(bad, []);
  });
};
module.exports.FEATURES = FEATURES;
