// Les cinq apps de la suite vues du tableau : leurs fichiers, ce que chacun a à dire, ce qu'il pose, et ce qui ne doit pas tomber quand une table manque, change de nom ou porte n'importe quoi.
import test from 'node:test';
import assert from 'node:assert/strict';
import { agendaFacts, answersOf, appOf, APPS, chartBox, chartLink, chartsOf, chartSource, eventsOf, filesOf, formFacts, layAnswers, layCharts, matches, ownerOf, projectFacts, readForm, reportRow } from '../js/core/apps.js';
import { viewOf } from '../js/core/cards.js';
import { groupings, groupRows, layGroups } from '../js/core/record.js';
import { nextTime } from '../js/core/repeat.js';
import { AppData } from '../js/grist/apps.js';
import { CardData } from '../js/grist/cards.js';
import { createMemoryPort } from '../js/grist/memory.js';
import { FORMES_DESSINEES, lireRapport } from '../kit/js/graphique/index.js';

const at = iso => Date.parse(iso) / 1000;
const NOW = at('2026-12-23T09:00:00Z');
const col = (id, type, more = {}) => { const [base, ...arg] = type.split(':'); return { id, label: id, type, base, refTable: base.startsWith('Ref') ? arg[0] : null, visible: null, isFormula: false, choices: [], choiceOptions: {}, ...more }; };
const TASKS = { id: 'Tasks', ref: 1, columns: [col('Title', 'Text'), col('Status', 'Choice', { choices: ['À faire', 'En cours', 'Terminé'], choiceOptions: { Terminé: { fillColor: '#C4FFCC' } } }), col('Who', 'Ref:People', { visible: 'Name' }), col('Due', 'Date'), col('Load', 'Numeric'), col('Tags', 'ChoiceList'), col('Done', 'Bool')] };
const COLS = { title: 'Title', status: 'Status', person: 'Who', due: 'Due' };
const ROWS = [
  { id: 1, Title: 'Livret', Status: 'À faire', Who: 1, Due: at('2026-12-01T00:00:00Z'), Load: 3, Tags: ['L', 'a', 'b'], Done: false },
  { id: 2, Title: 'Badges', Status: 'Terminé', Who: 2, Due: at('2026-12-01T00:00:00Z'), Load: 1.5, Tags: null, Done: true },
  { id: 3, Title: 'Binômes', Status: 'En cours', Who: 0, Due: at('2026-12-23T00:00:00Z'), Load: null, Tags: ['L'], Done: null },
  { id: 4, Title: 'Visite', Status: '', Who: 1, Due: null, Load: ['E', 'ValueError'], Tags: 'x', Done: false },
];
const REFS = new Map([['People', new Map([['Name', new Map([[1, 'Camille'], [2, 'Noah']])]])]]);
const EVENTS = { id: 'Calendrier_Events', ref: 5, columns: [col('Agenda', 'Ref:Calendrier_Agendas'), col('Title', 'Text'), col('Start', 'DateTime:Europe/Paris'), col('End', 'DateTime:Europe/Paris'), col('Repeat', 'Text'), col('RepeatUntil', 'Date')] };
const event = (id, Title, start, more = {}) => ({ id, Agenda: 1, Title, Start: at(start), End: at(start) + 3600, Repeat: '', RepeatUntil: null, ...more });

