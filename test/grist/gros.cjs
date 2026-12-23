// La fenêtre « Insérer » sur un gros document, dans un vrai Grist : une quarantaine de tables, une de 20 000 lignes, 36 Mo de documents Publipostage+, 5 Mo de rapports. Mesure l'attente de chaque onglet et
// les tables lues. À lancer seul (`node test/grist/gros.cjs`), la fabrication du document prend une minute ; `MESURE=1` : mesurer sans rien vérifier ; `LIAISON=20` : comme sur une connexion de 20 Mbit/s.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const lab = require('./lab.cjs');

const cols = (...list) => list.map(([id, type]) => ({ id, type, isFormula: false }));
const range = n => Array.from({ length: n }, (_, i) => i);
const file = [['Name', 'Text'], ['ModifiedAt', 'DateTime:UTC'], ['ModifiedBy', 'Text']];
const now = Math.floor(Date.now() / 1000);
async function fill(api, doc, table, n, values, step) {
  process.stdout.write(`${table}, ${new Date().toISOString().slice(11, 19)}\n`);
  for (let from = 0; from < n; from += step) {
    const at = range(Math.min(step, n - from)).map(i => i + from);
    await api.actions(doc, [['BulkAddRecord', table, at.map(() => null), Object.fromEntries(Object.entries(values).map(([k, fn]) => [k, at.map(fn)]))]]);
  }
}
async function big(L) {
  const doc = await lab.creerDocument(L, { nom: 'Gros', tables: [{ id: 'Accueil', colonnes: cols(['Titre', 'Text']) }] });
  const { api, id } = doc;
  const spare = range(30).map(i => [`Champ_${i}`, 'Text']);
  await api.actions(id, [['AddTable', 'Contacts', cols(['Nom', 'Text'], ['Mail', 'Text'], ['Fonction', 'Text'], ...spare.slice(0, 10))]]);
  await api.actions(id, [['AddTable', 'Conventions', cols(['Titre', 'Text'], ['Statut', 'Choice'], ['Echeance', 'Date'], ['Pilote', 'Ref:Contacts'], ['Relais', 'Ref:Contacts'], ['Signataire', 'Ref:Contacts'], ['Suivi', 'Ref:Contacts'], ...spare)]]);
  process.stdout.write('tables\n');
  for (let i = 0; i < 30; i++) await api.actions(id, [['AddTable', `Reference_${i}`, cols(['Libelle', 'Text'], ...range(24).map(k => [`Col_${k}`, 'Text']))]]);
  await api.actions(id, [
    ['AddTable', 'Tuesday_Projects', cols(...file, ...['ProjectType', 'Source', 'ColTitle', 'ColStatus', 'ColAssignee', 'ColDue'].map(c => [c, 'Text']))],
    ['AddTable', 'Calendrier_Agendas', cols(...file, ['Kind', 'Text'])],
    ['AddTable', 'Calendrier_Events', cols(['Agenda', 'Ref:Calendrier_Agendas'], ['Title', 'Text'], ['Start', 'DateTime:Europe/Paris'], ['End', 'DateTime:Europe/Paris'], ['Repeat', 'Choice'], ['DeletedAt', 'DateTime:UTC'], ['Place', 'Text'])],
    ['AddTable', 'BI_Dashboard_Config', cols(...file, ['ReportType', 'Text'], ['TableId', 'Text'], ['ConfigJSON', 'Text'])],
    ['AddTable', 'Publipostage_Templates', cols(...file, ['TemplateType', 'Text'], ['Content', 'Text'])]]);
  const all = await api.table(id, '_grist_Tables');
  const columns = await api.table(id, '_grist_Tables_column');
  const of = t => all.find(r => r.fields.tableId === t).id;
  const name = columns.find(c => c.fields.parentId === of('Contacts') && c.fields.colId === 'Nom').id;
  await api.actions(id, columns.filter(c => c.fields.type === 'Ref:Contacts').map(c => ['UpdateRecord', '_grist_Tables_column', c.id, { visibleCol: name }]));
  await fill(api, id, 'Contacts', 8000, { Nom: i => `Personne ${i}`, Mail: i => `p${i}@example.test`, Fonction: () => 'Chargée de mission', ...Object.fromEntries(range(10).map(k => [`Champ_${k}`, i => `valeur ${i} ${k}`])) }, 2000);
  await fill(api, id, 'Conventions', 20000, { Titre: i => `Convention ${i}`, Statut: i => ['En cours', 'Signée', 'Close'][i % 3], Echeance: i => now + (i % 400) * 86400, Pilote: i => 1 + i % 8000, Relais: i => 1 + i % 7000, Signataire: i => 1 + i % 6000, Suivi: i => 1 + i % 5000, ...Object.fromEntries(range(30).map(k => [`Champ_${k}`, i => `texte ${i} ${k}`])) }, 1000);
  await fill(api, id, 'Tuesday_Projects', 5, { Name: i => `Projet ${i}`, ModifiedAt: () => now, ProjectType: () => 'projet', Source: () => 'Conventions', ColTitle: () => 'Titre', ColStatus: () => 'Statut', ColAssignee: () => 'Pilote', ColDue: () => 'Echeance' }, 100);
  await fill(api, id, 'Calendrier_Agendas', 4, { Name: i => `Agenda ${i}`, Kind: () => 'agenda', ModifiedAt: () => now }, 100);
  await fill(api, id, 'Calendrier_Events', 5000, { Agenda: i => 1 + i % 4, Title: i => `Réunion ${i}`, Start: i => now + i * 3600, End: i => now + i * 3600 + 1800, Place: () => 'Salle' }, 2500);
  const fat = 'x'.repeat(600000);
  await fill(api, id, 'BI_Dashboard_Config', 8, { Name: i => `Rapport ${i}`, ModifiedAt: i => now - i, ReportType: () => 'rapport', TableId: () => 'Conventions', ConfigJSON: i => JSON.stringify({ pages: [{ id: 'p', name: 'Vue d\'ensemble', tiles: range(3).map(k => ({ id: `t${i}${k}`, type: 'bar', dimension: 'Statut', measure: 'Titre', aggFn: 'count', title: `Nombre de lignes par type de prestation souhaitée ${i}-${k}` })) }], fond: fat }) }, 1);
  await fill(api, id, 'Publipostage_Templates', 60, { Name: i => `Lettre ${i}`, TemplateType: () => 'document', ModifiedAt: () => now, Content: () => fat }, 1);
  return doc;
}

