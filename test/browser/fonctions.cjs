// Les fonctions qu'aucun essai ne jouait (relevées par COVER=1) : la vie d'un tableau et sa liste, un enregistrement refusé ou coupé, un geste abandonné, les commentaires et les votes jusqu'au bout, les autres personnes, les demandes de la suite. Chargé par run.cjs.
const assert = require('node:assert/strict');
const { sameBoard, state } = require('./croisements.cjs');

const esc = async (t, n = 1) => { for (let i = 0; i < n; i++) await t.page.keyboard.press('Escape'); };
const wait = (t, ms = 120) => t.page.waitForTimeout(ms);
const app = (t, fn, arg) => t.page.evaluate(`(${fn})(window.bpApp, ${JSON.stringify(arg)})`);
const menu = async (t, id, name) => { await t.page.click(`.bp-top [data-id="${id}"]`); await t.page.locator('.bp-menu-item', { hasText: name }).first().click(); };
const note = async (t, x, y, text) => { await t.page.keyboard.press('n'); await t.page.mouse.click(x, y); await t.page.keyboard.type(text); await esc(t, 2); };
const answer = async (t, text) => { const input = t.page.locator('#pp-dialog-modal input:visible'); await input.fill(text); await t.page.locator('#pp-dialog-modal .pp-modal-primary:visible').click(); await wait(t); };
const agree = async t => { await t.page.locator('.pp-modal:visible .pp-modal-primary, .pp-modal:visible .pp-modal-danger').last().click(); await wait(t); };
const until = (t, fn, arg) => t.page.waitForFunction(`(${fn})(window.bpApp, ${JSON.stringify(arg)})`, null, { timeout: 6000 });
const mute = (t, word) => { for (let i = t.errors.length - 1; i >= 0; i--) if (word.test(t.errors[i])) t.errors.splice(i, 1); };
const toast = t => t.page.locator('.bp-toast').allInnerTexts().then(l => l.join('|'));

