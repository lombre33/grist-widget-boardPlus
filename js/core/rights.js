// Qui peut ouvrir un tableau, hors de la suite : de vraies règles d'accès de Grist, en code pur. Dans GFS, c'est le partage de la suite qui les pose, et rien d'ici ne sert.
// Nos règles ne font que RETIRER des droits : ce qu'elles laissent passer reste décidé par le document, donc rien de plus que son rôle n'est jamais donné à une personne.
// Une règle de Grist ne traverse pas une référence : les listes d'un tableau sont recopiées, par une formule, sur chacune de ses lignes (éléments, images, commentaires…).
import { TABLES } from './rows.js';

export const NOTE = 'Board+ : droits · ';
export const EDITORS = '@editors';
export const VIEWERS = '@viewers';
const LISTS = Object.freeze(['Readers', 'Writers']);
const COPIES = Object.freeze(['BoardReaders', 'BoardWriters']);
export const LINKED = Object.freeze(Object.values(TABLES).filter(id => id !== TABLES.boards));

// ---------- ce que la personne choisit ----------
// À qui le tableau est ouvert, du plus large au plus étroit. Les personnes nommées s'y ajoutent, et leur droit l'emporte s'il est plus large.
export const MODES = Object.freeze({
  document: { Readers: [VIEWERS], Writers: [EDITORS] },
  read: { Readers: [EDITORS, VIEWERS], Writers: [] },
  editors: { Readers: [], Writers: [EDITORS] },
  people: { Readers: [], Writers: [] },
});
export const emailOf = text => { const s = String(text ?? '').trim().toLowerCase(); return /^[^\s@,;<>"]+@[^\s@,;<>"]+$/.test(s) ? s : null; };
const listOf = cell => (Array.isArray(cell) ? cell.slice(cell[0] === 'L' ? 1 : 0) : []).map(x => String(x).trim().toLowerCase()).filter(Boolean);

// Les listes d'une ligne de `Board_Boards` → { mode, people: [{ email, right: 'read' | 'write' }], author }. Un réglage fait à la main qui n'est aucun des quatre rend `mode: null`.
export function readRights(row) {
  const [readers, writers] = LISTS.map(c => listOf(row[c]));
  const roles = list => list.filter(x => x.startsWith('@')).sort().join();
  const mode = Object.keys(MODES).find(m => roles(readers) === roles(MODES[m].Readers) && roles(writers) === roles(MODES[m].Writers)) ?? null;
  const people = [...new Set([...writers, ...readers])].filter(x => !x.startsWith('@')).sort().map(email => ({ email, right: writers.includes(email) ? 'write' : 'read' }));
  return { mode, people, author: String(row.CreatedBy ?? '').trim().toLowerCase() };
}
export function writeRights({ mode, people }) {
  const named = right => [...new Set(people.filter(p => p.right === right).map(p => emailOf(p.email)).filter(Boolean))];
  const base = MODES[mode];
  if (!base) throw new Error(`réglage inconnu : ${mode}`);
  return { Readers: ['L', ...base.Readers, ...named('read')], Writers: ['L', ...base.Writers, ...named('write')] };
}
// Qui règle les droits d'un tableau : les propriétaires du document, et la personne qui l'a créé.
export const canManage = (me, row) => me?.access === 'owners' || Boolean(me?.email && me.email.toLowerCase() === readRights(row).author);

// ---------- les règles ----------
const OWNER = 'user.Access in [OWNER]';
const mail = 'user.Email and user.Email.lower()';
const listed = (cell, roles) => `(${cell} and ((${mail} in ${cell})${roles.map(([role, token]) => ` or (user.Access in [${role}] and "${token}" in ${cell})`).join('')}))`;
const author = r => `(user.Email and ${r}.CreatedBy and ${r}.CreatedBy.lower() == user.Email.lower())`;
const mayWrite = (r, [, writers], own) => [OWNER, ...(own ? [author(r)] : []), listed(`${r}.${writers}`, [['EDITOR', EDITORS]])].join(' or ');
const mayRead = (r, cols, own) => `${mayWrite(r, cols, own)} or ${listed(`${r}.${cols[0]}`, [['EDITOR', EDITORS], ['VIEWER', VIEWERS]])}`;
const rule = (formula, rights, memo) => ({ formula, rights, memo: NOTE + memo });
const CLOSED = 'ce tableau n\'est pas ouvert à cette personne';
const READING = 'cette personne peut lire ce tableau, pas le modifier';

