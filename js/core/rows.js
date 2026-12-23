// Un élément ↔ une ligne de `Board_Elements`, et ce qu'il faut écrire ou reprendre quand les deux diffèrent. Pur.
import { FIELDS, merge, normalize, round, same } from './model.js';
import { frameOf } from './geometry.js';

export const TABLES = Object.freeze({ boards: 'Board_Boards', elements: 'Board_Elements', images: 'Board_Images', comments: 'Board_Comments', votes: 'Board_Votes', live: 'Board_Live', answers: 'Board_Answers' });
// Les tables ajoutées après la première version : un document qui ne les a pas encore s'ouvre sans elles, et elles se créent, avec accord, quand on en a besoin.
export const OPTIONAL = Object.freeze([TABLES.answers]);
export const BOARD_TYPE = 'tableau';
const text = id => ({ id, type: 'Text' });
const number = id => ({ id, type: 'Numeric' });
// Une ligne suit son tableau par une Référence (le partage de fichiers s'y appuie) et par une clé en texte : Grist vide les références d'une ligne retirée, et la clé les rattache quand le
// tableau est restauré depuis une corbeille.
const board = [{ id: 'Board', type: `Ref:${TABLES.boards}` }, text('BoardKey')];
export const ownedBy = b => ({ Board: b.id, BoardKey: b.key ?? '' });
export const isOf = (row, b) => row.Board === b.id || Boolean(b.key && !row.Board && row.BoardKey === b.key);
// Les colonnes de chaque table, dans l'ordre où Grist les montre.
export const SCHEMA = Object.freeze({
  [TABLES.boards]: [text('Name'), text('Key'), text('BoardType'), text('Folder'), { id: 'ModifiedAt', type: 'DateTime:UTC' }, text('ModifiedBy'), text('Settings')],
  [TABLES.elements]: [...board, text('Key'), text('Type'), text('Text'), text('Color'), text('Frame'), text('Group'), text('FromKey'), text('ToKey'), text('Link'), text('Author'),
    number('X'), number('Y'), number('W'), number('H'), number('Rotation'), number('Rank'), text('Style')],
  [TABLES.images]: [...board, text('Key'), text('Name'), text('Data')],
  [TABLES.comments]: [...board, text('Key'), text('ReplyTo'), text('Element'), number('X'), number('Y'), text('Text'), text('Author'), { id: 'CreatedAt', type: 'DateTime:UTC' }, { id: 'Resolved', type: 'Bool' }],
  [TABLES.votes]: [...board, text('Element'), text('Voter')],
  [TABLES.live]: [...board, text('Client'), text('Name'), text('Email'), text('State'), { id: 'Seq', type: 'Int' }, { id: 'SeenAt', type: 'DateTime:UTC' }],
  [TABLES.answers]: [...board, text('Element'), { id: 'Round', type: 'Int' }, text('Voter'), text('Name'), text('Value'), text('Answer'), number('Elapsed'), { id: 'AnsweredAt', type: 'DateTime:UTC' }],
});
// La marque : une table facultative, jamais exigée pour ouvrir un tableau.
export const BRAND = Object.freeze({ id: 'Board_Brand', columns: [text('Colors'), text('HeadingFont'), text('BodyFont')] });

// fetchTable rend des colonnes ; on lit des lignes.
export function rowsOf(table) {
  const ids = table?.id ?? [];
  const cols = Object.keys(table ?? {}).filter(c => c !== 'id');
  return ids.map((id, i) => { const row = { id }; for (const c of cols) row[c] = table[c][i]; return row; });
}
const parse = value => { try { const v = JSON.parse(value); return v && typeof v === 'object' ? v : null; } catch (error) { return null; } };
export const parseSettings = value => { const v = parse(value); return v && !Array.isArray(v) ? v : {}; };

