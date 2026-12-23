// Chaque bouton de chaque menu et de chaque volet, touché un par un. Un bouton fait toujours quelque chose qui se voit, ou il est grisé et dit pourquoi (« jamais d'impasse », CLAUDE.md) ; après lui, l'écran concorde et « Annuler » rend l'état d'avant.
// Les menus se lisent dans la page : une entrée ajoutée demain est essayée sans rien écrire ici.
const assert = require('node:assert/strict');
const { BORN, state, travel } = require('./croisements.cjs');

const esc = async (t, n = 1) => { for (let i = 0; i < n; i++) await t.page.keyboard.press('Escape'); };
// Tout ce qu'un bouton peut changer à l'écran ou au tableau.
async function spy(t) {
  await t.page.evaluate(() => {
    window.spied = [];
    window.open = url => { window.spied.push(`ouvre ${url}`); return null; };
    const click = HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click = function go() { if (this.type === 'file') window.spied.push('choisir un fichier'); else click.call(this); };
    const link = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function go() { if (this.download) window.spied.push(`télécharge ${this.download}`); else link.call(this); };
  });
}
const print = t => t.page.evaluate(() => {
  const app = window.bpApp;
  const { camera: c } = app;
  const shown = [...document.querySelectorAll('.pp-modal, .bp-float, .bp-toast')].filter(n => n.checkVisibility()).map(n => n.innerText).join('|');
  return JSON.stringify([app.store.list(), app.options, app.board?.settings, app.board?.name, app.mode, app.tool, [...app.sel], [c.x, c.y, c.z].map(n => Math.round(n * 100)), app.comments.showDone, app.studioOpen, Boolean(app.props?.open), app.editor.key, app.world.innerText + (app.workshop.mine?.id ?? ''), document.documentElement.outerHTML.slice(0, 400), shown, window.spied.length]);
});
// `open` ouvre le menu ou le volet. Rend le nom de chaque bouton essayé.
async function every(t, open, { skip = /^$/, where = '' } = {}) {
  const float = () => t.page.locator('.bp-float').last().locator('button:not(.bp-toast-close)');
  await open();
  const names = await float().evaluateAll(l => l.map(b => (b.getAttribute('aria-label') || b.innerText).replace(/\s+/g, ' ').trim()));
  assert.ok(names.length, `${where} : rien ne s'ouvre`);
  await esc(t);
  let start = await state(t);
  const board = () => t.page.evaluate(() => window.bpApp.board?.id);
  let at = await board();
  const dead = [];
  for (const [i, name] of names.entries()) {
    if (skip.test(name)) continue;
    await t.page.evaluate(() => { document.querySelectorAll('.bp-toast-close').forEach(b => b.click()); window.bpApp.closeMenus(); });
    await open();
    const b = float().nth(i);
    const quiet = await b.evaluate(n => n.getAttribute('aria-pressed') === 'true' || n.getAttribute('aria-checked') === 'true');
    const off = await b.getAttribute('aria-disabled') === 'true';
    await t.page.evaluate(() => { for (const n of document.querySelectorAll('.bp-float')) n.dataset.before = '1'; });
    const before = await print(t);
    const floats = await t.page.evaluate(() => document.querySelectorAll('.bp-float').length);
    await b.click({ force: off });
    await t.page.waitForTimeout(off ? 20 : 120);
    const after = await print(t);
    // Le volet qui se ferme ne compte pas : on compare sans lui.
    const bare = s => { const a = JSON.parse(s); return JSON.stringify([...a.slice(0, 14), a[15]]); };
    const said = await t.page.locator('.bp-toast, .pp-modal:visible').count();
    const opened = await t.page.evaluate(() => [...document.querySelectorAll('.bp-float')].some(n => !n.dataset.before));
    if (off && !said) dead.push(`${name} : grisé, sans dire pourquoi`);
    else if (!off && !quiet && bare(before) === bare(after) && !said && !opened) dead.push(`${name} : ne fait rien`);
    assert.ok(floats, where);
    await t.check(`${where}, « ${name} »`);
    await t.page.waitForTimeout(20);
    await esc(t, 2);
    if (await t.page.evaluate(() => window.bpApp.mode === 'home')) return names;
    if (await t.page.evaluate(() => window.bpApp.mode !== 'edit')) { await esc(t); await t.page.waitForTimeout(350); }
    if (await t.page.locator('.pp-modal:visible').count()) { await esc(t); await t.page.waitForTimeout(80); }
    if (await board() !== at) { at = await board(); start = await state(t); } // un autre tableau s'est ouvert
    if (await state(t) !== start) await travel(t, 'Control+z', start, `${where}, « ${name} » : « Annuler » ne rend pas l'état d'avant`);
  }
  assert.deepEqual(dead, [], where);
  return names;
}
const pick = async (t, n = 0) => {
  await t.page.evaluate(i => { const app = window.bpApp; app.closeMenus(); app.setTool('select'); const list = app.store.list(); const el = list.filter(o => o.type !== 'frame' || list.length === 1)[i] ?? list[i]; app.select([]); app.select([el.key]); const p = app.camera.toScreen({ x: el.x + el.w / 2, y: el.y + el.h / 2 }); if (el.type !== 'line') app.camera.pan(app.camera.rect.width / 2 - p.x, app.camera.rect.height / 2 - p.y); app.stage.focus({ preventScroll: true }); }, n);
  await t.page.waitForTimeout(60);
};

