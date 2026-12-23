// Les tables posées sur le tableau : la vraie table de Grist, vivante, et la table libre. Un double clic écrit dans une case ; dans la première, il corrige la ligne de Grist. Le tri, le filtre et
// les colonnes sont ceux du tableau, les mêmes pour tous ; la page de lignes affichée est propre à chaque écran.
import { h } from '../../kit/js/dom.js';
import { fieldsOf, fromField, toField } from '../core/record.js';
import { isLocked } from '../core/model.js';
import { LINE, wrap } from '../core/textfit.js';
import { addColumn, addLine, alignColumn, columnsOf, dropColumn, dropLine, freeView, growLine, isFree, isLive, isTable, linesOf, liveView, newRow, setSlot, shiftColumn, slideFree, slideLive, titleColumn, valuesIn } from '../core/table.js';
import { button, divider, grey, say, select } from './widgets.js';
import { carry, fits, Light, lineOf, pour, under, whyNot, writeRow } from './land.js';
import { icon } from './icons.js';
import { openMenu, openPanel } from './menu.js';

const ARROWS = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] };
export class Tables {
  constructor(app, measure) {
    this.app = app;
    this.measure = measure;
    this.from = new Map(); // la première ligne affichée de chaque table, sur cet écran
    this.at = null; // la case choisie : { key, row, col }
    this.edit = null; // la case en train de s'écrire
    this.lamp = new Light();
    this.heard = new WeakSet();
    app.on('selection', () => { if (this.at && !app.sel.has(this.at.key)) this.mark(null); });
  }
  rows(el) { return [...(this.app.cards.rows.get(el.link.table)?.values() ?? [])]; }
  table(el) { return this.app.cards.tables.get(el.link.table) ?? null; }
  view(el) {
    const { cards, lang, t } = this.app;
    if (isFree(el)) return freeView(el);
    const view = liveView(el, this.table(el), this.rows(el), cards.refs, lang, this.from.get(el.key) ?? 0);
    const last = view.from + view.rows.length;
    return { ...view, count: view.total ? t('table.count', { from: view.from + 1, to: last, n: view.total }) : t(view.all ? 'table.noMatch' : 'insert.emptyTable') };
  }

