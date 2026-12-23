// Les cartes des autres apps : ce qu'une ligne de n'importe quelle table montre sur le tableau. Pur : les tables et les lignes viennent de js/grist/. Rien n'est copié dans le
// tableau : la carte garde { table, row, cols } et la ligne se relit dans Grist.
import { nextTime } from './repeat.js';

export const TASKS_TABLE = 'Tuesday_Projects';
const fold = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const NAMES = {
  title: /(titre|title|^nom|^name|tache|task|intitule|libelle|objet|sujet|summary)/, status: /(statut|status|etat|^state|avancement|progress)/, person: /(responsable|assign|personne|^person|owner|pilote|charge|qui)/,
  start: /(debut|start|^date)/, end: /(^fin|_fin|^end|date.?fin)/, due: /(echeance|^due|deadline|limite|date.?fin|^fin|^end)/, place: /(lieu|place|salle|location|room)/,
  email: /(e-?mail|courriel|^mel)/, role: /(fonction|poste|^role|metier|job|title$|titre$)/, phone: /(tel|phone|mobile)/, photo: /(photo|avatar|portrait|visage|image|picture|trombi)/, first: /(prenom|first)/,
};
const TYPES = { title: ['Text', 'Any'], status: ['Choice'], person: ['Ref', 'RefList', 'Text', 'Choice', 'ChoiceList'], start: ['Date', 'DateTime'], end: ['Date', 'DateTime'], due: ['Date', 'DateTime'], place: ['Text', 'Choice', 'Ref'],
  email: ['Text', 'Any'], role: ['Text', 'Choice', 'Ref'], phone: ['Text', 'Any'], photo: ['Attachments'], first: ['Text'] };
export const ROLES = Object.freeze({ task: ['title', 'status', 'person', 'due'], event: ['title', 'start', 'end', 'place'], person: ['title', 'first', 'role', 'email', 'phone', 'photo'], row: ['title'] });

export const isOwnTable = id => /^(Board_|GFS_|Tuesday_|_grist_|Publipostage_|FormPlus_|BI_|Automation)/.test(id) || id === 'Calendrier_Agendas';
export const columnsFor = (table, role) => table.columns.filter(c => TYPES[role].includes(c.base));
export function guess(table, role, taken = []) {
  const free = columnsFor(table, role).filter(c => !taken.includes(c.id));
  const named = free.find(c => NAMES[role].test(fold(c.id)) || NAMES[role].test(fold(c.label)));
  return named?.id ?? (role === 'title' ? free.find(c => c.base === 'Text')?.id ?? null : null);
}
export function guessAll(table, as) {
  const cols = {};
  for (const role of ROLES[as] ?? ROLES.row) { const id = guess(table, role, Object.values(cols)); if (id) cols[role] = id; }
  return cols;
}
// Les projets de Tuesday disent eux-mêmes quelle table porte des tâches et le rôle de chaque colonne : on les croit plutôt que de deviner.
export function tuesdayMappings(rows, tables) {
  const out = new Map();
  for (const r of rows ?? []) {
    const table = tables.find(t => t.id === r.Source);
    if (!table || out.has(table.id)) continue;
    const has = id => (id && table.columns.some(c => c.id === id) ? id : null);
    const cols = { title: has(r.ColTitle), status: has(r.ColStatus), person: has(r.ColAssignee), due: has(r.ColDue), start: has(r.ColStart) };
    for (const k of Object.keys(cols)) if (!cols[k]) delete cols[k];
    if (cols.title) out.set(table.id, { name: String(r.Name ?? ''), cols });
  }
  return out;
}
// De quoi parle une table : 'task', 'event', 'person' ou 'row'.
export function kindOf(table, tuesday = new Map()) {
  if (tuesday.has(table.id)) return 'task';
  const name = fold(table.id);
  const g = role => guess(table, role);
  if (table.id === 'Calendrier_Events' || (/(event|evenement|agenda|rdv|reunion|calend)/.test(name) && g('start'))) return 'event';
  if (/(tache|task|todo|action)/.test(name) && g('title')) return 'task';
  if (g('email') && g('title')) return 'person';
  if (g('status') && (g('due') || g('person'))) return 'task';
  if (g('start') && g('end')) return 'event';
  return 'row';
}

