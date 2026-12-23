// Le volet « Réglages » et le studio de l'extension design : chaque nombre, curseur, choix, interrupteur, couleur et bouton, pour chaque sorte d'élément. Chacun doit changer le tableau (ou ouvrir quelque chose, ou dire pourquoi il est grisé), l'écran doit suivre, « Annuler » doit tout rendre. Chargé par run.cjs.
const assert = require('node:assert/strict');
const { state, travel } = require('./croisements.cjs');

const DESIGN = { gfs: ['design'], height: 900, width: 1400 };
const esc = async (t, n = 1) => { for (let i = 0; i < n; i++) await t.page.keyboard.press('Escape'); };
const wait = (t, ms = 60) => t.page.waitForTimeout(ms);
const calm = t => t.page.evaluate(() => { document.querySelectorAll('.bp-toast-close').forEach(b => b.click()); window.bpApp.closeMenus(); });
// Un élément posé tel quel, dans une page de design : ce qu'on règle, ce n'est pas la façon de le créer (croisements.cjs s'en charge).
const PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR42mP8z8BQz0AEYBxVSF+FAAhKDveksOjmAAAAAElFTkSuQmCC';
const seed = (...els) => async t => t.page.evaluate(async ([list, png]) => {
  const { normalize } = await import('./js/core/model.js');
  const app = window.bpApp;
  await app.ensureBoard();
  await app.sync.addImages([{ key: 'img1', name: 'a.png', data: png }]);
  app.store.addAll([{ key: 'page', type: 'frame', x: 0, y: 0, w: 900, h: 700, text: 'Page', style: { kind: 'design' } }, { key: 'ecran', type: 'frame', x: 1000, y: 0, w: 390, h: 700, text: 'Écran', style: { kind: 'screen' } }, ...list].map(el => normalize({ z: 5, ...el })));
  return list[0].key;
}, [els, PIXEL]);
const at = { x: 200, y: 200, w: 200, h: 120 };
const KINDS = {
  texte: seed({ key: 'k', type: 'text', ...at, text: 'Un titre', style: { size: 32 } }),
  note: seed({ key: 'k', type: 'note', ...at, text: 'Une note' }),
  forme: seed({ key: 'k', type: 'shape', ...at, text: 'Forme', style: { shape: 'rect', fill: 'soft' } }),
  'forme en dégradé': seed({ key: 'k', type: 'shape', ...at, text: 'Forme', style: { shape: 'rect', fill: 'gradient', paint: '#112233', paint2: '#ddeeff' } }),
  image: seed({ key: 'k', type: 'image', ...at, text: 'Photo', style: { image: 'img1', crop: { z: 2, x: 0.5, y: 0.5 } } }),
  dessin: seed({ key: 'k', type: 'pen', ...at, style: { pts: [[0, 0], [100, 60], [200, 120]], pw: 200, ph: 120, width: 4 } }),
  trait: seed({ key: 'k', type: 'line', from: 'a', to: 'b' }, { key: 'a', type: 'note', ...at }, { key: 'b', type: 'note', ...at, x: 600 }),
  icône: seed({ key: 'k', type: 'icon', ...at, h: 200, style: { icon: 'star' } }),
  bouton: seed({ key: 'k', type: 'ui', ...at, h: 40, x: 1100, text: 'Valider', style: { ui: 'button', go: { to: 'ecran', fx: 'fade' } } }),
  'liste déroulante': seed({ key: 'k', type: 'ui', ...at, h: 40, x: 1100, text: 'Choix\nUn\nDeux', style: { ui: 'select' } }),
  tableau: seed({ key: 'k', type: 'ui', ...at, w: 300, x: 1040, text: 'A | B\n1 | 2', style: { ui: 'table' } }),
  pile: seed({ key: 'k', type: 'stack', ...at, style: { dir: 'col', gap: 12, pad: 16 } }, { key: 'a', type: 'note', ...at, h: 80, style: { pile: 'k' } }, { key: 'b', type: 'note', ...at, y: 300, h: 80, style: { pile: 'k' } }),
  'page de design': async t => { await seed({ key: 'x', type: 'note', ...at })(t); return 'page'; },
  écran: async t => { await seed({ key: 'x', type: 'note', ...at })(t); return 'ecran'; },
  'cadre simple': seed({ key: 'k', type: 'frame', x: 0, y: 900, w: 500, h: 300, text: 'Cadre' }),
  'modèle d\'un composant': seed({ key: 'k', type: 'shape', ...at, text: 'M', style: { shape: 'rect', master: 'c1', part: 'k', compName: 'Carte' } }, { key: 'u', type: 'shape', ...at, y: 400, text: 'M', style: { shape: 'rect', use: 'c1', unit: 'u1', part: 'k' } }),
  'copie d\'un composant': seed({ key: 'k', type: 'shape', ...at, y: 400, text: 'Changée', style: { shape: 'rect', use: 'c1', unit: 'u1', part: 'm' } }, { key: 'm', type: 'shape', ...at, text: 'M', style: { shape: 'rect', master: 'c1', part: 'm', compName: 'Carte' } }),
};
// Les contrôles visibles d'un volet : tous, sauf dans une rangée de couleurs où trois suffisent (la première, une du milieu, la couleur libre).
const controls = (t, root) => t.page.evaluate(sel => {
  const out = [];
  [...document.querySelectorAll(`${sel} :is(button, input, select, textarea:not([readonly]))`)].forEach((n, i) => {
    n.dataset.nth = i;
    if (!n.checkVisibility()) return;
    const row = n.closest('.bp-colors, .bp-grid5, .bp-grid6');
    if (row) { const all = [...row.querySelectorAll('button')]; if (![0, Math.floor(all.length / 2), all.length - 1].includes(all.indexOf(n))) return; }
    out.push({ i, name: `${n.closest('[data-prop]')?.dataset.prop ?? ''} ${n.getAttribute('aria-label') || n.innerText || n.dataset.id || n.type}`.trim().replace(/\s+/g, ' ').slice(0, 40), tag: n.tagName, type: n.type });
  });
  return out;
}, root);
async function touch(t, root, c) {
  const n = t.page.locator(`${root} :is(button, input, select, textarea:not([readonly]))`).nth(c.i);
  if (c.tag === 'SELECT') { const other = await n.evaluate(s => [...s.options].find(o => o.value !== s.value && !o.disabled)?.value); if (other === undefined) return 'quiet'; await n.selectOption(other); return ''; }
  if (c.tag === 'TEXTAREA') { await n.fill('Neuf\nEncore'); await t.page.keyboard.press('Tab'); return ''; }
  if (c.type === 'number') { const v = await n.evaluate(x => { const now = Number(x.value) || 0; const s = Number(x.step) || 1; return now + s * 7 <= Number(x.max) ? now + s * 7 : now - s * 7; }); await n.fill(String(Math.round(v * 100) / 100)); await n.press('Enter'); return ''; }
  if (c.type === 'range') { await n.focus(); const top = await n.evaluate(x => Number(x.value) >= Number(x.max)); for (let i = 0; i < 3; i++) await n.press(top ? 'ArrowLeft' : 'ArrowRight'); await n.evaluate(x => x.blur()); return ''; }
  if (c.type === 'search' || c.type === 'text') return 'quiet';
  if (c.type === 'checkbox') { await n.click({ force: true }); return ''; }
  const off = await n.getAttribute('aria-disabled') === 'true';
  const on = await n.evaluate(b => b.dataset.id === `layer-${[...window.bpApp.sel][0]}`) || await n.getAttribute('aria-pressed') === 'true' || await n.getAttribute('aria-selected') === 'true';
  await n.click({ force: off });
  return off ? 'off' : on ? 'quiet' : '';
}
async function sweep(t, root, reset, { skip = /^$/ } = {}) {
  const bad = [];
  t.page.removeAllListeners('filechooser');
  t.page.on('filechooser', () => t.page.evaluate(() => { document.documentElement.dataset.asked = `${Date.now()}`; }).catch(() => {})); // la fenêtre « choisir un fichier » de l'ordinateur
  await reset();
  const list = await controls(t, root);
  const start = await state(t);
  const said = () => t.page.locator('.bp-toast, .pp-modal:visible, .bp-float.bp-menu:visible, .bp-panel:visible').count();
  const view = () => t.page.evaluate(() => { const a = window.bpApp; return JSON.stringify([a.tool, a.studioOpen, Boolean(a.props?.open), [...a.sel], a.mode, (document.querySelector('.bp-studio .bp-side-body')?.innerHTML ?? '').replace(/ data-nth="\d+"/g, ''), window.gfsPlay.calls.length, document.documentElement.dataset.asked ?? '', a.camera.x, a.camera.y, a.props?.tab, a.fonts?.on]); });
  let done = 0;
  for (const c of list) {
    if (skip.test(c.name)) continue;
    try {
      await calm(t);
      const before = await view();
      const how = await touch(t, root, c);
      await wait(t);
      const after = await state(t);
      const spoke = await said();
      if (how === 'off') { if (!spoke) bad.push(`${c.name} : grisé sans raison`); } else if (how !== 'quiet' && after === start && !spoke && await view() === before) bad.push(`${c.name} : ne fait rien`);
      await t.check(c.name);
      done++;
      await esc(t, 2); await wait(t, 20);
      if (await t.page.locator('.pp-modal:visible').count()) { await esc(t); await wait(t, 80); }
      if (await t.page.evaluate(() => window.bpApp.mode !== 'edit')) { await esc(t, 2); await wait(t, 300); }
      if (after !== start) {
        await t.page.evaluate(() => { document.activeElement?.blur?.(); window.bpApp.stage.focus({ preventScroll: true }); });
        await travel(t, 'Control+z', start, `${c.name}, annulé`);
        await t.check(`${c.name}, annulé`);
      }
      await reset();
    } catch (error) { bad.push(`${c.name} : ${error.message.split('\n').slice(0, 6).join(' ').slice(0, 300)}`); await esc(t, 3); await calm(t); await t.page.evaluate(s => { const a = window.bpApp; if (a.mode !== 'edit') a.setMode('edit'); a.store.load(JSON.parse(s)); }, start); await reset(); }
  }
  return { bad, done };
}

