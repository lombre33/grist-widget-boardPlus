// Une page entière d'un rapport de Grist BI, vivante dans sa carte : ses chiffres, ses graphiques et ses tableaux sur les données du moment. Un clic sur une barre filtre les autres tuiles, chacun pour soi :
// rien n'en est écrit. Les graphiques demandent l'extension « Graphique » ; le reste se montre sans elle. Une carte hors de l'écran ne garde aucun dessin en mémoire.
import { h } from '../../kit/js/dom.js';
import { chartSource } from '../core/apps.js';
import { filterColumns, filterOf, filterRows, filtersFor, HEAD_ROOM, isReport, matchesFilter, nextSort, OWN, pageOf, pickedIn, placeTiles, REPORT, sortRows, subjectOf, tileModel, toggleBoth, toggleFilter, valuesOf } from '../core/report.js';
import { installButton, isActive, loadLibrary, reasonOf } from './extensions.js';
import { icon } from './icons.js';
import { openMenu } from './menu.js';
import { isStill, note, subText, tileNodes } from './report-tiles.js';
import { button } from './widgets.js';

const LEAST = 15000; // entre deux relectures d'une table ; une table lente à lire l'est moins souvent
const SHARPEST = 4;
const probe = document.createElement('canvas').getContext('2d');
const hex = (style, name, spare) => { probe.fillStyle = spare; probe.fillStyle = style.getPropertyValue(name).trim() || spare; return /^#[0-9a-f]{6}$/i.test(probe.fillStyle) ? probe.fillStyle : spare; };

export class Reports {
  constructor(app) {
    Object.assign(this, { app, states: new Map(), cards: new Map(), sources: new Map(), images: new Map() });
    app.on('language', () => { this.kit = null; for (const c of this.cards.values()) this.drop(c); this.again(); });
    app.on('camera', () => { clearTimeout(this.zoomed); this.zoomed = setTimeout(() => this.again(), 260); });
    setInterval(() => this.tick(), 5000);
  }
  // La page et les filtres que cette personne regarde.
  state(key) { if (!this.states.has(key)) this.states.set(key, { page: null, filters: [], sorts: {} }); return this.states.get(key); }
  change(key, patch) { Object.assign(this.state(key), patch); this.app.renderer.draw(key); }
  again() { for (const el of this.app.store.list()) if (isReport(el.link)) this.app.renderer.draw(el.key); }
  page(el) { return pageOf(this.app.apps.pages(el.link) ?? [], this.state(el.key).page ?? el.link.page); }

  // ---------- les données ----------
  // Une table se lit une fois pour toutes les cartes qui s'en servent.
  source(id) {
    let s = this.sources.get(id);
    if (!s) { s = { data: null, version: 0, at: 0, cost: 0, busy: null, why: null }; this.sources.set(id, s); }
    if (!s.at && !s.busy) this.read(id);
    return s;
  }
  read(id) {
    const s = this.sources.get(id);
    s.busy ??= (async () => {
      const { cards } = this.app;
      const table = cards.tables.get(id);
      const start = performance.now();
      let [data, why] = [null, 'colonne'];
      if (table) try { data = chartSource(table, await cards.read(id), cards.refs); why = null; } catch (error) { /* une table fermée à cette personne : la tuile le dit */ }
      const sig = JSON.stringify([data?.colonnes, data?.lignes]);
      const fresh = !s.at || sig !== s.sig;
      Object.assign(s, { sig, why, cost: performance.now() - start, at: Date.now(), busy: null });
      if (fresh) { s.data = data; s.version++; this.again(); }
    })();
    return s.busy;
  }
  tablesOf(el) { return new Set((this.page(el)?.tiles ?? []).filter(x => !x.why && x.definition.type !== 'text').map(x => x.table)); }
  tick() {
    if (document.hidden || this.app.mode === 'home') return;
    const shown = [...this.cards].filter(([key, c]) => c.visible && this.app.store.has(key)).map(([key]) => this.app.store.get(key));
    for (const id of new Set(shown.flatMap(el => [...this.tablesOf(el)]))) { const s = this.source(id); if (!s.busy && Date.now() - s.at > Math.max(LEAST, 60 * s.cost)) this.read(id); }
    for (const key of this.cards.keys()) if (!this.app.store.has(key)) { this.drop(this.cards.get(key)); this.eye?.unobserve(this.cards.get(key).root); this.cards.delete(key); }
    for (const el of shown) this.app.renderer.draw(el.key); // un thème qui change
  }
  async reload(el) { await this.app.apps.refresh(true); await Promise.all([...this.tablesOf(el)].map(id => { this.source(id); return this.read(id); })); }
  module() { this.kit ??= Promise.all([loadLibrary('graphique'), import('../../extensions/graphique/index.js')]).then(([echarts, x]) => ({ mount: x.mounter(echarts, this.app.lang), image: x.drawer(echarts, this.app.lang) })).catch(error => { this.kit = null; throw error; }); return this.kit; }

  // ---------- ce que la carte dit ----------
  title(tile, source) {
    const { t } = this.app;
    if (tile.name || !tile.definition) return tile.name || t('el.chart');
    if (tile.definition.type === 'text') return '';
    const { agg, measure, by } = subjectOf(tile.definition, source);
    const what = agg === 'count' ? t('report.agg.count') : agg ? t(`report.agg.${agg}`, { name: measure ?? '' }) : measure ?? '';
    return by ? t('report.by', { what, by: by.part ? `${by.name} (${t(`report.part.${by.part}`)})` : by.name }) : what;
  }
  missing(el) {
    const { t, apps } = this.app;
    const known = apps.rows.has('bi') || !apps.tables.has('BI_Dashboard_Config');
    return known ? t('report.gone') : t('image.loading');
  }
  // Le contenu d'une tuile sans dessin : { model } ou { why }. Pour un graphique : { rows, source }, ou sa raison de manquer.
  content(tile, state) {
    const { app } = this;
    if (tile.why) return { why: app.charts.why(tile.why) };
    if (tile.definition.type === 'text') return { model: tileModel(tile.definition, null, [], app.lang) };
    const own = OWN.includes(tile.definition.type);
    const off = own ? null : reasonOf('graphique', app.t);
    if (off) return { why: off };
    const s = this.source(tile.table);
    if (!s.data) return { why: s.why ? app.charts.why(s.why) : app.t('image.loading'), source: null };
    const lignes = filterRows(s.data.lignes, filtersFor(tile, state.filters));
    if (!own) return { source: { ...s.data, lignes } };
    const model = tileModel(tile.definition, s.data, sortRows(lignes, state.sorts[tile.id]), app.lang);
    return model.why ? { why: app.charts.why(model.why) } : { model };
  }
  // Pour la liste, les lecteurs d'écran et l'export.
  card(el) {
    const { t, apps } = this.app;
    const page = this.page(el);
    const name = apps.file({ app: 'bi', id: el.link.id })?.name || el.link.name || t('file.rapport');
    return { icon: 'rapport', kind: `${t('file.rapport')} · Grist BI`, title: name, live: Boolean(page), missing: !page, lines: page ? [page.name] : [this.missing(el)], report: page ? this.sketch(el, page, name) : undefined };
  }
  sketch(el, page, name) {
    const state = this.state(el.key);
    const { boxes } = placeTiles(page.tiles, el.w, el.h - REPORT.head);
    return { title: `${name} · ${page.name}`, note: state.filters.map(f => this.label(f)).join(' · '), get tiles() { return this.make(); }, make: () => page.tiles.map(tile => {
      const c = this.content(tile, state);
      const src = this.images.get(`${el.key}/${tile.id}`) ?? null;
      return { ...boxes.get(tile.id), title: this.title(tile, this.sources.get(tile.table)?.data), model: c.model, sub: c.model?.kind === 'figure' ? subText(this.app.t, c.model) : '', src: c.source ? src : null, why: c.why ?? (c.source && !src ? this.app.t('image.loading') : null) };
    }) };
  }
  // Avant un export : les tables lues, et chaque graphique en image, avec les filtres du moment.
  async ready(list) {
    const reports = list.filter(el => isReport(el.link));
    if (!reports.length) return;
    await this.app.apps.refresh();
    for (const el of reports) {
      const page = this.page(el);
      if (!page) continue;
      await Promise.all([...this.tablesOf(el)].map(id => { const s = this.source(id); return s.busy; }));
      const { boxes } = placeTiles(page.tiles, el.w, el.h - REPORT.head);
      for (const tile of page.tiles) {
        const c = this.content(tile, this.state(el.key));
        const b = boxes.get(tile.id);
        const id = `${el.key}/${tile.id}`;
        this.images.delete(id);
        if (!c.source || !isActive('graphique')) continue;
        const size = v => Math.max(40, Math.min(1600, Math.round(v)));
        try { const made = (await this.module()).image(tile.definition, c.source, { w: size(b.w - 20), h: size(b.h - REPORT.title - 8) }); if (made.src) this.images.set(id, made.src); } catch (error) { console.warn('Board+ : graphique non dessiné', error); }
      }
    }
  }

  // ---------- filtrer ----------
  label(f) { const c = this.sources.get(f.table)?.data?.colonnes.find(x => x.id === f.column); return `${c?.libelle ?? f.column} : ${f.label || this.app.t('report.empty')}`; }
  pick(key, tile, pairs) {
    const { filters } = this.state(key);
    const list = pairs.map(([column, value]) => ({ table: tile.table, from: tile.id, column, value, label: value }));
    this.change(key, { filters: list.length > 1 ? toggleBoth(filters, list) : toggleFilter(filters, list[0]) });
  }
  menu(anchor, key) {
    const { t, store } = this.app;
    const state = this.state(key);
    const tables = [...this.tablesOf(store.get(key))];
    const items = tables.flatMap(id => {
      const data = this.sources.get(id)?.data;
      const columns = data ? filterColumns(data) : [];
      return [{ title: tables.length > 1 ? t('report.filterIn', { table: id }) : t('report.filterBy') }, ...columns.map(c => {
        const now = state.filters.find(f => f.table === id && f.column === c.id);
        return { label: c.libelle, icon: now ? 'check' : 'blank', sub: () => valuesOf(data, c.id).map(({ value, n }) => ({ label: value || t('report.empty'), key: String(n), checked: now?.value === value, run: () => this.change(key, { filters: toggleFilter(this.state(key).filters, { table: id, from: null, column: c.id, value, label: value }) }) })) };
      }), columns.length ? undefined : { label: t('report.noFilter'), reason: t('report.noFilter') }];
    });
    openMenu(anchor, [...state.filters.map(f => ({ label: this.label(f), checked: true, run: () => this.change(key, { filters: this.state(key).filters.filter(x => x !== f) }) })), state.filters.length ? { label: t('report.clear'), icon: 'close', run: () => this.change(key, { filters: [] }) } : undefined, state.filters.length ? null : undefined, ...items], { label: t('report.filter') });
  }

  // ---------- à l'écran ----------
  watch(card) {
    this.eye ??= new IntersectionObserver(list => { for (const e of list) for (const [key, c] of this.cards) if (c.root === e.target && c.visible !== e.isIntersecting) { c.visible = e.isIntersecting; if (c.visible) this.app.renderer.draw(key); else this.drop(c); } }, { root: this.app.stage, rootMargin: '200px' });
    this.eye.observe(card.root);
  }
  // Libère les dessins d'une carte ; ses chiffres et ses tableaux restent.
  drop(card) { for (const x of card.tiles.values()) if (x.chart) { x.chart.stop(); x.chart = null; x.sig = ''; } card.sig = ''; }
  open(n, key) {
    let card = this.cards.get(key);
    if (!card) {
      const [head, body] = [h('div', { class: 'bp-rep-head' }), h('div', { class: 'bp-rep-body' })];
      card = { root: h('div', { class: 'bp-rep' }, head, body), head, body, tiles: new Map(), visible: true, sig: '' };
      // La molette fait défiler la page d'une carte choisie, ou le tableau ; la barre de défilement ne déplace pas la carte.
      card.root.addEventListener('wheel', e => { const box = e.target.closest('.bp-rep-in, .bp-rep-body'); if (e.ctrlKey || e.metaKey || !this.app.sel.has(key)) return; for (let b = box; b && b !== card.root; b = b.parentElement) if (b.scrollHeight > b.clientHeight + 1 && (e.deltaY > 0 ? b.scrollTop + b.clientHeight < b.scrollHeight - 1 : b.scrollTop > 0)) { e.stopPropagation(); return; } }, { passive: true });
      body.addEventListener('pointerdown', e => { if (e.target === body && e.offsetX > body.clientWidth) e.stopPropagation(); });
      // Entrée et Espace agissent sur le bouton choisi, sans devenir un raccourci du tableau.
      card.root.addEventListener('keydown', e => { if ([' ', 'Enter'].includes(e.key) && e.target.closest('button')) e.stopPropagation(); });
      this.cards.set(key, card);
      this.watch(card);
    }
    for (const x of [...n.childNodes]) if (x !== card.root) x.remove();
    if (card.root.parentNode !== n) { n.append(card.root); }
    return card;
  }
  theme(root) { const s = getComputedStyle(root); return { texte: hex(s, '--text', '#1b2430'), texteDiscret: hex(s, '--text-muted', '#5f6b7e'), fond: hex(s, '--surface', '#ffffff'), grille: hex(s, '--border', '#dde2ea') }; }
  // La finesse des dessins suit le zoom, sans dépasser ce qu'une carte peut garder en mémoire.
  ratio(el) { const want = this.app.camera.z * (window.devicePixelRatio || 1); const most = Math.sqrt(24e6 / Math.max(1, el.w * el.h)); return Math.max(1, Math.min(SHARPEST, Math.floor(most), Math.ceil(want - 0.2))); }
  paint(n, el) {
    const { app } = this;
    const { t } = app;
    n.classList.add('bp-report');
    const card = this.open(n, el.key);
    const page = this.page(el);
    const state = this.state(el.key);
    const about = this.card(el);
    app.renderer.label(n, about.kind, [about.title, ...about.lines].join(', '));
    n.classList.toggle('bp-missing', about.missing);
    const theme = this.theme(card.root);
    const look = { theme, ratio: this.ratio(el) };
    const versions = page ? page.tiles.map(x => (x.why || x.definition.type === 'text' ? 0 : this.source(x.table).version)) : [];
    const sig = JSON.stringify([el.w, el.h, about.title, about.lines, state, versions, look, app.lang, isActive('graphique'), card.visible]);
    if (sig === card.sig && card.page === page) return;
    Object.assign(card, { sig, page });
    this.head(card, el, about, page, state);
    if (!page) { for (const x of card.tiles.values()) x.chart?.stop(); card.tiles.clear(); card.body.replaceChildren(note(about.lines[0])); return; }
    const { boxes } = placeTiles(page.tiles, el.w, el.h - REPORT.head);
    const ids = new Map(page.tiles.map(x => [`${page.id}/${x.id}`, x]));
    for (const [id, x] of card.tiles) if (!ids.has(id)) { x.chart?.stop(); x.node.remove(); card.tiles.delete(id); }
    for (const x of [...card.body.children]) if (![...card.tiles.values()].some(y => y.node === x)) x.remove();
    for (const [id, tile] of ids) this.tile(card, el.key, id, tile, boxes.get(tile.id), state, look);
    if (page.more) card.body.append(h('p', { class: 'bp-rep-cut' }, t('report.more', { n: page.more })));
  }
  head(card, el, about, page, state) {
    const { t, apps } = this.app;
    const pages = apps.pages(el.link) ?? [];
    const chips = state.filters.slice(0, Math.max(0, Math.floor((el.w - 430) / 170)));
    const needs = page?.tiles.some(x => !x.why && !OWN.includes(x.definition.type)) && reasonOf('graphique', t);
    const live = b => { b.classList.add('bp-ui', 'bp-rep-btn'); return b; };
    card.head.replaceChildren(...[icon('rapport', 16), h('b', { class: 'bp-rep-title', title: about.title }, about.title),
      page && pages.length > 1 && live(button({ id: 'rep-page', text: page.name, menu: true, run: n => openMenu(n, pages.map(p => ({ label: p.name, checked: p.id === page.id, run: () => this.change(el.key, { page: p.id }) })), { label: t('report.pages') }) })),
      h('span', { class: 'bp-rep-space' }), ...chips.map(f => h('button', { type: 'button', class: 'bp-ui bp-rep-chip', title: t('report.unfilter'), on: { click: () => this.change(el.key, { filters: this.state(el.key).filters.filter(x => x !== f) }) } }, h('span', null, this.label(f)), icon('close', 11))),
      needs && el.w > HEAD_ROOM && live(installButton('graphique', t)),
      page && live(button({ id: 'rep-filter', text: state.filters.length > chips.length ? `${t('report.filter')} (${state.filters.length})` : t('report.filter'), menu: true, run: n => this.menu(n, el.key) })),
      page && h('span', { class: 'bp-card-live', title: t('card.live') })].filter(Boolean));
  }
  tile(card, key, id, tile, box, state, look) {
    let x = card.tiles.get(id);
    if (!x) {
      x = { node: h('section', { class: 'bp-rep-tile' }, h('h4', null), h('div', { class: 'bp-rep-in' })), chart: null, sig: '', size: '' };
      card.tiles.set(id, x);
      card.body.append(x.node);
    }
    const [name, inside] = x.node.children;
    const size = [box.x, box.y, box.w, box.h].map(Math.round).join();
    const resized = size !== x.size;
    if (resized) { Object.assign(x.node.style, { transform: `translate(${box.x}px, ${box.y}px)`, width: `${box.w}px`, height: `${box.h}px` }); x.size = size; }
    const c = this.content(tile, state);
    const title = this.title(tile, this.sources.get(tile.table)?.data);
    name.textContent = title;
    name.title = title;
    name.hidden = !title;
    x.node.setAttribute('aria-label', title);
    const picked = pickedIn(tile, state.filters);
    if (c.source) { this.chart(card, x, inside, key, tile, c.source, picked, look, resized); return; }
    if (x.chart) { x.chart.stop(); x.chart = null; }
    const model = c.model ?? {};
    const sig = JSON.stringify([c.why, model, picked, state.sorts[tile.id], this.app.lang]);
    if (sig === x.sig) return;
    x.sig = sig;
    const at = inside.scrollTop;
    inside.className = `bp-rep-in${isStill(model) ? '' : ' bp-ui'} bp-rep-${model.kind ?? 'none'}`;
    inside.replaceChildren(...(c.why ? [note(c.why)] : tileNodes(this.app.t, model, tile, { picked, sort: state.sorts[tile.id], act: { pick: pairs => this.pick(key, tile, pairs), sort: col => { const s = this.state(key); this.change(key, { sorts: { ...s.sorts, [tile.id]: nextSort(s.sorts[tile.id], col) } }); } } })).filter(Boolean));
    inside.scrollTop = at;
  }
  chart(card, x, inside, key, tile, source, picked, look, resized) {
    if (!card.visible) return;
    const fixed = JSON.stringify([tile.definition, look, this.app.lang]);
    const sig = JSON.stringify([fixed, this.source(tile.table).version, filtersFor(tile, this.state(key).filters), picked]);
    if (sig === x.sig && x.chart) { if (resized) { clearTimeout(x.later); x.later = setTimeout(() => x.chart?.resize(), 90); } return; }
    x.sig = sig;
    // Une valeur choisie dans cette tuile reste vive, les autres pâlissent.
    const own = picked[0];
    const test = own ? value => (own.range ? value.lo === own.range.min && value.hi === own.range.max : matchesFilter({ [own.column]: value }, own)) : null;
    this.module().then(({ mount }) => {
      if (x.sig !== sig || !card.visible || !x.node.isConnected) return;
      if (x.chart && x.fixed !== fixed) { x.chart.stop(); x.chart = null; }
      if (x.chart) x.chart.put(source, test);
      else {
        const spot = h('div', { class: 'bp-rep-plot' });
        inside.className = 'bp-rep-in bp-rep-chart bp-ui';
        inside.replaceChildren(spot);
        x.fixed = fixed;
        x.chart = mount(spot, tile.definition, source, { theme: look.theme, ratio: look.ratio, test, still: matchMedia('(prefers-reduced-motion: reduce)').matches, onMark: mark => { const f = filterOf(tile, mark); if (f) this.change(key, { filters: toggleFilter(this.state(key).filters, f) }); } });
      }
      inside.querySelector('.bp-rep-why')?.remove();
      if (x.chart.why) inside.append(note(this.app.charts.why(x.chart.why)));
    }).catch(error => { console.warn('Board+ : graphique non dessiné', error); if (x.sig === sig) inside.replaceChildren(note(this.app.charts.why('moteur'))); });
  }
}