export const cellText = (value, column, refs) => {
  if (value === null || value === undefined || value === '') return '';
  if (Array.isArray(value)) {
    if (value[0] === 'L') return value.slice(1).map(v => cellText(v, column ? { ...column, base: column.base === 'RefList' ? 'Ref' : 'Text' } : null, refs)).filter(Boolean).join(', ');
    return '';
  }
  if (column?.base === 'Ref') return typeof value === 'number' ? (value ? String(refs?.get(column.refTable)?.get(column.visible)?.get(value) ?? `#${value}`) : '') : String(value);
  if (typeof value === 'boolean') return value ? '✓' : '';
  return String(value);
};
// Un format de date coûte cher à fabriquer et rien à garder : sur 5 000 événements, une seconde de moins.
const formats = new Map();
function formatOf(lang, options) {
  const key = `${lang} ${JSON.stringify(options)}`;
  if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat(lang, options));
  return formats.get(key);
}
export function dateText(value, column, lang, { time = true } = {}) {
  if (typeof value !== 'number') return '';
  const zone = column.base === 'DateTime' ? (column.type.split(':')[1] || 'UTC') : 'UTC';
  const options = { day: 'numeric', month: 'short', year: 'numeric', timeZone: zone, ...(time && column.base === 'DateTime' ? { hour: '2-digit', minute: '2-digit' } : {}) };
  try { return formatOf(lang, options).format(new Date(value * 1000)); } catch (error) { return new Date(value * 1000).toISOString().slice(0, 10); }
}

// Le début et la fin d'un événement ; le même jour n'est dit qu'une fois.
function spanText(row, start, end, lang) {
  const [a, b] = [start, end].map(c => (c ? dateText(row[c.id], c, lang) : ''));
  if (!a || !b || a === b) return a || b;
  const sameDay = dateText(row[start.id], start, lang, { time: false }) === dateText(row[end.id], end, lang, { time: false });
  if (!sameDay || end.base !== 'DateTime') return `${a} – ${b}`;
  return `${a} – ${formatOf(lang, { hour: '2-digit', minute: '2-digit', timeZone: end.type.split(':')[1] || 'UTC' }).format(new Date(row[end.id] * 1000))}`;
}

