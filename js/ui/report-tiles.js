// Les tuiles d'un rapport que Board+ montre lui-même, sans l'extension « Graphique » : un chiffre, une jauge, une progression, un tableau, un tableau croisé, un texte. Le contenu vient de js/core/report.js,
// déjà calculé ; ici, seulement le DOM. `act` : { pick(filtres), sort(colonne) } ; `picked` : les filtres que cette tuile a posés.
import { h } from '../../kit/js/dom.js';

const meter = (part, level, label) => { const fill = h('span', { class: `bp-rep-fill bp-rep-${level}`, dataset: { color: 'orange' } }); fill.style.width = `${Math.round(part * 1000) / 10}%`; return h('div', { class: 'bp-rep-meter', role: 'img', 'aria-label': label }, fill); };
export const note = text => h('p', { class: 'bp-rep-why' }, text);
export const subText = (t, m) => [m.scale && `${m.scale.min} – ${m.scale.max}`, m.goal && t('report.goal', { part: m.goal.text, goal: m.goal.target }), m.trend && `${m.trend.up ? '▲' : '▼'} ${t('report.trend', { part: m.trend.text, from: m.trend.from })}`].filter(Boolean).join(' · ');
const cutLine = (t, cut) => cut && h('p', { class: 'bp-rep-cut' }, t('report.cut', cut));
const chosen = (picked, column, value) => picked.some(f => f.column === column && f.value === value);

function figure(t, m) {
  const value = h('div', { class: 'bp-rep-value' }, m.value);
  value.style.setProperty('--signs', String(Math.max(4, m.value.length)));
  return [value, m.scale ? meter(m.scale.part, 'plain', m.value) : m.goal ? meter(m.goal.fill, m.goal.level, m.goal.text) : null, h('div', { class: 'bp-rep-sub' }, subText(t, m))];
}
function bars(t, m, tile, picked, act) {
  const column = tile.definition.dimension;
  const some = picked.length > 0;
  return [...m.rows.map(r => h('button', { type: 'button', class: `bp-rep-line${some && !chosen(picked, column, r.name) ? ' bp-rep-rest' : ''}`, 'aria-pressed': String(chosen(picked, column, r.name)), on: { click: () => act.pick([[column, r.name]]) } },
    h('span', { class: 'bp-rep-name' }, r.name || t('report.empty')), h('b', null, r.value, r.goal && h('small', null, ` ${r.goal.text}`)), meter(r.goal?.fill ?? 0, r.goal?.level ?? 'plain', r.goal?.text ?? r.value))), cutLine(t, m.cut)];
}
function grid(t, m, sort, act) {
  const head = m.cols.map(c => h('th', { scope: 'col', class: c.number ? 'bp-rep-num' : '', 'aria-sort': sort?.id === c.id ? (sort.down ? 'descending' : 'ascending') : 'none' }, h('button', { type: 'button', title: t('report.sort', { name: c.name }), on: { click: () => act.sort(c.id) } }, c.name, sort?.id === c.id ? (sort.down ? ' ▼' : ' ▲') : '')));
  return [h('table', null, h('thead', null, h('tr', null, head)), h('tbody', null, m.rows.map(r => h('tr', null, r.map((v, i) => h('td', { class: m.cols[i].number ? 'bp-rep-num' : '' }, v)))))), m.rows.length ? null : note(t('chart.why.vide')), cutLine(t, m.cut)];
}
function cross(t, m, tile, picked, act) {
  const { dimension: down, columnDimension: over } = tile.definition;
  const off = (row, col) => picked.length > 0 && picked.some(f => (f.column === down && row !== null && f.value !== row) || (f.column === over && col !== null && f.value !== col));
  const pick = (label, pairs, rest) => h('button', { type: 'button', class: rest ? 'bp-rep-rest' : '', on: { click: () => act.pick(pairs) } }, label);
  const cell = (r, c, i) => { const td = h('td', { class: `bp-rep-num${c.heat === null ? '' : ' bp-rep-heat'}` }, pick(c.text, [[down, r.name], [over, m.cols[i]]], off(r.name, m.cols[i]))); if (c.heat !== null) td.style.setProperty('--heat', `${Math.round(8 + 46 * c.heat)}%`); return td; };
  return [h('table', null, h('thead', null, h('tr', null, h('td'), m.cols.map(c => h('th', { scope: 'col', class: 'bp-rep-num' }, pick(c || t('report.empty'), [[over, c]], off(null, c)))))),
    h('tbody', null, m.rows.map(r => h('tr', null, h('th', { scope: 'row' }, pick(r.name || t('report.empty'), [[down, r.name]], off(r.name, null))), r.cells.map((c, i) => cell(r, c, i)))))), cutLine(t, m.cut)];
}
// Les nœuds d'une tuile. Un chiffre et un texte n'ont rien à cliquer : on y attrape la carte pour la déplacer.
export function tileNodes(t, m, tile, { picked, sort, act }) {
  if (m.kind === 'figure') return figure(t, m);
  if (m.kind === 'text') return [h('div', { class: 'bp-rep-text' }, m.text)];
  if (m.kind === 'bars') return bars(t, m, tile, picked, act);
  if (m.kind === 'grid') return grid(t, m, sort, act);
  return cross(t, m, tile, picked, act);
}
export const isStill = m => !m.kind || m.kind === 'figure' || m.kind === 'text';
