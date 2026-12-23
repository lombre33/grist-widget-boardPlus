// Les cinq apps de la suite dans un vrai Grist, avec les tables telles que chacune les crée : ce que les cartes disent, ce qu'elles posent, et ce qui reste vrai quand la donnée change ailleurs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const lab = require('./lab.cjs');

const shots = path.join(__dirname, 'captures');
const until = async (what, fn, ms = 12000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error(`jamais arrivé : ${what}`); await new Promise(r => { setTimeout(r, 150); }); } };
const step = name => process.stdout.write(`ok   ${name}\n`);
const columns = (...list) => list.map(([id, type, more = {}]) => ({ id, type, isFormula: false, ...more }));

(async () => {
  fs.mkdirSync(shots, { recursive: true });
  const L = await lab.demarrer({ largeur: 1300, hauteur: 800 });
  const { page } = L;
  const origin = new URL(L.widget).origin;
  try {
    const doc = await lab.creerDocument(L, { nom: 'Suite', tables: [{ id: 'Actions', colonnes: columns(['Titre', 'Text'], ['Statut', 'Choice', { widgetOptions: JSON.stringify({ choices: ['À faire', 'Fait'], choiceOptions: { Fait: { fillColor: '#C4FFCC' } } }) }], ['Pilote', 'Text']) }] });
    const { api } = doc;
    const now = Math.floor(Date.now() / 1000);
    const file = [['Name', 'Text'], ['ModifiedAt', 'DateTime:UTC'], ['ModifiedBy', 'Text']];
    await api.actions(doc.id, [
      ['BulkAddRecord', 'Actions', [null, null, null], { Titre: ['Un', 'Deux', 'Trois'], Statut: ['À faire', 'Fait', 'Fait'], Pilote: ['Ana', 'Ana', 'Bo'] }],
      ['AddTable', 'Tuesday_Projects', columns(...file, ...['ProjectType', 'Source', 'ColTitle', 'ColStatus', 'ColAssignee', 'ColDue'].map(c => [c, 'Text']))],
      ['AddRecord', 'Tuesday_Projects', null, { Name: 'Projet', ModifiedAt: now, ProjectType: 'projet', Source: 'Actions', ColTitle: 'Titre', ColStatus: 'Statut', ColAssignee: 'Pilote' }],
      ['AddTable', 'Calendrier_Agendas', columns(...file, ['Kind', 'Text'])],
      ['AddTable', 'Calendrier_Events', columns(['Agenda', 'Ref:Calendrier_Agendas'], ['Title', 'Text'], ['Start', 'DateTime:Europe/Paris'], ['End', 'DateTime:Europe/Paris'], ['Repeat', 'Choice'], ['DeletedAt', 'DateTime:UTC'])],
      ['BulkAddRecord', 'Calendrier_Agendas', [null, null], { Name: ['Agenda A', 'Agenda B'], Kind: ['agenda', 'agenda'], ModifiedAt: [now, now] }],
      ['BulkAddRecord', 'Calendrier_Events', [null, null, null, null], { Agenda: [1, 1, 2, 1], Title: ['Demain', 'Hebdo', 'Ailleurs', 'Jeté'], Start: [now + 86400, now - 30 * 86400, now + 86400, now + 86400], End: [now + 90000, now - 30 * 86400 + 3600, now + 90000, now + 90000], Repeat: ['', 'FREQ=WEEKLY', '', ''], DeletedAt: [null, null, null, now] }],
      ['AddTable', 'Avis', columns(['Bien', 'Text'], ['Note', 'Int'])],
      ['BulkAddRecord', 'Avis', [null, null], { Bien: ['La clarté', ''], Note: [4, 5] }],
      ['AddTable', 'FormPlus_Forms', columns(...file, ['FormType', 'Text'], ['Definition', 'Text'])],
      ['AddTable', 'BI_Dashboard_Config', columns(...file, ['ReportType', 'Text'], ['TableId', 'Text'], ['ConfigJSON', 'Text'])],
      ['AddRecord', 'BI_Dashboard_Config', null, { Name: 'Rapport', ModifiedAt: now, ReportType: 'rapport', TableId: 'Actions', ConfigJSON: JSON.stringify({ pages: [{ id: 'p1', name: 'Vue', tiles: [{ id: 't1', type: 'bar', dimension: 'Statut', measure: 'Titre', aggFn: 'count', title: 'Par statut' }] }, { id: 'p2', name: 'Chiffres', tiles: [{ id: 'k1', type: 'kpi', measure: 'Titre', aggFn: 'count', title: 'En tout' }, { id: 'g1', type: 'table', columns: ['Titre', 'Statut'], title: 'Liste' }, { id: 'x1', type: 'pivot', dimension: 'Pilote', columnDimension: 'Statut', measure: 'Titre', aggFn: 'count', title: 'Croisé' }] }], currentPageId: 'p1' }) }],
      ['AddTable', 'Publipostage_Modeles', columns(['Nom', 'Text'], ['TypeModele', 'Text'], ['DateModif', 'DateTime:UTC'], ['ModifiePar', 'Text'])],
      ['AddRecord', 'Publipostage_Modeles', null, { Nom: 'Ancienne lettre', TypeModele: 'document', DateModif: now, ModifiePar: 'Ana' }],
    ]);
    // La section du formulaire : la section de la table des réponses, comme Form+ l'enregistre.
    const ref = (await api.table(doc.id, '_grist_Tables')).find(r => r.fields.tableId === 'Avis').id;
    const section = (await api.table(doc.id, '_grist_Views_section')).find(r => r.fields.tableRef === ref).id;
    await api.actions(doc.id, [['AddRecord', 'FormPlus_Forms', null, { Name: 'Avis', ModifiedAt: now, FormType: 'formulaire', Definition: JSON.stringify({ vsId: section, publicUrl: 'https://example.org/f', questions: [{ kind: 'text', label: 'Ce qui va bien ?', writeTable: 'Avis', writeCol: 'Bien' }] }) }]]);

    const f = await lab.ouvrir(L, doc);
    await f.locator('.bp-home [data-id="new"], .bp-home button', { hasText: 'Nouveau tableau' }).first().click();
    const consent = f.getByRole('button', { name: 'Créer les tables' });
    await consent.click();
    await f.waitForSelector('.bp-stage:not([hidden])');
    const insert = async () => { await page.keyboard.press('Escape'); await f.focus('.bp-stage'); await page.keyboard.press('i'); await f.getByRole('tab', { name: 'Fichier de la suite' }).click(); };
    await insert();
    await until('les six fichiers', async () => (await f.locator('#bp-insert .bp-row-line').count()) === 6);
    for (const box of await f.locator('#bp-insert .bp-row-line input').all()) await box.check();
    await page.screenshot({ path: path.join(shots, 'apps-liste.png') });
    await f.click('#bp-insert .pp-modal-primary');
    const text = n => f.locator('.bp-node[data-type="card"]', { hasText: n }).first().innerText().then(s => s.replace(/[\u00a0\u202f]/g, ' ')); // les espaces insécables se lisent comme des espaces
    await until('le projet', async () => /3 tâches/.test(await text('Tuesday')) && /67 % terminé/.test(await text('Tuesday')));
    await until('l\'agenda', async () => { const s = await text('Agenda A'); return /Demain/.test(s) && /Hebdo/.test(s) && !/Ailleurs|Jeté/.test(s); });
    await until('le formulaire', async () => /2 réponses/.test(await text('Form+')));
    await until('le rapport', async () => /4 graphiques/.test(await text('Grist BI')));
    assert.match(await text('Ancienne lettre'), /Document · Publipostage\+[\s\S]*Modifié/);
    await page.screenshot({ path: path.join(shots, 'apps-cartes.png') });
    step('les cinq apps se lisent dans leurs vraies tables (Publipostage+ sous ses noms d\'avant)');

    const only = async (name, item) => { await page.keyboard.press('Escape'); await f.focus('.bp-stage'); await page.keyboard.press('Control+0').catch(() => {}); await f.locator('.bp-node[data-type="card"]', { hasText: name }).first().click(); await f.click('.bp-context [data-id="content"]'); await f.getByRole('menuitem', { name: item }).click(); };
    const elements = async (type, k = 'Type') => (await api.table(doc.id, 'Board_Elements')).filter(r => r.fields[k] === type);
    await only('Tuesday', 'Les tâches, par personne');
    await until('les tâches dans Grist', async () => (await elements('frame')).length === 2 && (await elements('card')).length === 9);
    await page.keyboard.press('Shift+1');
    await page.waitForTimeout(500);
    await only('Form+', 'Ce qui va bien ?');
    const [note] = await until('la réponse en note', async () => { const n = await elements('note'); return n.length === 1 && n; });
    assert.equal(note.fields.Text, 'La clarté');
    step('un projet pose ses tâches, un formulaire ses réponses, et c\'est dans le document');

    // Une page entière du rapport : sans l'extension, ses chiffres vivent ; une case choisie filtre ; une ligne ajoutée dans Grist s'y voit ; seule son adresse est dans le document.
    await page.keyboard.press('Escape'); await f.focus('.bp-stage'); await page.keyboard.press('i');
    await f.getByRole('tab', { name: 'Graphique', exact: true }).click();
    await f.locator('#bp-insert .bp-row-line', { hasText: 'Chiffres' }).first().click();
    await f.click('#bp-insert .pp-modal-primary');
    const total = () => f.locator('.bp-rep-value').first().innerText();
    await until('le rapport vivant', async () => (await f.locator('.bp-rep-value').count()) === 1 && (await total()) === '3');
    await f.locator('.bp-rep-tile', { hasText: 'Croisé' }).getByRole('button', { name: 'Bo', exact: true }).click();
    await until('le filtre', async () => (await total()) === '1');
    await page.screenshot({ path: path.join(shots, 'rapport.png') });
    await f.locator('.bp-rep-chip').click();
    await api.actions(doc.id, [['AddRecord', 'Actions', null, { Titre: 'Quatre', Statut: 'À faire', Pilote: 'Bo' }]]);
    await f.locator('.bp-context [data-id="refresh"]').click();
    await until('la ligne ajoutée', async () => (await total()) === '4');
    const [kept] = await until('la carte dans Grist', async () => { const list = (await elements('card')).filter(r => /"kind":"report"/.test(r.fields.Link)); return list.length && list; });
    assert.doesNotMatch(JSON.stringify(kept.fields), /Quatre|Croisé/);
    step('une page entière de rapport vit sur le tableau, et rien de ses données n\'est copié');
    await api.actions(doc.id, [['RemoveRecord', 'Actions', 4]]);

    await api.actions(doc.id, [['BulkUpdateRecord', 'Actions', [1], { Statut: ['Fait'] }], ['RemoveRecord', 'BI_Dashboard_Config', 1]]);
    await f.evaluate(() => window.dispatchEvent(new Event('focus')));
    await until('la carte du projet à jour', async () => { await f.evaluate(() => window.dispatchEvent(new Event('focus'))); return /100 % terminé/.test(await text('Tuesday')); }, 75000);
    assert.ok(await f.locator('.bp-node.bp-missing', { hasText: 'Rapport' }).count(), 'le rapport supprimé se dit');
    step('un statut changé ailleurs et un rapport supprimé se voient sur leurs cartes');

    assert.deepEqual(L.violations, []);
    step('aucune erreur de page, aucune violation de la politique de sécurité');
  } catch (error) { await page.screenshot({ path: path.join(shots, 'rate-apps.png') }).catch(() => {}); process.stdout.write(`RATÉ ${error.stack}\n${L.violations.join('\n')}\n`); process.exitCode = 1; }
  await L.fermer();
})();
