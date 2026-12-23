// Les cinq apps de la suite que le tableau sait montrer : où chacune garde ses fichiers, et ce qu'un fichier a à dire (un projet : où il en est ; un agenda : ses prochains rendez-vous ; un formulaire : ses
// réponses ; un rapport : ses graphiques). Pur : les lignes viennent de js/grist/apps.js. Les noms de tables et de colonnes se lisent en anglais puis en français (les documents d'avant leur renommage).
import { cellText } from './cards.js';
import { normalize } from './model.js';
import { nextTime } from './repeat.js';

const [NAME, AT, BY] = [['Name', 'Nom'], ['ModifiedAt', 'DateModif'], ['ModifiedBy', 'ModifiePar']];
// `heavy` : la table porte le contenu entier de chaque fichier (des dizaines de Mo) ; elle ne se lit que quand la personne ouvre la liste.
export const APPS = Object.freeze([
  { id: 'publipostage', name: 'Publipostage+', prefix: 'Publipostage_', tables: ['Publipostage_Templates', 'Publipostage_Modeles'], type: ['TemplateType', 'TypeModele'], base: 'document', hidden: ['reglages', 'macro'], heavy: true },
  { id: 'tuesday', name: 'Tuesday', prefix: 'Tuesday_', tables: ['Tuesday_Projects'], type: ['ProjectType'], base: 'projet' },
  { id: 'calendrier', name: 'Calendar+', prefix: 'Calendrier_', tables: ['Calendrier_Agendas'], type: ['Kind'], base: 'agenda' },
  { id: 'form', name: 'Form+', prefix: 'FormPlus_', tables: ['FormPlus_Forms', 'FormPlus_Formulaires'], type: ['FormType', 'TypeFormulaire'], base: 'formulaire' },
  { id: 'bi', name: 'Grist BI', prefix: 'BI_', tables: ['BI_Dashboard_Config'], type: ['ReportType', 'TypeRapport'], base: 'rapport' },
]);
export const EVENTS = 'Calendrier_Events';
export const appOf = id => APPS.find(a => a.id === id) ?? null;
// L'app à qui appartient une table, d'après son préfixe. Dans la suite, une app ne peut pas écrire dans la table d'une autre.
export const ownerOf = table => APPS.find(a => String(table).startsWith(a.prefix)) ?? null;
export const isAppFile = link => link?.kind === 'file' && Boolean(appOf(link.app));

const pick = (row, names) => { for (const n of names) if (row[n] !== undefined && row[n] !== null && row[n] !== '') return row[n]; return null; };
const parse = text => { try { const v = JSON.parse(text); return v && typeof v === 'object' ? v : null; } catch (error) { return null; } };
// Les fichiers d'une app, du plus récent au plus ancien : [{ app, id, type, name, at, by }].
export function filesOf(app, rows) {
  const list = (rows ?? []).map(r => ({ app: app.id, id: String(r.id), type: String(pick(r, app.type) ?? app.base), name: String(pick(r, NAME) ?? ''), at: Number(pick(r, AT)) || 0, by: String(pick(r, BY) ?? '') }));
  return list.filter(f => !app.hidden?.includes(f.type)).sort((a, b) => b.at - a.at || a.name.localeCompare(b.name));
}
// Les colonnes que cette liste demande, parmi celles de la table.
export const fileColumns = (app, table) => [...app.type, ...NAME, ...AT, ...BY].filter(id => table.columns.some(c => c.id === id));
export const matches = (file, words) => { const fold = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); return fold(`${file.name} ${file.by}`).includes(fold(words).trim()); };

// ---------- un projet de Tuesday ----------
const DONE = /(termin|done|fini|clos|fait|complete|livre|annul|cancel)/;
const fold = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function projectFacts(rows, table, cols, refs, now = Date.now() / 1000) {
  const status = table.columns.find(c => c.id === cols.status);
  const due = table.columns.find(c => c.id === cols.due);
  const counts = new Map((status?.choices ?? []).map(c => [c, 0]));
  let [done, late] = [0, 0];
  for (const r of rows) {
    const label = status ? cellText(r[status.id], status, refs) : '';
    if (status) counts.set(label, (counts.get(label) ?? 0) + 1);
    const over = DONE.test(fold(label));
    if (over) done++;
    else if (due && typeof r[due.id] === 'number' && r[due.id] && r[due.id] + 86400 < now) late++;
  }
  const parts = [...counts].filter(([, n]) => n).map(([label, n]) => ({ label, n, fill: status.choiceOptions?.[label]?.fillColor ?? null }));
  return { kind: 'project', table: table.id, total: rows.length, done, late, parts: status ? parts : [] };
}

