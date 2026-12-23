// Les fichiers des autres apps de la suite sur le tableau : les lister, les poser, en poser le contenu, et les graphiques d'un rapport (seule : grisés ; dans une fausse suite : dessinés). Chargé par run.cjs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ECHARTS = { src: 'https://cdn.jsdelivr.net/npm/echarts@6.1.0/dist/echarts.min.js', integrite: 'sha384-C2iskrW/uPW46KzOjrvJIQo4YkV8lkD+QS0CrDN18IIPIpT/g2USu8bTP3nvmIAD', forme: 'script' };
// Le vrai moteur, pris une fois et gardé hors du dépôt : le navigateur vérifie lui-même son empreinte.
function engine() {
  const file = path.join(os.tmpdir(), 'boardplus-echarts-6.1.0.js');
  if (!fs.existsSync(file)) { execFileSync('curl', ['-sSfL', '-o', `${file}.part`, ECHARTS.src]); fs.renameSync(`${file}.part`, file); }
  return fs.readFileSync(file);
}
// Une fausse suite : la page qui encadre l'app répond à ses appels, comme les contrats de GFS le disent (section 5).
async function suite(t, { extension = true, answers = {} } = {}) {
  const base = new URL(t.page.url()).origin;
  const calls = [];
  await t.page.exposeFunction('heard', m => { calls.push(m); });
  await t.context.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: engine() }));
  await t.context.route(`${base}/suite`, r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Suite</title><body style="margin:0"><iframe src="/?gfs=1" style="border:0;width:100vw;height:100vh"></iframe>' }));
  await t.page.addInitScript(({ on, lib, given }) => {
    if (window.parent !== window) return;
    window.on = on;
    // L'explorateur demande un fichier à l'app, comme GFS le fait à un cadre caché.
    window.waiting = new Map();
    window.ask = args => new Promise(resolve => { const id = 9000 + window.waiting.size; window.waiting.set(id, resolve); document.querySelector('iframe').contentWindow.postMessage({ gfs: 1, type: 'appel', id, nom: 'fabriquer', args }, '*'); });
    const context = () => ({ contrat: 1, extensions: window.on ? ['graphique'] : [], bibliotheques: window.on ? { echarts: lib } : {} });
    window.addEventListener('message', async e => {
      const m = e.data;
      if (m?.id !== undefined && window.waiting?.has(m.id) && (m.type === 'reponse' || m.type === 'erreur')) { const { fichier } = m.data ?? {}; window.waiting.get(m.id)({ code: m.code, message: m.message, type: fichier?.type, bytes: fichier && [...new Uint8Array(await fichier.arrayBuffer())] }); return; }
      if (!m || m.type !== 'appel') return;
      window.heard({ nom: m.nom, args: m.args });
      if (m.id === undefined || m.id === null) return;
      let data = m.nom === 'contexte' ? context() : given[m.nom];
      if (m.nom === 'installer') { window.on = true; data = { actives: ['graphique'] }; e.source.postMessage({ gfs: 1, type: 'evenement', nom: 'extensions', data: context() }, '*'); }
      if (m.nom === 'fabriquer') { const c = new OffscreenCanvas(300, 420); const g = c.getContext('2d'); g.fillStyle = 'white'; g.fillRect(0, 0, 300, 420); g.fillStyle = 'black'; g.fillText('Bonjour', 40, 60); data = { fichier: new File([await c.convertToBlob({ type: 'image/png' })], 'lettre.png', { type: 'image/png' }), nom: 'lettre.png', type: 'png', modele: null }; }
      e.source.postMessage(data ? { gfs: 1, type: 'reponse', id: m.id, data } : { gfs: 1, type: 'erreur', id: m.id, code: 'GFS_INCONNU', message: 'inconnu' }, '*');
    });
  }, { on: extension, lib: ECHARTS, given: answers });
  await t.page.goto(`${base}/suite`);
  const frame = await (await t.page.waitForSelector('iframe')).contentFrame();
  await frame.waitForSelector('.bp-node');
  await t.page.waitForTimeout(350);
  await frame.focus('.bp-stage');
  await t.clear();
  return { frame, calls };
}
async function tab(t, f, name) {
  await t.page.keyboard.press('Escape');
  await f.focus('.bp-stage');
  await t.page.keyboard.press('i');
  await f.getByRole('tab', { name, exact: true }).click();
  await f.waitForSelector('#bp-insert .bp-rows .bp-row-line');
}
async function placeFile(t, f, name) {
  await tab(t, f, 'Fichier de la suite');
  await f.locator('#bp-insert .bp-row-line', { hasText: name }).click();
  await f.click('#bp-insert .pp-modal-primary');
  await f.waitForSelector('.bp-context [data-id="content"]');
}
const content = async (t, f, label) => { await f.click('.bp-context [data-id="content"]'); await f.getByRole('menuitem', { name: label }).click(); await t.page.waitForTimeout(350); };
const count = (f, type) => f.locator(`.bp-node[data-type="${type}"]`).count();

