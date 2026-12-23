// Ce que partagent le calendrier, la table et le kanban : un endroit où lâcher (allumé sous le pointeur), des notes qui y deviennent des lignes, une ligne que l'on tient pour la porter ailleurs.
import { h } from '../../kit/js/dom.js';
import { noteToCard } from '../core/cards.js';
import { isLocked, normalize } from '../core/model.js';
import { say } from './widgets.js';

const SLOP = 4;
const WRITTEN = ['note', 'text', 'shape'];
// L'endroit visé sous le pointeur, en ignorant ce que l'on tient : { node, el } ; null si un autre élément est posé devant.
export function under(app, e, selector, held = new Set()) {
  for (const top of document.elementsFromPoint(e.clientX, e.clientY)) {
    const n = top.closest?.('.bp-node');
    if (!n || held.has(n.dataset.key)) continue;
    const node = top.closest(selector);
    return node ? { node, el: app.store.get(n.dataset.key) } : null;
  }
  return null;
}
// Ce que l'on déplace peut-il entrer dans cette table ? « notes » : des textes écrits ; « cards » : des cartes de ses propres lignes.
export function fits(list, table) {
  const free = list.filter(el => el && !isLocked(el));
  if (!free.length) return null;
  if (free.every(el => WRITTEN.includes(el.type) && el.text.trim())) return 'notes';
  return free.every(el => el.link?.kind === 'row' && el.link.table === table) ? 'cards' : null;
}
export class Light {
  on(node, bad = false) {
    if (this.lit !== node) { this.off(); this.lit = node; }
    node?.classList.add(bad ? 'bp-land-no' : 'bp-land-over');
  }
  off() { this.lit?.classList.remove('bp-land-over', 'bp-land-no'); this.lit = null; }
}
// Pourquoi rien ne s'écrit dans une table ; null : on peut.
export const whyNot = (app, table) => (app.readOnly ? app.t('state.readOnlyWhy') : !app.cards.tables.has(table) ? app.t('card.goneWhy') : app.lockOf(table));
// Le texte d'une note sur une ligne, tel qu'il s'écrit dans une cellule.
export const lineOf = el => el.text.replace(/\s+/g, ' ').trim();

// Des notes deviennent des lignes de `table`. Une note reliée, groupée, commentée, votée ou confiée garde sa place en carte de sa ligne : ce qui y tient n'est pas perdu. Les autres sont dans la table, elles quittent le tableau.
export async function pour(app, { host, notes, table, action, as = 'row', cols, done }) {
  const { t, store, cards, sync } = app;
  const [ids] = await app.port.apply([action]);
  const here = notes.map((n, i) => ({ el: store.get(n.key), row: ids[i] })).filter(x => x.el);
  const lines = store.list().filter(el => el.type === 'line');
  const tied = ({ el }) => el.style.who || el.group || lines.some(l => l.from === el.key || l.to === el.key) || sync.votes.some(v => v.Element === el.key) || sync.comments.some(c => c.Element === el.key);
  const gone = here.filter(x => !tied(x)).map(x => x.el);
  store.run(s => {
    s.update(here.filter(tied).map(({ el, row }) => noteToCard(el, { kind: 'row', table: table.id, row, as, cols, name: lineOf(el) })));
    if (gone.length) s.remove(gone.map(el => el.key));
  });
  app.select([host.key]);
  await cards.refresh(true);
  const undo = async () => { try { await app.port.apply([['BulkRemoveRecord', table.id, ids]]); store.run(s => { s.addAll(gone.filter(el => !s.has(el.key)), { back: true }); s.update(here.filter(tied).map(({ el }) => el).filter(el => s.has(el.key))); }); await cards.refresh(true); } catch (error) { app.failed(error, false); } };
  say(done, { action: { label: t('tool.undo'), run: undo } });
  return ids;
}
let lastSaid = null;
// Écrit une ligne, le dit, et propose de revenir en arrière. Rend vrai si c'est écrit.
export async function writeRow(app, table, row, values, done) {
  const now = app.cards.rows.get(table)?.get(row) ?? {};
  const before = Object.fromEntries(Object.keys(values).map(id => [id, now[id] ?? null]));
  const write = async v => { try { await app.cards.write(table, row, v); return true; } catch (error) { app.failed(error, false); return false; } };
  const ok = await write(values);
  lastSaid?.(); // une case après l'autre : un seul message, celui de la dernière
  lastSaid = null;
  if (ok) lastSaid = say(done, { action: { label: app.t('tool.undo'), run: () => write(before) } });
  return ok;
}
// Tenir une ligne montrée dans un cadre : un clic l'ouvre ; lâchée, elle va où `drop` le dit. `drop` rend faux quand rien n'est visé : la ligne se pose en carte sur le tableau, hors du cadre.
export function carry(app, e, node, { host, over, drop, click, link, end = () => {} }) {
  const start = { x: e.clientX, y: e.clientY };
  let ghost = null;
  const stop = () => { ghost?.remove(); ghost = null; end(); };
  return { quiet: true, stop, move: ev => {
    if (!ghost && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < SLOP) return;
    if (!ghost) { if (!app.canEdit()) return; ghost = h('div', { class: 'bp-land-ghost bp-shade-soft' }, node.cloneNode(true)); ghost.style.width = `${node.getBoundingClientRect().width}px`; app.root.append(ghost); }
    ghost.style.transform = `translate(${ev.clientX + 8}px, ${ev.clientY + 6}px)`;
    over?.(ev);
  }, up: ev => {
    const moved = Boolean(ghost);
    stop();
    if (!moved) { click(); return; }
    if (drop?.(ev)) return;
    if (document.elementsFromPoint(ev.clientX, ev.clientY).some(n => n.closest?.('.bp-ui, .bp-float-bar') || n.closest?.('.bp-node')?.dataset.key === host.key)) return;
    app.commands.drop([normalize({ type: 'card', w: 260, h: 124, by: app.me.name, link })], app.camera.toWorld(ev.clientX, ev.clientY));
    app.cards.refresh(true);
  } };
}
