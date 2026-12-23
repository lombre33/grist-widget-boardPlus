// Les données de Grist dans un design ou une maquette : les variables `#Table.Colonne` (la syntaxe de Publipostage+) et les lignes d'un élément d'interface. Pur.
import { cellText, dateText } from './cards.js';

const VARIABLE = /#([A-Za-z_]\w*)\.([A-Za-z_]\w*)/g;
// Les variables d'une liste d'éléments : [{ table, column }], sans doublon.
export function variablesOf(list) {
  const out = new Map();
  for (const el of list) for (const [, table, column] of String(el.text ?? '').matchAll(VARIABLE)) out.set(`${table}.${column}`, { table, column });
  return [...out.values()];
}
export const cell = (row, column, refs, lang) => (column.base === 'Date' || column.base === 'DateTime' ? dateText(row[column.id], column, lang) : cellText(row[column.id], column, refs));
// Le texte rempli avec une ligne de `table`. Une variable d'une autre table ou d'une colonne absente reste écrite : elle se voit, et rien n'est inventé.
export function fill(text, table, row, refs, lang = 'fr') {
  return String(text ?? '').replace(VARIABLE, (whole, id, name) => {
    const column = id === table.id ? table.columns.find(c => c.id === name) : null;
    return column ? cell(row, column, refs, lang) : whole;
  });
}
export const fillAll = (list, table, row, refs, lang) => list.map(el => (el.text.includes('#') ? { ...el, text: fill(el.text, table, row, refs, lang) } : el));
// Ce qui manque pour remplir ces éléments avec `table` : les variables d'une autre table ou d'une colonne inconnue, telles qu'écrites.
export const strays = (list, table) => variablesOf(list).filter(v => v.table !== table.id || !table.columns.some(c => c.id === v.column)).map(v => `#${v.table}.${v.column}`);

// Les lignes qu'un élément d'interface montre. link : { kind: 'data', table, cols } ; null tant que la table n'est pas lue ou n'existe plus.
export function dataOf(link, table, rows, refs, lang = 'fr', limit = 50) {
  if (link?.kind !== 'data' || !table || !rows) return null;
  const columns = (Array.isArray(link.cols) ? link.cols : []).map(id => table.columns.find(c => c.id === id)).filter(Boolean);
  if (!columns.length) return null;
  return { heads: columns.map(c => c.label), rows: [...rows.values()].slice(0, limit).map(r => columns.map(c => cell(r, c, refs, lang))) };
}