// ---------- un agenda de Calendar+ ----------
const zoneOf = column => (column?.base === 'DateTime' ? column.type.split(':')[1] || 'UTC' : 'UTC');
const alive = r => !r.DeletedAt; // la corbeille de Calendar+
// Les événements d'un agenda, du plus proche au plus lointain, un par ligne : [{ row, start, end, repeats }]. `next` : la prochaine fois pour un événement qui se répète ; `upcoming` : seulement ceux à venir.
export function eventsOf(rows, table, agenda, { now = Date.now() / 1000, upcoming = true } = {}) {
  const zone = zoneOf(table.columns.find(c => c.id === 'Start'));
  const day = table.columns.find(c => c.id === 'Start')?.base === 'Date' ? 86400 : 0;
  const out = [];
  for (const row of rows) {
    if (row.Agenda !== Number(agenda) || typeof row.Start !== 'number' || !alive(row)) continue;
    const span = { start: row.Start, end: typeof row.End === 'number' && row.End >= row.Start ? row.End : row.Start };
    const next = nextTime(span, zone, row, now - day);
    if (upcoming && !next) continue;
    out.push({ row, ...(upcoming ? next : span), repeats: Boolean(row.Repeat) });
  }
  return out.sort((a, b) => a.start - b.start);
}
export function agendaFacts(rows, table, agenda, now) {
  const next = eventsOf(rows, table, agenda, { now });
  return { kind: 'agenda', table: table.id, total: rows.filter(r => r.Agenda === Number(agenda) && alive(r)).length, coming: next.length, next: next.slice(0, 3).map(({ row, start }) => ({ title: String(row.Title ?? ''), start })), column: table.columns.find(c => c.id === 'Start') };
}

// ---------- un formulaire de Form+ ----------
const SILENT = ['section', 'info', 'page', 'attachments', 'signature', 'map'];
// `sections` : les lignes de _grist_Views_section ; `tables` : le modèle du document. Rend { table, url, questions: [{ id, label, column }] } ; `table` est null tant que le formulaire n'est pas publié.
export function readForm(row, sections, tables) {
  const def = parse(pick(row, ['Definition'])) ?? {};
  const section = sections.find(s => s.id === Number(def.vsId || pick(row, ['WidgetSectionId', 'IdSectionWidget'])));
  const table = tables.find(t => t.ref === section?.tableRef) ?? null;
  const url = /^https?:\/\//i.test(def.publicUrl ?? '') ? def.publicUrl : null;
  const has = id => table?.columns.find(c => c.id === id);
  const asked = (Array.isArray(def.questions) ? def.questions : []).filter(q => q && !SILENT.includes(q.kind) && has(q.writeCol) && (!q.writeTable || q.writeTable === table.id)).map(q => ({ id: q.writeCol, label: String(q.label || has(q.writeCol).label), column: has(q.writeCol) }));
  const own = table ? table.columns.filter(c => !c.isFormula && c.base !== 'Attachments').map(c => ({ id: c.id, label: c.label, column: c })) : [];
  return { table, url, questions: asked.length ? asked : own };
}
export const formFacts = (form, rows) => ({ kind: 'form', table: form.table?.id ?? null, total: rows?.length ?? 0, questions: form.questions, url: form.url });
// Les réponses à une question, prêtes à devenir des notes ; les vides sont laissées, `most` au plus.
export const answersOf = (rows, column, refs, text = cellText) => rows.map(r => text(r[column.id], column, refs).replace(/\s+\n/g, '\n').trim()).filter(Boolean);

