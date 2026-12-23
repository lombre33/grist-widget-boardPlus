// Les cartes des fichiers de la suite : ce qu'elles montrent, ce qu'elles savent poser sur le tableau (les tâches d'un projet, les événements d'un agenda, les réponses d'un formulaire, les graphiques d'un
// rapport, la page remplie d'un document), et les deux listes de la fenêtre « Insérer » (fichiers, graphiques).
import { h } from '../../kit/js/dom.js';
import { GfsLink } from '../../kit/js/gfs-link.js';
import { answersOf, appOf, APPS, chartLink, EVENTS, eventsOf, layAnswers, layCharts, matches, MOST } from '../core/apps.js';
import { cellText, dateText, guessAll } from '../core/cards.js';
import { groupings, groupRows, layGroups } from '../core/record.js';
import { linkCard } from '../core/video.js';
import { normalize } from '../core/model.js';
import { hasIcon, icon } from './icons.js';
import { ago, button, empty, say, select, waiting } from './widgets.js';
import { openMenu } from './menu.js';
import { installButton, reasonOf } from './extensions.js';
import { PageWindow } from './page-window.js';
import { HEAD_ROOM, REPORT, reportCard } from '../core/report.js';

export const FILE_TYPES = Object.freeze(['document', 'grille', 'presentation', 'email', 'projet', 'formulaire', 'agenda', 'rapport', 'tableau']);
const SIZES = { projet: [260, 124], agenda: [260, 124], formulaire: [260, 112], rapport: [260, 112] };
const COLORS = ['yellow', 'green', 'pink', 'blue', 'orange', 'purple'];
const typeName = (t, type) => t(FILE_TYPES.includes(type) ? `file.${type}` : 'file.other');
export const fileCard = f => { const [w, tall] = SIZES[f.type] ?? [260, 100]; return { w, h: tall, link: { kind: 'file', app: f.app, id: String(f.id), type: f.type, name: f.name } }; };
const answerText = lang => (value, column, refs) => (column.base === 'Date' || column.base === 'DateTime' ? dateText(value, column, lang) : cellText(value, column, refs));
export const chartName = (t, chart) => chart.name || t('chart.untitled', { n: chart.rank });

// ---------- ce qu'une carte montre ----------
function factLines(app, facts, file) {
  const { t, lang } = app;
  if (facts?.kind === 'project') return [t('apps.tasks', { n: facts.total }), facts.late && t('apps.late', { n: facts.late }), facts.total > 0 && facts.parts.length > 0 && t('apps.done', { n: Math.round(100 * facts.done / facts.total) })].filter(Boolean);
  if (facts?.kind === 'agenda') return facts.next.length ? facts.next.map(e => `${dateText(e.start, facts.column, lang)} · ${e.title || t('card.untitled')}`) : [t('apps.noEvent')];
  if (facts?.kind === 'form') return facts.table ? [t('apps.answers', { n: facts.total }), t('apps.questions', { n: facts.questions.length })] : [t('apps.unpublished')];
  if (facts?.kind === 'report') return [t('apps.charts', { n: facts.charts.length })];
  return file?.at ? [t('apps.modified', { when: ago(file.at, lang) }) + (file.by ? ` · ${file.by}` : '')] : [];
}
export function fileContent(app, el) {
  const { t, apps } = app;
  const { link } = el;
  const file = apps.file(link);
  const facts = apps.facts(link);
  const missing = app.goneFiles.has(`${link.app}/${link.id}`) || apps.gone(link);
  const lines = missing ? [] : factLines(app, facts, file);
  const owner = appOf(link.app);
  const line = text => h('div', { class: `bp-card-sub${facts?.late && text === t('apps.late', { n: facts.late }) ? ' bp-late' : ''}` }, text);
  const bar = facts?.parts?.length ? h('div', { class: 'bp-parts', 'aria-hidden': 'true' }, facts.parts.map(p => { const s = h('span', { title: `${p.label || t('insert.by.none')} : ${p.n}` }); s.style.flexGrow = String(p.n); if (p.fill) s.style.background = p.fill; return s; })) : null;
  const body = missing ? line(t('card.gone')) : facts?.kind === 'agenda' ? h('div', null, lines.map(line)) : lines.length ? h('div', { class: 'bp-card-facts' }, bar, h('div', { class: 'bp-card-meta' }, lines.map(line))) : line(t('card.open'));
  return { icon: hasIcon(link.type) ? link.type : 'document', kind: [typeName(t, link.type), owner?.name].filter(Boolean).join(' · '), title: file?.name || link.name || t('file.other'), live: Boolean(facts) && !missing, lines, missing, body };
}
export function chartContent(app, el) {
  const { t } = app;
  const v = app.charts.view(el);
  const report = app.apps.file({ app: 'bi', id: el.link.id });
  return { icon: 'rapport', kind: [t('el.chart'), report?.name].filter(Boolean).join(' · '), title: v.chart ? chartName(t, v.chart) : el.link.name || t('el.chart'), live: Boolean(v.src), missing: v.missing, lines: v.src ? [] : [v.why], picture: v.src, body: v.src ? null : h('p', { class: 'bp-card-why' }, v.why) };
}