test('les fichiers d\'une app : noms anglais ou français, type par défaut, réglages cachés, du plus récent au plus ancien', () => {
  const app = appOf('publipostage');
  const files = filesOf(app, [{ id: 1, Name: 'Lettre', TemplateType: '', ModifiedAt: 10 }, { id: 2, Nom: 'Grille', TypeModele: 'grille', DateModif: 30, ModifiePar: 'Camille' }, { id: 3, Name: 'x', TemplateType: 'reglages', ModifiedAt: 99 }]);
  assert.deepEqual(files, [{ app: 'publipostage', id: '2', type: 'grille', name: 'Grille', at: 30, by: 'Camille' }, { app: 'publipostage', id: '1', type: 'document', name: 'Lettre', at: 10, by: '' }]);
  assert.ok(matches(files[0], 'GRI')); assert.ok(matches(files[0], 'camille')); assert.ok(!matches(files[0], 'lettre'));
  for (const a of APPS) { assert.deepEqual(filesOf(a, null), []); assert.equal(filesOf(a, [{ id: 9 }])[0].type, a.base); assert.equal(ownerOf(a.tables[0]).id, a.id); }
  assert.equal(ownerOf('Tasks'), null); assert.equal(ownerOf('BIlan'), null);
});
test('un projet : où il en est, en retard seulement ce qui n\'est pas fini', () => {
  const f = projectFacts(ROWS, TASKS, COLS, REFS, NOW);
  assert.deepEqual([f.total, f.done, f.late], [4, 1, 1]);
  assert.deepEqual(f.parts.map(p => [p.label, p.n, p.fill]), [['À faire', 1, null], ['En cours', 1, null], ['Terminé', 1, '#C4FFCC'], ['', 1, null]]);
  assert.deepEqual(projectFacts([], TASKS, { title: 'Title' }, REFS, NOW).parts, []);
});
test('un agenda : le sien seulement, sans la corbeille, les répétitions à leur prochaine date', () => {
  const rows = [event(1, 'Passé', '2026-12-01T09:00:00Z'), event(2, 'Demain', '2026-12-24T09:00:00Z'), event(3, 'Ailleurs', '2026-12-24T09:00:00Z', { Agenda: 2 }), event(4, 'Jeté', '2026-12-24T10:00:00Z', { DeletedAt: 5 }),
    event(5, 'Hebdo', '2026-09-01T08:00:00Z', { Repeat: 'FREQ=WEEKLY' }), event(6, 'Finie', '2026-09-01T08:00:00Z', { Repeat: 'FREQ=WEEKLY', RepeatUntil: at('2026-10-01T00:00:00Z') }), event(7, 'En cours', '2026-12-23T08:30:00Z'), { id: 8, Agenda: 1, Title: 'Sans date', Start: null }];
  assert.deepEqual(eventsOf(rows, EVENTS, '1', { now: NOW }).map(e => e.row.id), [7, 2, 5]);
  assert.deepEqual(eventsOf(rows, EVENTS, 1, { now: NOW, upcoming: false }).map(e => e.row.id), [5, 6, 1, 7, 2]);
  const facts = agendaFacts(rows, EVENTS, 1, NOW);
  assert.deepEqual([facts.total, facts.coming, facts.next.map(e => e.title)], [6, 3, ['En cours', 'Demain', 'Hebdo']]);
  // 10 h à Paris en septembre reste 10 h en décembre, malgré le changement d'heure.
  assert.equal(facts.next[2].start, at('2026-12-29T09:00:00Z'));
  const link = { kind: 'row', table: EVENTS.id, row: 5, as: 'event', cols: { title: 'Title', start: 'Start', end: 'End' } };
  assert.match(viewOf(link, EVENTS, rows[4], REFS, 'fr', NOW).dates, /29 déc\. 2026.*10:00.*11:00/);
  assert.match(viewOf(link, EVENTS, rows[5], REFS, 'fr', NOW).dates, /1 sept\. 2026/);
  assert.deepEqual(nextTime({ start: 100, end: 200 }, 'UTC', { Repeat: 'quand on peut' }, 50), { start: 100, end: 200 });
});
test('un formulaire : sa table par sa section, ses questions, ses réponses non vides ; pas publié : rien ne tombe', () => {
  const table = { id: 'Feedback', ref: 7, columns: [col('Liked', 'Text'), col('Score', 'Int'), col('File', 'Attachments'), col('Calc', 'Text', { isFormula: true })] };
  const def = { vsId: 12, publicUrl: 'https://example.org/#form=1', questions: [{ kind: 'section', label: 'Intro' }, { kind: 'text', label: 'Aimé ?', writeCol: 'Liked', writeTable: 'Feedback' }, { kind: 'text', label: 'Perdue', writeCol: 'Gone' }, null] };
  const form = readForm({ Definition: JSON.stringify(def) }, [{ id: 12, tableRef: 7 }], [table]);
  assert.deepEqual([form.table.id, form.url, form.questions.map(q => [q.id, q.label])], ['Feedback', def.publicUrl, [['Liked', 'Aimé ?']]]);
  const rows = [{ id: 1, Liked: ' Oui ' }, { id: 2, Liked: '' }, { id: 3, Liked: null }, { id: 4, Liked: 'Le <b>livret</b>' }];
  assert.deepEqual(answersOf(rows, form.questions[0].column, REFS), ['Oui', 'Le <b>livret</b>']);
  assert.equal(formFacts(form, rows).total, 4);
  assert.deepEqual(readForm({ Definition: JSON.stringify({ vsId: 12 }) }, [{ id: 12, tableRef: 7 }], [table]).questions.map(q => q.id), ['Liked', 'Score'], 'sans question connue : les colonnes de la table');
  for (const bad of ['', 'pas du json', '[]', 'null', '{"publicUrl":"javascript:alert(1)","questions":{}}']) assert.deepEqual(readForm({ Definition: bad }, [], [table]), { table: null, url: null, questions: [] });
  const list = layAnswers('Aimé ?', ['a', 'b', 'c'], { by: 'Camille' });
  assert.deepEqual(list.map(e => e.type), ['frame', 'note', 'note', 'note']);
  for (const n of list.slice(1)) assert.ok(n.x > 0 && n.y > 0 && n.x + n.w < list[0].w && n.y + n.h < list[0].h, 'dans le cadre');
});
test('un rapport : ses graphiques, ceux qui ne se dessinent pas disent pourquoi, un texte abîmé ne rend rien', () => {
  const tile = (id, more) => ({ id, title: `Titre ${id}`, type: 'bar', dimension: 'Status', measure: 'Title', aggFn: 'count', ...more });
  const row = { ConfigJSON: JSON.stringify({ pages: [{ id: 'p', name: 'Suivi', tiles: [tile('a'), tile('b', { type: 'kpi' }), tile('c', { type: 'futur' }), tile('d', { table: 'Autre' })] }] }), TableId: 'Tasks' };
  const charts = chartsOf(lireRapport(reportRow(row)), FORMES_DESSINEES);
  assert.deepEqual(charts.map(c => [c.id, c.rank, c.page, c.table, c.why]), [['a', 1, 'Suivi', 'Tasks', null], ['b', 2, 'Suivi', 'Tasks', 'dessin'], ['c', 3, 'Suivi', 'Tasks', 'forme'], ['d', 4, 'Suivi', 'Autre', null]]);
  for (const bad of [{}, { ConfigJSON: '{' }, { ConfigJSON: 'null', TableId: null }]) assert.deepEqual(chartsOf(lireRapport(reportRow(bad)), FORMES_DESSINEES), []);
  const cards = layCharts(charts.map(c => chartLink(3, c, c.name)), 'Camille');
  assert.deepEqual(cards[3].link, { app: 'bi', id: '3', kind: 'chart', name: 'Titre d', tile: 'd' });
  assert.equal(cards[3].y > cards[0].y, true, 'quatrième : à la ligne');
});
test('les données d\'un graphique : dates en clair, références en texte, une erreur de formule à null', () => {
  const { colonnes, lignes } = chartSource(TASKS, ROWS, REFS);
  assert.deepEqual(colonnes.map(c => c.genre), ['text', 'text', 'text', 'date', 'number', 'list', 'bool']);
  assert.deepEqual(lignes[0], { id: 1, Title: 'Livret', Status: 'À faire', Who: 'Camille', Due: '2026-12-01', Load: 3, Tags: ['a', 'b'], Done: false });
  assert.deepEqual([lignes[2].Who, lignes[3].Due, lignes[3].Load, lignes[3].Tags, lignes[2].Done], [null, null, null, null, null]);
  assert.equal(chartSource(EVENTS, [event(1, 'x', '2026-07-01T07:00:00Z')], REFS).lignes[0].Start, '2026-07-01T09:00:00', 'à l\'heure de la colonne');
});
test('l\'image d\'un graphique garde une taille raisonnable, de la carte minuscule à la géante', () => {
  for (const [w, h] of [[420, 320], [11, 11], [23040, 23040], [4000, 60], [60, 4000]]) { const b = chartBox({ w, h }); for (const v of [b.w, b.h]) assert.ok(Number.isInteger(v) && v >= 16 && v <= 4000, `${w}x${h} : ${v}`); assert.ok(b.w * b.h * 4 <= 40e6); }
});

