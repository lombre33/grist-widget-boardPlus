// Chaque façon de créer un élément × chaque chose qu'on peut lui faire, à la vraie souris et au vrai clavier. Après chaque action : l'écran concorde (ecran.cjs), « Annuler » rend l'état d'avant, « Rétablir » celui d'après, et à la fin le tableau relu est le même.
// C'est ce croisement qui manquait quand un sujet né d'un modèle ne pouvait plus recevoir d'enfant : les essais ne partaient que de sujets nés au clavier. Une nouvelle façon de créer s'ajoute à BORN, une nouvelle action à ACTIONS.
const assert = require('node:assert/strict');

const esc = async (t, n = 1) => { for (let i = 0; i < n; i++) await t.page.keyboard.press('Escape'); };
const paste = (t, text) => t.page.evaluate(v => { const d = new DataTransfer(); d.setData('text/plain', v); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, text);
const { TEMPLATES } = require('../../js/core/templates.js'); // la vraie liste : un modèle ajouté demain est croisé sans rien écrire ici
const DESIGN = { gfs: ['design'] };
const template = (id, kind = 'board') => async t => {
  await t.page.keyboard.press('w');
  const rank = { board: 0, design: 1, screen: 2 }[kind];
  await t.page.locator('#bp-templates section').nth(rank).locator('.bp-tpl').nth(TEMPLATES.filter(m => (m.kind ?? 'board') === kind).findIndex(m => m.id === id)).click();
  await t.page.waitForTimeout(500);
};
const clip = (t, more = 0) => t.page.waitForTimeout(150 + more);

// nom → comment l'élément naît, comme le fait une personne.
const BORN = {
  'note au double-clic': async t => { await t.page.mouse.dblclick(600, 170); await t.page.keyboard.type('Une note'); },
  'départ « note »': async t => { await t.page.click('[data-id="start-note"]'); await t.page.keyboard.type('Départ'); },
  'départ « carte »': async t => { await t.page.click('[data-id="start-map"]'); await t.page.keyboard.press('Control+a'); await t.page.keyboard.type('Centre'); },
  'note à l\'outil': async t => { await t.page.keyboard.press('n'); await t.page.mouse.click(600, 380); },
  'texte': async t => { await t.page.keyboard.press('t'); await t.page.mouse.click(600, 380); await t.page.keyboard.type('Un texte'); },
  'forme tirée': async t => { await t.page.keyboard.press('r'); await t.drag([500, 320], [680, 430]); await t.page.keyboard.type('Forme'); },
  'forme d\'un clic': async t => { await t.page.keyboard.press('r'); await t.page.mouse.click(600, 380); },
  'forme du menu': async t => { await t.page.mouse.move(600, 380); await t.page.keyboard.press('a'); await t.page.locator('.bp-menu [data-shape="star"]').click(); },
  'cadre': async t => { await t.page.keyboard.press('f'); await t.drag([400, 260], [800, 520]); },
  'crayon': async t => { await t.page.keyboard.press('p'); await t.drag([500, 320], [680, 430]); await esc(t); await t.page.mouse.click(590, 375); },
  'sujet au clavier': async t => { await t.page.mouse.move(600, 380); await t.page.keyboard.press('d'); await t.page.keyboard.press('Control+a'); await t.page.keyboard.type('Centre'); },
  'liste collée': async t => { await paste(t, 'un\ndeux\ntrois'); await clip(t, 300); },
  'plan collé': async t => { await paste(t, '- Centre\n  - Gauche\n    - Feuille\n  - Droite'); await clip(t, 300); const ok = t.page.locator('#bp-mind .pp-modal-primary'); if (await ok.isVisible()) await ok.click(); await clip(t, 300); },
  'lien collé': async t => { await paste(t, 'https://example.org/page'); await clip(t); },
  'vidéo collée': async t => { await paste(t, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'); await clip(t); },
  'playlist collée': async t => { await paste(t, 'https://www.youtube.com/playlist?list=PLTv0NK8etT_DzKLPKddIcFxpWC-_KfpDI'); await clip(t); },
  'forme reliée par le bord': async t => { await t.page.keyboard.press('r'); await t.drag([400, 300], [560, 400]); await t.page.keyboard.type('Mère'); await esc(t); const a = await t.box('.bp-anchor-e'); await t.page.mouse.click(a.cx, a.cy); await t.page.keyboard.type('Fille'); },
  'note au bout d\'un trait': async t => { await t.page.keyboard.press('r'); await t.drag([300, 300], [460, 400]); await esc(t); const a = await t.box('.bp-anchor-e'); await t.drag([a.cx, a.cy], [760, 360]); await t.page.keyboard.type('Suite'); },
  'copie d\'un sujet de modèle': async t => { await template('mindmap')(t); await t.page.keyboard.press('Control+d'); await clip(t); },
  ...Object.fromEntries(TEMPLATES.map(m => [`modèle ${m.id}`, Object.assign(template(m.id, m.kind), m.kind ? { options: DESIGN } : {})])),
  'sondage': async t => {
    await t.page.keyboard.press('q');
    await t.page.fill('#bp-activity textarea, #bp-activity .bp-input >> nth=0', 'On y va ?');
    const lines = t.page.locator('#bp-activity .bp-act-options input[type="text"], #bp-activity .bp-act-option input');
    for (const [i, x] of ['Oui', 'Non'].entries()) await lines.nth(i).fill(x);
    await t.page.click('#bp-activity .pp-modal-primary');
    await clip(t, 200);
  },
  'cartes de tâches, rangées par statut': async t => {
    await t.page.keyboard.press('j');
    await t.page.waitForSelector('#bp-insert .bp-row-line');
    await t.page.getByLabel('Tout cocher').check();
    await t.page.getByLabel('Ranger', { exact: true }).selectOption('status');
    await t.page.click('#bp-insert .pp-modal-primary');
    await clip(t, 300);
  },
  'rapport entier': async t => {
    await t.page.keyboard.press('i');
    await t.page.getByRole('tab', { name: 'Graphique', exact: true }).click();
    await t.page.locator('#bp-insert .bp-row-line', { hasText: 'Demandes ·' }).click();
    await t.page.click('#bp-insert .pp-modal-primary');
    await t.page.locator('.bp-rep-tile').first().waitFor();
    await clip(t, 300);
  },
  'calendrier': async t => {
    await t.page.keyboard.press('i');
    await t.page.getByRole('tab', { name: 'Calendrier' }).click();
    await clip(t);
    await t.page.locator('.bp-insert-main .gf-btn-primary').click();
    await t.page.locator('.bp-calendar').waitFor();
    await clip(t, 300);
  },
  'table de Grist': async t => {
    await t.page.keyboard.press('i'); await t.page.getByRole('tab', { name: 'Table', exact: true }).click(); await clip(t);
    await t.page.locator('.bp-insert-main .gf-btn-primary').click(); await t.page.locator('.bp-live .bp-tab-cell').first().waitFor(); await clip(t, 300);
  },
  'table libre': async t => { await t.page.mouse.move(600, 380); await t.page.keyboard.press('g'); await t.page.keyboard.type('Nom'); await t.page.keyboard.press('Tab'); await t.page.keyboard.type('Rôle'); await esc(t, 2); },
  'tableau collé': async t => { await paste(t, 'Nom\tVille\nZoé\tBordeaux'); await clip(t, 200); },
  'kanban': async t => {
    await t.page.keyboard.press('i'); await t.page.getByRole('tab', { name: 'Kanban', exact: true }).click(); await clip(t);
    await t.page.locator('.bp-insert-main .gf-btn-primary').click(); await t.page.locator('.bp-kan-card').first().waitFor(); await clip(t, 300);
  },
  'organigramme fléché': async t => {
    for (const [x, y] of [[400, 200], [300, 420], [560, 420]]) { await t.page.keyboard.press('r'); await t.page.mouse.click(x, y); await t.page.keyboard.type('Case'); await esc(t, 2); }
    for (const to of [[300, 420], [560, 420]]) { await t.page.keyboard.press('l'); await t.drag([400, 230], to); await esc(t, 2); }
  },
  'pile de notes': Object.assign(async t => { await paste(t, 'un\ndeux\ntrois'); await clip(t, 300); await t.page.keyboard.press('Shift+A'); await t.page.waitForSelector('.bp-node[data-type="stack"]'); }, { options: DESIGN }),
  'sujet créé de loin': async t => { for (let i = 0; i < 7; i++) await t.page.keyboard.press('Control+-'); await t.page.mouse.move(600, 380); await t.page.keyboard.press('d'); await t.page.keyboard.press('Control+a'); await t.page.keyboard.type('Loin'); },
};

const key = (k, ...more) => async t => { await t.page.keyboard.press(k); for (const x of more) await t.page.keyboard.press(x); };
const written = k => async t => { const editing = () => t.page.locator('.bp-editing').count(); await t.page.keyboard.press(k); if (await editing()) { await t.page.keyboard.type('Neuf'); await esc(t); } };
const bar = (id, pick) => async t => {
  const b = t.page.locator(`.bp-context [data-id="${id}"]`);
  if (!(await b.count())) return;
  await b.click();
  if (pick) { await t.page.locator(pick).first().click(); if (await t.page.locator('.bp-float').count()) await esc(t); }
};
const pull = (sel, dx, dy) => async t => { const n = t.page.locator(sel).first(); if (!(await n.count()) || !(await n.isVisible())) return; const b = await t.box(sel); await t.drag([b.cx, b.cy], [b.cx + dx, b.cy + dy]); };
const topic = id => async t => { const b = t.page.locator(`.bp-context [data-id="${id}"]`); if (!(await b.count())) return; await b.click(); await t.page.keyboard.type('Neuf'); await esc(t); };
const ACTIONS = {
  'un enfant (Tab)': written('Tab'),
  'un enfant (barre)': topic('child'),
  'un frère (barre)': topic('sibling'),
  'un enfant, son frère, son enfant': async t => { for (const k of ['Tab', 'Enter', 'Tab']) { if (await t.page.locator('.bp-sel-count').count()) return; await written(k)(t); if (!(await t.page.locator('.bp-context [data-id="sibling"]').count())) return; } },
  'un enfant, puis annulé et refait': async t => { await written('Tab')(t); await key('Control+z', 'Control+Shift+z')(t); },
  'relié à droite': written('Control+ArrowRight'), 'relié à gauche': written('Control+ArrowLeft'), 'relié en haut': written('Control+ArrowUp'), 'relié en bas': written('Control+ArrowDown'),
  'tiré par un bord vers le vide': async t => { const n = t.page.locator('.bp-anchor-s'); if (!(await n.count()) || !(await n.isVisible())) return; await pull('.bp-anchor-s', 30, 120)(t); await esc(t); },
  'déplacé': key('Shift+ArrowRight', 'Shift+ArrowDown'),
  'agrandi': pull('.bp-handle-se', 40, 30),
  'réduit': pull('.bp-handle-se', -30, -20),
  'tourné': pull('.bp-rotate', 70, 40),
  'dupliqué': key('Control+d'),
  'copié, collé': async t => { await t.page.evaluate(() => { const d = new DataTransfer(); document.dispatchEvent(new ClipboardEvent('copy', { clipboardData: d, bubbles: true, cancelable: true })); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }); await clip(t); },
  'étiqueté et marqué, puis filtré': async t => { await t.page.keyboard.press('#'); const box = t.page.locator('.bp-tag-list'); if (!(await box.count())) return; await t.page.keyboard.type('Urgent'); await t.page.keyboard.press('Enter'); await t.page.locator('.bp-mark-tiles .bp-tile').first().click(); await esc(t); await t.page.click('[data-id="filter"]'); await t.page.locator('.bp-menu-item').first().click(); await esc(t); },
  'quelques mots en gras et en couleur': async t => { await t.page.keyboard.press('Enter'); if (!(await t.page.locator('.bp-editing').count())) { await esc(t, 2); return; } await t.page.keyboard.press('End'); await t.page.keyboard.type(' et puis'); for (let i = 0; i < 4; i++) await t.page.keyboard.press('Shift+ArrowLeft'); await t.page.keyboard.press('Control+b'); await t.page.keyboard.press('Control+i'); await t.page.keyboard.press('ArrowRight'); await t.page.keyboard.type(' fin'); await t.page.keyboard.press('Escape'); },
  'gras, italique': key('Control+b', 'Control+i'),
  'couleur': bar('color', '.bp-panel .bp-tile:not([aria-pressed="true"])'),
  'forme changée': bar('shape', '.bp-panel .bp-tile:not([aria-pressed="true"])'),
  'taille du texte': bar('size', '.bp-panel .bp-tile:not([aria-pressed="true"])'),
  'verrouillé, déverrouillé': key('Control+Shift+l', 'Control+Shift+l'),
  'derrière, devant': key('[', ']', '['),
  'replié': key('-'), 'replié, déplié': key('-', '+'),
  'caché': key('Control+Shift+h'),
  'caché, réaffiché': async t => { await key('Control+Shift+h')(t); const b = t.page.locator('.bp-toast-act'); if (await b.count()) await b.last().click(); },
  'tout groupé': key('Control+a', 'Control+g'),
  'réécrit': async t => { await t.page.keyboard.press('F2'); if (await t.page.locator('.bp-editing').count()) { await t.page.keyboard.press('Control+a'); await t.page.keyboard.type('Un texte bien plus long que celui d\'avant, sur plusieurs lignes'); await esc(t); } },
  'supprimé': key('Delete'),
};

const state = t => t.page.evaluate(() => JSON.stringify(window.bpApp.store.list().map(el => ({ ...el })).sort((a, b) => (a.key < b.key ? -1 : 1)), (k, v) => (typeof v === 'number' && !Number.isFinite(v) ? String(v) : v)));
// Un élément de chaque allure : même sorte, mêmes réglages, même place dans l'arbre. Inutile de rejouer dix fois la même note.
const looks = (t, limit) => t.page.evaluate(most => {
  const { store } = window.bpApp;
  const seen = new Map();
  for (const el of store.list()) {
    if (el.type === 'line') continue;
    const look = [el.type, ...Object.keys(el.style), el.style.shape, el.style.act, Boolean(el.text), store.kin.kids.has(el.key), store.kin.parents.has(el.key)].join();
    if (!seen.has(look)) seen.set(look, { key: el.key, name: `${el.type} « ${el.text.slice(0, 20)} »`, piled: Boolean(el.style.pile) });
  }
  return [...seen.values()].slice(0, most);
}, limit);
const limit = process.env.VITE ? 3 : 1000; // VITE=1 : trois allures par naissance, pour un essai rapide pendant qu'on travaille
// Relu, le tableau est le même : le message nomme l'élément et le réglage qui diffèrent.
function sameBoard(now, then, why) {
  const old = new Map(JSON.parse(then).map(el => [el.key, el]));
  const out = [];
  for (const el of JSON.parse(now)) { const o = old.get(el.key); if (!o) { out.push(`${el.type} en trop`); continue; } old.delete(el.key); for (const f of Object.keys({ ...o, ...el })) if (JSON.stringify(o[f]) !== JSON.stringify(el[f])) out.push(`${el.type} « ${el.text.slice(0, 20)} » ${f} : ${JSON.stringify(o[f])} devient ${JSON.stringify(el[f])}`); }
  for (const o of old.values()) out.push(`${o.type} « ${o.text.slice(0, 20)} » perdu`);
  assert.deepEqual(out.slice(0, 6), [], why);
}
async function travel(t, press, goal, why) {
  for (let i = 0; i < 12; i++) { if (await state(t) === goal) return; await t.page.keyboard.press(press); }
  assert.equal(await state(t), goal, why);
}

// Des gestes tirés au sort, dans le même ordre à chaque passage (la graine est dans le nom) : ce que personne n'a pensé à enchaîner. SEEDS=200 en joue beaucoup plus.
function dice(seed) { let a = seed * 2654435761 >>> 0; return n => { a = (a + 0x6D2B79F5) >>> 0; let x = Math.imul(a ^ (a >>> 15), 1 | a); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) % n; }; }
function monkeys(test) {
  for (let seed = 1; seed <= (Number(process.env.SEEDS) || 12); seed++) test(`hasard ${seed} : trente gestes enchaînés, l'écran et « Annuler » suivent`, { height: 800 }, async t => {
    t.page.setDefaultTimeout(4000);
    const pick = dice(seed);
    const told = [];
    await t.clear();
    const births = Object.entries(BORN).filter(([n]) => !/calendrier|rapport|tâches|sondage|Grist|kanban$/.test(n) && !BORN[n].options);
    try {
      const first = births[pick(births.length)];
      told.push(first[0]);
      await first[1](t); await esc(t, 2);
      await t.check('au départ');
      const actions = Object.entries(ACTIONS);
      for (let i = 0; i < 30; i++) {
        const [name, act] = actions[pick(actions.length)];
        const rank = pick(1000);
        const el = await t.page.evaluate(n => { const app = window.bpApp; app.closeMenus(); app.setTool('select'); const list = app.store.seen().filter(o => o.type !== 'line'); if (!list.length) return null; const o = list[n % list.length]; app.select([o.key]); app.fit([o], false); app.stage.focus({ preventScroll: true }); return `${o.type} « ${o.text.slice(0, 16)} »`; }, rank);
        if (!el) { await births[0][1](t); await esc(t, 2); continue; }
        told.push(`${el} ${name}`);
        await t.page.waitForTimeout(40);
        const before = await state(t);
        await act(t);
        await t.check(`après ${told.at(-1)}`);
        const after = await state(t);
        if (after === before) continue;
        await travel(t, 'Control+z', before, 'annuler');
        await t.check('annulé');
        await travel(t, 'Control+Shift+z', after, 'rétablir');
      }
      const end = await state(t);
      await t.page.evaluate(async () => { const app = window.bpApp; await app.autosave.flush(); await app.openId(app.board.id); });
      sameBoard(await state(t), end, 'relu autrement');
    } catch (error) { error.message = `${error.message}\nLes derniers gestes : ${told.slice(-6).join(' → ')}`; error.stack = error.message; throw error; }
  });
}

module.exports = Object.assign(test => {
  monkeys(test);
  for (const [born, make] of Object.entries(BORN)) test(`croisement : ${born} × chaque action`, { height: 800, ...make.options }, async t => {
    t.page.setDefaultTimeout(4000);
    await t.clear();
    await make(t);
    await esc(t, 2);
    await t.check('à la naissance');
    const start = await state(t);
    assert.notEqual(start, '[]', 'rien n\'est né');
    const bad = [];
    const moved = new Map();
    const piled = new Set(); // dans une pile, c'est la pile qui place : les flèches n'y déplacent rien
    for (const { key: k, name, piled: held } of await looks(t, limit)) for (const [action, act] of Object.entries(ACTIONS)) {
      const where = `${name} ${action}`;
      if (held) piled.add(name);
      try {
        // Choisi comme par un clic ; la vue l'entoure, avec de la place autour.
        await t.page.evaluate(id => { const app = window.bpApp; app.closeMenus(); app.setTool('select'); app.select([id]); const { camera } = app; const el = app.store.get(id); camera.zoomAt(app.scale === 1 ? Math.min(1, 300 / el.w, 220 / el.h) : camera.z); const r = camera.rect; const p = camera.toScreen(el); camera.pan(r.width / 2 - p.x - el.w * camera.z / 2, r.height / 2 - p.y - el.h * camera.z / 2); app.stage.focus({ preventScroll: true }); }, k);
        await t.page.waitForTimeout(60);
        await act(t);
        await t.page.waitForTimeout(20);
        await t.check(where);
        const after = await state(t);
        if (after !== start) {
          moved.set(name, (moved.get(name) ?? new Set()).add(action));
          await travel(t, 'Control+z', start, `${where} : « Annuler » ne rend pas l'état d'avant`);
          await t.check(`${where}, annulé`);
          await travel(t, 'Control+Shift+z', after, `${where} : « Rétablir » ne rend pas l'état d'après`);
          await t.check(`${where}, rétabli`);
          await travel(t, 'Control+z', start, where);
        }
      } catch (error) {
        bad.push(`${where} : ${error.message.split('\n').slice(0, 5).join(' ').slice(0, 420)}`);
        // La suite repart d'un tableau sain.
        await esc(t, 3);
        await t.page.evaluate(list => { const app = window.bpApp; app.closeMenus(); if (!Number.isFinite(app.camera.z + app.camera.x + app.camera.y)) Object.assign(app.camera, { x: 0, y: 0, z: 1 }); app.store.load(JSON.parse(list)); }, start);
      }
    }
    assert.deepEqual(bad, []);
    // Un essai qui ne fait rien réussit toujours : chaque élément a au moins bougé, été copié et supprimé.
    for (const [name, done] of moved) for (const action of ['déplacé', 'dupliqué', 'supprimé', 'relié à droite']) assert.ok(done.has(action) || (action === 'déplacé' && piled.has(name)) || (action === 'relié à droite' && /^(pen|activity)/.test(name)), `${name} : « ${action} » n'a rien fait`);
    // Fermé puis relu : le même tableau, et le même écran.
    await t.page.evaluate(async () => { const app = window.bpApp; await app.autosave.flush(); await app.openId(app.board.id); });
    sameBoard(await state(t), start, 'relu autrement');
    await t.check('après relecture');
  });
}, { ACTIONS, BORN, sameBoard, state, travel });