// ---------- un rapport de Grist BI ----------
// `read` : ce que `lireRapport` du kit rend. Les graphiques d'un rapport, page après page : [{ id, name, page, table, definition, why }] ; `why` : la raison du kit quand il ne se dessine pas.
export function chartsOf(read, drawn) {
  if (!read?.ok) return [];
  return read.pages.flatMap(page => page.tuiles.map(({ id, definition, grisee }) => ({ id, name: String(definition?.title ?? '').trim().slice(0, 120), page: page.nom, table: definition?.table || read.table, definition,
    why: grisee ? grisee.raison : drawn.includes(definition?.type) ? null : 'dessin' }))).map((c, i) => ({ ...c, rank: i + 1 }));
}
export const reportRow = row => ({ config: String(row.ConfigJSON ?? ''), table: String(row.TableId ?? '') });
const GENRES = { Text: 'text', Choice: 'text', Numeric: 'number', Int: 'number', Bool: 'bool', Date: 'date', DateTime: 'date', ChoiceList: 'list', RefList: 'list', Ref: 'text', Attachments: 'other' };
const stamp = (seconds, column) => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zoneOf(column), hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(seconds * 1000)).map(p => [p.type, p.value]));
  const day = `${parts.year}-${parts.month}-${parts.day}`;
  return column.base === 'DateTime' ? `${day}T${parts.hour}:${parts.minute}:${parts.second}` : day;
};
// Les lignes d'une table dans la forme que le module graphique du kit attend : dates en AAAA-MM-JJ, références en clair, une valeur illisible à null.
export function chartSource(table, rows, refs) {
  const colonnes = table.columns.map(c => ({ id: c.id, libelle: c.label, type: c.type, genre: GENRES[c.base] ?? 'any', format: null, ...(GENRES[c.base] === 'list' ? { element: 'text' } : {}) }));
  const cell = (value, c) => {
    const genre = GENRES[c.base] ?? 'any';
    if (value === null || value === undefined || genre === 'other') return null;
    if (genre === 'list') return Array.isArray(value) ? value.slice(1).map(v => cellText(v, { ...c, base: c.base === 'RefList' ? 'Ref' : 'Text' }, refs)).filter(Boolean) : null;
    if (c.base === 'Ref') return cellText(value, c, refs) || null;
    if (genre === 'date') return typeof value === 'number' && value ? stamp(value, c) : null;
    if (genre === 'number') return typeof value === 'number' && Number.isFinite(value) ? value : null;
    if (genre === 'bool') return typeof value === 'boolean' ? value : null;
    return typeof value === 'object' ? null : genre === 'any' ? value : String(value);
  };
  return { colonnes, lignes: rows.map(r => ({ id: r.id, ...Object.fromEntries(table.columns.map(c => [c.id, cell(r[c.id], c)])) })), reglages: {} };
}

// ---------- poser ----------
export const MOST = 200; // au-delà, le tableau ne se lit plus
// Les réponses à une question : un cadre à son nom, une note par réponse. Les notes ne sont signées de personne : ce n'est pas qui les pose qui les a écrites.
export function layAnswers(question, answers, { by = '', color = 'yellow' } = {}) {
  const [side, gap, pad] = [170, 16, 24];
  const cols = Math.max(2, Math.ceil(Math.sqrt(answers.length)));
  const rows = Math.max(1, Math.ceil(answers.length / cols));
  const frame = normalize({ type: 'frame', w: pad * 2 + cols * (side + gap) - gap, h: pad * 2 + rows * (side + gap) - gap, text: question, by });
  return [frame, ...answers.map((text, i) => normalize({ type: 'note', x: pad + (i % cols) * (side + gap), y: pad + Math.floor(i / cols) * (side + gap), w: side, h: side, text, color }))];
}
export const CHART = Object.freeze({ w: 420, h: 320 });
export const chartLink = (report, chart, name) => ({ kind: 'chart', app: 'bi', id: String(report), tile: chart.id, name });
// Des graphiques, trois par rangée au plus.
export const layCharts = (links, by = '') => links.map((link, i) => normalize({ type: 'card', ...CHART, x: (i % 3) * (CHART.w + 24), y: Math.floor(i / 3) * (CHART.h + 24), by, link }));
// Où l'image d'un graphique se dessine dans sa carte (la même place dans l'export, js/core/svg.js) ; une carte géante garde une image raisonnable.
export function chartBox(el) {
  const [w, h] = [Math.max(40, el.w - 24), Math.max(40, el.h - 72)];
  const k = Math.min(1, 1400 / Math.max(w, h));
  const up = Math.max(1, 120 / Math.min(w * k, h * k)); // une carte minuscule se dessine plus grand, puis se réduit
  return { w: Math.min(4000, Math.round(w * k * up)), h: Math.min(4000, Math.round(h * k * up)) };
}