// ---------- les lectures ----------
const document = () => {
  const tables = [{ id: 'Tasks', columns: [['Title', 'Text'], ['Status', 'Choice', { choices: ['À faire', 'Fait'] }]], rows: [{ Title: 'a', Status: 'À faire' }, { Title: 'b', Status: 'Fait' }] },
    { id: 'Tuesday_Projects', columns: ['Name', 'Source', 'ColTitle', 'ColStatus'].map(c => [c, 'Text']), rows: [{ Name: 'Projet', Source: 'Tasks', ColTitle: 'Title', ColStatus: 'Status' }, { Name: 'Orphelin', Source: 'Disparue', ColTitle: 'Title' }] },
    { id: 'FormPlus_Forms', columns: [['Name', 'Text']], rows: [] }, { id: 'FormPlus_Formulaires', columns: [['Nom', 'Text'], ['Definition', 'Text']], rows: [{ Nom: 'Ancien', Definition: '{"vsId":1}' }] },
    { id: 'Publipostage_Templates', columns: [['Name', 'Text']], rows: [{ Name: 'Lettre' }] }];
  const port = createMemoryPort(tables);
  const reads = [];
  const { rows } = port;
  port.rows = id => { reads.push(id); return rows(id); };
  return { port, reads };
};
async function open(links, change = () => {}) {
  const { port, reads } = document();
  change(port);
  const store = { list: () => links.map((link, i) => ({ key: `k${i}`, type: 'card', link })) };
  const cards = new CardData(port, store);
  const apps = new AppData(port, cards, store);
  const model = await port.model();
  apps.setModel(model); await cards.setModel(model);
  reads.length = 0;
  return { apps, reads, port };
}
const file = (app, id) => ({ kind: 'file', app, id: String(id), type: 'x', name: 'Ancien nom' });
test('les cartes d\'un tableau : chacune a ses faits ; un projet orphelin, un formulaire sans section et un fichier disparu ne bloquent pas les autres', async () => {
  const links = [file('tuesday', 1), file('tuesday', 2), file('tuesday', 99), file('form', 1), file('publipostage', 1), { kind: 'chart', app: 'bi', id: '1', tile: 'a' }, { kind: 'file', app: 'autre', id: '1' }];
  const { apps, reads } = await open(links);
  let told = 0; apps.onChange = () => { told++; };
  await apps.refresh(true);
  assert.equal(told, 1);
  assert.deepEqual([apps.facts(links[0]).total, apps.facts(links[0]).done, apps.file(links[0]).name], [2, 1, 'Projet']);
  assert.equal(apps.facts(links[1]), null);
  assert.deepEqual(links.map(l => l.kind === 'file' && apps.gone(l)), [false, false, true, false, false, false, false]);
  assert.equal(apps.file(links[3]).name, 'Ancien', 'la table d\'avant, quand la neuve est vide');
  assert.equal(apps.facts(links[3]).table, null);
  assert.ok(!reads.includes('Publipostage_Templates'), 'la table des documents pèse trop : jamais relue toute seule');
  assert.equal(apps.chart(links[5]), null);
  reads.length = 0;
  await apps.refresh();
  assert.deepEqual(reads, [], 'rien n\'est relu avant une minute');
});
test('une table fermée à cette personne : la carte garde son nom, rien ne casse', async () => {
  const links = [file('tuesday', 1), file('form', 1)];
  const { apps } = await open(links, port => { const { rows } = port; port.rows = async id => { if (id === 'Tasks') throw new Error('Blocked by table read access rules'); return rows(id); }; });
  await apps.refresh(true);
  assert.equal(apps.facts(links[0]), null); assert.equal(apps.file(links[0]).name, 'Projet'); assert.ok(apps.facts(links[1]));
});
test('croisé : chaque app pose ce qu\'elle a, rangé par ce que la table porte', () => {
  const card = row => ({ row, card: { link: { kind: 'row', table: 'Tasks', row: row.id, as: 'task', cols: COLS } } });
  for (const by of groupings(COLS)) {
    const list = layGroups(groupRows(ROWS.map(card), by, { table: TASKS, cols: COLS, refs: REFS, lang: 'fr' }), { none: 'Sans valeur' });
    assert.equal(list.filter(e => e.type === 'card').length, ROWS.length, by);
    assert.ok(list.filter(e => e.type === 'frame').length >= 2, by);
  }
});
test('la liste d\'une app se lit sans le contenu des fichiers quand le serveur le permet, entière sinon ; une table lourde ne part pas si la fenêtre est fermée', async () => {
  const letters = APPS.find(a => a.id === 'publipostage');
  const { apps, reads, port } = await open([]);
  const asked = [];
  port.files.columns = async (id, ids) => { asked.push([id, ids]); return [{ id: 1, Name: 'Légère' }]; };
  assert.equal((await apps.list(letters, { brief: true }))[0].name, 'Légère');
  assert.deepEqual([asked, reads], [[['Publipostage_Templates', ['Name']]], []]);
  port.files.columns = async () => null;
  assert.equal(await apps.list(letters, { brief: true, still: () => false }), null);
  assert.deepEqual(reads, []);
  assert.equal((await apps.list(letters, { brief: true, still: () => true }))[0].name, 'Lettre');
  assert.deepEqual(reads, ['Publipostage_Templates']);
});
test('une table visée par plusieurs colonnes ou plusieurs cartes ne se lit qu\'une fois, et les lignes n\'attendent pas leurs références', async () => {
  const port = createMemoryPort([{ id: 'People', columns: [['Name', 'Text'], ['Mail', 'Text']], rows: [{ Name: 'Ana', Mail: 'a@x' }] },
    { id: 'Deals', columns: [['Title', 'Text'], ['A', 'Ref:People', { visible: 'Name' }], ['B', 'Ref:People', { visible: 'Mail' }], ['C', 'Ref:People', { visible: 'Name' }], ['Up', 'Ref:Deals', { visible: 'Title' }]], rows: [{ Title: 'Un', A: 1, B: 1, C: 1, Up: 1 }] }]);
  const reads = []; const { rows } = port; port.rows = id => { reads.push(id); return rows(id); };
  const cards = new CardData(port, { list: () => [] });
  await cards.setModel(await port.model());
  assert.equal(cards.kept('Deals'), null);
  let early = null;
  await cards.read('Deals', { early: list => { early = list.length; } });
  assert.deepEqual([reads, early], [['Deals', 'People'], 1]);
  assert.deepEqual([cards.refs.get('People').get('Name').get(1), cards.refs.get('People').get('Mail').get(1), cards.refs.get('Deals').get('Title').get(1)], ['Ana', 'a@x', 'Un']);
  assert.deepEqual([cards.kept('Deals').fresh, cards.kept('Deals').rows.length], [true, 1]);
});
