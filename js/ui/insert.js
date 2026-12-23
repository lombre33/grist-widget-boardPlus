// La fenêtre « Insérer » : poser sur le tableau un fichier d'une autre app, des tâches, des événements, des personnes, les lignes d'une table, une image ou un lien.
import { h } from '../../kit/js/dom.js';
import { ModalBase } from '../../kit/js/modal-base.js';
import { GfsLink } from '../../kit/js/gfs-link.js';
import { calendarTab } from './calendar.js';
import { kanbanTab, tableTab } from './live-tabs.js';
import { chartsTab, filesTab } from './apps.js';
import { cardLines, guessAll, isOwnTable, kindOf, viewOf } from '../core/cards.js';
import { safeUrl } from '../core/clipboard.js';
import { groupings, groupRows, layGroups } from '../core/record.js';
import { layOrg, leaderColumn, parentsOf } from '../core/orgchart.js';
import { linkCard, parseVideo, watchUrl } from '../core/video.js';
import { normalize } from '../core/model.js';
import { icon } from './icons.js';
import { button, empty, field, grey, say, select, waiting } from './widgets.js';

const SOURCES = [['file', 'document'], ['chart', 'rapport'], ['task', 'task'], ['event', 'event'], ['calendar', 'month'], ['grid', 'table'], ['kanban', 'kanban'], ['person', 'person'], ['row', 'row'], ['image', 'image'], ['link', 'link'], ['activity', 'words']];
const LIMIT = 200;
export class InsertWindow {
  constructor(app) { this.app = app; this.source = 'file'; this.tableOf = {}; }
  open(source = this.source, at = null) {
    const { app } = this;
    this.at = at;
    if (app.readOnly) { say(app.t('state.readOnlyWhy')); return; }
    if (!this.win) { this.win = ModalBase.create({ id: 'bp-insert', titleId: 'bp-insert-title', size: 'lg', boxClass: 'bp-insert-box' }); Object.assign(this, this.win.addButtons()); this.cancel.addEventListener('click', () => this.win.hide()); this.ok.addEventListener('click', () => this.place()); }
    this.win.title.textContent = app.t('tool.insert');
    this.cancel.textContent = app.t('common.cancel');
    this.side = h('div', { class: 'bp-insert-side', role: 'tablist' });
    this.main = h('div', { class: 'bp-insert-main' });
    this.win.body.replaceChildren(h('div', { class: 'bp-insert' }, this.side, this.main));
    this.win.show();
    this.show(source);
  }
  show(source) {
    const { t } = this.app;
    this.source = source;
    this.chosen = new Map();
    delete this.place; // les fichiers et les graphiques posent leur propre liste
    this.side.replaceChildren(...SOURCES.map(([id, name]) => h('button', { type: 'button', role: 'tab', class: 'bp-tab', 'aria-selected': String(id === source), on: { click: () => this.show(id) } }, icon(name, 16), t(`insert.${id}`))));
    this.side.querySelector('[aria-selected="true"]').focus();
    this.count();
    if (source === 'file') filesTab(this);
    else if (source === 'chart') chartsTab(this);
    else if (source === 'image') this.main.replaceChildren(empty('image', t('insert.image'), t('insert.imageWhy'), button({ text: t('insert.pickImage'), icon: 'import', kind: 'primary', run: () => { this.win.hide(); this.app.files.pick('image', this.at); } })));
    else if (source === 'calendar') { this.main.replaceChildren(); calendarTab(this); }
    else if (source === 'grid') tableTab(this);
    else if (source === 'kanban') kanbanTab(this);
    else if (source === 'link') this.link();
    else if (source === 'activity') this.main.replaceChildren(empty('rapport', t('insert.activity'), t('insert.activityWhy'), button({ text: t('activity.prepare'), icon: 'plus', kind: 'primary', run: () => { this.win.hide(); this.app.activities.create(); } })));
    else this.rows();
  }
  count() {
    const { t } = this.app;
    const n = this.chosen.size;
    const listed = ['file', 'chart', 'task', 'event', 'person', 'row'].includes(this.source);
    this.ok.hidden = !listed;
    grey(this.ok, n ? null : t('insert.choose'));
    this.ok.textContent = n ? t('insert.placeN', { n }) : t('insert.place');
  }
  drop(cards) {
    const cols = Math.ceil(Math.sqrt(cards.length));
    const placed = this.app.commands.drop(cards.map((c, i) => normalize({ type: 'card', w: 260, h: 124, by: this.app.me.name, ...c, x: (i % cols) * 284, y: Math.floor(i / cols) * 148 })), this.at ?? undefined);
    this.win.hide();
    this.app.cards.refresh(true);
    return placed;
  }
  link() {
    const { t } = this.app;
    const input = h('input', { class: 'bp-input', type: 'url', placeholder: 'https://…' });
    const name = h('input', { class: 'bp-input', type: 'text' });
    const go = () => { const video = parseVideo(input.value); const url = (video && watchUrl(video)) ?? safeUrl(input.value) ?? safeUrl(`https://${input.value.trim()}`); if (!url || !input.value.trim()) { say(t('card.badUrl'), { bad: true }); input.focus(); return; } this.drop([linkCard(url, { text: name.value.trim() })]); };
    for (const x of [input, name]) x.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
    this.main.replaceChildren(h('div', { class: 'bp-form' }, field(t('insert.url'), input, t('insert.urlWhy')), field(t('insert.urlName'), name), button({ text: t('insert.place'), kind: 'primary', run: go })));
    input.focus();
  }
  tables() {
    const { cards } = this.app;
    const list = [...cards.tables.values()].filter(x => !isOwnTable(x.id) && x.columns.length);
    const kind = x => kindOf(x, cards.tuesday);
    return this.source === 'row' ? list : [...list.filter(x => kind(x) === this.source), ...list.filter(x => kind(x) !== this.source)];
  }
  async rows() {
    const { app } = this;
    const { t, cards, lang } = app;
    const tables = this.tables();
    const { source } = this;
    const directory = source === 'person' && GfsLink.hosted && button({ text: t('insert.directory'), icon: 'person', run: () => this.person() });
    if (!tables.length) { this.main.replaceChildren(empty(source === 'row' ? 'row' : source, t('insert.noTable'), t('insert.noTableWhy'), directory, button({ text: t('card.refresh'), icon: 'refresh', run: async () => { await app.readModel(); this.rows(); } }))); return; }
    const table = tables.find(x => x.id === this.tableOf[source]) ?? tables[0];
    this.tableOf[source] = table.id;
    let raw = null;
    let state = 'wait'; // 'wait' : rien encore ; 'early' : les lignes, sans le texte de leurs références ; 'done'
    const cols = cards.tuesday.get(table.id)?.cols && source === 'task' ? cards.tuesday.get(table.id).cols : guessAll(table, source);
    const link = row => ({ kind: 'row', table: table.id, row: row.id, as: source, cols });
    const pick = select(tables.map(x => ({ value: x.id, label: x.id })), table.id, id => { this.tableOf[source] = id; this.chosen.clear(); this.count(); this.rows(); }, { 'aria-label': t('insert.table') });
    const query = h('input', { class: 'bp-input', type: 'search', placeholder: t('insert.search'), 'aria-label': t('insert.search') });
    const list = h('div', { class: 'bp-rows' });
    let views = [];
    const mark = () => { const n = this.hits.filter(x => this.chosen.has(x.row.id)).length; allBox.checked = n > 0 && n === this.hits.length; allBox.indeterminate = n > 0 && n < this.hits.length; allBox.disabled = !this.hits.length; };
    const fill = () => {
      if (state === 'wait') { this.hits = []; mark(); list.replaceChildren(waiting(t('insert.reading', { name: `« ${table.id} »` }), t('insert.slow'))); return; }
      const q = query.value.trim().toLowerCase();
      const hits = this.hits = views.filter(({ v }) => !q || `${v.title} ${cardLines(v).join(' ')}`.toLowerCase().includes(q));
      list.replaceChildren(...hits.slice(0, LIMIT).map(({ row, v }) => {
        const box = h('input', { type: 'checkbox', checked: this.chosen.has(row.id), on: { change: () => { if (box.checked) this.chosen.set(row.id, { row, link: { ...link(row), name: v.title } }); else this.chosen.delete(row.id); this.count(); mark(); } } });
        return h('label', { class: 'bp-row-line' }, box, h('span', { class: 'bp-row-title', title: v.title }, v.title || t('card.untitled')), h('small', null, state === 'early' ? '…' : cardLines(v).slice(0, 3).join(' · ')));
      }), ...(hits.length ? hits.length > LIMIT ? [h('p', { class: 'bp-muted' }, t('insert.tooMany', { n: LIMIT }))] : [] : [h('p', { class: 'bp-muted' }, t(raw === null ? 'insert.unreadable' : q ? 'search.none' : 'insert.emptyTable'))]));
      mark();
    };
    query.addEventListener('input', fill);
    // Tout cocher ce qui est affiché, et choisir comment les cartes se rangent sur le tableau.
    const allBox = h('input', { type: 'checkbox', on: { change: () => { for (const { row, v } of this.hits) { if (allBox.checked) this.chosen.set(row.id, { row, link: { ...link(row), name: v.title } }); else this.chosen.delete(row.id); } this.count(); fill(); } } });
    const leader = leaderColumn(table);
    const by = [...groupings(cols), ...(leader ? ['org'] : [])];
    if (!by.includes(this.by)) this.by = '';
    this.org = () => { const names = role => new Map(views.map(({ row, v }) => [row.id, v[role]])); return parentsOf(raw, leader, { titles: names('title'), emails: names('email'), refs: cards.refs }); };
    this.group = groups => groupRows(groups, this.by, { table, cols, refs: cards.refs, lang });
    const how = by.length > 0 && select([{ value: '', label: t('insert.by.grid') }, ...by.map(value => ({ value, label: t(`insert.by.${value}`, { column: leader?.label }) }))], this.by, value => { this.by = value; }, { 'aria-label': t('insert.by') });
    this.main.replaceChildren(h('div', { class: 'bp-row' }, pick, query, button({ icon: 'refresh', label: t('card.refresh'), run: () => read() }), directory), h('div', { class: 'bp-row bp-row-tools' }, h('label', { class: 'bp-check' }, allBox, h('span', null, t('insert.all'))), how && h('label', { class: 'bp-inline' }, h('span', null, t('insert.by')), how)), list);
    // La barre (table, recherche) sert tout de suite. Ce qui est déjà lu s'affiche sans attendre ; la relecture, si elle a vieilli, se fait derrière, sans toucher à ce qui est coché.
    const got = (rows, now) => { if (!list.isConnected) return; raw = rows; state = now; views = (rows ?? []).map(row => ({ row, v: viewOf(link(row), table, row, cards.refs, lang) })).filter(x => x.v.title || source === 'row'); fill(); };
    const read = async () => { try { got(await cards.read(table.id, { early: rows => { if (state === 'wait') got(rows, 'early'); } }), 'done'); } catch (error) { if (state !== 'done') got(null, 'done'); else app.failed(error, false); } };
    const kept = cards.kept(table.id);
    if (kept) got(kept.rows, 'done'); else fill();
    if (!kept?.fresh) await read();
  }
  async person() {
    const { t } = this.app;
    try {
      const p = await GfsLink.choosePerson({ titre: t('insert.directory') });
      if (p) this.drop([{ link: { kind: 'person', name: p.nom, email: p.email, role: p.titre, phone: p.telephone } }]);
    } catch (error) { if (error.code !== 'GFS_ANNULE') say(error.message, { bad: true }); }
  }
  place() {
    const items = [...this.chosen.values()];
    if (!items.length) return;
    if (!this.by) { this.drop(items.map(({ link }) => ({ link }))); return; }
    const by = this.app.me.name;
    const list = this.by === 'org' ? layOrg(items.map(({ row, link }) => ({ key: row.id, card: { link } })), this.org(), { by }) : layGroups(this.group(items.map(({ row, link }) => ({ row, card: { link } }))), { none: this.app.t('insert.by.none'), by });
    this.app.commands.drop(list, this.at ?? this.app.commands.beside(list));
    this.win.hide();
    this.app.cards.refresh(true);
  }
}
