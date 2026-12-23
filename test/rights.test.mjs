// Les droits par tableau hors de la suite (js/core/rights.js) : ce que la personne choisit, et le plan des règles. Ce que Grist en fait se mesure dans test/grist/droits-seul.cjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canManage, COLUMNS, emailOf, LINKED, MODES, NOTE, plan, readRights, rightsState, unplan, writeRights } from '../js/core/rights.js';
import { SCHEMA, TABLES } from '../js/core/rows.js';
import { Boards, boardOf } from '../js/grist/boards.js';

const model = (more = {}) => Object.entries(SCHEMA).map(([id, cols], i) => ({ ref: i + 1, id, columns: [...cols.map(c => ({ id: c.id })), ...(more[id] ?? []).map(id2 => ({ id: id2 }))] }));
const fresh = { resources: [{ id: 1, tableId: '', colIds: '' }], rules: [{ id: 1, resource: 1, aclFormula: '', permissionsText: '', memo: '' }] };
const doc = (o = {}) => ({ model: model(), boards: [{ id: 4 }, { id: 9 }], ...structuredClone(fresh), ...o });
// Joue un plan sur les tables des règles et le modèle, comme Grist.
function play(d, actions) {
  const out = structuredClone(d);
  const at = { _grist_ACLRules: out.rules, _grist_ACLResources: out.resources };
  for (const [name, table, id, info] of actions) {
    if (name === 'AddRecord') at[table].push({ id, ...info });
    else if (name === 'BulkRemoveRecord') for (const x of id) at[table].splice(at[table].findIndex(r => r.id === x), 1);
    else if (name === 'AddColumn') out.model.find(t => t.id === table).columns.push({ id });
    else if (name === 'RemoveColumn') { const t = out.model.find(x => x.id === table); t.columns = t.columns.filter(c => c.id !== id); }
  }
  return out;
}

