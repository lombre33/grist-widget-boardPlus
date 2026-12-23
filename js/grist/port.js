// Le port de données vers Grist (API des widgets, accès complet) : un adaptateur mince. Seul endroit de l'app qui nomme `grist`. Tout ce qui se calcule est dans js/core/.
import { createAttachments } from './attachments.js';
import { OPTIONAL, rowsOf, SCHEMA, TABLES } from '../core/rows.js';

const parse = text => { try { return JSON.parse(text) || {}; } catch (error) { return {}; } };

// Les tables du document et leurs colonnes, d'après les tables internes de Grist (lecture déclarée dans gfs.json).
export function documentModel(tables, columns) {
  const cols = rowsOf(columns);
  const byRef = new Map(cols.map(c => [c.id, c]));
  return rowsOf(tables).filter(t => t.tableId && !t.summarySourceTable).map(t => ({
    ref: t.id, id: t.tableId,
    columns: cols.filter(c => c.parentId === t.id && c.colId !== 'manualSort' && !c.colId.startsWith('gristHelper_')).sort((a, b) => a.parentPos - b.parentPos).map(c => {
      const options = parse(c.widgetOptions);
      const [base, arg] = String(c.type).split(':');
      return { id: c.colId, label: c.label || c.colId, type: c.type, base, refTable: base === 'Ref' || base === 'RefList' ? arg : null, visible: byRef.get(c.visibleCol)?.colId ?? null, isFormula: Boolean(c.isFormula),
        choices: Array.isArray(options.choices) ? options.choices : [], choiceOptions: options.choiceOptions ?? {} };
    }),
  }));
}
// Un refus de droits (à dire une fois, l'app passe en lecture seule), à distinguer d'une panne (à réessayer).
export const isDenied = error => /access|denied|blocked|permission|not allowed|read.?only|GFS_LECTURE_SEULE|GFS_ACCES/i.test(`${error?.code ?? ''} ${error?.message ?? error}`);

// Les actions qui créent les tables manquantes. Hors de GFS, deux colonnes de présence se remplissent seules avec le nom et l'adresse de la personne (formule déclenchée à la création
// de la ligne) ; dans GFS, l'identité vient de GFS et aucune formule n'est posée. `needed` : seulement celles sans lesquelles l'app ne s'ouvre pas ; `only` : une seule table.
export function missingTables(model, { hosted = false, needed = false, only = null } = {}) {
  const has = new Set(model.map(t => t.id));
  return Object.entries(SCHEMA).filter(([id]) => !has.has(id) && (!only || id === only) && !(needed && OPTIONAL.includes(id))).map(([id, cols]) => ['AddTable', id, cols.map(c => {
    const auto = !hosted && id === TABLES.live && { Name: 'user.Name', Email: 'user.Email' }[c.id];
    return { ...c, label: c.id, isFormula: false, ...(auto ? { formula: auto, recalcWhen: 0 } : {}) };
  })]);
}

// Range les pages des tables neuves sous la page du widget (règle du porteur du 03/12). Jamais bloquant : si Grist refuse, les pages restent en bas.
async function nestPages(api, section, views) {
  try {
    const [sections, pages] = (await Promise.all([api.fetchTable('_grist_Views_section'), api.fetchTable('_grist_Pages')])).map(rowsOf);
    const parent = pages.find(p => p.viewRef === sections.find(s => s.id === section)?.parentId);
    const moved = pages.filter(p => views.includes(p.viewRef));
    if (!parent || !moved.length) return;
    const rest = pages.filter(p => !views.includes(p.viewRef)).sort((a, b) => a.pagePos - b.pagePos);
    let last = rest.indexOf(parent);
    while (rest[last + 1] && rest[last + 1].indentation > parent.indentation) last++;
    const low = rest[last].pagePos;
    const step = ((rest[last + 1]?.pagePos ?? low + 1) - low) / (moved.length + 1);
    await api.applyUserActions([['BulkUpdateRecord', '_grist_Pages', moved.map(p => p.id), { indentation: moved.map(() => parent.indentation + 1), pagePos: moved.map((_, i) => low + step * (i + 1)) }]]);
  } catch (error) { /* le rangement des pages est un confort */ }
}

export function createGristPort(grist, { hosted = false } = {}) {
  const api = grist.docApi;
  const listeners = new Set();
  let options = null;
  grist.onOptions?.((values, settings) => { options = values ?? {}; for (const fn of listeners) fn(settings); });
  return {
    demo: false, hosted,
    files: createAttachments({ api }),
    async model() { const [t, c] = await Promise.all([api.fetchTable('_grist_Tables'), api.fetchTable('_grist_Tables_column')]); return documentModel(t, c); },
    async rows(table) { return rowsOf(await api.fetchTable(table)); },
    async apply(actions) { return (await api.applyUserActions(actions))?.retValues ?? []; },
    // Le document entier est-il en écriture pour cette personne ? Une liasse vide n'écrit rien et ne laisse rien dans l'historique, mais Grist la refuse à qui ne fait que lire.
    async writable() { try { await api.applyUserActions([]); return true; } catch (error) { return !isDenied(error); } },
    async createTables(model, only = null) {
      const actions = missingTables(model, { hosted, only });
      if (!actions.length) return;
      const made = await this.apply(actions);
      if (hosted) return;
      const section = await grist.viewApi?.getSectionId?.().catch?.(() => null) ?? await findSection(api);
      if (section) await nestPages(api, section, made.flatMap(r => (r?.views ?? []).map(v => v.id)));
    },
    async documentName() { try { return await api.getDocName(); } catch (error) { return null; } },
    onAccess(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    setting(key) { return options?.[key] ?? null; },
    async saveSetting(key, value) { await grist.setOption(key, value); },
  };
}
// Seule, l'app ne connaît pas sa section : on prend la seule qui porte son adresse ; s'il y en a plusieurs, on ne range rien.
async function findSection(api) {
  try {
    const here = `${location.origin}${location.pathname}`.replace(/index\.html$/, '').toLowerCase();
    const mine = rowsOf(await api.fetchTable('_grist_Views_section')).filter(s => { const c = parse(parse(s.options).customView); return s.parentId && typeof c.url === 'string' && c.url.toLowerCase().startsWith(here); });
    return mine.length === 1 ? mine[0].id : null;
  } catch (error) { return null; }
}