export const boardGroups = () => [
  { colIds: 'CreatedBy', rules: [rule(`not (${OWNER})`, '-U', 'l\'auteur d\'un tableau est écrit par Grist')] },
  { colIds: LISTS.join(), rules: [rule(`not (${OWNER} or ${author('rec')})`, '-U', 'les droits d\'un tableau se règlent par son auteur ou un propriétaire')] },
  { colIds: '*', rules: [
    rule(`not (${mayRead('rec', LISTS, true)})`, '-R', CLOSED),
    rule(`not (${mayWrite('rec', LISTS, true)})`, '-UD', READING),
    rule(`not (${OWNER} or ${author('newRec')})`, '-C', 'chacun crée un tableau à son nom'),
  ] },
];
// Une ligne ne se pose, ni ne se déplace, sur un tableau où l'on n'écrit pas : la condition porte aussi sur la ligne d'arrivée. La lecture ne cite que `rec` (Grist diffuse sans `newRec`).
// Une version gardée peut contenir ce qui a été retiré depuis : seuls ceux qui modifient le tableau les lisent.
export const linkedGroups = table => [{ colIds: '*', rules: [
  rule(`not (${table === TABLES.versions ? mayWrite('rec', COPIES) : mayRead('rec', COPIES)})`, '-R', CLOSED),
  rule(`not (${mayWrite('rec', COPIES)})`, '-UD', READING),
  rule(`not (${mayWrite('newRec', COPIES)})`, '-CU', READING),
] }];
export const structureRule = () => rule(`not (${OWNER})`, '-S', 'seul un propriétaire change les tables et les colonnes, sinon les droits se contournent');

// ---------- les colonnes ----------
const stamped = formula => ({ type: 'Text', isFormula: false, formula, recalcWhen: 0 });
const initial = role => ({ type: 'ChoiceList', isFormula: false, formula: `["${role}"]`, recalcWhen: 0 });
const copy = (list, own) => ({ type: 'Any', isFormula: true, formula: [`out = set(str(x).strip().lower() for x in ($Board.${list} or ()))`, ...(own ? ['out.add(str($Board.CreatedBy or "").strip().lower())'] : []), 'out.discard("")', 'return tuple(sorted(out))'].join('\n') });
export const COLUMNS = Object.freeze({
  [TABLES.boards]: { CreatedBy: stamped('user.Email'), Readers: initial(VIEWERS), Writers: initial(EDITORS) },
  ...Object.fromEntries(LINKED.map(id => [id, { BoardReaders: copy('Readers'), BoardWriters: copy('Writers', true), ...(id === TABLES.live ? { Access: stamped('user.Access') } : {}) }])),
});

// ---------- le plan ----------
const holds = (model, table, column) => Boolean(model?.find(t => t.id === table)?.columns.some(c => c.id === column));
// Les droits par tableau sont-ils posés, d'après les seules colonnes ? Sûr pour tous : elles partent avec les règles.
export const isGuarded = model => holds(model, TABLES.elements, 'BoardWriters');
const ours = item => String(item.memo ?? '').startsWith(NOTE);
const top = rows => rows.reduce((max, r) => Math.max(max, r.id), 0);
const isAll = res => res?.tableId === '*' && res.colIds === '*';
const spells = item => String(item.permissionsText ?? '');

