// La fenêtre « Qui peut ouvrir ce tableau » dans un vrai Grist (BOARD_COMPTES=1 sh test/grist/start-grist.sh) : la propriétaire active et choisit à l'écran, chaque autre personne constate dans son navigateur.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const lab = require('./lab.cjs');

const shots = path.join(__dirname, 'captures');
const mail = n => `${n}@example.test`;
const until = async (what, fn, ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await fn().catch(() => null); if (v) return v; if (Date.now() > end) throw new Error(`jamais arrivé : ${what}`); await new Promise(r => { setTimeout(r, 150); }); } };
const step = name => process.stdout.write(`ok   ${name}\n`);

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const [O, ...others] = await Promise.all(['ana', 'bob', 'cam', 'vic'].map(n => lab.demarrer({ largeur: 1300, hauteur: 800, compte: mail(n) })));
  const [B, C, V] = others;
  const errors = [];
  for (const L of [O, ...others]) L.page.on('pageerror', e => errors.push(e.message));
  try {
    const doc = await lab.creerDocument(O, { nom: 'Fenêtre', tables: [{ id: 'Actions', colonnes: [{ id: 'Titre', type: 'Text', isFormula: false }] }] });
    const { api } = doc;
    await api.appeler(`/docs/${doc.id}/access`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ delta: { users: { [mail('bob')]: 'editors', [mail('cam')]: 'editors', [mail('vic')]: 'viewers' } } }) });
    // Dans le cadre de `L` : son accueil, un tableau, la fenêtre des droits.
    const frame = L => lab.ouvrir({ page: L.page, widget: O.widget }, doc); // le document montre l'adresse servie pour la propriétaire
    const openBoard = async f => { await f.click('.bp-board-open'); await f.waitForSelector('.bp-node'); };
    const rights = async f => { await f.click('[data-id="name"]'); await f.getByRole('menuitem', { name: 'Qui peut ouvrir ce tableau' }).click(); await f.waitForSelector('#bp-rights .bp-form'); };
    const go = f => f.locator('#bp-rights').getByRole('button', { name: /^(Activer|Enregistrer)/ }).click();
    const seen = async L => { const f = await frame(L); await f.waitForSelector('.bp-board, .gf-empty'); return { f, n: await f.locator('.bp-board').count() }; };

    let f = await frame(O);
    await f.click('[data-id="new"]');
    await f.getByRole('button', { name: 'Créer les tables' }).click();
    await f.waitForSelector('.bp-hint', { state: 'visible' });
    const stage = await f.locator('.bp-stage').boundingBox();
    await O.page.mouse.dblclick(stage.x + 400, stage.y + 200);
    await O.page.keyboard.type('Confidentiel');
    await O.page.keyboard.press('Escape');
    await until('la note', async () => (await api.table(doc.id, 'Board_Elements')).length);

    // Une éditrice voit la même fenêtre ; Grist refuse, l'app le dit, rien ne change.
    const b0 = await frame(B);
    await openBoard(b0);
    await rights(b0);
    await go(b0);
    await b0.locator('.bp-toast-bad').waitFor();
    assert.ok(!(await api.table(doc.id, '_grist_ACLRules')).some(r => /^Board\+/.test(r.fields.memo ?? '')));
    step('sans être propriétaire, activer est refusé et dit');

    await rights(f);
    await O.page.screenshot({ path: path.join(shots, 'droits-avant.png') });
    await go(f);
    await until('les règles', async () => (await api.table(doc.id, '_grist_ACLRules')).filter(r => /^Board\+/.test(r.fields.memo ?? '')).length === 27);
    for (const [L, name] of [[B, 'bob'], [V, 'vic']]) assert.equal((await seen(L)).n, 1, `${name} voit toujours le tableau`);
    step('la propriétaire active : rien ne change encore pour personne');

    ({ f } = await seen(O));
    await openBoard(f);
    await until('la présence', () => f.locator('.bp-save[data-state="saved"]').count());
    await O.page.waitForTimeout(800);
    await rights(f);
    await f.locator('#bp-rights label', { hasText: 'Personne d\'autre ne le voit' }).click();
    await f.fill('#bp-rights input[type="email"]', 'pas une adresse');
    await f.click('#bp-rights [data-id="rights-add"]');
    await f.locator('.bp-toast-bad').waitFor();
    await f.fill('#bp-rights input[type="email"]', mail('bob'));
    await f.click('#bp-rights [data-id="rights-add"]');
    await f.locator('#bp-rights .bp-rights-person select').selectOption('read');
    await f.fill('#bp-rights input[type="email"]', mail('cam').toUpperCase()); // sans cliquer « Ajouter » : enregistrer la prend
    for (const [w, hgt, theme, name] of [[1300, 800, 'light', 'clair'], [700, 400, 'dark', '700-sombre']]) {
      await O.page.setViewportSize({ width: w, height: hgt }); await O.page.emulateMedia({ colorScheme: theme }); await O.page.waitForTimeout(400);
      await O.page.screenshot({ path: path.join(shots, `droits-choix-${name}.png`) });
    }
    await O.page.setViewportSize({ width: 1300, height: 800 });
    await go(f);
    await until('les droits enregistrés', async () => (await api.table(doc.id, 'Board_Boards'))[0].fields.Writers?.includes(mail('cam')));
    assert.deepEqual((await api.table(doc.id, 'Board_Boards'))[0].fields.Readers, ['L', mail('bob')]);
    step('un tableau à des personnes choisies, à l\'écran');

    assert.equal((await seen(V)).n, 0, 'vic ne le voit plus');
    const c = (await seen(C)).f;
    await openBoard(c);
    await until('cam modifie', async () => (await c.locator('[data-id="retry"]').count()) === 0 && c.locator('.bp-save[data-state="saved"]').count());
    await C.page.waitForTimeout(800);
    await rights(c);
    assert.match(await c.locator('#bp-rights').innerText(), /Seuls un propriétaire du document et la personne qui a créé/);
    await C.page.screenshot({ path: path.join(shots, 'droits-pas-a-moi.png') });
    const b = (await seen(B)).f;
    await openBoard(b);
    await b.waitForSelector('[data-id="retry"]');
    await b.click('[data-id="name"]');
    await b.getByRole('menuitem', { name: 'Versions' }).click();
    await b.locator('#bp-versions .gf-empty').waitFor();
    assert.match(await b.locator('#bp-versions').innerText(), /Vos droits ne laissent pas lire/);
    step('cam modifie sans régler les droits, bob lit seulement, vic ne voit rien');

    ({ f } = await seen(O));
    await openBoard(f);
    await O.page.waitForTimeout(1200);
    await rights(f);
    await f.click('#bp-rights [data-id="rights-remove"]');
    await f.getByRole('button', { name: 'Tout rouvrir' }).click();
    await until('les règles parties', async () => !(await api.table(doc.id, '_grist_ACLRules')).some(r => /^Board\+/.test(r.fields.memo ?? '')));
    assert.equal((await seen(V)).n, 1, 'vic le revoit');
    step('tout se retire à l\'écran');
    assert.deepEqual(errors, []);
    assert.deepEqual([O, ...others].flatMap(L => L.violations), []);
    process.stdout.write('\nFenêtre des droits : tout passe.\n');
  } catch (error) { await Promise.all([O, ...others].map((L, i) => L.page.screenshot({ path: path.join(shots, `droits-echec-${i}.png`) }))); throw error; } finally { await Promise.all([O, ...others].map(L => L.fermer())); }
})().catch(error => { console.error(error); process.exit(1); });