module.exports = test => {
  const some = ['note au double-clic', 'texte', 'forme tirée', 'cadre', 'crayon', 'sujet au clavier', 'lien collé', 'vidéo collée', 'sondage', 'cartes de tâches, rangées par statut', 'calendrier', 'table de Grist', 'table libre', 'kanban'];
  for (const born of some) test(`boutons : ${born}, chaque réglage de sa barre et de son menu`, { height: 800 }, async t => {
    t.page.setDefaultTimeout(4000);
    await t.clear(); await BORN[born](t); await esc(t, 2); await spy(t); await pick(t);
    const bar = await t.page.locator('.bp-context button[aria-haspopup]').evaluateAll(l => l.map(b => b.dataset.id));
    assert.ok(bar.includes('more'));
    for (const id of bar) await every(t, async () => { await pick(t); await t.page.click(`.bp-context [data-id="${id}"]`); await t.page.waitForTimeout(30); }, { where: `${born}, ${id}` });
  });
  test('boutons : un connecteur, chaque réglage', { height: 800 }, async t => {
    await t.clear(); await BORN['forme reliée par le bord'](t); await esc(t, 2); await spy(t);
    const line = () => t.page.evaluate(() => { const app = window.bpApp; app.select([]); app.select([app.store.list().find(el => el.type === 'line').key]); });
    await line();
    for (const id of await t.page.locator('.bp-context button[aria-haspopup]').evaluateAll(l => l.map(b => b.dataset.id))) await every(t, async () => { await line(); await t.page.click(`.bp-context [data-id="${id}"]`); }, { where: `connecteur, ${id}` });
  });
  test('boutons : plusieurs éléments, ranger, aligner, répartir, trier', { height: 800 }, async t => {
    await t.clear(); await BORN['liste collée'](t); await esc(t, 2); await spy(t);
    // De travers, pour que chaque rangement ait quelque chose à faire.
    await t.page.evaluate(() => { const { store } = window.bpApp; store.load(store.list().map((el, i) => ({ ...el, x: el.x + i * 37, y: el.y + i * i * 61, w: 160 + i * 20, h: 160 + i * 30, color: ['yellow', 'green', 'pink'][i] }))); });
    const all = async () => { await t.page.evaluate(() => window.bpApp.stage.focus()); await t.page.keyboard.press('Control+a'); };
    await all();
    for (const id of await t.page.locator('.bp-context button[aria-haspopup]').evaluateAll(l => l.map(b => b.dataset.id))) await every(t, async () => { await all(); await t.page.click(`.bp-context [data-id="${id}"]`); }, { where: `plusieurs, ${id}` });
  });
  for (const id of ['name', 'workshop', 'react', 'comments']) test(`boutons : la barre du haut, ${id}`, async t => {
    await t.clear(); await BORN['note au double-clic'](t); await esc(t, 2); await spy(t);
    // Un vote, un minuteur ou une séance privée lancés par le bouton d'avant changeraient le menu.
    const calm = () => t.page.evaluate(async () => { const app = window.bpApp; const s = app.board.settings ?? {}; if (s.vote || s.timer || s.private || s.anonymous) await app.workshop.save({ vote: null, timer: null, private: null, anonymous: null }); });
    await every(t, async () => { await calm(); await t.page.click(`.bp-top [data-id="${id}"]`); }, { where: id });
  });
  test('boutons : thème et langue, puis la page parle encore', async t => {
    await spy(t);
    const open = async () => { await t.page.evaluate(() => window.bpApp.closeMenus()); await t.page.click('.bp-top [data-id="name"]'); await t.page.locator('.bp-menu-item', { hasText: /^(Affichage|Display)/ }).click(); };
    await open();
    await t.page.getByRole('menuitemcheckbox', { name: 'English' }).click();
    assert.match(await t.page.locator('[data-id="present"]').innerText(), /Present/);
    await t.check('en anglais');
    await open();
    await t.page.getByRole('menuitemcheckbox', { name: 'Dark' }).click();
    const dark = await t.page.evaluate(() => getComputedStyle(document.querySelector('.bp-top-left')).backgroundColor);
    await open();
    await t.page.getByRole('menuitemcheckbox', { name: 'Light' }).click();
    assert.notEqual(await t.page.evaluate(() => getComputedStyle(document.querySelector('.bp-top-left')).backgroundColor), dark);
    await open();
    await t.page.getByRole('menuitemcheckbox', { name: 'Français' }).click();
    assert.match(await t.page.locator('[data-id="present"]').innerText(), /Présenter/);
  });
  test('boutons : l\'œil et son menu', async t => { await spy(t); await t.page.evaluate(() => { const app = window.bpApp; app.select(app.store.list().filter(o => o.type === 'note').slice(0, 2).map(o => o.key)); app.commands.hide(); }); await every(t, async () => { await t.page.evaluate(() => { const c = window.bpApp.camera; c.goto(37, 21, 0.83, false); }); await t.page.click('.bp-zoom [data-id="hidden"]'); }, { where: 'œil' }); });
  test('boutons : le zoom et son menu', async t => { await spy(t); await every(t, async () => { await t.page.evaluate(() => { const c = window.bpApp.camera; c.goto(37, 21, 0.83, false); }); await t.page.click('.bp-zoom [data-id="zoom"]'); }, { where: 'zoom' }); });
  test('boutons : le clic droit dans le vide et tout le volet « Ajouter »', { height: 800 }, async t => {
    await t.clear(); await BORN['note à l\'outil'](t); await esc(t, 2); await spy(t);
    const at = [900, 500];
    await every(t, () => t.page.mouse.click(...at, { button: 'right' }), { where: 'clic droit', skip: /^Ajouter/ });
    await every(t, async () => { await t.page.mouse.move(...at); await t.page.keyboard.press('a'); }, { where: 'ajouter' });
  });
  for (const tool of ['note', 'shape', 'line', 'pen', 'marker']) test(`boutons : les réglages de l'outil ${tool}, puis ce qu'il dessine`, async t => {
    await t.clear(); await spy(t);
    const open = async () => { await t.page.keyboard.press('v'); await t.tool(tool); };
    await open();
    const n = await t.page.locator('.bp-float .bp-tile').count();
    assert.ok(n > 3);
    for (let i = 0; i < n; i++) {
      await t.page.evaluate(() => window.bpApp.closeMenus());
      await open();
      await t.page.locator('.bp-float .bp-tile').nth(i).click();
      if (tool === 'note') await t.page.mouse.click(600, 360); else await t.drag([420, 260], [700, 440]);
      await esc(t);
      assert.equal(await t.page.locator('.bp-node').count(), 1, `réglage ${i} : rien n'est dessiné`);
      const [el, o] = await t.page.evaluate(() => [window.bpApp.store.list()[0], window.bpApp.options]);
      const wanted = { note: { color: o.noteColor }, shape: { color: o.shapeColor, shape: o.shape, fill: o.fill }, line: { color: o.lineColor, route: o.route, end: o.end }, pen: { color: o.penColor, width: o.penWidth }, marker: { color: o.markerColor, marker: true } }[tool];
      for (const [k, v] of Object.entries(wanted)) assert.equal(k === 'color' ? el.color : el.style[k], v, `${k} du réglage ${i}`);
      await t.check(`réglage ${i}`);
      await t.page.keyboard.press('Control+z');
    }
  });
};
