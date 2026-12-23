// La démonstration (la page ouverte hors de Grist) : un document en mémoire, avec un tableau, des tâches, un agenda et un annuaire fictifs. Rien n'est gardé.
import { I18n } from '../kit/js/i18n.js';
import { createMemoryPort } from './grist/memory.js';
import { normalize } from './core/model.js';
import { SCHEMA } from './core/rows.js';
import { DEMO } from './texts.js';

const say = key => DEMO[key][I18n.language];
const day = n => Math.floor(Date.now() / 86400000 + n) * 86400;
export function demoPort(options) {
  const [todo, doing, done] = say('status');
  const choice = { choices: [todo, doing, done], choiceOptions: { [todo]: { fillColor: '#FECBCC', textColor: '#000000' }, [doing]: { fillColor: '#FDFFC8', textColor: '#000000' }, [done]: { fillColor: '#C4FFCC', textColor: '#000000' } } };
  const own = Object.entries(SCHEMA).map(([id, cols]) => ({ id, columns: cols.map(c => [c.id, c.type]), rows: [] }));
  const tables = [...own,
    { id: 'Tasks', columns: [['Title', 'Text'], ['Status', 'Choice', choice], ['Assignee', 'Ref:People', { visible: 'Name' }], ['Due', 'Date'], ['Files', 'Attachments']], rows: say('tasks').map((Title, i) => ({ Title, Status: choice.choices[i], Assignee: 1 + (i % 2), Due: day(3 + i * 4) })) },
    { id: 'People', columns: [['Name', 'Text'], ['Role', 'Text'], ['Email', 'Text'], ['Manager', 'Ref:People', { visible: 'Name' }], ['Photo', 'Attachments']], rows: say('people').map((Name, i) => ({ Name, Role: say('role')[i], Email: `person${i + 1}@example.org`, Manager: [0, 1, 1, 2, 2, 2][i], Photo: i ? null : ['L', 1] })) },
    { id: 'Events', columns: [['Title', 'Text'], ['Start', 'DateTime:Europe/Paris'], ['End', 'DateTime:Europe/Paris'], ['Place', 'Text']], rows: [{ Title: say('event'), Start: day(8) + 28800, End: day(8) + 39600, Place: say('place') }] }, ...suite()];
  const section = tables.find(t => t.id === '_grist_Views_section');
  section.rows[0].tableRef = tables.findIndex(t => t.id === 'Feedback') + 1;
  return createMemoryPort(tables, { ...options, files: [async () => (await fetch(new URL('../img/demo-portrait.png', import.meta.url))).blob()] });
}
// Les autres apps de la suite, telles que chacune garde ses fichiers dans un document : un projet, un agenda, un formulaire et ses réponses, un rapport et ses graphiques, des documents.
function suite() {
  const now = Math.floor(Date.now() / 1000);
  const [form, ask] = [say('form'), say('formAsk')];
  const seen = { ModifiedAt: now - 7200, ModifiedBy: say('people')[1] };
  const files = (id, more, rows) => ({ id, columns: [['Name', 'Text'], ['ModifiedAt', 'DateTime:UTC'], ['ModifiedBy', 'Text'], ...more], rows: rows.map(r => ({ ...seen, ...r })) });
  const chart = (id, title, type, dimension, measure, aggFn) => ({ id, title, type, dimension, measure, aggFn });
  return [
    files('Tuesday_Projects', ['ProjectType', 'Source', 'ColTitle', 'ColStatus', 'ColAssignee', 'ColDue'].map(c => [c, 'Text']), [{ Name: say('project'), ProjectType: 'projet', Source: 'Tasks', ColTitle: 'Title', ColStatus: 'Status', ColAssignee: 'Assignee', ColDue: 'Due' }]),
    files('Calendrier_Agendas', [['Kind', 'Text']], [{ Name: say('agenda'), Kind: 'agenda' }]),
    { id: 'Calendrier_Events', columns: [['Agenda', 'Ref:Calendrier_Agendas', { visible: 'Name' }], ['Title', 'Text'], ['Start', 'DateTime:Europe/Paris'], ['End', 'DateTime:Europe/Paris'], ['Place', 'Text'], ['Repeat', 'Text']], rows: say('meetings').map((Title, i) => ({ Agenda: 1, Title, Start: day(i * 9 - 5) + 32400, End: day(i * 9 - 5) + 36000, Place: say('place'), Repeat: '' })) },
    files('FormPlus_Forms', [['FormType', 'Text'], ['Definition', 'Text']], [{ Name: form, FormType: 'formulaire', Definition: JSON.stringify({ vsId: 1, publicUrl: 'https://example.org/form', questions: ask.map((label, i) => ({ id: `q${i}`, kind: 'text', label, writeTable: 'Feedback', writeCol: ['Liked', 'Improve'][i] })) }) }]),
    { id: 'Feedback', columns: [['Liked', 'Text'], ['Improve', 'Text']], rows: say('formSaid').map(([Liked, Improve]) => ({ Liked, Improve })) }, { id: '_grist_Views_section', columns: [['tableRef', 'Int']], rows: [{}] },
    requests(),
    files('BI_Dashboard_Config', [['ReportType', 'Text'], ['TableId', 'Text'], ['ConfigJSON', 'Text']], [{ Name: say('report'), ReportType: 'rapport', TableId: 'Tasks', ConfigJSON: JSON.stringify({ currentPageId: 'p1', pages: [{ id: 'p1', name: say('pages')[0], tiles: [chart('c1', say('chart')[0], 'bar', 'Status', 'Title', 'count'), chart('c2', say('chart')[1], 'pie', 'Assignee', 'Title', 'count'), chart('c3', say('chart')[2], 'kpi', 'Status', 'Title', 'count')] }, { id: 'p2', name: say('pages')[1], tiles: board() }] }) }]),
    files('Publipostage_Templates', [['TemplateType', 'Text']], [{ Name: say('letter'), TemplateType: 'document' }, { Name: say('slides'), TemplateType: 'presentation', ModifiedAt: now - 90000 }]),
  ];
}