(async () => {
  const L = await lab.demarrer({ largeur: 1300, hauteur: 800 });
  const { page } = L;
  try {
    const kept = process.env.DOC ? { ...JSON.parse(process.env.DOC), api: lab.api(page) } : await big(L);
    if (process.env.DOC) { const c = (await kept.api.table(kept.id, '_grist_Views_section')).find(r => /customView/.test(r.fields.options)); const o = JSON.parse(c.fields.options); await kept.api.actions(kept.id, [['UpdateRecord', '_grist_Views_section', c.id, { options: JSON.stringify({ customView: JSON.stringify({ ...JSON.parse(o.customView), url: L.widget }) }) }]]); }
    process.stdout.write(`DOC='${JSON.stringify({ id: kept.id, vue: kept.vue })}'\n`);
    const f = await lab.ouvrir(L, kept);
    page.setDefaultTimeout(90000);
    await f.locator('.bp-home [data-id="new"], .bp-home button', { hasText: 'Nouveau tableau' }).first().click();
    const consent = f.getByRole('button', { name: 'Créer les tables' });
    if (!process.env.DOC) await consent.click(); else await f.locator('#pp-dialog-modal .pp-modal-primary:visible').click({ timeout: 2000 }).catch(() => {});
    await f.waitForSelector('.bp-stage:not([hidden])');
    await f.evaluate(rate => { window.reads = []; const api = window.grist.docApi; const was = api.fetchTable.bind(api);
      // Le labo n'a pas de réseau : `LIAISON` (Mbit/s) rend à chaque lecture le temps que son poids prendrait, l'une derrière l'autre comme sur la connexion de Grist.
      let line = Promise.resolve();
      api.fetchTable = async (table, ...more) => {
        const at = performance.now(); const told = { table, ms: null, mo: 0 }; window.reads.push(told);
        try { const data = await was(table, ...more); told.mo = Math.round(JSON.stringify(data).length / 1e5) / 10; if (rate) { line = line.then(() => new Promise(r => { setTimeout(r, told.mo * 8000 / rate); })); await line; } return data; } finally { told.ms = Math.round(performance.now() - at); }
      }; }, Number(process.env.LIAISON) || 0);
    // De l'ouverture de l'onglet à la première ligne, puis à la fin des lectures.
    const measure = async name => {
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      const r = await f.evaluate(async tab => {
        window.reads.length = 0;
        document.querySelector('.bp-stage').focus();
        const at = performance.now();
        document.querySelector('[data-id="tool-insert"]').click();
        const button = [...document.querySelectorAll('#bp-insert [role="tab"]')].find(b => b.textContent.trim() === tab);
        if (button.getAttribute('aria-selected') !== 'true') button.click();
        const wait = async test => { while (!test()) await new Promise(r => { setTimeout(r, 10); }); return Math.round(performance.now() - at); };
        const first = await wait(() => document.querySelector('#bp-insert .bp-row-line, #bp-insert .bp-rows .bp-muted'));
        const end = await wait(() => !document.querySelector('#bp-insert .bp-wait') && window.reads.every(r => r.ms !== null));
        return { first, end, reads: window.reads.map(x => `${x.table} ${x.ms} ms ${x.mo} Mo`) };
      }, name);
      process.stdout.write(`${name.padEnd(20)} première ligne ${String(r.first).padStart(6)} ms, fini ${String(r.end).padStart(6)} ms · ${r.reads.join(', ')}\n`);
      return r;
    };
    // L'attente, puis les titres longs, à regarder.
    fs.mkdirSync(path.join(__dirname, 'captures'), { recursive: true });
    await f.click('[data-id="tool-insert"]'); await f.getByRole('tab', { name: 'Tâches' }).click(); await page.waitForTimeout(150); await page.screenshot({ path: path.join(__dirname, 'captures', 'gros-attente.png') });
    await f.getByRole('tab', { name: 'Graphique' }).click(); await f.waitForSelector('#bp-insert .bp-row-line'); await page.screenshot({ path: path.join(__dirname, 'captures', 'gros-graphiques.png') }); await page.keyboard.press('Escape');
    const seen = {};
    for (const round of [1, 2]) for (const name of ['Graphique', 'Fichier de la suite', 'Tâches', 'Événements', 'Personnes', 'Lignes d\'une table']) seen[`${name} ${round}`] = await measure(name);
    fs.mkdirSync(path.join(__dirname, 'captures'), { recursive: true });
    await page.screenshot({ path: path.join(__dirname, 'captures', 'gros.png') });
    if (!process.env.MESURE) for (const [name, r] of Object.entries(seen)) {
      const tables = r.reads.map(x => x.split(' ')[0]);
      assert.equal(new Set(tables).size, tables.length, `${name} : une table lue deux fois`);
      if (/ 2$/.test(name)) assert.ok(r.first < 300, `${name} : la seconde ouverture attend ${r.first} ms`);
    }
  } finally { await L.fermer(); }
})().catch(error => { console.error(error); process.exit(1); });