export function toRow(el, frameKey = '') {
  return { Key: el.key, Type: el.type, Text: el.text, Color: el.color, Frame: frameKey, Group: el.group, FromKey: el.from, ToKey: el.to, Link: el.link ? JSON.stringify(el.link) : '',
    Author: el.by, X: round(el.x), Y: round(el.y), W: round(el.w), H: round(el.h), Rotation: round(el.rot), Rank: round(el.z), Style: JSON.stringify(el.style) };
}
export function fromRow(row) {
  return normalize({ key: row.Key, type: row.Type, text: typeof row.Text === 'string' ? row.Text : '', color: row.Color, group: row.Group, from: row.FromKey, to: row.ToKey, link: parse(row.Link),
    by: row.Author, x: row.X, y: row.Y, w: row.W, h: row.H, rot: row.Rotation, z: row.Rank, style: parse(row.Style) ?? {} });
}

// `base` : Map clé -> { id (numéro de ligne), el, frame } : ce que Grist porte, tel que lu ou écrit en dernier.
// Ce qu'il faut écrire pour que Grist porte `list` : { actions, added (clés dans l'ordre du BulkAddRecord), commit(ids) }.
export function pushPlan(base, list, owner, columns = null) {
  const frames = list.filter(el => el.type === 'frame');
  const seen = new Set();
  const adds = [];
  const updates = new Map(); // jeu de colonnes -> [{ id, row }]
  const next = [];
  for (const el of list) {
    seen.add(el.key);
    const frame = frameOf(el, frames)?.key ?? '';
    const known = base.get(el.key);
    if (known && known.frame === frame && same(known.el, el)) continue;
    const row = toRow(el, frame);
    if (!known) { adds.push(row); next.push([el.key, { el: fromRow(row), frame }]); continue; }
    const before = toRow(known.el, known.frame);
    const changed = Object.keys(row).filter(c => row[c] !== before[c] && (!columns || columns.has(c)));
    next.push([el.key, { id: known.id, el: fromRow(row), frame }]);
    if (!changed.length) continue;
    const sig = changed.join('|');
    if (!updates.has(sig)) updates.set(sig, []);
    updates.get(sig).push({ id: known.id, row, changed });
  }
  const removed = [...base].filter(([key]) => !seen.has(key));
  const actions = [];
  if (adds.length) {
    const cols = Object.keys(adds[0]).filter(c => !columns || columns.has(c));
    actions.push(['BulkAddRecord', TABLES.elements, adds.map(() => null), { Board: adds.map(() => owner.id), ...(!columns || columns.has('BoardKey') ? { BoardKey: adds.map(() => owner.key ?? '') } : {}), ...Object.fromEntries(cols.map(c => [c, adds.map(r => r[c])])) }]);
  }
  for (const group of updates.values()) actions.push(['BulkUpdateRecord', TABLES.elements, group.map(g => g.id), Object.fromEntries(group[0].changed.map(c => [c, group.map(g => g.row[c])]))]);
  if (removed.length) actions.push(['BulkRemoveRecord', TABLES.elements, removed.map(([, b]) => b.id)]);
  return {
    actions,
    commit(ids = []) {
      let i = 0;
      for (const [key, entry] of next) base.set(key, entry.id ? entry : { ...entry, id: ids[i++] });
      for (const [key] of removed) base.delete(key);
    },
  };
}

// Ce que les lignes relues changent à l'écran : fusion à trois avec `base`, que la fonction met à jour. `local(key)` rend l'élément affiché. `skip(key)` : un élément en plein geste.
export function pullPlan(base, rows, local, skip = () => false) {
  const changes = [];
  const seen = new Set();
  for (const row of rows) {
    const key = String(row.Key || '');
    if (!key || seen.has(key)) continue;
    seen.add(key);
    if (skip(key)) continue;
    const remote = fromRow(row);
    const known = base.get(key);
    const frame = String(row.Frame ?? '');
    if (!known) { base.set(key, { id: row.id, el: remote, frame }); changes.push([key, remote]); continue; }
    known.id = row.id;
    if (FIELDS.every(f => same(known.el[f], remote[f]))) continue;
    const mine = local(key);
    base.set(key, { id: row.id, el: remote, frame });
    if (mine) changes.push([key, merge(known.el, mine, remote)]);
  }
  for (const key of [...base.keys()]) if (!seen.has(key) && !skip(key)) { base.delete(key); if (local(key)) changes.push([key, null]); }
  return changes;
}
