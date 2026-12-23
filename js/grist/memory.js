// Le même port, sans Grist : des tables en mémoire. Sert la démonstration (la page ouverte hors de Grist) et les essais du navigateur. Rien n'est gardé.
import { missingTables } from './port.js';

const column = (id, type, more = {}) => { const [base, arg] = type.split(':'); return { id, label: id, type, base, refTable: base.startsWith('Ref') ? arg : null, visible: null, isFormula: false, choices: [], choiceOptions: {}, ...more }; };

export function createMemoryPort(tables = [], { hosted = false, files = [] } = {}) {
  const data = new Map(tables.map(t => [t.id, { columns: t.columns.map(c => column(c[0], c[1], c[2])), rows: new Map(t.rows.map((r, i) => [i + 1, { id: i + 1, ...r }])), next: t.rows.length + 1 }]));
  const table = id => { const t = data.get(id); if (!t) throw new Error(`Table not found: ${id}`); return t; };
  const act = {
    AddTable(id, cols) { data.set(id, { columns: cols.map(c => column(c.id, c.type)), rows: new Map(), next: 1 }); return { table_id: id, views: [] }; },
    AddRecord(id, row, values) { const t = table(id); const n = row ?? t.next; t.next = Math.max(t.next, n) + 1; t.rows.set(n, { id: n, ...Object.fromEntries(t.columns.map(c => [c.id, c.type === 'Text' ? '' : null])), ...values }); return n; },
    UpdateRecord(id, row, values) { const r = table(id).rows.get(row); if (!r) throw new Error('Record not found'); Object.assign(r, values); return null; },
    RemoveRecord(id, row) { table(id).rows.delete(row); return null; },
  };
  const each = (name, id, rows, cols) => rows.map((row, i) => act[name](id, row, cols && Object.fromEntries(Object.entries(cols).map(([c, v]) => [c, v[i]]))));
  Object.assign(act, { BulkAddRecord: (id, rows, cols) => each('AddRecord', id, rows, cols), BulkUpdateRecord: (id, rows, cols) => { each('UpdateRecord', id, rows, cols); return null; }, BulkRemoveRecord: (id, rows) => { each('RemoveRecord', id, rows); return null; } });
  const wait = () => new Promise(resolve => { setTimeout(resolve, 5); });
  const kept = new Map(files.map((read, i) => [i + 1, read])); // les pièces jointes : numéro -> ce qui rend leur Blob
  const port = {
    demo: true, hosted,
    files: { async reachable() { return true; }, async read(id) { await wait(); return (await kept.get(id)?.()) ?? null; }, async upload(file) { kept.set(kept.size + 1, () => file); return kept.size; } },
    async model() { return [...data].map(([id, t], i) => ({ ref: i + 1, id, columns: t.columns })).filter(t => !t.id.startsWith('_grist')); },
    async rows(id) { await wait(); return [...table(id).rows.values()].map(r => structuredClone(r)); },
    async apply(actions) { await wait(); return structuredClone(actions).map(([name, ...args]) => act[name](...args)); },
    async createTables(model, only = null) { await port.apply(missingTables(model, { hosted: true, only })); },
    async writable() { return true; },
    async documentName() { return null; }, onAccess: () => () => {}, setting: () => null, async saveSetting() {},
  };
  return port;
}