// ---------- poser le contenu ----------
function lay(app, list, { cut = 0 } = {}) {
  if (!list.length) { say(app.t('apps.nothing')); return; }
  const placed = app.commands.drop(list, app.commands.beside(list));
  app.fit(placed);
  app.cards.refresh(true);
  if (cut) say(app.t('apps.cut', { n: MOST, total: cut }));
}
const capped = rows => ({ rows: rows.slice(0, MOST), cut: rows.length > MOST ? rows.length : 0 });
async function tasks(app, facts, by) {
  const { cards, me, lang, t } = app;
  const table = cards.tables.get(facts.table);
  const { rows, cut } = capped(await cards.read(table.id));
  const items = rows.map(row => ({ row, card: { link: { kind: 'row', table: table.id, row: row.id, as: 'task', cols: facts.cols, name: String(row[facts.cols.title] ?? '') } } }));
  const groups = by ? groupRows(items, by, { table, cols: facts.cols, refs: cards.refs, lang }) : [{ label: facts.name, cards: items.map(i => i.card) }];
  lay(app, rows.length ? layGroups(groups, { none: t('insert.by.none'), by: me.name }) : [], { cut });
}
async function events(app, link, upcoming) {
  const { cards, me, lang, t } = app;
  const table = cards.tables.get(EVENTS);
  const cols = guessAll(table, 'event');
  const { rows, cut } = capped(eventsOf(await cards.read(EVENTS), table, link.id, { upcoming }));
  const items = rows.map(({ row, start }) => ({ row: { ...row, Start: start }, card: { link: { kind: 'row', table: EVENTS, row: row.id, as: 'event', cols, name: String(row.Title ?? '') } } }));
  lay(app, items.length ? layGroups(groupRows(items, 'month', { table, cols: { start: 'Start' }, refs: cards.refs, lang }), { none: t('insert.by.none'), by: me.name }) : [], { cut });
}
async function answers(app, facts, question, i) {
  const { cards, me, lang } = app;
  const all = answersOf(await cards.read(facts.table), question.column, cards.refs, answerText(lang));
  lay(app, all.length ? layAnswers(question.label, all.slice(0, MOST), { by: me.name, color: COLORS[i % COLORS.length] }) : [], { cut: all.length > MOST ? all.length : 0 });
}
async function answerCards(app, facts) {
  const { cards, me } = app;
  const { rows, cut } = capped(await cards.read(facts.table));
  const cols = facts.questions[0] ? { title: facts.questions[0].id } : {};
  lay(app, rows.length ? layGroups([{ label: facts.name, cards: rows.map(r => ({ link: { kind: 'row', table: facts.table, row: r.id, as: 'row', cols } })) }], { none: '', by: me.name }) : [], { cut });
}
const layReport = (app, link, page) => { lay(app, [reportCard({ id: link.id, name: app.apps.file(link)?.name || link.name }, page.id, app.me.name)]); };
const layChartList = (app, link, charts) => { lay(app, layCharts(charts.map(c => chartLink(link.id, c, chartName(app.t, c))), app.me.name)); };