module.exports = test => {
  for (const [name, options] of [['clair', {}], ['700 x 400 sombre', { width: 700, height: 400, theme: 'dark' }]]) test(`apps ${name} : la liste des fichiers, les filtrer, les poser tous à jour`, options, async t => {
    await t.clear();
    await tab(t, t.page, 'Fichier de la suite');
    await t.page.waitForFunction(() => document.querySelectorAll('#bp-insert .bp-row-line').length === 6);
    await t.shot(`apps-liste-${name}`);
    await t.page.getByLabel('App', { exact: true }).selectOption('publipostage');
    assert.equal(await t.page.locator('#bp-insert .bp-row-line').count(), 2);
    // Un titre long prend la place que le sous-titre laisse : il n'est coupé que si la ligne est pleine.
    const { title, sub, line } = await t.page.locator('#bp-insert .bp-row-line').first().evaluate(n => { n.querySelector('.bp-row-title > span').textContent = 'Nombre de lignes par type de prestation souhaitée et par statut, année après année, service par service, avec tous les partenaires'; n.querySelector('small').textContent = 'Rapport'; const w = x => x.getBoundingClientRect().width; return { title: w(n.querySelector('.bp-row-title')), sub: w(n.querySelector('small')), line: w(n) }; });
    if ((options.width ?? 1280) > 760) assert.ok(line - title - sub < 110, JSON.stringify({ title, sub, line }));
    await t.page.getByLabel('App', { exact: true }).selectOption('');
    await t.page.locator('#bp-insert input[type="search"]').fill('zzz');
    assert.match(await t.page.locator('#bp-insert .bp-rows').innerText(), /\S/);
    await t.page.locator('#bp-insert input[type="search"]').fill('');
    for (const box of await t.page.locator('#bp-insert .bp-row-line input').all()) await box.check();
    await t.page.click('#bp-insert .pp-modal-primary');
    await t.page.waitForFunction(() => document.querySelectorAll('.bp-card-live').length >= 4);
    assert.equal(await t.count('card'), 6);
    const all = await t.page.locator('.bp-world, .bp-stage').first().innerText();
    for (const re of [/3 tâches/, /Réunion|Visite|Déjeuner|Point/, /3 réponses/, /12 graphiques/, /Modifié/]) assert.match(all, re);
    await t.shot(`apps-cartes-${name}`);
  });
  test('apps : un projet pose ses tâches par statut, un agenda ses événements, un formulaire ses réponses en notes ; une annulation par geste', async t => {
    await t.clear();
    const f = t.page;
    await placeFile(t, f, 'Accueil : les tâches');
    await content(t, f, 'Les tâches, par statut');
    assert.deepEqual([await count(f, 'card'), await count(f, 'frame')], [4, 3]);
    await t.page.keyboard.press('Control+z');
    assert.deepEqual([await count(f, 'card'), await count(f, 'frame')], [1, 0]);
    await placeFile(t, f, 'Agenda des arrivées');
    await content(t, f, /Les événements à venir \(3\)/);
    assert.equal(await count(f, 'card'), 5);
    await placeFile(t, f, 'Votre avis');
    await content(t, f, 'Que peut-on améliorer ?');
    assert.equal(await count(f, 'note'), 2, 'la réponse vide n\'a pas de note');
    await t.shot('apps-contenu');
    await placeFile(t, f, 'Votre avis');
    await content(t, f, 'Le lien pour répondre');
    assert.ok(await f.locator('.bp-node', { hasText: 'example.org' }).count());
  });
  test('apps seule : un graphique et une page remplie se montrent grisés, avec leur raison', async t => {
    await t.clear();
    const f = t.page;
    await tab(t, f, 'Graphique');
    assert.equal(await f.locator('#bp-insert .bp-row-line input:not([disabled])').count(), 2, 'seules les pages entières se posent : leurs chiffres et leurs tableaux n\'ont pas besoin de l\'extension');
    assert.match(await f.locator('#bp-insert').innerText(), /demandent une extension/);
    await t.shot('graphique-seule');
    await placeFile(t, f, 'Lettre de bienvenue');
    await f.click('.bp-context [data-id="content"]');
    const item = f.getByRole('menuitem', { name: /Image d'une page remplie/ });
    assert.equal(await item.getAttribute('aria-disabled'), 'true');
    assert.equal(await f.evaluate(() => typeof window.echarts), 'undefined');
  });
  for (const [name, options] of [['clair', {}], ['700 x 400 sombre', { width: 700, height: 400, theme: 'dark' }]]) test(`apps dans la suite ${name} : ajouter l'extension, dessiner les graphiques d'un rapport, les exporter`, options, async t => {
    const { frame: f, calls } = await suite(t, { extension: false });
    await tab(t, f, 'Graphique');
    await f.click('#bp-insert [data-id="extension"]');
    await t.page.waitForTimeout(150);
    assert.ok(calls.some(c => c.nom === 'installer' && c.args.extension === 'graphique'));
    await tab(t, f, 'Graphique');
    assert.equal(await f.locator('#bp-insert .bp-row-line input:not([disabled])').count(), 7, 'deux pages entières et cinq graphiques ; un compteur ne se pose pas à part');
    await t.shot(`graphique-liste-${name}`);
    for (const box of (await f.locator('#bp-insert .bp-row-line input:not([disabled])').all()).slice(2, 4)) await box.check();
    await f.click('#bp-insert .pp-modal-primary');
    await f.waitForFunction(() => document.querySelectorAll('.bp-chart .bp-poster img').length === 2);
    await t.page.waitForTimeout(200);
    await t.shot(`graphiques-${name}`);
    // Aucun dessin en boucle : l'image reste la même tant que rien ne change.
    const src = await f.locator('.bp-chart img').first().getAttribute('src');
    await t.page.waitForTimeout(400);
    assert.equal(await f.locator('.bp-chart img').first().getAttribute('src'), src);
    if (name !== 'clair') return;
    await f.click('[data-id="name"]');
    await f.getByRole('menuitem', { name: 'Exporter', exact: true }).click();
    const [file] = await Promise.all([t.page.waitForEvent('download'), f.getByRole('menuitem', { name: /SVG/ }).click()]);
    assert.equal((fs.readFileSync(await file.path(), 'utf8').match(/<image /g) ?? []).length, 2);
  });
  test('apps dans la suite : une page remplie par Publipostage+ devient une image', async t => {
    const { frame: f, calls } = await suite(t);
    await placeFile(t, f, 'Lettre de bienvenue');
    await content(t, f, /Image d'une page remplie/);
    await f.waitForSelector('#bp-page .bp-field:nth-child(2) select');
    await t.shot('page-remplie');
    await f.click('#bp-page .pp-modal-primary');
    await f.waitForSelector('.bp-node[data-type="image"] img');
    const { args } = calls.find(c => c.nom === 'fabriquer');
    assert.deepEqual([args.app, args.modele, args.format, args.lignes], ['publipostage', '1', 'png', [1]]);
  });
  test('apps dans la suite : les événements de Calendar+ se lisent, mais ne s\'écrivent pas d\'ici', async t => {
    const { frame: f } = await suite(t);
    await placeFile(t, f, 'Agenda des arrivées');
    await content(t, f, /Tous les événements/);
    await f.locator('.bp-node[data-type="card"]', { hasText: 'Visite des locaux' }).last().dblclick();
    await f.waitForSelector('#bp-record .bp-fixed');
    assert.match(await f.locator('#bp-record').innerText(), /seule Calendar\+ écrit dans ses données/);
    assert.equal(await f.locator('#bp-record .pp-modal-primary').isVisible(), false);
  });
};
module.exports.suite = suite;
module.exports.tab = tab;