// Des demandes, assez nombreuses pour qu'un rapport ait quelque chose à dire ; toujours les mêmes d'une ouverture à l'autre.
function requests() {
  const [kinds, sites, states] = [say('kinds'), say('sites'), say('status')];
  const rows = Array.from({ length: 96 }, (_, i) => ({ Kind: kinds[[0, 1, 0, 2, 3, 0, 1, 2, 0, 1, 3][i % 11]], Site: sites[[0, 1, 0, 2, 3, 0, 1][i % 7]], State: states[i < 70 ? 2 : i % 3], Asked: day((i - 96) * 3), Hours: 2 + ((i * 7 + (i % 5) * 3) % 13), Goal: 6 + (i % 7) }));
  return { id: 'Requests', columns: [['Kind', 'Text', { label: say('reqCols')[0] }], ['Site', 'Text', { label: say('reqCols')[1] }], ['State', 'Text', { label: say('reqCols')[2] }], ['Asked', 'Date', { label: say('reqCols')[3] }], ['Hours', 'Numeric', { label: say('reqCols')[4] }], ['Goal', 'Numeric', { label: say('reqCols')[5] }]], rows };
}
function board() {
  const names = say('reqTiles');
  const tile = (id, type, more) => ({ id, type, title: names[Number(id.slice(1)) - 1], table: 'Requests', ...more });
  return [tile('r1', 'kpi', { measure: 'Hours', aggFn: 'count' }), tile('r2', 'kpi', { measure: 'Hours', aggFn: 'sum', targetColumn: 'Goal' }), tile('r3', 'gauge', { measure: 'Hours', aggFn: 'avg', target: 8 }),
    tile('r4', 'bar', { dimension: 'Kind', measure: 'Hours', aggFn: 'sum' }), tile('r5', 'line', { dimension: 'Asked.Mois', measure: 'Hours', aggFn: 'sum' }), tile('r6', 'pie', { dimension: 'State', measure: 'Hours', aggFn: 'count' }),
    tile('r7', 'heatmap', { dimension: 'Site', columnDimension: 'Kind', measure: 'Hours', aggFn: 'sum' }), tile('r8', 'progress', { dimension: 'Site', measure: 'Hours', aggFn: 'sum', targetColumn: 'Goal' }), tile('r9', 'table', { columns: ['Asked', 'Kind', 'Site', 'State', 'Hours'] })];
}

function scene() {
  const colors = ['yellow', 'green', 'pink', 'blue', 'orange', 'purple'];
  const el = (type, x, y, w, h, more) => normalize({ type, x, y, w, h, by: say('people')[0], ...more });
  const link = (a, b, more = {}) => normalize({ type: 'line', from: a.key, to: b.key, ...more });
  const shape = (kind, x, y, w, h, text, color, fill = 'soft') => el('shape', x, y, w, h, { text, color, style: { shape: kind, fill } });
  const [s1, s2, s3, s4] = say('steps');
  const a = shape('round', 760, 60, 170, 70, s1, 'green');
  const b = shape('diamond', 745, 200, 200, 130, s2, 'orange');
  const c = shape('round', 760, 400, 170, 70, s3, 'blue', 'solid');
  const d = shape('rect', 1030, 230, 170, 70, s4, 'pink');
  const card = (x, y, as, table, row, cols) => el('card', x, y, 270, 124, { color: 'gray', link: { kind: 'row', table, row, as, cols } });
  const list = [
    el('text', 0, -130, 900, 50, { text: say('title'), style: { size: 34, bold: true } }), el('frame', 0, 0, 640, 520, { text: say('ideas') }), el('frame', 700, 0, 560, 520, { text: say('path') }), el('frame', 0, 600, 1260, 220, { text: say('follow') }),
    ...say('notes').map((text, i) => el('note', 40 + (i % 3) * 190, 50 + Math.floor(i / 3) * 220, 170, 170, { text, color: colors[i] })),
    a, b, c, d, link(a, b), link(b, c, { text: I18n.t('common.yes') }), link(b, d, { text: I18n.t('common.no'), style: { s1: 'e', s2: 'w' } }), link(d, a, { style: { route: 'curve', dash: true, s1: 'n', s2: 'e' } }),
    card(40, 650, 'task', 'Tasks', 1, { title: 'Title', status: 'Status', person: 'Assignee', due: 'Due' }), card(340, 650, 'task', 'Tasks', 2, { title: 'Title', status: 'Status', person: 'Assignee', due: 'Due' }),
    card(640, 650, 'event', 'Events', 1, { title: 'Title', start: 'Start', end: 'End', place: 'Place' }), card(940, 650, 'person', 'People', 1, { title: 'Name', role: 'Role', email: 'Email' }),
  ];
  return list.map((e, i) => ({ ...e, z: i + 1 }));
}
export async function demoStart(app) {
  app.me.name = say('people')[0];
  await app.readModel();
  const board = await app.listing.create(say('board'), scene());
  await app.start();
  if (location.hash !== '#home') await app.openId(board.id);
}