module.exports = test => {
  test('un tableau : renommer, changer de fond, dupliquer à l\'identique, supprimer', async t => {
    await menu(t, 'name', /^Renommer/); await answer(t, 'Mon atelier');
    assert.match(await t.page.locator('.bp-top [data-id="name"]').innerText(), /Mon atelier/);
    await t.page.click('.bp-top [data-id="name"]'); await t.page.click('.bp-menu [data-background="grid"]'); await until(t, a => a.board.settings?.background === 'grid');
    assert.equal(await t.page.locator('.bp-stage').getAttribute('data-background'), 'grid');
    await app(t, a => a.autosave.flush());
    const looks = () => app(t, a => a.store.list().map(el => [el.type, el.text, el.x, el.y, el.w, el.h]).sort().join('|'));
    const [before, first] = [await looks(), await app(t, a => a.board.id)];
    await menu(t, 'name', /^Dupliquer/);
    await until(t, (a, id) => a.board?.id && a.board.id !== id, first);
    await wait(t, 300);
    assert.equal(await looks(), before, 'la copie a tout');
    assert.equal(await app(t, a => a.board.settings.background), 'grid');
    await t.check('dans la copie');
    // Changer la copie ne change pas l'original.
    await t.clear(); await app(t, a => a.autosave.flush());
    await app(t, (a, id) => a.openId(id), first); await wait(t, 200);
    assert.equal(await looks(), before);
    await menu(t, 'name', /^Supprimer/); await agree(t);
    await t.page.waitForSelector('.bp-home:visible');
    assert.equal(await app(t, (a, id) => Boolean(a.boards?.some(b => b.id === id)), first), false);
    assert.equal(await app(t, async (a, id) => (await a.port.rows('Board_Elements')).filter(r => r.Board === id).length, first), 0, 'ses éléments partent avec lui');
  });
  test('la liste : chercher parmi beaucoup de tableaux, renommer, dupliquer et supprimer depuis une carte', { hash: '#home' }, async t => {
    await app(t, async a => { for (let i = 1; i < 9; i++) await a.listing.create(`Essai ${i}`); await a.reload(); });
    const cards = () => t.page.locator('.bp-board').count();
    const all = await cards();
    assert.ok(all >= 8);
    await t.page.fill('.bp-home-search', 'essai 3'); assert.equal(await cards(), 1);
    await t.page.fill('.bp-home-search', 'introuvable'); assert.equal(await cards(), 0);
    assert.match(await t.page.locator('.bp-boards').innerText(), /introuvable/, 'un vide a sa phrase');
    await t.page.fill('.bp-home-search', 'essai 3');
    const act = async name => { await t.page.locator('.bp-board button[aria-haspopup]').first().click(); await t.page.locator('.bp-menu-item', { hasText: name }).click(); };
    await act(/^Renommer/); await answer(t, 'Essai 3 bis');
    await until(t, a => a.boards?.some(b => b.name === 'Essai 3 bis'));
    await act(/^Dupliquer/); await until(t, (a, n) => a.boards?.length === n + 1, all);
    await act(/^Supprimer/); await agree(t); await until(t, (a, n) => a.boards?.length === n, all);
  });
  test('la liste ne se lit pas : la page le dit, « Réessayer » la rend', { hash: '#home' }, async t => {
    await app(t, async a => { a.kept = a.port.rows; a.port.rows = async () => { throw new Error('réseau coupé'); }; await a.reload(); });
    await t.page.locator('.gf-empty button').first().waitFor();
    assert.equal(await t.page.locator('.bp-board').count(), 0);
    await app(t, a => { a.port.rows = a.kept; });
    await t.page.locator('.gf-empty button').first().click();
    await t.page.waitForSelector('.bp-board');
    mute(t, /réseau coupé/);
  });
  test('l\'enregistrement coupé garde tout à l\'écran, le dit, et reprend sans rien perdre', async t => {
    await t.clear(); await note(t, 500, 170, 'Avant'); await app(t, a => a.autosave.flush());
    await app(t, a => { a.kept = a.port.apply; a.port.apply = async () => { throw new Error('réseau coupé'); }; });
    await note(t, 800, 170, 'Pendant');
    await until(t, a => a.saveStatus() === 'error');
    assert.equal(await t.page.locator('.bp-save, [data-state="error"]').first().isVisible(), true);
    assert.equal(await t.count('note'), 2, 'rien ne disparaît');
    assert.equal(await app(t, a => a.readOnly), false);
    await app(t, a => { a.port.apply = a.kept; a.saveNow(); });
    await until(t, a => a.saveStatus() === 'saved');
    const end = await state(t);
    await app(t, a => a.openId(a.board.id));
    sameBoard(await state(t), end, 'tout est dans Grist');
    mute(t, /réseau coupé|refusée|rror/);
  });
  test('Grist refuse d\'écrire : lecture seule, dite ; « Réessayer » rend la main et enregistre', async t => {
    await t.clear(); await note(t, 500, 170, 'Avant'); await app(t, a => a.autosave.flush());
    await app(t, a => { a.kept = a.port.apply; a.port.apply = async () => { throw new Error('Blocked by table update access rules'); }; });
    await note(t, 800, 170, 'Pendant');
    await until(t, a => a.readOnly);
    assert.match(await toast(t), /\S/);
    const n = await t.count('note');
    await t.page.mouse.dblclick(1000, 500); await wait(t);
    assert.equal(await t.count('note'), n, 'plus rien ne s\'écrit');
    // Partir perdrait la note : l'app le demande, et « Annuler » garde tout.
    await t.page.click('.bp-top [data-id="home"]'); await t.page.locator('#pp-dialog-modal:visible').waitFor(); await esc(t); await wait(t);
    assert.equal(await t.count('note'), 2, 'on reste, avec la note');
    await app(t, a => { a.port.apply = a.kept; });
    await t.page.click('[data-id="retry"]'); await t.page.locator('.bp-menu-item', { hasText: /éessayer/ }).click();
    await until(t, a => !a.readOnly && a.saveStatus() === 'saved');
    await app(t, a => a.openId(a.board.id));
    assert.equal(await t.count('note'), 2, 'la note écrite pendant le refus est gardée');
    mute(t, /access rules|refusée/);
  });
  test('un tableau supprimé ailleurs : on revient à la liste, sans le recréer', async t => {
    await app(t, a => a.autosave.flush());
    const id = await app(t, a => a.board.id);
    await app(t, async (a, b) => { await a.listing.remove(b); await a.sync.extras(); }, id);
    await t.page.waitForSelector('.bp-home:visible');
    assert.match(await toast(t), /supprim/);
    assert.equal(await app(t, (a, b) => Boolean(a.boards?.some(x => x.id === b)), id), false);
  });

  test('un geste abandonné par Échap ne laisse rien : déplacer, agrandir, tracer, tirer un trait', async t => {
    await t.clear(); await note(t, 500, 300, 'Fixe');
    await t.page.mouse.click(500, 300);
    const start = await state(t);
    const b = await t.box('.bp-node[data-type="note"]');
    const se = await t.box('.bp-handle-se'); const e = await t.box('.bp-anchor-e');
    for (const [name, from] of [['déplacer', [b.cx, b.cy + 40]], ['agrandir', [se.cx, se.cy]], ['tirer un trait', [e.cx, e.cy]]]) {
      await t.page.mouse.move(...from); await t.page.mouse.down(); await t.page.mouse.move(from[0] + 90, from[1] + 70, { steps: 6 });
      await esc(t); await t.page.mouse.up(); await wait(t, 60);
      sameBoard(await state(t), start, name);
      await t.check(name);
      if (!(await app(t, a => a.sel.size))) await t.page.mouse.click(500, 300);
    }
    for (const [name, key] of [['une forme', 'r'], ['un cadre', 'f'], ['un dessin', 'p']]) {
      await t.page.keyboard.press(key); await t.page.mouse.move(800, 200); await t.page.mouse.down(); await t.page.mouse.move(1000, 400, { steps: 6 });
      await esc(t); await t.page.mouse.up(); await esc(t, 2); await wait(t, 60);
      sameBoard(await state(t), start, name);
    }
  });
  test('le bout d\'un trait se raccroche à un autre élément ; grouper, dégrouper', async t => {
    await t.clear(); await note(t, 300, 200, 'A'); await note(t, 700, 200, 'B'); await note(t, 700, 560, 'C');
    await t.page.keyboard.press('l'); await t.drag([300, 200], [700, 200]); await esc(t, 2);
    await app(t, a => a.select([a.store.list().find(el => el.type === 'line').key]));
    const ends = () => app(t, a => { const l = a.store.list().find(el => el.type === 'line'); return [a.store.get(l.from)?.text, a.store.get(l.to)?.text].join(); });
    assert.equal(await ends(), 'A,B');
    const dots = t.page.locator('.bp-end, .bp-line-end, [data-end]');
    const last = await dots.last().boundingBox();
    await t.drag([last.x + last.width / 2, last.y + last.height / 2], [700, 560]);
    assert.equal(await ends(), 'A,C');
    await t.check('raccroché');
    await t.page.keyboard.press('Control+a'); await t.page.keyboard.press('Control+g');
    await esc(t); await t.page.mouse.click(300, 200);
    assert.ok(await app(t, a => a.sel.size) >= 3, 'un clic choisit le groupe');
    await t.page.keyboard.press('Control+Shift+g'); await esc(t); await t.page.mouse.click(300, 200);
    assert.equal(await app(t, a => a.sel.size), 1);
  });
  test('raccourcis : tout choisir, rétablir, zoomer, chercher ; la carte du coin déplace la vue', async t => {
    const z = () => app(t, a => a.camera.z);
    const n = await app(t, a => a.store.seen().length);
    await t.page.keyboard.press('Control+a'); assert.equal(await app(t, a => a.sel.size), n);
    await t.page.keyboard.press('Delete'); await t.page.keyboard.press('Control+z'); await t.page.keyboard.press('Control+y');
    assert.equal(await app(t, a => a.store.size), 0); await t.page.keyboard.press('Control+z');
    await t.page.keyboard.press('Control+0'); assert.equal(await z(), 1);
    await t.page.keyboard.press('Control+='); assert.ok(await z() > 1.2); await t.page.keyboard.press('Control+-'); assert.ok(Math.abs(await z() - 1) < 0.01);
    await t.page.keyboard.press('Control+k'); await t.page.waitForSelector('.bp-float input'); await esc(t, 2);
    const m = await t.box('.bp-map'); const at = () => app(t, a => [Math.round(a.camera.x), Math.round(a.camera.y)].join());
    const was = await at(); await t.page.mouse.click(m.x + 20, m.y + 20); await wait(t);
    assert.notEqual(await at(), was); await t.check('après la carte');
  });
  test('commentaires : répondre, résoudre, revoir, rouvrir, effacer une réponse puis le fil', async t => {
    await t.clear(); await note(t, 500, 300, 'Sujet');
    await t.page.keyboard.press('c'); await t.page.mouse.click(520, 320);
    await t.page.locator('.bp-compose textarea').fill('Premier'); await t.page.keyboard.press('Enter');
    await t.page.locator('[data-comment]').waitFor();
    await t.page.locator('[data-comment]').click();
    await t.page.locator('.bp-thread textarea').fill('Réponse'); await t.page.keyboard.press('Enter');
    await until(t, a => a.comments.rows.length === 2);
    await t.page.locator('.bp-thread button[aria-label*="ésoudre"], .bp-thread button[aria-label*="ésolu"]').first().click();
    await until(t, a => a.comments.rows.some(r => r.Resolved)); await esc(t); await wait(t);
    assert.equal(await t.page.locator('[data-comment]').count(), 0, 'résolu, il se range');
    await menu(t, 'comments', /ésolu/); await esc(t); await wait(t);
    assert.equal(await t.page.locator('[data-comment]').count(), 1, 'on peut le revoir');
    await t.page.locator('[data-comment]').click();
    await t.page.locator('.bp-thread button[aria-label*="ouvrir"]').first().click();
    await until(t, a => !a.comments.rows.some(r => r.Resolved));
    const drop = () => t.page.locator('.bp-thread .bp-message button').last().click();
    await drop(); if (await t.page.locator('.pp-modal:visible').count()) await agree(t);
    await until(t, a => a.comments.rows.length === 1);
    if (!(await t.page.locator('.bp-thread').count())) await t.page.locator('[data-comment]').click();
    await drop(); if (await t.page.locator('.pp-modal:visible').count()) await agree(t);
    await until(t, a => a.comments.rows.length === 0); await wait(t);
    assert.equal(await t.page.locator('[data-comment]').count(), 0);
  });
  test('vote : la limite de voix, le résultat mène à la note, effacer ; minuteur : une minute de plus, arrêter', async t => {
    await t.clear(); for (let i = 0; i < 4; i++) await note(t, 300 + i * 220, 300, `N${i}`);
    await menu(t, 'workshop', /^Lancer un vote/); await wait(t); await t.page.locator('.pp-modal:visible button', { hasText: '3 voix' }).click();
    await until(t, a => a.workshop.voting);
    for (let i = 0; i < 4; i++) { await t.page.mouse.click(300 + i * 220, 300); await wait(t, 200); }
    assert.equal(await app(t, a => a.sync.votes.length), 3, 'trois voix, pas quatre');
    await t.page.mouse.click(300, 300); await until(t, a => a.sync.votes.length === 2);
    await menu(t, 'workshop', /^Terminer le vote/); await t.page.locator('.bp-results button').first().click(); await wait(t);
    assert.equal(await app(t, a => a.sel.size), 1);
    await menu(t, 'workshop', /^Résultats/); await t.page.locator('#bp-votes .pp-modal-danger').click();
    await until(t, a => !a.sync.votes.length && !a.board.settings.vote);
    await t.page.click('.bp-top [data-id="workshop"]'); await t.page.locator('.bp-menu-tiles button').first().click(); await until(t, a => a.board.settings.timer);
    const end = () => app(t, a => a.board.settings.timer?.end); const first = await end();
    await t.page.click('[data-id="timer"]'); await t.page.locator('.bp-menu-item').filter({ hasText: /^Ajouter/ }).first().click();
    await until(t, (a, e) => a.board.settings.timer.end === e + 60, first);
    await t.page.click('[data-id="timer"]'); await t.page.locator('.bp-menu-item', { hasText: /rrêter/ }).click();
    await until(t, a => !a.board.settings.timer);
    assert.equal(await t.page.locator('[data-id="timer"]').count(), 0);
  });
  test('versions : un nom écrit pendant que la liste arrive ne se perd pas', async t => {
    await menu(t, 'name', /^Versions/);
    await t.page.evaluate(() => { const i = document.querySelector('#bp-versions input'); i.focus(); i.value = 'Tôt'; i.dispatchEvent(new Event('input')); });
    await app(t, a => a.versionWindow.read());
    const [value, focused] = await t.page.evaluate(() => { const i = document.querySelector('#bp-versions input'); return [i.value, i === document.activeElement]; });
    assert.deepEqual([value, focused], ['Tôt', true]);
  });
  test('versions : renommer, supprimer', async t => {
    // La liste arrive en retard : le nom déjà tapé reste, et le clavier avec lui.
    await app(t, async a => { await a.versions(); a.versionWindow.win.hide(); const win = a.versionWindow; const old = win.read; win.read = async () => { await new Promise(r => { window.late = r; }); return old.call(win); }; });
    await menu(t, 'name', /^Versions/); await t.page.locator('#bp-versions input').fill('Une lente');
    await t.page.evaluate(() => window.late()); await t.page.locator('#bp-versions .bp-wait').waitFor({ state: 'detached' });
    assert.equal(await t.page.locator('#bp-versions input').inputValue(), 'Une lente');
    assert.ok(await t.page.locator('#bp-versions input').evaluate(n => n === document.activeElement), 'le clavier reste dans le champ');
    await t.page.locator('#bp-versions input').fill(''); await app(t, a => { delete a.versionWindow.read; a.versionWindow.win.hide(); });
    await menu(t, 'name', /^Versions/); await t.page.locator('#bp-versions input').fill('Une'); await t.page.keyboard.press('Enter');
    await wait(t, 300); if (await t.page.locator('#pp-dialog-modal:visible').count()) await agree(t);
    await t.page.locator('.bp-version', { hasText: 'Une' }).click();
    await t.page.locator('#bp-versions button', { hasText: 'Renommer' }).click(); await answer(t, 'Deux');
    await t.page.locator('.bp-version', { hasText: 'Deux' }).waitFor();
    await t.page.locator('#bp-versions button', { hasText: /^Supprimer/ }).click(); await agree(t);
    await until(t, () => !document.querySelector('.bp-version'));
  });
  test('les autres : leur curseur, suivre leur vue, les appeler, tirer une personne au sort', async t => {
    const here = more => app(t, (a, m) => { const p = { client: 'zoe', name: 'Zoé', color: 'pink', c: [100, 100], s: [], v: [0, 0, 800, 500], rev: 1, ...m, cursor: [100, 100], sel: [], view: m.v ?? [0, 0, 800, 500] }; Object.defineProperty(a.live, 'peers', { configurable: true, value: [p] }); a.peers([p]); }, more);
    await here({});
    await t.page.locator('[data-id="peer-zoe"]').click();
    assert.equal(await app(t, a => a.following), 'zoe');
    await here({ v: [2000, 2000, 400, 250] }); await wait(t, 400);
    const c = await app(t, a => a.camera.center);
    assert.ok(Math.abs(c.x - 2200) < 60 && Math.abs(c.y - 2125) < 60, `la vue suit (${c.x}, ${c.y})`);
    await t.page.mouse.move(600, 400); await t.page.mouse.wheel(0, 100);
    await until(t, a => a.following === null); // bouger la vue cesse de suivre ; Firefox rend la molette un instant plus tard
    await t.page.locator('.bp-top [data-id="workshop"]').click(); await t.page.locator('.bp-menu-item', { hasText: /^(Appeler|Faire venir|Amener|Rassembler|Venez)/ }).click();
    assert.ok(await app(t, a => Boolean(a.presence().k)), 'l\'appel part');
    await menu(t, 'workshop', /^Tirer/); await wait(t, 1800);
    assert.match(await toast(t) + await t.page.locator('.pp-modal:visible, .bp-panel:visible, .bp-banner:visible').allInnerTexts(), /Zoé|Camille/);
  });
  test('un élément d\'une version à venir : montré, jamais touché, jamais perdu', async t => {
    await t.clear();
    await app(t, a => { a.store.addAll([{ key: 'futur', type: 'hologram', x: 0, y: 0, w: 200, h: 120, text: 'Futur', style: { beam: 3 } }]); a.fit(null, false); a.select(['futur']); });
    const start = await state(t);
    for (const k of ['Shift+ArrowRight', 'Control+b', 'Delete']) await t.page.keyboard.press(k);
    sameBoard(await state(t), start, 'verrouillé : cette version ne sait pas le changer');
    await t.check('à venir');
    await app(t, async a => { await a.autosave.flush(); await a.openId(a.board.id); });
    assert.deepEqual(await app(t, a => a.store.list().map(el => [el.type, el.style.beam])), [['hologram', 3]]);
  });
  test('décrire une image, présenter depuis un cadre', async t => {
    await t.clear();
    await app(t, async a => { await a.ensureBoard(); await a.sync.addImages([{ key: 'i', name: 'a.png', data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==' }]); a.store.addAll([{ key: 'im', type: 'image', x: 0, y: 0, w: 200, h: 200, style: { image: 'i' } }, { key: 'f1', type: 'frame', x: 400, y: 0, w: 300, h: 200, text: 'Un' }, { key: 'f2', type: 'frame', x: 800, y: 0, w: 300, h: 200, text: 'Deux' }]); a.fit(null, false); a.select(['im']); });
    await app(t, a => { a.describeImage(a.store.get('im')); }); await wait(t); await answer(t, 'Le plan du premier');
    assert.equal(await t.page.locator('.bp-node[data-type="image"] img').getAttribute('alt'), 'Le plan du premier');
    await app(t, a => a.select(['f2'])); await t.page.click('.bp-context [data-id="present"]'); await wait(t, 300);
    assert.equal(await t.page.locator('.bp-present-count').innerText(), '2 / 2');
    await t.page.click('[data-id="prev"]'); assert.equal(await t.page.locator('.bp-present-count').innerText(), '1 / 2');
    await t.page.click('.bp-present [data-id="stop"]'); await wait(t); assert.ok(await t.page.locator('.bp-present').isHidden());
  });

  test('la suite demande : ouvrir un tableau, un modèle, dupliquer, fermer, rester', { gfs: [] }, async t => {
    await t.page.evaluate(() => { window.replies = {}; const { parent } = window; const send = parent.postMessage; parent.postMessage = m => { if (m.type === 'reponse' || m.type === 'erreur') window.replies[m.id] = m; return send.call(parent, m); };
      window.demand = (nom, args) => new Promise((resolve, reject) => { const id = window.asked = (window.asked ?? 1000) + 1; window.dispatchEvent(new MessageEvent('message', { source: window.parent, data: { gfs: 0, type: 'appel', id, nom, args } })); let n = 0; const look = () => (window.replies[id] ? resolve(window.replies[id]) : ++n > 80 ? reject(new Error(`pas de réponse à ${nom}`)) : setTimeout(look, 50)); look(); }); });
    const ask = (nom, args = {}) => t.page.evaluate(([n, a]) => window.demand(n, a), [nom, args]);
    await app(t, a => a.autosave.flush());
    const [id, name] = await app(t, a => [a.board.id, a.board.name]);
    const copy = await ask('dupliquer', { fichier: { id: String(id), type: 'tableau' }, nom: 'Copie de la suite' });
    assert.equal(copy.type, 'reponse', JSON.stringify(copy));
    assert.ok(await app(t, async a => (await a.listing.list()).some(b => b.name === 'Copie de la suite')));
    const other = await app(t, async a => (await a.listing.list()).find(b => b.name === 'Copie de la suite').id);
    await ask('ouvrir', { fichier: { id: String(other), type: 'tableau' } }); await until(t, (a, b) => a.board?.id === b, other);
    await ask('ouvrir', { modele: { id: 'mindmap' }, raison: 'nouveau' }); await until(t, a => a.board && !a.board.id | a.store.size > 3);
    await t.check('modèle demandé par la suite');
    await ask('ouvrir', { fichier: { id: String(id), type: 'tableau' } }); await until(t, (a, b) => a.board?.name === b, name);
    await note(t, 640, 120, 'Dernière'); // pas encore enregistrée
    const left = await ask('fermer', { raison: 'autre' });
    assert.equal(left.data?.ferme, true, JSON.stringify(left));
    assert.equal(await app(t, a => a.saveStatus()), 'saved', 'on ne part pas avant d\'avoir enregistré');
    assert.ok((await ask('rester', { raison: 'retour' })).type === 'reponse');
  });
};
