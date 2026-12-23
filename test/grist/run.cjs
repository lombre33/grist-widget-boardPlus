// Board+ dans un vrai Grist (test/grist/start-grist.sh) : créer les tables, enregistrer, travailler à deux, lire seulement, restaurer après une corbeille.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const lab = require('./lab.cjs');

const shots = path.join(__dirname, 'captures');
const until = async (what, fn, ms = 12000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error(`jamais arrivé : ${what}`); await new Promise(r => { setTimeout(r, 150); }); } };
const frameOf = async (page, origin) => until('le cadre du widget', () => page.frames().find(f => f.url().startsWith(origin)));
const step = name => process.stdout.write(`ok   ${name}\n`);

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const L = await lab.demarrer({ largeur: 1300, hauteur: 800 });
  const { page } = L;
  const origin = new URL(L.widget).origin;
  try {
    const doc = await lab.creerDocument(L, { tables: [{ id: 'Actions', colonnes: [{ id: 'Titre', type: 'Text', isFormula: false }, { id: 'Statut', type: 'Choice', isFormula: false, widgetOptions: { choices: ['Ouvert', 'Clos'] } }], lignes: { Titre: ['Existant'], Statut: ['Ouvert'] } }] });
    const api = doc.api;
    let f = await lab.ouvrir(L, doc);
    await f.waitForSelector('.bp-empty-state');
    await f.click('[data-id="new"]');
    await f.getByRole('button', { name: 'Créer les tables' }).click();
    await f.waitForSelector('.bp-hint', { state: 'visible' });
    const tables = await api.tables(doc.id);
    for (const x of ['Board_Boards', 'Board_Elements', 'Board_Images', 'Board_Comments', 'Board_Votes', 'Board_Live', 'Board_Answers']) assert.ok(tables.includes(x), x);
    assert.equal((await api.table(doc.id, 'Board_Boards')).length, 0, 'un tableau vide ne laisse rien');
    const pages = await api.table(doc.id, '_grist_Pages');
    assert.ok(pages.slice(-7).every(p => p.fields.indentation === 1), 'les pages neuves sont rangées sous celle du widget');
    step('tables créées avec accord, rangées sous la page du widget, aucun tableau tant que rien n\'est fait');

    const stage = await f.locator('.bp-stage').boundingBox();
    await page.mouse.dblclick(stage.x + 400, stage.y + 300);
    await page.keyboard.type('Bonjour Grist');
    await page.keyboard.press('Escape');
    const row = await until('la note dans Grist', async () => (await api.table(doc.id, 'Board_Elements')).find(r => r.fields.Text === 'Bonjour Grist'));
    const [board] = await api.table(doc.id, 'Board_Boards');
    assert.equal(row.fields.Board, board.id);
    assert.equal(row.fields.BoardKey, board.fields.Key);
    await until('l\'état « Enregistré »', () => f.locator('.bp-save[data-state="saved"]').count());
    step('le premier geste crée le tableau et la note s\'enregistre');

    const second = await L.contexte.newPage();
    await second.goto(`${lab.GRIST}/o/docs/${doc.id}/x/p/${doc.vue}`);
    const g = await frameOf(second, origin);
    await g.click('.bp-board-open');
    await g.waitForSelector('.bp-node[data-type="note"]');
    await second.bringToFront();
    await until('l\'autre personne visible', () => g.locator('.bp-avatar').count());
    const n = await g.locator('.bp-node[data-type="note"]').boundingBox();
    await second.mouse.move(n.x + 90, n.y + 60);
    await second.mouse.down();
    await second.mouse.move(n.x + 340, n.y + 100, { steps: 6 });
    await second.mouse.up();
    const target = await g.locator('.bp-node[data-type="note"]').evaluate(e => e.style.transform);
    const t0 = Date.now();
    await until('le déplacement chez l\'autre', async () => (await f.locator('.bp-node[data-type="note"]').evaluate(e => e.style.transform)) === target);
    step(`deux fenêtres : le déplacement arrive chez l'autre (${Date.now() - t0} ms après la fin du geste)`);
    await second.screenshot({ path: path.join(shots, 'deux.png') });

    // Chacun modifie un champ différent du même élément, presque en même temps : rien ne se perd.
    await second.keyboard.press('Escape');
    const key = row.fields.Key;
    const note = x => x.locator(`.bp-node[data-key="${key}"]`);
    const b = await note(g).boundingBox();
    await second.mouse.click(b.x + 90, b.y + 60);
    const c = await note(f).boundingBox();
    await page.bringToFront();
    await page.mouse.dblclick(c.x + 90, c.y + 60);
    await page.keyboard.type('Texte de A');
    await g.click('[data-id="color"]');
    await g.getByRole('button', { name: 'Vert', exact: true }).click();
    await page.keyboard.press('Escape');
    await until('la fusion dans Grist', async () => { const r = (await api.table(doc.id, 'Board_Elements')).find(x => x.fields.Key === key); return r.fields.Text === 'Texte de A' && r.fields.Color === 'green'; });
    await until('la fusion à l\'écran', async () => (await note(g).locator('.bp-text').innerText()) === 'Texte de A' && (await note(f).getAttribute('data-color')) === 'green');
    step('texte d\'un côté, couleur de l\'autre : les deux restent');
    await second.close();

    const done = await note(f).boundingBox();
    await page.mouse.click(done.x + 60, done.y + 40);
    await f.click('[data-id="tasks"]');
    await f.waitForSelector('#bp-tasks .bp-field');
    await f.click('#bp-tasks .pp-modal-primary');
    const task = await until('la tâche', async () => (await api.table(doc.id, 'Actions')).find(r => r.fields.Titre === 'Texte de A'));
    assert.equal(task.fields.Statut, 'Ouvert');
    await f.waitForSelector(`.bp-node[data-key="${key}"][data-type="card"] .bp-pill`);
    step('une note devient une ligne de la table et une carte reliée');
    await page.screenshot({ path: path.join(shots, 'carte.png') });

    await f.click('[data-id="record"]');
    const title = f.locator('#bp-record .bp-input').first();
    await title.waitFor();
    await title.fill('Titre corrigé');
    await api.actions(doc.id, [['UpdateRecord', 'Actions', task.id, { Statut: 'Fait' }]]);
    await page.keyboard.press('Enter');
    await until('la fiche corrigée', async () => { const t = (await api.table(doc.id, 'Actions')).find(x => x.id === task.id); return t.fields.Titre === 'Titre corrigé' && t.fields.Statut === 'Fait'; });
    step('une fiche corrigée depuis sa carte ; un statut changé ailleurs au même moment reste');

    // Un agenda comme celui de Calendar+ : une Référence vers l'agenda, des dates dans un fuseau.
    await api.actions(doc.id, [['AddTable', 'Calendrier_Agendas', [{ id: 'Name', type: 'Text', isFormula: false }]], ['AddTable', 'Calendrier_Events', [{ id: 'Agenda', type: 'Ref:Calendrier_Agendas', isFormula: false }, { id: 'Title', type: 'Text', isFormula: false }, { id: 'Start', type: 'DateTime:Europe/Paris', isFormula: false }, { id: 'End', type: 'DateTime:Europe/Paris', isFormula: false }]], ['AddRecord', 'Calendrier_Agendas', null, { Name: 'Équipe' }]]);
    await page.keyboard.press('Escape');
    await f.locator('.bp-stage').evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', 'Accueil\nBilan'); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
    await f.click('[data-id="events"]');
    await f.locator('#bp-events input[type="datetime-local"]').fill('2027-07-01T09:00');
    await f.click('#bp-events .pp-modal-primary');
    const events = await until('les événements', async () => { const r = await api.table(doc.id, 'Calendrier_Events'); return r.length === 2 && r; });
    assert.deepEqual(events.map(r => [r.fields.Title, r.fields.Agenda, r.fields.Start]), [['Accueil', 1, Date.UTC(2027, 6, 1, 7) / 1000], ['Bilan', 1, Date.UTC(2027, 6, 1, 7, 30) / 1000]]);
    await until('les cartes d\'événement', async () => (await f.locator('.bp-node[data-type="card"]', { hasText: '1 juil. 2027' }).count()) === 2);
    step('des notes deviennent des événements, dans leur agenda et à la bonne heure');
    // Le cadre « calendrier » : un double clic crée l'événement dans son agenda, le glisser change son jour et garde son heure.
    await f.locator('.bp-stage').focus();
    await page.keyboard.press('i');
    await f.getByRole('tab', { name: 'Calendrier', exact: true }).click();
    await f.locator('.bp-insert-main select').last().selectOption({ index: 1 });
    await f.locator('.bp-insert-main .bp-btn-primary').click();
    await f.locator('.bp-cal-day').first().waitFor();
    await f.click('[data-id="cal-next"]');
    const days = f.locator('.bp-cal-day:not(.bp-cal-out)');
    const low = async i => { const b = await days.nth(i).boundingBox(); return [b.x + b.width / 2, b.y + b.height - 5]; };
    await page.mouse.dblclick(...await low(9));
    await page.keyboard.type('Chantier'); await page.keyboard.press('Enter');
    const made = () => api.table(doc.id, 'Calendrier_Events').then(r => r.find(x => x.fields.Title === 'Chantier')?.fields);
    const first = await until('l\'événement du calendrier', made);
    assert.equal(first.Agenda, 1); assert.equal(first.End - first.Start, 3600);
    await f.locator('.bp-cal-event', { hasText: 'Chantier' }).waitFor();
    const chip = await f.locator('.bp-cal-event', { hasText: 'Chantier' }).boundingBox();
    await page.mouse.move(chip.x + 10, chip.y + 4); await page.mouse.down(); await page.mouse.move(...await low(11), { steps: 5 }); await page.mouse.up();
    assert.equal((await until('le nouveau jour', async () => { const x = await made(); return x.Start !== first.Start && x; })).Start - first.Start, 2 * 86400);
    step('le calendrier sur le tableau crée et déplace un événement dans son agenda');
    // Une version gardée, tout effacé, puis restauré : les mêmes éléments, aux mêmes clés, dans Grist.
    const whole = async () => (await api.table(doc.id, 'Board_Elements')).map(r => `${r.fields.Key} ${r.fields.Text} ${r.fields.X}`).sort().join('|');
    const before = await whole();
    const versions = async () => { await f.click('[data-id="name"]'); await f.getByRole('menuitem', { name: 'Versions' }).click(); await f.locator('#bp-versions .bp-empty-state, #bp-versions .bp-version').first().waitFor(); };
    await versions();
    await f.locator('#bp-versions input').fill('Repère');
    await page.keyboard.press('Enter');
    await f.locator('.bp-version').waitFor();
    await page.keyboard.press('Escape');
    await f.locator('.bp-stage').focus();
    await page.keyboard.press('Control+a');
    await page.keyboard.press('Delete');
    await until('le tableau vidé', async () => (await api.table(doc.id, 'Board_Elements')).length === 0);
    await versions();
    await f.locator('.bp-version').click();
    await f.locator('#bp-versions .pp-modal-primary').click();
    await until('la version restaurée', async () => (await whole()) === before);
    assert.deepEqual((await api.table(doc.id, 'Board_Versions')).map(r => r.fields.Name), ['Repère']);
    step('une version gardée se restaure, élément par élément');
    // La V2 : une maquette et ses vraies lignes, la marque et sa table facultative, puis la relecture depuis Grist.
    assert.ok(!(await api.tables(doc.id)).includes('Board_Brand'), 'la table de la marque ne se crée pas toute seule');
    // Elle appartient à l'extension « design » : grisée dans Grist seul, puis la même page relue avec `?gfs=0`, où un script tient le rôle de la suite et rend un contexte.
    assert.equal(await f.locator('[data-id="tool-studio"]').getAttribute('aria-disabled'), 'true');
    await until('tout est écrit', () => f.locator('.bp-save[data-state="saved"]').count());
    await f.click('[data-id="home"]'); // quitter le tableau retire sa présence ; un cadre rechargé d'un coup la laisserait expirer
    await f.waitForSelector('.bp-board-open');
    await L.contexte.addInitScript(() => {
      if (window.parent === window || !/[?&]gfs=0/.test(location.search)) return;
      const answer = setInterval(() => window.dispatchEvent(new MessageEvent('message', { source: window.parent, data: { gfs: 0, type: 'reponse', id: 1, data: { langue: 'fr', extensions: ['design'], stockage: {} } } })), 40);
      setTimeout(() => clearInterval(answer), 3000);
    });
    await page.waitForTimeout(500);
    await f.evaluate(() => { const u = new URL(location.href); u.searchParams.set('gfs', '0'); location.replace(u.href); });
    await f.click('.bp-board-open');
    await f.click('[data-id="tool-studio"]');
    await f.waitForSelector('.bp-studio');
    await f.locator('.bp-studio').getByRole('button', { name: 'Widget Grist' }).click();
    const screens = await until('la maquette dans Grist', async () => { const r = (await api.table(doc.id, 'Board_Elements')).filter(x => x.fields.Type === 'frame' && x.fields.Style.includes('"screen"')); return r.length === 2 && r; });
    await until('ses éléments, rangés sous leur cadre', async () => (await api.table(doc.id, 'Board_Elements')).filter(x => x.fields.Type === 'ui' && screens.some(s => s.fields.Key === x.fields.Frame)).length >= 9);
    await f.click('[data-id="tab-brand"]');
    await f.locator('.bp-studio select').first().selectOption('serif');
    await f.click('[data-id="brand-save"]');
    await f.locator('.pp-modal .pp-modal-primary:visible').click();
    await until('la marque dans Grist', async () => (await api.tables(doc.id)).includes('Board_Brand') && (await api.table(doc.id, 'Board_Brand'))[0]?.fields.HeadingFont === 'serif');
    await page.screenshot({ path: path.join(shots, 'maquette.png') });
    await f.click('[data-id="studio-close"]');
    step('une maquette et la marque s\'enregistrent ; la table de la marque demande l\'accord');

    // La corbeille de la suite retire la ligne du tableau puis la remet au même numéro : Grist vide les références entre-temps.
    await f.click('[data-id="home"]');
    await f.waitForSelector('.bp-board');
    const live = await api.table(doc.id, 'Board_Live');
    assert.ok(!live.some(r => r.fields.State !== '{}' && r.fields.Client === live[0]?.fields.Client && live.length > 1), 'présences retirées');
    await api.actions(doc.id, [['RemoveRecord', 'Board_Boards', board.id]]);
    assert.ok((await api.table(doc.id, 'Board_Elements')).every(r => !r.fields.Board));
    await api.actions(doc.id, [['AddRecord', 'Board_Boards', board.id, board.fields]]);
    f = await lab.ouvrir(L, doc);
    await f.click('.bp-board-open');
    await f.waitForSelector(`.bp-node[data-key="${key}"]`);
    await until('les lignes rattachées', async () => (await api.table(doc.id, 'Board_Elements')).every(r => r.fields.Board === board.id));
    step('un tableau restauré retrouve son contenu');

    // Une branche, pour la replier en lecture seule.
    const topic = (k, x) => ['AddRecord', 'Board_Elements', null, { Board: board.id, BoardKey: board.fields.Key, Key: k, Type: 'shape', Text: k, X: x, Y: 400, W: 120, H: 50, Style: '{}' }];
    await api.actions(doc.id, [topic('tete', 0), topic('fille', 300), ['AddRecord', 'Board_Elements', null, { Board: board.id, BoardKey: board.fields.Key, Key: 'trait', Type: 'line', FromKey: 'tete', ToKey: 'fille', Style: '{"end":"none"}' }]]);
    await api.appeler(`/docs/${doc.id}/access`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ delta: { users: { 'lecture@example.test': 'viewers' } } }) });
    await page.goto(`${lab.GRIST}/o/docs/${doc.id}/x/p/${doc.vue}?aclAsUser_=lecture@example.test`);
    const r = await frameOf(page, origin);
    await r.click('.bp-board-open');
    await r.waitForSelector(`.bp-node[data-key="${key}"]`);
    await until('la lecture seule dite', () => r.locator('.bp-save[data-state="readonly"]').count());
    assert.equal(await r.locator('[data-id="tool-note"][aria-disabled="true"]').count(), 1);
    await page.screenshot({ path: path.join(shots, 'lecture.png') });
    const saved = JSON.stringify(await api.table(doc.id, 'Board_Elements'));
    await r.locator('.bp-node[data-key="tete"]').hover();
    await r.locator('.bp-node[data-key="tete"] .bp-fold').click();
    await until('la branche repliée à l\'écran', async () => !(await r.locator('.bp-node[data-key="fille"]').isVisible()));
    await page.waitForTimeout(1200);
    assert.equal(JSON.stringify(await api.table(doc.id, 'Board_Elements')), saved, 'rien d\'écrit');
    step('en lecture seule : le tableau se lit, les outils sont grisés, replier ne vaut que pour l\'écran');

    assert.deepEqual(L.violations, []);
    step('aucune erreur de page, aucune violation de la politique de sécurité');
  } catch (error) { await page.screenshot({ path: path.join(shots, 'rate.png') }).catch(() => {}); process.stdout.write(`RATÉ ${error.stack}\n${L.violations.join('\n')}\n`); process.exitCode = 1; }
  await L.fermer();
})();