// Ce que la carte d'un fichier peut poser : les entrées du menu « Poser le contenu ». Ce qui ne se peut pas reste là, grisé, avec sa raison.
export function contentItems(app, el) {
  const { t, apps } = app;
  const { link } = el;
  const known = apps.facts(link);
  const facts = known && { ...known, name: apps.file(link)?.name || link.name };
  const one = (label, name, run, reason = null) => ({ label, icon: name, reason: reason ?? undefined, run: () => Promise.resolve(run()).catch(error => app.failed(error, false)) });
  if (link.app === 'publipostage') return [one(t('apps.page'), 'image', () => { app.pageWindow ??= new PageWindow(app); return app.pageWindow.open(el); }, GfsLink.hosted ? null : t('apps.pageAlone'))];
  if (!facts) return [one(t('apps.content'), 'insert', () => {}, t('apps.unreadable', { app: appOf(link.app)?.name ?? '' }))];
  if (facts.kind === 'project') {
    const none = facts.total ? null : t('apps.noTask');
    return [...groupings(facts.cols).map(by => one(t(`apps.by.${by}`), 'task', () => tasks(app, facts, by), none)), one(t('apps.by.grid'), 'tidy', () => tasks(app, facts, ''), none)];
  }
  if (facts.kind === 'agenda') return [one(t('apps.coming', { n: facts.coming }), 'event', () => events(app, link, true), facts.coming ? null : t('apps.noEvent')), one(t('apps.allEvents', { n: facts.total }), 'agenda', () => events(app, link, false), facts.total ? null : t('apps.noEvent'))];
  if (facts.kind === 'form') {
    const none = !facts.table ? t('apps.unpublished') : facts.total ? null : t('apps.noAnswer');
    return [{ title: t('apps.answersTo') }, ...facts.questions.slice(0, 14).map((q, i) => one(q.label, 'note', () => answers(app, facts, q, i), none)), null, one(t('apps.answerCards', { n: facts.total }), 'row', () => answerCards(app, facts), none),
      one(t('apps.formLink'), 'link', () => lay(app, [normalize({ ...linkCard(facts.url), text: facts.name, by: app.me.name })]), facts.url ? null : t('apps.unpublished'))];
  }
  const off = reasonOf('graphique', t);
  const good = facts.charts.filter(c => !c.why);
  return [...facts.pages.filter(p => p.tiles.length).slice(0, 12).map(p => one(t('report.place', { name: p.name }), 'rapport', () => layReport(app, link, p))), null, one(t('apps.allCharts', { n: good.length }), 'rapport', () => layChartList(app, link, good), off ?? (good.length ? null : t('apps.noChart'))), null, ...facts.charts.slice(0, 20).map(c => one(chartName(t, c), 'rapport', () => layChartList(app, link, [c]), off ?? (c.why ? app.charts.why(c.why) : null)))];
}
// Les boutons de la barre pour la carte d'un fichier ou d'un graphique.
export function fileButtons(app, el) {
  const { t, apps } = app;
  if (el.link.kind === 'report') return [button({ id: 'refresh', icon: 'refresh', label: t('card.refresh'), run: () => app.reports.reload(el) }), el.w <= HEAD_ROOM && reasonOf('graphique', t) && installButton('graphique', t)];
  if (el.link.kind === 'chart') return [reasonOf('graphique', t) && installButton('graphique', t)];
  if (!appOf(el.link.app)) return [];
  return [button({ id: 'content', icon: 'insert', text: t('apps.content'), menu: true, run: async n => {
    await apps.load([el.link]).catch(() => {});
    app.renderer.draw(el.key);
    openMenu(n.isConnected ? n : app.contextbar.node, contentItems(app, el), { label: t('apps.content') });
  } })];
}