  // ---------- montrer ----------
  content(el) {
    const { t, cards } = this.app;
    if (isFree(el)) { const lines = linesOf(el).map(r => r.filter(Boolean).join(' · ')).filter(Boolean); return { icon: 'table', kind: t('table.free'), title: lines[0] ?? t('table.free'), lines: lines.slice(0, 40), free: true }; }
    const view = this.view(el);
    return { icon: 'table', kind: t('table.kind'), title: view.title, lines: view.rows.map(r => r.cells.map(c => c.text).filter(Boolean).join(' · ')).slice(0, 40), missing: cards.loaded(el.link) && !cards.rows.has(el.link.table), grid: view };
  }
  paint(n, el) {
    const back = n.contains(document.activeElement);
    if (this.edit?.key === el.key && n.contains(this.edit.input)) return; // la case en cours d'écriture garde sa place
    n.classList.add(isFree(el) ? 'bp-free' : 'bp-live');
    if (!this.heard.has(n)) { this.heard.add(n); n.addEventListener('keydown', e => this.key(e, el.key)); }
    if (isFree(el)) this.#free(n, el); else this.#live(n, el);
    if (this.at?.key === el.key) { const node = this.cell(this.at); if (node) { node.classList.add('bp-tab-at'); if (back) node.focus({ preventScroll: true }); } else this.at = null; }
  }
  #cell(content, row, column, more = {}) { return h('div', { class: `bp-tab-cell${more.num ? ' bp-tab-num' : ''}`, role: more.role ?? 'cell', tabindex: -1, dataset: { act: 'cell', row, col: column }, title: more.title }, content); }
  #free(n, el) {
    const { t } = this.app;
    const view = freeView(el);
    const rows = view.rows.map((r, j) => {
      const head = view.head && j === 0;
      const line = h('div', { class: `bp-tab-row${head ? ' bp-tab-head' : ''}`, role: 'row' }, view.columns.map((c, i) => { const cell = this.#cell(h('span', null, r.cells[i]), r.id, c.id, { role: head ? 'columnheader' : 'cell' }); cell.style.textAlign = c.align ?? 'left'; if (j === 0 && i < view.columns.length - 1) cell.append(this.#split(i)); return cell; }));
      Object.assign(line.style, { height: `${r.h}px`, gridTemplateColumns: view.columns.map(c => `${c.w}px`).join(' ') });
      return line;
    });
    n.replaceChildren(h('div', { class: 'bp-tab-grid', role: 'table', 'aria-label': t('table.free') }, rows));
    n.setAttribute('aria-label', `${t('table.free')}, ${t('table.size', { rows: view.rows.length, cols: view.columns.length })}`);
  }
  #split(i) { return h('span', { class: 'bp-tab-split', dataset: { act: 'tab-split', col: i }, title: this.app.t('table.width') }); }
  #live(n, el) {
    const { t, cards, readOnly } = this.app;
    const { missing } = this.content(el);
    const view = this.view(el);
    const loading = !cards.loaded(el.link);
    const why = missing || readOnly ? null : this.why(el);
    const columns = `26px ${view.columns.map(c => `${c.w}px`).join(' ')}`;
    const line = (node, ...children) => { const r = h('div', { class: node, role: 'row' }, children); r.style.gridTemplateColumns = columns; return r; };
    const pill = c => { const s = h('span', { class: 'bp-pill bp-pill-colored' }, c.text); s.style.background = c.fill; s.style.color = c.ink ?? '#000000'; return s; };
    const turn = (act, name, label, off) => grey(h('button', { type: 'button', tabindex: -1, class: 'gf-btn gf-btn-sm gf-btn-quiet bp-btn-icon bp-tab-turn', dataset: { act }, title: t(label), 'aria-label': t(label) }, icon(name, 14)), off ? t(`${label}Why`) : null);
    n.classList.toggle('bp-missing', missing);
    n.replaceChildren(
      h('div', { class: 'bp-tab-top' }, icon('table', 14), h('b', null, view.title), h('span', { class: 'bp-card-kind' }, missing ? t('card.goneWhy') : [el.link.filter && t('table.filtered', { value: el.link.filter.value || t('table.blank') }), t('table.kind')].filter(Boolean).join(' · ')), why && h('span', { class: 'bp-tab-lock', title: why }, icon('lock', 13)), !missing && h('span', { class: 'bp-card-live', title: t('card.live') })),
      h('div', { class: 'bp-tab-grid', role: 'table', 'aria-label': view.title },
        line('bp-tab-row bp-tab-head', h('span'), view.columns.map((c, i) => h('div', { class: `bp-tab-name${c.num ? ' bp-tab-num' : ''}`, role: 'columnheader', 'aria-sort': c.sort ? (c.sort === 'up' ? 'ascending' : 'descending') : null, title: c.label, dataset: { act: 'tab-name', col: c.id } }, h('span', null, c.label), c.sort && icon(c.sort === 'up' ? 'up' : 'down', 11), c.filter && icon('filter', 11), i < view.columns.length - 1 && this.#split(i)))),
        view.rows.map(r => line('bp-tab-row', h('button', { type: 'button', tabindex: -1, class: 'bp-tab-grip', dataset: { act: 'tab-grip', row: r.row }, title: t('table.grip'), 'aria-label': t('record.edit') }, icon('open', 12)), r.cells.map((c, i) => this.#cell(c.fill ? pill(c) : h('span', null, c.text), r.row, view.columns[i].id, { num: view.columns[i].num, title: c.text }))))),
      h('div', { class: 'bp-tab-foot' }, h('span', { class: 'bp-tab-count' }, missing ? '' : loading ? t('home.loading') : view.count), !missing && !loading && [
        turn('tab-prev', 'left', 'table.prev', view.from === 0), turn('tab-next', 'right', 'table.next', view.from + view.rows.length >= view.total), h('span', { class: 'bp-tab-space' }),
        grey(h('button', { type: 'button', tabindex: -1, class: 'gf-btn gf-btn-sm gf-btn-quiet bp-tab-add', dataset: { act: 'tab-add' } }, icon('plus', 13), h('span', null, t('table.addRow'))), this.why(el))]));
    n.setAttribute('aria-label', `${t('table.kind')} ${view.title}, ${missing ? t('card.goneWhy') : view.count}`);
  }
  cell({ key, row, col }) { return this.app.renderer.node(key)?.querySelector(`.bp-tab-cell[data-row="${CSS.escape(String(row))}"][data-col="${CSS.escape(String(col))}"]`) ?? null; }

  // ---------- les gestes ----------
  why(el) { return whyNot(this.app, el.link.table); }
  // Changer le tri, le filtre ou les colonnes, c'est changer le tableau, pas les données.
  get frozen() { return this.app.readOnly ? this.app.t('state.readOnlyWhy') : null; }
  // Les boutons de la table répondent au premier clic. Rend vrai si le clic est pris, ou le geste qui commence.
  press(e, el, act, node) {
    if (!isTable(el) || !act?.startsWith('tab-')) return null;
    if (act === 'tab-prev' || act === 'tab-next') { this.turn(el, act); return true; }
    if (act === 'tab-add') { this.addRow(el); return true; }
    if (act === 'tab-name') { this.columnMenu(el, node); return true; }
    if (act === 'tab-grip') return this.hold(e, el, Number(node.dataset.row), node.closest('.bp-tab-row'));
    if (act === 'tab-split') return this.slide(e, el, Number(node.dataset.col));
    return null;
  }
  turn(el, act) {
    const view = this.view(el);
    const from = view.from + (act === 'tab-next' ? 1 : -1) * view.room;
    if (from < 0 || from >= view.total) { say(this.app.t(act === 'tab-next' ? 'table.nextWhy' : 'table.prevWhy')); return; }
    this.from.set(el.key, from);
    this.app.renderer.draw(el.key);
  }
  slide(e, el, i) {
    const { app } = this;
    if (!app.canEdit() || isLocked(el)) return true;
    const x = app.camera.toWorld(e.clientX, e.clientY).x;
    const view = this.view(el);
    app.store.begin();
    return { writes: true, move: ev => { const by = app.camera.toWorld(ev.clientX, ev.clientY).x - x; app.store.set(el.key, isFree(el) ? slideFree(el, i, by) : slideLive(el, view, i, by)); }, up: () => app.store.end() };
  }
  rowLink(el, row) { const table = this.table(el); const title = titleColumn(el.link, table); return { kind: 'row', table: el.link.table, row, as: 'row', cols: title ? { title: title.id } : {} }; }
  hold(e, el, row, node) { return carry(this.app, e, node, { host: el, link: this.rowLink(el, row), click: () => this.record(el, row) }); }
  record(el, row) { return this.app.openCard({ type: 'card', style: {}, text: '', link: this.rowLink(el, row) }); }
  #land(e, list) {
    const spot = under(this.app, e, '.bp-live', new Set(list.map(el => el.key)));
    return spot && isLive(spot.el) && fits(list, spot.el.link.table) === 'notes' ? spot : null;
  }
  over(e, list) { const spot = this.#land(e, list); if (spot) this.lamp.on(spot.node, Boolean(this.why(spot.el))); else this.lamp.off(); return spot; }
  drop(e, list) {
    const spot = this.over(e, list);
    this.lamp.off();
    if (!spot) return false;
    this.app.store.cancel();
    const why = this.why(spot.el);
    if (why) say(why, { bad: true }); else this.take(spot.el, list);
    return true;
  }
  // Des notes lâchées sur la table : une ligne chacune.
  async take(el, notes) {
    const { app } = this;
    const table = this.table(el);
    const title = titleColumn(el.link, table);
    const base = newRow(el.link, table, app.cards.refs);
    if (!title || !base) { say(app.t(title ? 'table.badFilter' : 'table.noTitle'), { bad: true }); return; }
    const values = { ...Object.fromEntries(Object.entries(base).map(([id, v]) => [id, notes.map(() => v)])), [title.id]: notes.map(lineOf) };
    try {
      const ids = await pour(app, { host: el, notes, table, action: ['BulkAddRecord', table.id, notes.map(() => null), values], cols: { title: title.id }, done: app.t('table.took', { n: notes.length, table: table.id }) });
      this.reveal(el, ids[0]);
    } catch (error) { app.failed(error, false); }
  }
  // La page où se trouve une ligne.
  reveal(el, row) { const now = this.app.store.get(el.key); if (!now) return; const { ids, room } = this.view(now); const i = ids.indexOf(row); if (i >= 0) { this.from.set(el.key, Math.floor(i / room) * room); this.app.renderer.draw(el.key); } }
  async addRow(el) {
    const { app } = this;
    if (isFree(el)) { this.grow(el, 'line'); return; }
    const why = this.why(el);
    const values = why ? null : newRow(el.link, this.table(el), app.cards.refs);
    if (why || !values) { say(why ?? app.t('table.badFilter'), { bad: true }); return; }
    try {
      const table = el.link.table;
      const [row] = await app.port.apply([['AddRecord', table, null, values]]);
      await app.cards.refresh(true);
      app.select([el.key]);
      this.reveal(el, row);
      const first = this.fields(el).find(f => !f.locked && f.kind !== 'bool');
      say(app.t('table.added', { table }), { action: { label: app.t('tool.undo'), run: async () => { try { this.edit = null; await app.port.apply([['RemoveRecord', table, row]]); await app.cards.refresh(true); } catch (error) { app.failed(error, false); } } } });
      if (first && this.cell({ key: el.key, row, col: first.column.id })) this.start({ key: el.key, row, col: first.column.id });
    } catch (error) { app.failed(error, false); }
  }

  // ---------- la case choisie ----------
  mark(at) {
    const before = this.at;
    this.at = at;
    if (before) this.cell(before)?.classList.remove('bp-tab-at');
    const node = at && this.cell(at);
    if (node) { node.classList.add('bp-tab-at'); node.focus({ preventScroll: true }); }
    this.app.emit('cell');
  }
  spot(node, key) { const cell = node.closest('.bp-tab-cell'); return cell && { key, row: isFree(this.app.store.get(key)) ? cell.dataset.row : Number(cell.dataset.row), col: cell.dataset.col }; }
  // Un clic droit vise la case sous le pointeur : le menu insère et supprime par rapport à elle.
  aim(e, key) { if (!isFree(this.app.store.get(key)) || !this.app.sel.has(key)) return; const node = document.elementsFromPoint(e.clientX, e.clientY).find(n => n.closest('.bp-node'))?.closest('.bp-tab-cell'); if (node) this.mark(this.spot(node, key)); }
  double(e, el) {
    const top = document.elementsFromPoint(e.clientX, e.clientY).find(n => n.closest('.bp-node'));
    if (top?.closest('[data-act]')?.dataset.act !== 'cell') return;
    this.start(this.spot(top, el.key));
  }
  // La case voisine : { key, row, col }, ou null au bord.
  beside(at, dr, dc) {
    const el = this.app.store.get(at.key);
    const view = this.view(el);
    const rows = view.rows.map(r => r.row ?? r.id);
    const cols = view.columns.map(c => c.id);
    const [r, c] = [rows.indexOf(at.row) + dr, cols.indexOf(at.col) + dc];
    return r in rows && c in cols ? { key: at.key, row: rows[r], col: cols[c] } : null;
  }
  following(at) { return this.beside(at, 0, 1) ?? (() => { const el = this.app.store.get(at.key); const first = this.view(el).columns[0].id; return this.beside({ ...at, col: first }, 1, 0); })(); }
  key(e, key) {
    if (e.target.matches('input, textarea, select') || !this.at || this.at.key !== key || e.ctrlKey || e.metaKey) return;
    const arrow = ARROWS[e.key];
    const done = () => { e.preventDefault(); e.stopPropagation(); };
    if (arrow) { done(); const next = this.beside(this.at, ...arrow); if (next) this.mark(next); return; }
    if (e.key === 'Tab') { done(); const next = e.shiftKey ? this.beside(this.at, 0, -1) : this.following(this.at); if (next) this.mark(next); return; }
    if (e.key === 'Escape') { done(); this.mark(null); this.app.renderer.node(key).focus({ preventScroll: true }); return; }
    if (e.key === 'Enter' || e.key === 'F2') { done(); this.start(this.at); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { done(); this.clear(this.at); return; }
    if (e.key.length === 1 && !e.altKey) { done(); this.start(this.at, e.key); }
  }
  enter(el) { const view = this.view(el); const row = view.rows[0]; if (row) this.mark({ key: el.key, row: row.row ?? row.id, col: view.columns[0].id }); }

  // ---------- écrire ----------
  fields(el) { const table = this.table(el); return table ? this.view(el).columns.map(c => fieldsOf({ cols: { it: c.id } }, table)[0]) : []; }
  // Pourquoi cette case ne s'écrit pas ; null : on peut.
  whyCell(el, at) {
    const { t } = this.app;
    if (isFree(el)) return this.frozen ?? (isLocked(el) ? t('why.locked') : null);
    const f = this.fields(el).find(x => x.column.id === at.col);
    return this.why(el) ?? (f?.locked ? t(f.locked === 'formula' ? 'card.formula' : 'record.type') : null);
  }
  clear(at) {
    const el = this.app.store.get(at.key);
    const why = this.whyCell(el, at);
    if (why) { say(why, { bad: true }); return; }
    if (isFree(el)) { this.app.store.set(el.key, setSlot(at.row, at.col, '')); return; }
    const f = this.fields(el).find(x => x.column.id === at.col);
    if (f.kind !== 'bool') this.write(el, at, f, '');
  }
  async write(el, at, f, input) {
    const { app } = this;
    const row = app.cards.rows.get(el.link.table)?.get(at.row);
    if (!row || input === toField(row[at.col], f)) return;
    const value = fromField(input, f);
    if (value === undefined) { say(app.t('record.bad', { field: f.column.label }), { bad: true }); return; }
    await writeRow(app, el.link.table, at.row, { [at.col]: value }, app.t('record.done', { table: el.link.table }));
  }
  start(at, typed = null) {
    const { app } = this;
    const el = at && app.store.get(at.key);
    if (!el) return;
    this.finish(true);
    const why = this.whyCell(el, at);
    if (why) { this.mark(at); say(why, { bad: true }); return; }
    const free = isFree(el);
    const f = free ? { kind: 'free' } : this.fields(el).find(x => x.column.id === at.col);
    const row = free ? null : app.cards.rows.get(el.link.table)?.get(at.row);
    if (!free && !row) return;
    const now = free ? String(el.style[`t.${at.row}.${at.col}`] ?? '') : toField(row[at.col], f);
    if (f.kind === 'bool') { this.mark(at); this.write(el, at, f, !now); return; }
    this.mark(at);
    const input = this.input(f, now, typed);
    const cell = this.cell(at);
    cell.classList.add('bp-tab-writing');
    cell.append(input);
    this.edit = { ...at, f, input, now };
    input.focus({ preventScroll: true });
    if (input.select && typed === null) input.select();
    input.addEventListener('keydown', e => this.typing(e));
    input.addEventListener('blur', () => { if (this.edit?.input === input) this.finish(true); });
    if (input.tagName === 'SELECT') input.addEventListener('change', () => this.finish(true, 'stay'));
  }
  input(f, now, typed) {
    const { cards } = this.app;
    const label = f.column?.label ?? this.app.t('table.cell');
    if (f.kind === 'ref') { const options = [...(cards.refs.get(f.column.refTable)?.get(f.column.visible) ?? [])].filter(([, x]) => x).map(([value, x]) => ({ value: String(value), label: String(x) })).sort((a, b) => a.label.localeCompare(b.label)); return select([{ value: '', label: '—' }, ...options], now, null, { class: 'bp-tab-input', 'aria-label': label }); }
    if (f.kind === 'choice' && f.column.choices.length) return select([...new Set(['', now, ...f.column.choices])].map(value => ({ value, label: value || '—' })), now, null, { class: 'bp-tab-input', 'aria-label': label });
    const long = f.kind === 'free';
    const dated = f.kind === 'date' || f.kind === 'datetime';
    const input = h(long ? 'textarea' : 'input', { class: 'bp-tab-input', 'aria-label': label, maxlength: long ? 4000 : null, ...(long ? { rows: 1 } : { type: { date: 'date', datetime: 'datetime-local' }[f.kind] ?? 'text' }), ...(f.kind === 'number' ? { inputmode: 'decimal' } : {}) });
    input.value = typed !== null && !dated ? typed : now;
    return input;
  }
  // Échap garde le texte d'une case libre, comme sur une note ; dans une case de Grist, il renonce, comme dans Grist.
  typing(e) {
    e.stopPropagation();
    if (e.isComposing) return;
    if (e.key === 'Escape') { e.preventDefault(); this.finish(this.edit?.f.kind === 'free', 'stay'); } else if (e.key === 'Tab') { e.preventDefault(); this.finish(true, e.shiftKey ? 'back' : 'next'); } else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.finish(true, 'down'); }
  }
  // Ferme la case en cours. `go` : où aller ensuite, au clavier. Après la dernière case d'une table libre, Tab ajoute une ligne.
  finish(save, go = null) {
    const { edit, app } = this;
    if (!edit) return;
    this.edit = null;
    const { value } = edit.input;
    const el = app.store.get(edit.key);
    if (el && save) {
      if (!isFree(el)) this.write(el, edit, edit.f, value); else if (value !== edit.now && freeView(el).rows.some(r => r.id === edit.row)) this.put(el, edit, value);
    }
    if (el) app.renderer.draw(edit.key);
    if (!el || !go) return;
    const at = { key: edit.key, row: edit.row, col: edit.col };
    let next = go === 'next' ? this.following(at) : go === 'back' ? this.beside(at, 0, -1) : go === 'down' ? this.beside(at, 1, 0) : null;
    if (!next && go === 'next' && isFree(el)) { this.grow(app.store.get(el.key), 'line'); next = this.following(at); }
    this.mark(next ?? at);
    if (next && go === 'next') this.start(next);
  }
  // Le texte d'une case libre ; sa ligne grandit s'il n'y tient plus.
  put(el, at, text) {
    this.app.store.run(s => {
      s.set(el.key, setSlot(at.row, at.col, text));
      const now = s.get(el.key);
      const { columns, rows, head } = freeView(now);
      const c = columns.find(x => x.id === at.col);
      const grown = c && growLine(now, at.row, wrap(text, c.w - 16, 14, this.measure, head && rows[0].id === at.row).length * 14 * LINE + 14);
      if (grown) s.set(el.key, grown);
    });
  }

  // ---------- lignes et colonnes ----------
  // Ajoute une ligne ou une colonne à une table libre, après la case choisie ou à la fin.
  grow(el, what, after = null) {
    const { app } = this;
    const view = freeView(el);
    const made = what === 'line' ? addLine(el, after ?? view.rows.length) : addColumn(el, after ?? view.columns.length);
    if (!made) { say(app.t('table.full')); return; }
    const { made: id, ...patch } = made;
    app.store.set(el.key, patch);
    this.mark({ key: el.key, row: what === 'line' ? id : this.at?.row ?? view.rows[0].id, col: what === 'line' ? this.at?.col ?? view.columns[0].id : id });
  }
  shrink(el, what) {
    const { app, at } = this;
    const patch = what === 'line' ? dropLine(el, at.row) : dropColumn(el, at.col);
    if (!patch) { say(app.t('table.last')); return; }
    this.at = null;
    app.store.set(el.key, patch);
    app.emit('cell');
  }
  cellMenu(el) {
    const { t, store } = this.app;
    const { at } = this;
    const view = freeView(el);
    const here = at?.key === el.key ? at : null;
    const reason = here ? undefined : t('table.pickCell');
    const [r, c] = here ? [view.rows.findIndex(x => x.id === at.row), view.columns.findIndex(x => x.id === at.col)] : [0, 0];
    const now = view.columns[c]?.align ?? 'left';
    return [{ title: t('table.lines') }, { label: t('table.above'), icon: 'up', reason, run: () => this.grow(el, 'line', r) }, { label: t('table.below'), icon: 'down', reason, run: () => this.grow(el, 'line', r + 1) }, { label: t('table.dropLine'), icon: 'trash', reason, run: () => this.shrink(el, 'line') },
      { title: t('table.columns') }, { label: t('table.before'), icon: 'left', reason, run: () => this.grow(el, 'column', c) }, { label: t('table.after'), icon: 'right', reason, run: () => this.grow(el, 'column', c + 1) }, { label: t('table.dropColumn'), icon: 'trash', reason, run: () => this.shrink(el, 'column') },
      { label: t('style.align'), icon: 'textLeft', reason, sub: () => ['left', 'center', 'right'].map(a => ({ label: t(`align.${a}`), icon: `text${a[0].toUpperCase()}${a.slice(1)}`, checked: here ? now === a : false, run: () => store.set(el.key, alignColumn(el, at.col, a)) })) },
      null, { label: t('table.head'), checked: view.head, run: () => store.set(el.key, { style: { head: view.head ? undefined : true } }) }];
  }
  link(el, patch) { const { sort, filter, ...rest } = { ...el.link, ...patch }; this.app.store.set(el.key, { link: { ...rest, ...(sort ? { sort } : {}), ...(filter ? { filter } : {}) } }); this.from.delete(el.key); this.app.renderer.draw(el.key); this.app.emit('selection'); }
  filterItems(el, id) {
    const { t, cards } = this.app;
    const { filter } = el.link;
    return [{ label: t('table.all'), checked: filter?.id !== id, run: () => this.link(this.app.store.get(el.key), { filter: null }) }, null, ...valuesIn(this.rows(el), this.table(el), id, cards.refs).map(({ value, n }) => ({ label: value.slice(0, 60) || t('table.blank'), hint: String(n), checked: filter?.id === id && filter.value === value, run: () => this.link(this.app.store.get(el.key), { filter: { id, value } }) }))];
  }
  columnMenu(el, node) {
    const { t, store } = this.app;
    const { col } = node.closest('[data-col]').dataset;
    const { sort, cols } = el.link;
    const now = () => store.get(el.key);
    const reason = this.frozen ?? undefined;
    const set = down => ({ label: t(down ? 'table.down' : 'table.up'), icon: down ? 'down' : 'up', reason, checked: sort?.id === col && Boolean(sort.down) === down ? true : undefined, run: () => this.link(now(), { sort: sort?.id === col && Boolean(sort.down) === down ? null : { id: col, ...(down ? { down } : {}) } }) });
    openMenu(node, [{ title: node.title || node.textContent }, set(false), set(true), { label: t('report.filter'), icon: 'filter', reason, sub: () => this.filterItems(now(), col) }, null,
      { label: t('table.toLeft'), icon: 'left', reason: reason ?? (cols[0] === col ? t('table.edge') : undefined), run: () => this.link(now(), shiftColumn(now().link, col, -1)) }, { label: t('table.toRight'), icon: 'right', reason: reason ?? (cols.at(-1) === col ? t('table.edge') : undefined), run: () => this.link(now(), shiftColumn(now().link, col, 1)) },
      { label: t('table.hide'), icon: 'eyeOff', reason: reason ?? (cols.length < 2 ? t('table.lastColumn') : undefined), run: () => this.link(now(), { cols: cols.filter(id => id !== col) }) }], { label: node.title });
  }
  // Les colonnes montrées, à cocher.
  columnsPanel(el, anchor) {
    const { t, store } = this.app;
    const boxes = columnsOf(this.table(el)).map(c => {
      const paint = (n, on) => { n.setAttribute('aria-checked', String(on)); n.replaceChildren(icon(on ? 'check' : 'blank', 16), h('span', { class: 'bp-menu-label' }, c.label)); };
      const row = h('button', { type: 'button', class: 'bp-menu-item', role: 'menuitemcheckbox', on: { click: () => {
        const { link } = store.get(el.key);
        const on = !link.cols.includes(c.id);
        const cols = on ? [...link.cols, c.id] : link.cols.filter(id => id !== c.id);
        if (!cols.length) { say(t('table.lastColumn')); return; }
        store.set(el.key, { link: { ...link, cols } });
        paint(row, on);
      } } });
      paint(row, el.link.cols.includes(c.id));
      return row;
    });
    openPanel(anchor, t('table.columns'), [h('div', { class: 'bp-tab-pick' }, boxes)]);
  }
  buttons(el) {
    const { app } = this;
    const { t } = app;
    const now = () => app.store.get(el.key);
    if (isFree(el)) return [button({ id: 'tab-line', icon: 'plus', text: t('table.line'), label: t('table.addLine'), run: () => this.grow(now(), 'line', this.#after(now(), 'line')) }), button({ id: 'tab-column', icon: 'plus', text: t('table.column'), label: t('table.addColumn'), run: () => this.grow(now(), 'column', this.#after(now(), 'column')) }), button({ id: 'tab-cell', icon: 'table', label: t('table.menu'), menu: true, run: n => openMenu(n, this.cellMenu(now()), { label: t('table.menu') }) }), divider()];
    const gone = this.table(el) ? null : t('card.goneWhy');
    return [button({ id: 'tab-add', icon: 'plus', text: t('table.addRow'), reason: this.why(el), run: () => this.addRow(now()) }), button({ id: 'tab-columns', icon: 'table', text: t('table.columns'), menu: true, reason: gone, run: n => this.columnsPanel(now(), n) }),
      button({ id: 'tab-filter', icon: 'filter', label: t('report.filter'), menu: true, active: Boolean(el.link.filter), reason: gone, run: n => openMenu(n, [{ title: t('report.filterBy') }, ...this.view(el).columns.map(c => ({ label: c.label, checked: c.filter || undefined, icon: 'filter', sub: () => this.filterItems(now(), c.id) })), ...(el.link.filter ? [null, { label: t('table.all'), icon: 'close', run: () => this.link(now(), { filter: null }) }] : [])], { label: t('report.filter') }) }), divider()];
  }
  #after(el, what) { if (this.at?.key !== el.key) return null; const view = freeView(el); return (what === 'line' ? view.rows.findIndex(r => r.id === this.at.row) : view.columns.findIndex(c => c.id === this.at.col)) + 1; }
}