// Où en est le document : 'on', 'off', ou 'foreign' (une de nos tables porte déjà les règles de quelqu'un d'autre : on n'y touche pas).
// Dès qu'une règle lui cache une table, une personne qui n'est pas propriétaire reçoit la liste des règles vide ; sans règle, elle en lit au moins une, celle du document neuf.
export function rightsState({ model, resources, rules }) {
  const tables = new Map(resources.map(r => [r.id, r.tableId]));
  const foreign = [...new Set(rules.filter(r => !ours(r) && String(tables.get(r.resource)).startsWith('Board_')).map(r => tables.get(r.resource)))];
  const prepared = holds(model, TABLES.boards, 'Writers'); // les choix sont là, même quand les règles ont été retirées
  const on = rules.some(ours) || (isGuarded(model) && !rules.length);
  const closed = rules.some(r => isAll(resources.find(x => x.id === r.resource)) && /-[A-Z]*S/.test(spells(r)));
  return { state: on ? 'on' : foreign.length ? 'foreign' : 'off', foreign, closed, prepared };
}

// Tout ce qu'il faut pour que les droits par tableau valent, en un seul lot : { actions, columns: ce qui s'ajoute, rules: combien }. Les tables sont déjà toutes là.
// `boards` : les lignes de `Board_Boards` ; chaque tableau d'avant garde l'ouverture qu'il avait, « comme le document ». `structure` : fermer aussi la structure.
export function plan({ model, resources, rules, boards }, { structure = true } = {}) {
  const now = rightsState({ model, resources, rules });
  if (now.state !== 'off') throw new Error(`droits : ${now.state}`);
  const actions = [];
  const columns = [];
  for (const [table, cols] of Object.entries(COLUMNS)) {
    const has = new Set(model.find(t => t.id === table)?.columns.map(c => c.id));
    // Un retour après un retrait : la formule est reposée, au cas où elle aurait été changée entre-temps.
    for (const [id, info] of Object.entries(cols)) if (has.has(id)) actions.push(['ModifyColumn', table, id, { ...info }]); else { actions.push(['AddColumn', table, id, { ...info }]); columns.push(`${table}.${id}`); }
  }
  // Les colonnes neuves arrivent vides sur les tableaux d'avant : vides, elles les fermeraient à tous. Après un retrait, au contraire, une liste vide est un choix : on n'y touche pas.
  const blank = now.prepared ? [] : boards;
  if (blank.length) { const open = writeRights({ mode: 'document', people: [] }); actions.push(['BulkUpdateRecord', TABLES.boards, blank.map(b => b.id), Object.fromEntries(LISTS.map(c => [c, blank.map(() => open[c])]))]); }
  let resource = top(resources);
  let id = top(rules);
  let count = 0;
  const pose = (into, list, before = 1) => list.forEach((r, i) => { count++; actions.push(['AddRecord', '_grist_ACLRules', ++id, { resource: into, aclFormula: r.formula, permissionsText: r.rights, rulePos: before - list.length + i, memo: r.memo }]); });
  for (const table of Object.values(TABLES)) {
    for (const group of table === TABLES.boards ? boardGroups() : linkedGroups(table)) { actions.push(['AddRecord', '_grist_ACLResources', ++resource, { tableId: table, colIds: group.colIds }]); pose(resource, group.rules); }
  }
  if (structure && !now.closed) {
    const all = resources.find(isAll);
    if (!all) actions.push(['AddRecord', '_grist_ACLResources', ++resource, { tableId: '*', colIds: '*' }]);
    pose(all?.id ?? resource, [structureRule()], Math.min(1, ...rules.filter(r => r.resource === all?.id).map(r => r.rulePos).filter(Number.isFinite)));
  }
  return { actions, columns, rules: count };
}

// Revenir en arrière : nos règles seulement, les ressources qu'elles laissent vides, et les colonnes calculées. L'auteur et les choix de chaque tableau restent, pour qui réactive.
export function unplan({ model, resources, rules }) {
  const mine = rules.filter(ours);
  if (!mine.length) return { actions: [] };
  const gone = new Set(mine.map(r => r.id));
  const empty = [...new Set(mine.map(r => r.resource))].filter(id => resources.some(r => r.id === id) && !rules.some(r => r.resource === id && !gone.has(r.id)));
  const columns = LINKED.flatMap(table => Object.keys(COLUMNS[table]).filter(id => holds(model, table, id)).map(id => ['RemoveColumn', table, id]));
  return { actions: [['BulkRemoveRecord', '_grist_ACLRules', [...gone]], ...(empty.length ? [['BulkRemoveRecord', '_grist_ACLResources', empty]] : []), ...columns] };
}