module.exports = test => {
  for (const [kind, make] of Object.entries(KINDS)) test(`réglages : ${kind}, chaque contrôle de chaque onglet`, DESIGN, async t => {
    t.page.setDefaultTimeout(4000);
    await t.clear();
    const key = await make(t);
    const bad = [];
    let all = 0;
    for (const tab of ['style', 'place', 'click', 'code']) {
      const reset = async () => {
        await t.page.evaluate(async ([k, id]) => { const a = window.bpApp; if (a.studioOpen) a.openStudio(false); a.setTool('select'); if (a.sel.size !== 1 || !a.sel.has(k)) a.select([k]); await a.openProps(true); a.props.tab = id; a.props.render(); const el = a.store.get(k); if (el.type !== 'line') a.fit([el], false); }, [key, tab]);
        await wait(t, 30);
      };
      await reset();
      if (!(await t.page.locator(`#bp-props-${tab}`).count())) continue;
      const got = await sweep(t, '.bp-props .bp-side-body', reset);
      bad.push(...got.bad.map(x => `${tab}, ${x}`)); all += got.done;
    }
    assert.deepEqual(bad, []);
    assert.ok(all > 5, `${all} contrôles seulement`);
  });
  for (const tab of ['models', 'frames', 'items', 'text', 'ui', 'components', 'layers', 'brand']) test(`studio : ${tab}, chaque tuile et chaque bouton`, DESIGN, async t => {
    t.page.setDefaultTimeout(4000);
    await t.clear();
    await KINDS['modèle d\'un composant'](t);
    const reset = async () => { await t.page.evaluate(async id => { const a = window.bpApp; if (a.props?.open) a.openProps(false); a.setTool('select'); a.select(['k']); await a.openStudio(true, id); Object.assign(a.studio, { scope: null, kind: 'all', query: '', draft: null }); a.studio.render(); }, tab); await wait(t, 30); };
    const { bad, done } = await sweep(t, '.bp-studio .bp-side-body', reset);
    assert.deepEqual(bad, []);
    assert.ok(done > 1, `${done} contrôles seulement`);
  });
};