// Un événement de Calendar+ qui se répète montre sa prochaine fois ; la série finie, sa première.
function coming(row, start, end, now) {
  if (!row.Repeat || !start || typeof row[start.id] !== 'number') return row;
  const from = row[start.id];
  const next = nextTime({ start: from, end: end && row[end.id] >= from ? row[end.id] : from }, start.type.split(':')[1] || 'UTC', row, start.base === 'Date' ? now - 86400 : now);
  return next ? { ...row, [start.id]: next.start, ...(end && row[end.id] ? { [end.id]: next.end } : {}) } : row;
}
// Ce qu'une carte montre : { as, title, status, person, dates, place, role, email, phone, late, missing }. `refs` : Map table -> Map colonne -> Map ligne -> texte.
export function viewOf(link, table, row, refs, lang = 'fr', now = Date.now() / 1000) {
  if (!table || !row) return { as: link.as ?? 'row', title: link.name ?? '', missing: true };
  const col = role => table.columns.find(c => c.id === link.cols?.[role]);
  const text = role => { const c = col(role); return c ? cellText(row[c.id], c, refs) : ''; };
  const date = role => { const c = col(role); return c ? dateText(row[c.id], c, lang) : ''; };
  const as = link.as ?? 'row';
  const out = { as, title: [text('first'), text('title')].filter(Boolean).join(' '), missing: false, person: text('person'), place: text('place'), role: text('role'), email: text('email'), phone: text('phone') };
  // Une carte posée avant que la table n'ait des photos les trouve quand même.
  const photo = as === 'person' && table.columns.find(c => c.id === guess(table, 'photo'));
  if (photo) { const cell = row[photo.id]; out.photo = Array.isArray(cell) && Number.isInteger(cell[1]) ? cell[1] : null; }
  const status = col('status');
  if (status) { const label = cellText(row[status.id], status, refs); const o = status.choiceOptions?.[label] ?? {}; out.status = { label, fill: o.fillColor ?? null, text: o.textColor ?? null }; }
  if (as === 'event') out.dates = spanText(coming(row, col('start'), col('end'), now), col('start'), col('end'), lang);
  else if (col('due')) { out.dates = date('due'); const v = row[col('due').id]; out.late = typeof v === 'number' && v + 86400 < now && !/(termin|done|fini|clos|fait|complete)/.test(fold(out.status?.label)); }
  if (as === 'row') out.lines = table.columns.filter(c => c.id !== link.cols?.title && !c.id.startsWith('gristHelper') && c.id !== 'manualSort').map(c => [c.label, c.base === 'Date' || c.base === 'DateTime' ? dateText(row[c.id], c, lang) : cellText(row[c.id], c, refs)]).filter(([, v]) => v).slice(0, 3);
  return out;
}
// Les lignes de texte d'une carte, pour l'export en image et pour le lecteur d'écran.
export function cardLines(view) {
  const main = [view.status?.label, view.dates, view.person, view.place, view.role, view.email, view.phone].filter(Boolean);
  return [...main, ...(view.lines ?? []).map(([k, v]) => `${k} : ${v}`)];
}

// Notes -> lignes à ajouter dans la table des tâches. values : { status, person } déjà au format de la cellule.
// La personne d'une note dans une colonne de la table : un texte, un choix qui existe, ou la ligne qui porte son nom ou son adresse. null : elle n'y a pas d'équivalent.
export function personCell(who, column, refs) {
  if (!who?.name) return null;
  const wanted = [who.name, who.email].filter(Boolean).map(fold);
  if (column.base === 'Ref' || column.base === 'RefList') return [...(refs?.get(column.refTable)?.get(column.visible) ?? [])].find(([, label]) => wanted.includes(fold(label)))?.[0] ?? null;
  if (column.base === 'Choice' || column.base === 'ChoiceList') return column.choices.find(x => wanted.includes(fold(x))) ?? null;
  return who.name;
}
export function taskRows(notes, table, cols, { status = null, person = null, refs = null } = {}) {
  const writable = id => { const c = table.columns.find(x => x.id === id); return c && !c.isFormula ? c : null; };
  const title = writable(cols.title);
  if (!title) return null;
  const values = { [title.id]: notes.map(n => n.text.replace(/\s+/g, ' ').trim()) };
  if (status && writable(cols.status)) values[cols.status] = notes.map(() => status);
  const c = writable(cols.person);
  const cells = c ? notes.map(n => person || personCell(n.style?.who, c, refs)) : [];
  if (cells.some(Boolean)) values[c.id] = cells.map(p => (c.base === 'RefList' || c.base === 'ChoiceList' ? p && ['L', p] : p || (c.base === 'Ref' ? 0 : '')));
  return ['BulkAddRecord', table.id, notes.map(() => null), values];
}
// Un connecteur, un vote ou un commentaire suit la note devenue carte : la clé de l'élément ne change pas, seul ce qu'il est change.
export const noteToCard = (note, link) => ({ key: note.key, type: 'card', w: Math.max(240, note.w), h: 124, text: '', color: 'gray', style: { size: undefined, bold: undefined }, link });
// L'empreinte d'une ligne : elle change quand une de ses valeurs change (les dates de modification comprises), quel que soit l'ordre des colonnes.
export function rowSign(row) {
  const text = JSON.stringify(Object.keys(row).sort().map(k => [k, row[k]]));
  let [a, b] = [0x811c9dc5, 0x1505];
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b, 33) ^ c; }
  return `${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}
