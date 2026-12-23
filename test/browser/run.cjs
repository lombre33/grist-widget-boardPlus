// L'app dans Chromium, à la vraie souris et au vrai clavier, sur la démonstration en mémoire. `node test/browser/run.cjs [mot]` ne joue que les essais dont le nom contient le mot (« a|b » : l'un ou l'autre).
// SHOTS=1 garde des captures dans test/browser/captures/ ; SCALE=2 les double. BROWSER=firefox ou webkit change de navigateur. COVER=1 dit quelles fonctions aucun essai n'a jouées (couverture.cjs).
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ENGINE = process.env.BROWSER ?? 'chromium'; // chromium, firefox ou webkit (le moteur de Safari) ; sh test/browser/autres.sh les joue dans l'image officielle de Playwright
const engine = require('playwright')[ENGINE];
const serve = require('./serve.cjs');
const screen = require('./ecran.cjs');
const cover = require('./couverture.cjs');

const only = (process.argv[2] ?? '').split('|'); // plusieurs mots : « design|maquette »
const shots = path.join(__dirname, 'captures');
const tests = [];
const test = (name, options, fn) => tests.push({ name, options: fn ? options : {}, fn: fn ?? options });

// L'app expose son état aux essais seulement ici : la page est servie telle quelle, on retrouve l'objet par la page de test.
async function open(browser, base, { width = 1280, height = 760, theme = 'light', lang = 'fr-FR', hash = '', gfs = null, reader = false, touch = false } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: Number(process.env.SCALE) || 1, locale: lang, colorScheme: theme, acceptDownloads: true, hasTouch: touch });
  await context.route('https://docs.getgrist.com/**', r => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await screen.lend(context);
  const page = await context.newPage();
  await cover.start(page);
  const errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  // Firefox commente les réglages d'un cadre qu'il ne connaît pas et les pages factices posées à la place des vrais sites ; WebKit ignore un réglage de cadre, et refuse la feuille de style que Playwright glisse pour une capture.
  const chatter = { firefox: /Skipping unsupported feature name|Loading failed for the <script> with source “https:\/\/docs\.getgrist|downloadable font: glyf|(Quirks Mode|character encoding of the document|Layout was forced before).*https:\/\//, webkit: /'allow-presentation' is an invalid sandbox flag|Refused to apply a stylesheet because its hash/ };
  // Chromium annonce lui-même le script qu'il a refusé dans l'aperçu fermé d'une page : c'est ce qu'on veut.
  page.on('console', m => { if (chatter[ENGINE]?.test(m.text())) return; if (/^Blocked script execution in 'https:\/\/example\.org/.test(m.text())) return; if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
  // Firefox vide le presse-papiers d'un collage fabriqué par un script : l'essai le lui rend. Le vrai Ctrl+C, Ctrl+V a son propre essai.
  if (ENGINE === 'firefox') await page.addInitScript(() => { window.ClipboardEvent = function (type, init) { return Object.defineProperty(new Event(type, init), 'clipboardData', { value: init.clipboardData }); }; });
  if (gfs) await page.addInitScript(host, { lang: lang.slice(0, 2), extensions: gfs, reader });
  await page.goto(`${base}/${gfs ? '?gfs=0' : ''}${hash}`);
  await page.waitForSelector(hash === '#home' ? '.bp-board' : '.bp-node');
  await page.waitForTimeout(350);
  const t = {
    page, errors, context,
    // L'écran et le tableau disent la même chose (ecran.cjs) ; joué aussi à la fin de chaque essai.
    async check(when = '') { assert.deepEqual(await screen.faults(page), [], `écran ${when}`); },
    count: type => page.locator(`.bp-node[data-type="${type}"]`).count(),
    tool: id => page.click(`[data-id="tool-${id}"]`),
    // Un coin vide du tableau, à droite du dessin de départ.
    async clear() { await page.keyboard.press('Control+a'); await page.keyboard.press('Delete'); await page.waitForTimeout(60); },
    async drag(from, to, { steps = 8 } = {}) { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(...to, { steps }); await page.mouse.up(); await page.waitForTimeout(40); },
    // Quitter le plein écran prend un instant dans Firefox et WebKit : on attend le compte, sans l'exiger tout de suite.
    async only(sel, n) { for (let i = 0; i < 40 && await page.locator(sel).count() !== n; i++) await page.waitForTimeout(50); assert.equal(await page.locator(sel).count(), n, sel); },
    // Un dessin refait pendant la mesure n'a pas de place : on mesure le suivant.
    box: async (sel, n = 0) => { let b = null; for (let i = 0; i < 5 && !b; i++) { b = await page.locator(sel).nth(n).boundingBox(); if (!b) await page.waitForTimeout(40); } return { ...b, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }; },
    async shot(name) { if (!process.env.SHOTS) return; fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, `${name}.png`) }); },
  };
  return t;
}

// Une suite de théâtre : le cadre parent de l'app est remplacé par un objet qui répond au contrat (contexte, stockage, installation). `window.gfsPlay.extensions([...])` en allume ou en éteint ; `answers` répond à un appel à la place d'un vide.
function host({ lang, extensions, reader }) {
  const port = new MessageChannel().port1;
  const send = data => setTimeout(() => window.dispatchEvent(new MessageEvent('message', { source: port, data: { gfs: 0, ...data } })));
  window.gfsPlay = { calls: [], told: {}, answers: {}, extensions: list => send({ type: 'evenement', nom: 'extensions', data: { extensions: list } }) };
  port.postMessage = message => {
    window.gfsPlay.calls.push(message.nom);
    window.gfsPlay.told[message.nom] = message.args;
    // `answers[nom]` : la réponse d'un essai, ou une promesse ; `{ code, message }` est un refus de GFS.
    const own = message.type === 'appel' && message.id !== undefined && window.gfsPlay.answers[message.nom];
    if (own) Promise.resolve(own(message.args)).then(data => send(data.code ? { type: 'erreur', id: message.id, ...data } : { type: 'reponse', id: message.id, data }));
    else if (message.type === 'appel' && message.id !== undefined) send({ type: 'reponse', id: message.id, data: message.nom === 'contexte' ? { langue: lang, extensions, stockage: {}, lectureSeule: reader } : null });
  };
  Object.defineProperty(window, 'parent', { configurable: true, get: () => port });
}

test('note : double-clic, écrire, Tab pour la suivante, annuler', async t => {
  await t.clear();
  await t.page.mouse.dblclick(500, 300);
  await t.page.keyboard.type('Première');
  await t.page.keyboard.press('Tab');
  await t.page.keyboard.type('Seconde');
  await t.page.keyboard.press('Escape');
  assert.equal(await t.count('note'), 2);
  assert.deepEqual(await t.page.locator('.bp-node[data-type="note"] .bp-text').allTextContents(), ['Première', 'Seconde']);
  await t.page.keyboard.press('Control+z');
  assert.equal(await t.count('note'), 1);
  await t.page.keyboard.press('Control+Shift+z');
  assert.equal(await t.count('note'), 2);
});
test('déplacer, dupliquer, supprimer', async t => {
  await t.clear();
  await t.page.keyboard.press('n');
  await t.page.mouse.click(500, 300);
  await t.page.keyboard.type('A');
  await t.page.keyboard.press('Escape');
  const a = await t.box('.bp-node[data-type="note"]');
  await t.drag([a.cx, a.cy], [a.cx + 200, a.cy + 60]);
  const b = await t.box('.bp-node[data-type="note"]');
  assert.ok(Math.abs(b.x - a.x - 200) < 8 && Math.abs(b.y - a.y - 60) < 8, 'la note suit la souris');
  await t.page.keyboard.press('Control+d');
  assert.equal(await t.count('note'), 2);
  await t.page.keyboard.press('Delete');
  assert.equal(await t.count('note'), 1);
});
test('le vrai presse-papiers : Ctrl+C, Ctrl+V, Ctrl+X, et le texte collé dans une note', async t => {
  await t.clear();
  await t.page.keyboard.press('n');
  await t.page.mouse.click(500, 300);
  await t.page.keyboard.type('Copie');
  await t.page.keyboard.press('Escape');
  await t.page.keyboard.press('Control+c');
  await t.page.keyboard.press('Control+v');
  await t.page.waitForFunction(() => document.querySelectorAll('.bp-node[data-type="note"]').length === 2);
  await t.page.keyboard.press('Control+x');
  await t.page.waitForFunction(() => document.querySelectorAll('.bp-node[data-type="note"]').length === 1);
  await t.page.keyboard.press('Control+v');
  await t.page.waitForFunction(() => document.querySelectorAll('.bp-node[data-type="note"]').length === 2);
  assert.deepEqual(await t.page.locator('.bp-node[data-type="note"] .bp-text').allTextContents(), ['Copie', 'Copie']);
  await t.page.keyboard.press('Enter');
  await t.page.keyboard.press('Control+a');
  await t.page.keyboard.press('Control+c');
  await t.page.keyboard.press('End');
  await t.page.keyboard.press('Control+v');
  await t.page.keyboard.press('Escape');
  assert.ok((await t.page.locator('.bp-node[data-type="note"] .bp-text').allTextContents()).includes('CopieCopie'), 'le texte se colle dans la note');
});
test('forme tirée, connecteur par une ancre, lâché dans le vide : une note reliée', async t => {
  await t.clear();
  await t.tool('shape');
  await t.page.keyboard.press('Escape');
  await t.page.keyboard.press('r');
  await t.drag([300, 250], [460, 350]);
  await t.page.keyboard.type('Début');
  await t.page.keyboard.press('Escape');
  const s = await t.box('.bp-anchor-e');
  await t.drag([s.cx, s.cy], [760, 300]);
  await t.page.keyboard.type('Suite');
  await t.page.keyboard.press('Escape');
  assert.equal(await t.count('line'), 1);
  assert.equal(await t.count('note'), 1);
  const s2 = await t.box('.bp-anchor-s');
  await t.page.mouse.click(s2.cx, s2.cy);
  await t.page.keyboard.press('Escape');
  assert.equal(await t.count('line'), 2);
  await t.shot('connecteurs');
});
test('relier deux éléments avec l\'outil, puis déplacer : le connecteur suit', async t => {
  await t.clear();
  for (const [x, y] of [[350, 250], [800, 450]]) { await t.page.keyboard.press('n'); await t.page.mouse.click(x, y); await t.page.keyboard.type('x'); await t.page.keyboard.press('Escape'); }
  await t.page.keyboard.press('Escape');
  await t.page.keyboard.press('l');
  await t.drag([350, 250], [800, 450]);
  assert.equal(await t.count('line'), 1);
  const d = () => t.page.locator('.bp-line-path').getAttribute('d');
  const before = await d();
  await t.page.keyboard.press('Escape');
  await t.drag([800, 420], [900, 300]);
  assert.notEqual(await d(), before);
});
test('lasso, grouper, aligner', async t => {
  await t.clear();
  await t.page.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', 'un\ndeux\ntrois\nquatre'); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
  await t.page.waitForTimeout(500);
  assert.equal(await t.count('note'), 4);
  await t.page.keyboard.press('Escape');
  await t.drag([120, 90], [1150, 600]);
  assert.equal(await t.page.locator('.bp-selected').count(), 4);
  await t.page.keyboard.press('Control+g');
  await t.page.keyboard.press('Escape');
  const one = await t.box('.bp-node[data-type="note"]');
  await t.page.mouse.click(one.cx, one.cy);
  assert.equal(await t.page.locator('.bp-selected').count(), 4, 'un clic choisit le groupe');
  await t.page.click('[data-id="arrange"]');
  await t.shot('ranger');
  await t.page.getByRole('button', { name: 'En haut', exact: true }).click();
  const tops = new Set((await t.page.locator('.bp-node[data-type="note"]').evaluateAll(l => l.map(n => Math.round(n.getBoundingClientRect().top)))));
  assert.equal(tops.size, 1);
});
test('déplacer un cadre emporte ce qu\'il contient', async t => {
  const f = await t.box('.bp-frame-title');
  const before = await t.box('.bp-node[data-type="note"]');
  await t.drag([f.x + 12, f.cy], [f.x + 72, f.cy + 40]);
  const after = await t.box('.bp-node[data-type="note"]');
  assert.ok(Math.abs(after.x - before.x - 60) < 6 && Math.abs(after.y - before.y - 40) < 6);
});
test('crayon, surligneur, gomme', async t => {
  await t.clear();
  await t.page.keyboard.press('p');
  await t.drag([300, 300], [500, 400]);
  await t.drag([320, 420], [520, 320]);
  await t.page.keyboard.press('m');
  await t.drag([300, 480], [600, 480]);
  assert.equal(await t.count('pen'), 3);
  await t.shot('dessin');
  await t.page.keyboard.press('e');
  await t.drag([330, 470], [340, 490]);
  assert.equal(await t.count('pen'), 2);
});
test('couleur, gras et taille par la barre de sélection', async t => {
  const n = await t.box('.bp-node[data-type="note"]');
  await t.page.mouse.click(n.cx, n.cy);
  await t.shot('selection');
  await t.page.click('[data-id="color"]');
  await t.page.getByRole('button', { name: 'Violet' }).click();
  assert.equal(await t.page.locator('.bp-selected').getAttribute('data-color'), 'purple');
  await t.page.click('[data-id="bold"]');
  assert.equal(await t.page.locator('.bp-selected .bp-text').evaluate(e => e.style.fontWeight), '700');
  await t.page.click('[data-id="size"]');
  await t.shot('taille');
  await t.page.getByRole('button', { name: '12', exact: true }).click();
  assert.equal(await t.page.locator('.bp-selected .bp-text').evaluate(e => e.style.fontSize), '12px');
});
test('notes en tâches : des lignes dans la table, des cartes sur le tableau', async t => {
  const n = await t.box('.bp-node[data-type="note"]');
  await t.page.mouse.click(n.cx, n.cy);
  const cards = await t.count('card');
  await t.page.click('[data-id="tasks"]');
  await t.page.waitForSelector('#bp-tasks .bp-field');
  await t.shot('taches');
  await t.page.click('#bp-tasks .pp-modal-primary');
  await t.page.waitForTimeout(300);
  assert.equal(await t.count('card'), cards + 1);
  assert.match(await t.page.locator('.bp-selected').innerText(), /À faire/);
});
test('changer le statut d\'une tâche depuis sa carte', async t => {
  const p = await t.box('.bp-pill');
  await t.page.mouse.click(p.cx, p.cy);
  await t.page.getByRole('menuitemcheckbox', { name: 'Terminé' }).click();
  await t.page.waitForTimeout(200);
  assert.equal(await t.page.locator('.bp-pill').first().innerText(), 'Terminé');
});
test('insérer des personnes ; les fichiers sont grisés hors de la suite, avec la raison', async t => {
  const cards = await t.count('card');
  await t.page.keyboard.press('i');
  await t.page.waitForSelector('#bp-insert');
  assert.equal(await t.page.locator('.bp-insert-main .bp-btn[aria-disabled="true"]').count(), 1);
  await t.page.getByRole('tab', { name: 'Personnes' }).click();
  await t.page.waitForSelector('.bp-row-line');
  await t.shot('inserer');
  for (const n of [0, 1]) await t.page.locator('.bp-row-line input').nth(n).check();
  await t.page.click('#bp-insert .pp-modal-primary');
  await t.page.waitForTimeout(200);
  assert.equal(await t.count('card'), cards + 2);
});
test('vote : lancer, voter, terminer, résultats', async t => {
  await t.page.click('[data-id="workshop"]');
  await t.shot('atelier');
  await t.page.getByRole('menuitem', { name: 'Lancer un vote' }).click();
  await t.page.getByRole('button', { name: '3 voix' }).click();
  await t.page.waitForSelector('.bp-banner .bp-btn');
  const n = await t.box('.bp-node[data-type="note"]', 1);
  await t.page.mouse.click(n.cx, n.cy);
  await t.page.waitForTimeout(150);
  assert.match(await t.page.locator('.bp-banner').innerText(), /il vous reste 2/);
  assert.equal(await t.page.locator('.bp-votes-mine').count(), 1);
  await t.shot('vote');
  await t.page.click('[data-id="endvote"]');
  await t.page.waitForSelector('.bp-results li');
  assert.equal(await t.page.locator('.bp-results li').count(), 1);
  await t.shot('resultats');
});
test('commentaire : écrire, répondre, résoudre', async t => {
  const n = await t.box('.bp-node[data-type="note"]');
  await t.page.keyboard.press('c');
  await t.page.mouse.click(n.cx, n.cy);
  await t.page.keyboard.type('À revoir ensemble');
  await t.page.keyboard.press('Enter');
  await t.page.waitForSelector('.bp-pin');
  await t.page.click('.bp-pin');
  await t.page.locator('.bp-thread textarea').fill('D\'accord');
  await t.page.keyboard.press('Enter');
  await t.page.waitForTimeout(150);
  assert.equal(await t.page.locator('.bp-message').count(), 2);
  await t.shot('commentaire');
  await t.page.getByRole('button', { name: 'Marquer comme résolu' }).click();
  await t.page.waitForTimeout(150);
  assert.equal(await t.page.locator('.bp-pin').count(), 0);
});
test('minuteur et réaction', async t => {
  await t.page.click('[data-id="workshop"]');
  await t.page.getByRole('menuitem', { name: '5 minutes', exact: true }).click();
  await t.page.waitForSelector('.bp-timer');
  assert.match(await t.page.locator('.bp-timer').innerText(), /[45]:\d\d/);
  await t.page.click('[data-id="react"]');
  await t.page.locator('.bp-emojis button').first().click();
  assert.equal(await t.page.locator('.bp-burst').count(), 1);
});
test('présenter : un cadre par écran, au clavier', async t => {
  await t.page.click('[data-id="present"]');
  await t.page.waitForTimeout(500);
  assert.match(await t.page.locator('.bp-present-count').innerText(), /1 \/ 3/);
  await t.shot('presenter');
  await t.page.keyboard.press('ArrowRight');
  assert.match(await t.page.locator('.bp-present-count').innerText(), /2 \/ 3/);
  await t.page.keyboard.press('Escape');
  await t.page.waitForTimeout(100);
  assert.equal(await t.page.locator('.bp-present').isVisible(), false, 'la barre de présentation part avec elle');
  assert.equal(await t.page.locator('.bp-top').isVisible(), true);
});
// Pose une activité par la fenêtre, comme une personne.
async function activity(t, kind, question, { options = [], right = null, set = null } = {}) {
  await t.page.keyboard.press('Escape');
  await t.page.keyboard.press('q');
  await t.page.waitForSelector('#bp-activity .bp-tab');
  await t.page.click(`#bp-activity [data-kind="${kind}"]`);
  await t.page.locator('#bp-activity textarea').fill(question);
  for (const [i, text] of options.entries()) await t.page.locator('.bp-act-option input[type="text"]').nth(i).fill(text);
  if (right !== null) await t.page.locator('.bp-act-option input[type="checkbox"]').nth(right).check();
  if (set) await set(t.page);
  await t.page.click('#bp-activity .pp-modal-primary');
  await t.page.keyboard.press('Escape');
  await t.page.waitForTimeout(80);
}
test('sondage : préparer, lancer, répondre au clavier et à la souris, changer d\'avis, terminer', async t => {
  await t.clear();
  await t.page.keyboard.press('q');
  assert.equal(await t.page.locator('#bp-activity .pp-modal-primary').isDisabled(), true, 'incomplet : grisé');
  assert.match(await t.page.locator('.bp-act-why').innerText(), /texte/);
  await t.page.keyboard.press('Escape');
  await activity(t, 'poll', 'On y va ?', { options: ['Oui', 'Non', ''] });
  assert.equal(await t.page.locator('.bp-act-row').count(), 2, 'la réponse vide est laissée de côté');
  await t.page.click('[data-id="launch"]');
  await t.page.locator('button.bp-act-row').first().click();
  assert.match(await t.page.locator('.bp-act-num').first().innerText(), /1 · 100 %/);
  await t.page.locator('button.bp-act-row').nth(1).focus();
  await t.page.keyboard.press('Space');
  await t.page.waitForTimeout(250);
  assert.match(await t.page.locator('.bp-act-num').nth(1).innerText(), /1 · 100 %/);
  assert.match(await t.page.locator('.bp-act-num').first().innerText(), /^0 /);
  assert.equal(await t.page.locator('button.bp-act-row').nth(1).evaluate(b => b === document.activeElement), true, 'le clavier reste sur le bouton');
  assert.match(await t.page.locator('.bp-act-status').innerText(), /^1 participant$/);
  await t.shot('sondage');
  await t.page.click('[data-id="finish"]');
  await t.page.waitForSelector('.bp-act[data-phase="closed"]');
  assert.equal(await t.page.locator('button.bp-act-row').count(), 0);
  await t.page.keyboard.press('Control+z');
  assert.equal(await t.count('activity'), 0, 'annuler retire le sondage, pas son lancement');
  await t.page.keyboard.press('Control+Shift+z');
  assert.match(await t.page.locator('.bp-act-status').innerText(), /1 participant/);
});
test('sondage : déplacer, agrandir d\'un bloc, dupliquer sans les réponses, modifier', async t => {
  await t.clear();
  await activity(t, 'poll', 'Lequel ?', { options: ['A', 'B'] });
  await t.page.click('[data-id="launch"]');
  await t.page.locator('button.bp-act-row').first().click();
  await t.page.waitForTimeout(150);
  const a = await t.box('.bp-act');
  await t.drag([a.cx, a.y + 28], [a.cx + 120, a.y + 68]);
  const b = await t.box('.bp-act');
  assert.ok(Math.abs(b.x - a.x - 120) < 8, `suit la souris : ${a.x} ${b.x}`);
  await t.drag([b.x + b.width, b.y + b.height], [b.x + b.width * 1.4, b.y + b.height * 1.4]);
  const c = await t.box('.bp-act');
  assert.ok(c.width > b.width * 1.3 && Math.abs(c.width / c.height - b.width / b.height) < 0.02, 'sans se déformer');
  await t.page.keyboard.press('Control+d');
  assert.equal(await t.count('activity'), 2);
  assert.equal(await t.page.locator('.bp-act[data-phase="draft"]').count(), 1);
  await t.page.locator('.bp-context [data-id="edit"]').click();
  await t.page.locator('#bp-activity textarea').fill('Une question bien plus longue, qui prend plusieurs lignes et fait grandir la carte');
  await t.page.click('#bp-activity .pp-modal-primary');
  assert.match(await t.page.locator('.bp-selected .bp-act-question').innerText(), /plusieurs lignes/);
  const e = await t.box('.bp-selected .bp-act');
  assert.ok(e.height > c.height, 'la carte grandit avec son texte');
});
test('quiz : points, solution, classement', async t => {
  await t.clear();
  await activity(t, 'quiz', '2 + 2 ?', { options: ['3', '4', '5'], right: 1 });
  await t.page.click('[data-id="launch"]');
  await t.page.waitForSelector('.bp-act-clock');
  assert.match(await t.page.locator('.bp-act-clock').innerText(), /0:(20|19)/);
  await t.page.locator('button.bp-act-row').nth(1).click();
  await t.page.waitForTimeout(150);
  assert.equal(await t.page.locator('.bp-act-right').count(), 0, 'rien n\'est dit avant la fin');
  assert.equal(await t.page.locator('.bp-act-num').nth(1).innerText(), '');
  await t.page.locator('button.bp-act-row').first().click({ force: true });
  assert.equal(await t.page.locator('.bp-act-mine').count(), 1, 'une réponse de quiz ne se change pas');
  await t.shot('quiz');
  await t.page.click('[data-id="finish"]');
  await t.page.waitForSelector('.bp-act-right');
  assert.match(await t.page.locator('.bp-act-status').innerText(), /Bonne réponse, \+(9\d\d|1000)/);
  await t.page.keyboard.press('Escape');
  const q = await t.box('.bp-act');
  await t.drag([q.cx, q.y + 28], [q.cx - 260, q.y + 28]);
  await activity(t, 'ranking', 'En tête');
  assert.equal(await t.page.locator('.bp-act-rank').count(), 1);
  assert.match(await t.page.locator('.bp-act-rank').innerText(), /Camille/);
  await t.shot('classement');
});
test('quiz : le temps écoulé termine tout seul', async t => {
  await t.clear();
  await activity(t, 'quiz', 'Vite ?', { options: ['a', 'b'], right: 0 });
  await t.page.click('[data-id="launch"]');
  await t.page.waitForSelector('.bp-act[data-phase="open"]');
  await t.page.evaluate(() => { const now = Date.now; Date.now = () => now() + 21000; });
  await t.page.waitForSelector('.bp-act[data-phase="closed"]');
  assert.equal(await t.page.locator('.bp-act-right').count(), 1);
});
test('nuage et question ouverte : écrire, reprendre, poser en notes ; les notes choisies font un sondage', async t => {
  await t.clear();
  await activity(t, 'words', 'Un mot ?');
  await t.page.click('[data-id="launch"]');
  const w = t.page.locator('.bp-act-form input');
  await w.click();
  for (const word of ['calme', 'Élan', 'n']) { await t.page.keyboard.type(word); await t.page.keyboard.press('Enter'); await t.page.waitForTimeout(120); }
  assert.equal(await t.page.locator('.bp-act-word').count(), 3);
  assert.equal(await t.count('note'), 0, 'écrire « n » dans le champ ne pose pas de note');
  assert.equal(await w.isDisabled(), true);
  await t.shot('nuage');
  await t.page.click('[data-id="takeback"]');
  await t.page.waitForTimeout(120);
  assert.equal(await t.page.locator('.bp-act-word').count(), 2);
  const a = await t.box('.bp-act');
  await t.page.mouse.click(a.cx, a.y + 28);
  await t.page.locator('.bp-context [data-id="tonotes"]').click();
  assert.equal(await t.count('note'), 2);
  await t.page.locator('.bp-context [data-id="more"]').click();
  await t.page.getByRole('menuitem', { name: 'En faire un sondage' }).click();
  assert.equal(await t.page.locator('.bp-act-option').count(), 2);
  await t.shot('fenetre-sondage');
});
test('faire participer : une idée toute prête, rien d\'écrit n\'est remplacé, la barre de défilement ne touche aucun champ', { width: 700, height: 400 }, async t => {
  await t.page.keyboard.press('Escape');
  await t.page.keyboard.press('q');
  const idea = t.page.locator('#bp-activity [data-id="idea"]');
  await t.page.click('#bp-activity [data-kind="quiz"]');
  await idea.click();
  assert.equal(await t.page.locator('.bp-act-good input:checked').count(), 1, 'la bonne réponse vient avec l\'idée');
  assert.equal(await t.page.locator('#bp-activity .pp-modal-primary').isEnabled(), true);
  const first = await t.page.locator('.bp-act-ask').inputValue();
  await idea.click();
  assert.notEqual(await t.page.locator('.bp-act-ask').inputValue(), first);
  await t.page.click('#bp-activity [data-kind="poll"]');
  assert.equal(await t.page.locator('.bp-act-ask').inputValue(), '', 'l\'idée d\'un quiz ne suit pas dans un sondage');
  assert.equal(await t.page.locator('[data-name="secs"] input[value="0"]').isChecked(), true, 'ni ses 20 secondes');
  await t.page.click('#bp-activity [data-kind="quiz"]');
  await t.page.locator('.bp-act-option input[type="text"]').first().fill('Ma réponse');
  assert.equal(await idea.getAttribute('aria-disabled'), 'true');
  await idea.click({ force: true });
  assert.equal(await t.page.locator('.bp-act-option input[type="text"]').first().inputValue(), 'Ma réponse');
  for (const kind of ['poll', 'quiz', 'words', 'scale', 'open', 'ranking']) {
    await t.page.click(`#bp-activity [data-kind="${kind}"]`);
    await t.page.waitForTimeout(250);
    const seen = await t.page.evaluate(() => {
      const main = document.querySelector('.bp-act-edit');
      const edge = main.getBoundingClientRect().left + main.clientLeft + main.clientWidth;
      const scrolling = [...document.querySelectorAll('#bp-activity .pp-modal-body, #bp-activity .pp-modal-body *')].filter(e => e.tagName !== 'TEXTAREA' && ['auto', 'scroll'].includes(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1).map(e => e.className);
      return { apart: (([a, b]) => !b || a.bottom <= b.top || a.right <= b.left)([...main.children].map(e => e.getBoundingClientRect())), gap: edge - Math.max(...[...main.querySelectorAll('input, textarea, button, label')].map(e => e.getBoundingClientRect().right)), wide: main.scrollWidth - main.clientWidth, top: main.scrollTop, scrolling };
    });
    assert.ok(seen.gap >= 14, `${kind} : ${seen.gap} px entre les champs et la barre`);
    assert.equal(seen.apart, true, `${kind} : la carte et les réglages se recouvrent`);
    assert.equal(seen.wide, 0, kind);
    assert.equal(seen.top, 0, kind);
    assert.ok(seen.scrolling.every(c => c.includes('bp-act-edit')), `${kind} : ${seen.scrolling}`);
    await t.shot(`participer-700-${kind}`);
  }
});
test('échelle, et participer pendant la présentation', async t => {
  await t.clear();
  await activity(t, 'scale', 'La forme ?', { set: async p => { await p.locator('.bp-act-fields input').first().fill('Fatigué'); } });
  await t.page.click('[data-id="launch"]');
  const s = await t.box('.bp-act');
  await t.page.keyboard.press('Escape');
  await t.page.keyboard.press('f');
  await t.drag([s.x - 30, s.y - 20], [s.x + s.width + 30, s.y + s.height + 30]);
  await t.page.keyboard.press('Escape');
  await t.page.click('[data-id="present"]');
  await t.page.waitForTimeout(500);
  await t.page.locator('button.bp-act-step').nth(3).click();
  await t.page.waitForTimeout(150);
  assert.match(await t.page.locator('.bp-act-status').innerText(), /Moyenne 4 · 1 participant/);
  await t.shot('presenter-echelle');
  await t.page.click('[data-id="finish"]');
  await t.page.waitForSelector('.bp-act[data-phase="closed"]');
});
test('question ouverte : insérer, lire toutes les réponses, les effacer', async t => {
  await t.clear();
  await activity(t, 'open', 'Vos idées ?');
  await t.page.keyboard.press('i');
  await t.page.getByRole('tab', { name: 'Sondage ou quiz' }).click();
  await t.page.getByRole('button', { name: 'Préparer' }).click();
  await t.page.waitForSelector('#bp-activity .bp-tab');
  await t.page.keyboard.press('Escape');
  await t.page.click('[data-id="launch"]');
  await t.page.locator('.bp-act-form input').fill('Un café <b>');
  await t.page.click('[data-id="send"]');
  await t.page.waitForTimeout(150);
  assert.equal(await t.page.locator('.bp-act-entry').innerText(), 'Un café <b>');
  const a = await t.box('.bp-act');
  await t.page.mouse.click(a.cx, a.y + 28);
  await t.page.locator('.bp-context [data-id="answers"]').click();
  assert.equal(await t.page.locator('#bp-answers li').count(), 1);
  await t.shot('reponses');
  await t.page.click('#bp-answers .pp-modal-danger');
  await t.page.getByRole('button', { name: 'Effacer les réponses' }).last().click();
  await t.page.waitForSelector('.bp-act[data-phase="draft"]');
});
test('exporter en PNG, SVG, Board+ et Excalidraw, puis réimporter', async t => {
  const out = {};
  for (const name of ['Image PNG', 'Document PDF', 'Dessin SVG', 'Fichier Board+', 'Fichier Excalidraw']) {
    await t.page.click('[data-id="name"]');
    await t.page.getByRole('menuitem', { name: 'Exporter', exact: true }).click();
    const [d] = await Promise.all([t.page.waitForEvent('download'), t.page.getByRole('menuitem', { name }).click()]);
    out[name] = await d.path();
    assert.ok(fs.statSync(out[name]).size > 1500, name);
  }
  if (process.env.SHOTS) fs.copyFileSync(out['Image PNG'], path.join(shots, 'export.png'));
  if (process.env.SHOTS) fs.copyFileSync(out['Document PDF'], path.join(shots, 'export.pdf'));
  const notes = await t.count('note');
  for (const [name, as] of [['Fichier Board+', 'a.board.json'], ['Fichier Excalidraw', 'b.excalidraw']]) {
    await t.page.setInputFiles('input[type="file"]', { name: as, mimeType: 'application/json', buffer: fs.readFileSync(out[name]) });
    await t.page.waitForTimeout(400);
  }
  assert.equal(await t.count('note'), notes * 2, 'les notes du fichier Board+');
  assert.ok(await t.count('shape') >= 8 + notes, 'les notes d\'Excalidraw sont des rectangles');
});
test('coller une image', async t => {
  await t.page.setInputFiles('input[type="file"]', { name: 'x.jpg', mimeType: 'image/jpeg', buffer: fs.readFileSync(path.join(__dirname, '../../img/grist-factory-logo.jpg')) });
  await t.page.waitForSelector('.bp-node[data-type="image"] img');
  assert.equal(await t.count('image'), 1);
});
test('zoom au Ctrl + molette, garder le point sous la souris ; chercher', async t => {
  const a = await t.box('.bp-node[data-type="note"]');
  await t.page.mouse.move(a.x, a.y);
  await t.page.keyboard.down('Control');
  await t.page.mouse.wheel(0, -100);
  await t.page.keyboard.up('Control');
  await t.page.waitForTimeout(80);
  const b = await t.box('.bp-node[data-type="note"]');
  assert.ok(b.width > a.width * 1.2 && Math.abs(b.x - a.x) < 2 && Math.abs(b.y - a.y) < 2);
  await t.page.keyboard.press('Control+f');
  await t.page.keyboard.type('badge et');
  await t.page.keyboard.press('Enter');
  assert.equal(await t.page.locator('.bp-selected').count(), 1);
});
test('accueil : un modèle crée un tableau, un tableau vide où rien n\'est fait ne laisse rien', { hash: '#home' }, async t => {
  await t.shot('accueil');
  await t.page.click('[data-id="new"]');
  await t.page.waitForSelector('.bp-hint', { state: 'visible' });
  await t.shot('vide');
  await t.page.click('[data-id="home"]');
  await t.page.waitForSelector('.bp-board');
  assert.equal(await t.page.locator('.bp-board').count(), 1);
  await t.page.getByRole('button', { name: /Rétrospective/ }).click();
  await t.page.waitForSelector('.bp-node[data-type="frame"]');
  await t.page.waitForTimeout(400);
  await t.shot('modele');
  await t.page.click('[data-id="home"]');
  await t.page.waitForSelector('.bp-board');
  assert.equal(await t.page.locator('.bp-board').count(), 2);
});
for (const [name, options] of [['700 x 400', { width: 700, height: 400 }], ['700 x 400 sombre anglais', { width: 700, height: 400, theme: 'dark', lang: 'en-US' }], ['sombre', { theme: 'dark' }]]) {
  test(`panneau ${name} : rien ne dépasse`, options, async t => {
    const n = await t.box('.bp-node[data-type="note"]');
    await t.page.mouse.click(n.cx, n.cy);
    await t.page.waitForTimeout(100);
    await t.shot(`panneau-${name.replace(/\W+/g, '-')}`);
    const { width, height } = t.page.viewportSize();
    for (const sel of ['.bp-top-left', '.bp-top-right', '.bp-toolbar', '.bp-context', '.bp-zoom']) { const b = await t.box(sel); assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= width + 0.5 && b.y + b.height <= height + 0.5, `${sel} dépasse : ${JSON.stringify(b)}`); }
    const [l, r] = [await t.box('.bp-top-left'), await t.box('.bp-top-right')];
    assert.ok(l.x + l.width <= r.x + 0.5, 'les deux barres du haut se recouvrent');
    await t.page.keyboard.press('?');
    await t.page.waitForSelector('#bp-help');
    await t.shot(`aide-${name.replace(/\W+/g, '-')}`);
    await t.page.keyboard.press('Escape');
    await t.page.keyboard.press('q');
    await t.page.click('#bp-activity [data-kind="quiz"]');
    await t.shot(`fenetre-quiz-${name.replace(/\W+/g, '-')}`);
    const w = await t.box('#bp-activity .pp-modal-primary');
    assert.ok(w.x + w.width <= width && w.y + w.height <= height, 'le bouton de la fenêtre dépasse');
  });
}

require('./design.cjs')(test);
require('./cartes.cjs')(test);
require('./videos.cjs')(test);
require('./fiches.cjs')(test);
require('./apps.cjs')(test);
require('./rapport.cjs')(test);
require('./fabriquer.cjs')(test);
require('./plier.cjs')(test);
require('./cacher.cjs')(test);
require('./pdf.cjs')(test);
require('./versions.cjs')(test);
require('./composants.cjs')(test);
require('./ux.cjs')(test);
require('./calendrier.cjs')(test);
require('./demande.cjs')(test);
require('./joindre.cjs')(test);
require('./acces.cjs')(test);
require('./pdfin.cjs')(test);
require('./croisements.cjs')(test);
require('./traversees.cjs')(test);
require('./reglages.cjs')(test);
require('./boutons.cjs')(test);
require('./fonctions.cjs')(test);

(async () => {
  const server = await serve();
  // Dans Firefox, les pages d'un même navigateur se disputent la souris et le clavier : à chaque file le sien.
  const browsers = await Promise.all(Array.from({ length: Number(process.env.WORKERS) || 4 }, () => engine.launch()));
  const base = `http://localhost:${server.address().port}`;
  const failed = [];
  const wanted = tests.filter(x => only.some(word => x.name.includes(word)));
  const queue = wanted.filter(x => !x.options.engines || x.options.engines.includes(ENGINE));
  for (const x of wanted) if (!queue.includes(x)) process.stdout.write(`hors ${ENGINE} : ${x.name}\n`); // dit, jamais tu
  const total = queue.length;
  const worker = async browser => {
    for (let x = queue.shift(); x; x = queue.shift()) {
      let t;
      try { t = await open(browser, base, x.options); } catch (error) { failed.push(x.name); process.stdout.write(`RATÉ ${x.name}\n     ne s'ouvre pas : ${error.message.slice(0, 600)}\n`); continue; }
      t.page.setDefaultTimeout(5000);
      try { await x.fn(t); assert.deepEqual(t.errors, [], 'erreurs dans la page'); await t.check('à la fin'); process.stdout.write(`ok   ${x.name}\n`); } catch (error) {
        failed.push(x.name);
        process.stdout.write(`RATÉ ${x.name}\n     ${String(error.stack).split('\n').slice(0, 14).join('\n     ')}\n${t.errors.slice(0, 2).join('\n').slice(0, 3000)}\n`);
        fs.mkdirSync(shots, { recursive: true });
        await t.page.screenshot({ path: path.join(shots, 'rate.png') }).catch(() => {});
      }
      await cover.stop(t.page);
      await t.context.close();
    }
  };
  await Promise.all(browsers.map(worker));
  await Promise.all(browsers.map(b => b.close()));
  server.close();
  cover.report();
  process.stdout.write(`${total - failed.length} sur ${total}\n`);
  process.exit(failed.length ? 1 : 0);
})();