test('chaque ouverture, avec des personnes, se relit telle qu\'écrite', () => {
  const people = [{ email: 'ann@x.fr', right: 'write' }, { email: 'bob@x.fr', right: 'read' }];
  for (const mode of Object.keys(MODES)) assert.deepEqual(readRights({ ...writeRights({ mode, people }), CreatedBy: 'Eve@x.fr' }), { mode, people, author: 'eve@x.fr' });
  assert.equal(readRights({ Readers: null, Writers: null }).mode, 'people', 'Grist rend une liste vide comme null');
  assert.equal(readRights({ Readers: ['L', '@editors'], Writers: null }).mode, null, 'un réglage fait à la main');
  assert.throws(() => writeRights({ mode: null, people: [] }));
});
test('une adresse : en minuscules, entière, jamais un rôle ni deux adresses', () => {
  assert.equal(emailOf(' Ann@X.fr '), 'ann@x.fr');
  for (const bad of ['', null, 'ann', '@editors', 'a@b@c', 'a@x.fr, b@x.fr', '<a@x.fr>', 'a"b@x.fr']) assert.equal(emailOf(bad), null, String(bad));
  assert.deepEqual(writeRights({ mode: 'people', people: [{ email: 'A@x.fr', right: 'read' }, { email: 'a@x.fr', right: 'read' }, { email: '@editors', right: 'write' }] }), { Readers: ['L', 'a@x.fr'], Writers: ['L'] });
});
test('qui règle : un propriétaire, ou l\'auteur ; jamais personne par défaut', () => {
  assert.ok(canManage({ access: 'owners' }, {}));
  assert.ok(canManage({ access: 'editors', email: 'Ann@x.fr' }, { CreatedBy: 'ann@x.fr' }));
  for (const me of [{}, { email: '' }, { access: 'editors', email: 'bob@x.fr' }]) for (const row of [{}, { CreatedBy: '' }, { CreatedBy: 'ann@x.fr' }]) assert.ok(!canManage(me, row));
});
test('le plan ne vise que les tables Board_, et ne fait que retirer des droits', () => {
  const d = doc();
  const { actions } = plan(d);
  const tables = new Map(actions.filter(a => a[1] === '_grist_ACLResources').map(a => [a[2], a[3].tableId]));
  const rules = actions.filter(a => a[1] === '_grist_ACLRules').map(a => a[3]);
  for (const r of rules) { assert.match(r.permissionsText, /^-[CRUDS]+$/); assert.ok(r.memo.startsWith(NOTE)); assert.ok(tables.get(r.resource).startsWith('Board_') || (tables.get(r.resource) === '*' && r.permissionsText === '-S')); }
  assert.deepEqual([...new Set(tables.values())].sort(), [...Object.values(TABLES), '*'].sort(), 'aucune table oubliée');
  for (const a of actions.filter(x => !x[1].startsWith('_grist'))) assert.ok(a[1].startsWith('Board_') && ['AddColumn', 'BulkUpdateRecord'].includes(a[0]), a.join());
  assert.ok(![...tables.values()].includes('*') || !plan(d, { structure: false }).actions.some(a => a[3]?.tableId === '*'), 'la structure ne se ferme que si la personne le garde coché');
  assert.deepEqual(actions.find(a => a[0] === 'BulkUpdateRecord').slice(2), [[4, 9], { Readers: [['L', '@viewers'], ['L', '@viewers']], Writers: [['L', '@editors'], ['L', '@editors']] }]);
});
test('toute table qui suit un tableau est protégée ; une lecture ne cite jamais la ligne d\'arrivée', () => {
  for (const id of Object.keys(SCHEMA)) assert.ok(COLUMNS[id], `${id} : à ajouter aux droits`);
  for (const [, table, , info] of plan(doc()).actions) if (table === '_grist_ACLRules' && info.permissionsText.includes('R')) assert.doesNotMatch(info.aclFormula, /newRec/);
});
test('les règles déjà là restent, une structure déjà fermée ne se referme pas, un ordre à soi est gardé', () => {
  const own = { resources: [...fresh.resources, { id: 7, tableId: '*', colIds: '*' }, { id: 8, tableId: 'Salaires', colIds: '*' }], rules: [...fresh.rules, { id: 20, resource: 7, aclFormula: 'x', permissionsText: '-D', rulePos: 3, memo: 'à moi' }, { id: 21, resource: 8, aclFormula: 'y', permissionsText: '-R', rulePos: 1, memo: '' }] };
  const posed = play(doc(own), plan(doc(own)).actions);
  for (const r of own.rules) assert.deepEqual(posed.rules.find(x => x.id === r.id), r);
  const s = posed.rules.filter(r => r.resource === 7);
  assert.equal(s.length, 2, 'la même ressource, jamais deux pour les mêmes tables');
  assert.ok(s.find(r => r.permissionsText === '-S').rulePos < 3);
  const shut = { ...own, rules: own.rules.map(r => (r.id === 20 ? { ...r, permissionsText: '-S' } : r)) };
  assert.ok(!plan(doc(shut)).actions.some(a => a[3]?.permissionsText === '-S'));
});
test('les règles de quelqu\'un d\'autre sur une table Board_ : on n\'y touche pas', () => {
  const gfs = doc({ resources: [...fresh.resources, { id: 2, tableId: TABLES.elements, colIds: '*' }], rules: [...fresh.rules, { id: 2, resource: 2, aclFormula: '', permissionsText: '-CRUD', memo: 'GFS : Partages · x' }] });
  assert.deepEqual([rightsState(gfs).state, rightsState(gfs).foreign], ['foreign', [TABLES.elements]]);
  assert.throws(() => plan(gfs), /foreign/);
});
test('poser, retirer, reposer : les règles d\'avant reviennent, un tableau fermé le reste', () => {
  const d = doc();
  const on = play(d, plan(d).actions);
  assert.equal(rightsState(on).state, 'on');
  assert.equal(rightsState({ ...on, rules: [] }).state, 'on', 'une personne qui n\'est pas propriétaire ne lit pas les règles');
  assert.throws(() => plan(on), /on/);
  const off = play(on, unplan(on).actions);
  assert.deepEqual([off.rules, off.resources], [d.rules, d.resources]);
  assert.equal(rightsState({ ...off, rules: [] }).state, 'off');
  for (const id of LINKED) assert.deepEqual(off.model.find(t => t.id === id), d.model.find(t => t.id === id), id);
  assert.deepEqual(unplan(off).actions, []);
  assert.ok(!plan({ ...off, boards: [{ id: 4, Readers: null, Writers: null }] }).actions.some(a => a[0] === 'BulkUpdateRecord'), 'une liste vide est un choix : reposer ne rouvre rien');
});
test('dupliquer un tableau garde ses droits ; sans droits posés, rien de plus n\'est écrit', async () => {
  const made = [];
  const port = { rows: async () => [], apply: async actions => { made.push(...actions); return [5]; } };
  const boards = new Boards(port, () => 'moi');
  await boards.duplicate(boardOf({ id: 1, Key: 'k', Name: 'A', Settings: '{}', CreatedBy: 'x@y.fr', Readers: null, Writers: ['L', 'ann@x.fr'] }), 'A');
  assert.deepEqual([made[0][3].Readers, made[0][3].Writers, made[0][3].CreatedBy], [['L'], ['L', 'ann@x.fr'], undefined]);
  made.length = 0;
  await boards.duplicate(boardOf({ id: 1, Key: 'k', Name: 'A', Settings: '{}' }), 'A');
  assert.ok(!('Readers' in made[0][3]));
});
