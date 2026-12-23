// Les lignes que les cartes montrent : lues dans leurs tables, gardées en mémoire, relues de temps en temps. Rien n'en est copié dans le tableau.
import { rowsById, visibleMap } from './refs.js';
import { TASKS_TABLE, tuesdayMappings, viewOf } from '../core/cards.js';
import { dataOf } from '../core/merge.js';

const EVERY = 15000;
export const FRESH = 60000; // une fenêtre rouverte dans la minute ne relit pas ce qu'elle vient de lire
export class CardData {
  constructor(port, store) { this.port = port; this.store = store; this.tables = new Map(); this.rows = new Map(); this.refs = new Map(); this.tuesday = new Map(); this.at = 0; this.seen = new Map(); this.onChange = () => {}; this.busy = null; }
  async setModel(model) {
    this.tables = new Map(model.map(t => [t.id, t]));
    this.tuesday = new Map();
    if (this.tables.has(TASKS_TABLE)) { try { this.tuesday = tuesdayMappings(await this.port.rows(TASKS_TABLE), model); } catch (error) { /* sans les projets de Tuesday, les colonnes se devinent */ } }
  }
  used() { return [...new Set(this.store.list().filter(el => ['row', 'data', 'calendar', 'table', 'kanban'].includes(el.link?.kind) || (el.type === 'image' && el.style.page?.table)).map(el => (el.type === 'image' && el.style.page?.table) || el.link.table))]; }
  // Les lignes d'une table, et le texte de ses références : les tables visées se lisent en même temps, chacune une fois, même si dix colonnes la visent. `early` reçoit les lignes sans attendre les références.
  async read(table, { early = null } = {}) {
    const t = this.tables.get(table);
    if (!t) { this.rows.delete(table); return []; }
    const targets = new Map();
    for (const c of t.columns) if (c.refTable && c.visible && this.tables.has(c.refTable)) targets.set(c.refTable, [...(targets.get(c.refTable) ?? []), c]);
    const own = this.port.rows(table).then(rows => { this.rows.set(table, rowsById(rows)); early?.(rows); return rows; });
    const others = [...targets].map(async ([target, columns]) => {
      const rows = await (target === table ? own : this.port.rows(target));
      const known = this.refs.get(target) ?? new Map();
      for (const c of columns) known.set(c.visible, visibleMap(rows, c.visible));
      this.refs.set(target, known);
    });
    const [rows] = await Promise.all([own, ...others]);
    this.seen.set(table, Date.now());
    return rows;
  }
  // Ce qui est déjà lu d'une table : { rows, fresh }, ou null.
  kept(table) { const rows = this.rows.get(table); return rows && this.seen.has(table) ? { rows: [...rows.values()], fresh: Date.now() - this.seen.get(table) < FRESH } : null; }
  // Relit les tables des cartes posées quand elles ont vieilli (ou tout de suite avec `force`).
  refresh(force = false) {
    // Une relecture demandée après une écriture ne se contente pas de celle qui était déjà partie : elle ne verrait pas ce qui vient d'être écrit.
    if (this.busy) { if (force) this.again ??= this.busy.then(() => { this.again = null; return this.refresh(true); }); return this.again ?? this.busy; }
    const used = this.used();
    if (!used.length || (!force && Date.now() - this.at < EVERY && used.every(t => this.rows.has(t) || !this.tables.has(t)))) return Promise.resolve();
    this.busy = (async () => {
      const before = JSON.stringify(used.map(t => [...(this.rows.get(t) ?? [])]));
      for (const t of used) await this.read(t).catch(() => this.rows.delete(t));
      this.at = Date.now();
      if (force || JSON.stringify(used.map(t => [...(this.rows.get(t) ?? [])])) !== before) this.onChange();
    })().finally(() => { this.busy = null; });
    return this.busy;
  }
  loaded(link) { return !this.tables.has(link.table) || this.rows.has(link.table); }
  view(link, lang) { return viewOf(link, this.tables.get(link.table), this.rows.get(link.table)?.get(link.row), this.refs, lang); }
  // Les lignes qu'un élément d'une maquette montre, ou null tant qu'elles ne sont pas lues.
  data(link, lang) { return link ? dataOf(link, this.tables.get(link.table), this.rows.get(link.table), this.refs, lang) : null; }
  async write(table, row, values) { await this.port.apply([['UpdateRecord', table, row, values]]); await this.refresh(true); }
}