// ---------- la fenêtre « Insérer » ----------
// Une liste à cocher : items = [{ id, title, sub, icon, reason, why, value }]. Une entrée qui ne se pose pas (`reason`) dit pourquoi à la place de son sous-titre (`why`), sauf quand la raison vaut pour toute la liste.
function checklist(win, items, none) {
  const { t } = win.app;
  return items.length ? items.slice(0, MOST).map(item => {
    const box = h('input', { type: 'checkbox', checked: win.chosen.has(item.id), disabled: Boolean(item.reason), on: { change: () => { if (box.checked) win.chosen.set(item.id, item.value); else win.chosen.delete(item.id); win.count(); } } });
    return h('label', { class: `bp-row-line${item.reason ? ' gf-greyed' : ''}`, title: item.reason ?? null }, box, h('span', { class: 'bp-row-title bp-inline', title: item.title }, icon(item.icon, 15), h('span', null, item.title || t('card.untitled'))), h('small', null, item.why ?? item.sub));
  }) : [h('p', { class: 'bp-muted' }, none)];
}
const explorer = win => button({ text: win.app.t('insert.pickFile'), icon: 'open', reason: GfsLink.hosted ? null : win.app.t('insert.fileAlone'), run: async () => {
  try {
    const f = await GfsLink.choose({ types: [...FILE_TYPES], titre: win.app.t('insert.pickFile') });
    if (f) placeFiles(win, [{ app: f.app, id: f.id, type: f.type, name: f.nom }]);
  } catch (error) { if (error.code !== 'GFS_ANNULE') say(error.message, { bad: true }); }
} });
const placeFiles = (win, files) => { win.drop(files.map(fileCard)); win.app.apps.refresh(true); };
const search = (win, fill) => h('input', { class: 'bp-input', type: 'search', placeholder: win.app.t('insert.search'), 'aria-label': win.app.t('insert.search'), on: { input: fill } });
export async function filesTab(win) {
  const { app } = win;
  const { t, apps, lang } = app;
  const present = apps.present();
  win.place = () => placeFiles(win, [...win.chosen.values()]);
  if (!present.length) { win.main.replaceChildren(empty('document', t('apps.none'), t(GfsLink.hosted ? 'insert.fileWhy' : 'apps.noneWhy', { apps: APPS.map(a => a.name).join(', ') }), explorer(win), button({ text: t('insert.linkInstead'), icon: 'link', run: () => win.show('link') }))); return; }
  if (!present.some(a => a.id === win.only)) win.only = '';
  const list = h('div', { class: 'bp-rows' });
  const waits = new Set(present.map(a => a.id));
  const failed = [];
  const fill = () => {
    const shown = present.filter(a => !win.only || a.id === win.only);
    const files = shown.flatMap(a => apps.files.get(a.id) ?? []).filter(f => matches(f, query.value)).sort((a, b) => b.at - a.at);
    const items = files.map(f => ({ id: `${f.app}/${f.id}`, title: f.name, icon: hasIcon(f.type) ? f.type : 'document', value: f, sub: [typeName(t, f.type), appOf(f.app).name, f.at && ago(f.at, lang)].filter(Boolean).join(' · ') }));
    const wait = shown.some(a => waits.has(a.id));
    const bad = shown.filter(a => failed.includes(a.id)).map(a => h('p', { class: 'bp-muted' }, t('apps.unreadable', { app: a.name })));
    list.replaceChildren(...(items.length || !(wait || bad.length) ? checklist(win, items, t(query.value.trim() ? 'search.none' : 'apps.empty')) : []), ...bad, ...(wait ? [items.length ? h('div', { class: 'bp-wait bp-wait-more', role: 'status' }, t('insert.reading', { name: shown.filter(a => waits.has(a.id)).map(a => a.name).join(', ') })) : waiting(t('insert.readingFiles'), t('insert.slow'))] : []));
  };
  const query = search(win, fill);
  const which = select([{ value: '', label: t('apps.all') }, ...present.map(a => ({ value: a.id, label: a.name }))], win.only, id => { win.only = id; read(); fill(); }, { 'aria-label': t('apps.which') });
  const read = async (again = false) => {
    const one = async a => {
      if (again || !a.heavy || !apps.files.has(a.id)) await apps.list(a, { brief: true, still: () => list.isConnected }).catch(() => { failed.push(a.id); });
      waits.delete(a.id);
      if (win.source === 'file' && list.isConnected) fill();
    };
    const asked = present.filter(x => (!win.only || x.id === win.only) && (again || waits.has(x.id)));
    // Toutes à la fois, sauf la plus lourde : elle ne fait attendre personne, et ne part pas si la fenêtre est déjà ailleurs.
    await Promise.all(asked.filter(a => !a.heavy).map(one));
    for (const a of asked.filter(x => x.heavy)) if (list.isConnected) await one(a);
  };
  win.main.replaceChildren(h('div', { class: 'bp-row' }, which, query, button({ icon: 'refresh', label: t('card.refresh'), run: () => { failed.length = 0; read(true); } }), explorer(win)), list);
  fill();
  await read();
}
export async function chartsTab(win) {
  const { app } = win;
  const { t, apps } = app;
  win.place = () => { const picked = [...win.chosen.values()]; win.win.hide(); const whole = picked.filter(p => p.type === 'card'); const charts = picked.filter(p => p.type !== 'card'); lay(app, [...whole.map((c, i) => ({ ...c, y: i * (REPORT.h + 40) })), ...layCharts(charts, app.me.name).map(c => ({ ...c, x: c.x + (whole.length ? REPORT.w + 40 : 0) }))]); apps.refresh(true); };
  const off = reasonOf('graphique', t);
  if (!apps.tables.has('BI_Dashboard_Config')) { win.main.replaceChildren(empty('rapport', t('chart.none'), t('chart.noneWhy'), button({ text: t('insert.linkInstead'), icon: 'link', run: () => win.show('link') }))); return; }
  const bi = appOf('bi');
  // Ce qui est déjà connu se montre tout de suite ; la relecture se fait derrière, si elle a un sens.
  const known = apps.rows.has('bi') && apps.files.get('bi').every(r => apps.facts(r));
  if (known) chartsList(win, off); else win.main.replaceChildren(waiting(t('insert.reading', { name: bi.name }), t('insert.slow')));
  if (known && apps.fresh(bi)) return;
  try { await apps.load(await apps.list(bi), { listed: true }); } catch (error) { app.failed(error, false); }
  if (win.main.isConnected && win.source === 'chart') chartsList(win, off, win.main.querySelector('input[type="search"]')?.value);
}
function chartsList(win, off, words = '') {
  const { app } = win;
  const { t, apps } = app;
  const reports = apps.files.get('bi') ?? [];
  const all = reports.flatMap(r => (apps.facts(r)?.charts ?? []).map(c => ({ id: `${r.id}/${c.id}`, title: chartName(t, c), icon: 'rapport', sub: `${r.name} · ${c.page}`, why: !off && c.why ? app.charts.why(c.why) : null, reason: off ?? (c.why ? app.charts.why(c.why) : null), value: chartLink(r.id, c, chartName(t, c)) })));
  // Un rapport entier se pose même sans l'extension : ses chiffres et ses tableaux n'en ont pas besoin.
  const whole = reports.flatMap(r => (apps.facts(r)?.pages ?? []).filter(p => p.tiles.length).map(p => ({ id: `page/${r.id}/${p.id}`, title: r.name, icon: 'rapport', sub: `${p.name} · ${t('report.tiles', { n: p.tiles.length })}`, value: reportCard(r, p.id, app.me.name) })));
  const list = h('div', { class: 'bp-rows' });
  const part = (title, items) => (items.length ? [h('div', { class: 'bp-rows-title' }, title), ...checklist(win, items, '')] : []);
  const fill = () => { const q = query.value; const [pages, charts] = [whole, all].map(l => l.filter(i => matches({ name: i.title, by: i.sub }, q))); list.replaceChildren(...(pages.length || charts.length ? [...part(t('report.whole'), pages), ...part(t('report.parts'), charts)] : [h('p', { class: 'bp-muted' }, t(q.trim() ? 'search.none' : 'apps.noChart'))])); };
  const query = search(win, fill);
  query.value = words;
  win.main.replaceChildren(...(off ? [h('div', { class: 'bp-row bp-why' }, h('p', { class: 'bp-muted' }, off), installButton('graphique', t))] : []), h('div', { class: 'bp-row' }, query), list);
  fill();
}
