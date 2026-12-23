// Les fichiers des autres apps de la suite, lus dans leurs tables : la liste de chacune, et ce que les cartes posées ont à dire. En lecture seulement ; rien n'en est copié dans le tableau.
import { FRESH } from './cards.js';
import { pagesOf } from '../core/report.js';
import { APPS, agendaFacts, appOf, chartsOf, EVENTS, fileColumns, filesOf, formFacts, isAppFile, projectFacts, readForm, reportRow } from '../core/apps.js';

const EVERY = 60000;
export class AppData {
  constructor(port, cards, store) { Object.assign(this, { port, cards, store, tables: new Map(), files: new Map(), rows: new Map(), known: new Map(), listed: new Map(), charts: new Map(), at: 0, busy: null, onChange: () => {} }); }
  setModel(model) { this.model = model; this.tables = new Map(model.map(t => [t.id, t])); this.sections = null; }
  // Les apps qui ont une table dans ce document.
  present() { return APPS.filter(a => a.tables.some(id => this.tables.has(id))); }
  // Relit la liste d'une app. Deux noms de table possibles : le premier qui porte des lignes.
  // `brief` : la liste seulement (nom, type, date), sans le contenu des fichiers quand le serveur sait le laisser de côté ; les cartes, elles, ont besoin de tout.
  // `still` : la fenêtre est-elle encore là ? Une table de dizaines de Mo occupe la connexion et fait attendre tout le reste : elle ne part qu'après un instant, si oui.
  async list(app, { brief = false, still = null } = {}) {
    if (brief) {
      for (const id of app.tables.filter(x => this.tables.has(x))) {
        const rows = await this.port.files?.columns?.(id, fileColumns(app, this.tables.get(id)));
        if (!rows) break;
        if (rows.length) { this.files.set(app.id, filesOf(app, rows)); return this.files.get(app.id); }
      }
      if (app.heavy && still) { await new Promise(resolve => { setTimeout(resolve, 700); }); if (!still()) return null; }
    }
    let [rows, own] = [[], app.tables.find(id => this.tables.has(id))];
    for (const id of app.tables.filter(x => this.tables.has(x))) { rows = await this.port.rows(id); own = id; if (rows.length) break; }
    this.files.set(app.id, filesOf(app, rows));
    this.listed.set(app.id, Date.now());
    if (own && !app.heavy) this.rows.set(app.id, new Map(rows.map(r => [String(r.id), r])));
    return this.files.get(app.id);
  }
  // Une liste entière lue il y a moins d'une minute ne se relit pas à chaque ouverture de fenêtre.
  fresh(app) { return Date.now() - (this.listed.get(app.id) ?? 0) < FRESH; }
  file(link) { return this.files.get(link.app)?.find(f => f.id === String(link.id)) ?? null; }
  // Un fichier supprimé : on ne le dit que quand la table vient d'être relue (celle de Publipostage+ ne l'est qu'à la demande).
  gone(link) { const app = appOf(link.app); return Boolean(app && !app.heavy && this.files.has(app.id) && !this.file(link)); }
  facts(link) { return this.known.get(`${link.app}/${link.id}`) ?? null; }
  used() { return this.store.list().map(el => el.link).filter(l => isAppFile(l) || ['chart', 'report'].includes(l?.kind)); }

  // Ce qu'un fichier a à dire, calculé sur ses données du moment.
  // `rows` : comment lire une table ; pendant un chargement, dix cartes sur la même table la lisent une fois.
  async read(link, rows = table => this.cards.read(table)) {
    const row = this.rows.get(link.app)?.get(String(link.id));
    if (!row) return null;
    if (link.app === 'tuesday') return this.project(row, rows);
    if (link.app === 'calendrier') { const table = this.tables.get(EVENTS); return table?.columns.some(c => c.id === 'Start') ? agendaFacts(await rows(EVENTS), table, row.id) : null; }
    if (link.app === 'form') { const form = await this.form(row); return formFacts(form, form.table ? await rows(form.table.id) : []); }
    await this.reader();
    return { kind: 'report', charts: this.report(row), pages: this.pages(link) };
  }
  async project(row, rows) {
    const table = this.tables.get(String(row.Source ?? ''));
    const has = id => (id && table?.columns.some(c => c.id === id) ? id : undefined);
    const cols = { title: has(row.ColTitle), status: has(row.ColStatus), person: has(row.ColAssignee), due: has(row.ColDue), start: has(row.ColStart) };
    for (const k of Object.keys(cols)) if (!cols[k]) delete cols[k];
    if (!cols.title) return null;
    return { ...projectFacts(await rows(table.id), table, cols, this.cards.refs), cols };
  }
  async form(row) {
    this.sections ??= await this.port.rows('_grist_Views_section').catch(() => []);
    return readForm(row, this.sections, this.model);
  }
  // La lecture d'un rapport est celle du kit : chargée au premier rapport, pas à l'ouverture de l'app.
  async reader() { this.kit ??= { ...(await import('../../kit/js/graphique/rapport.js')), ...(await import('../../kit/js/graphique/registre.js')) }; return this.kit; }
  report(row) {
    if (!this.kit) return [];
    const { config, table } = reportRow(row);
    const seen = this.charts.get(row.id);
    if (seen?.config === config && seen.table === table) return seen.list;
    const read = this.kit.lireRapport({ config, table });
    const list = chartsOf(read, this.kit.FORMES_DESSINEES);
    this.charts.set(row.id, { config, table, list, pages: pagesOf(read, this.kit.FORMES_DESSINEES) });
    return list;
  }
  // Les pages d'un rapport, chacune avec ses tuiles, ou null tant qu'il n'est pas lu.
  pages(link) { const row = this.rows.get('bi')?.get(String(link.id)); if (!row || !this.kit) return null; this.report(row); return this.charts.get(row.id).pages; }
  chart(link) { const row = this.rows.get('bi')?.get(String(link.id)); return row ? this.report(row).find(c => c.id === link.tile) ?? null : null; }
  // Une carte qu'on vient de poser, ou la fenêtre qui s'ouvre : la liste d'une app, et les faits de ces fichiers-là.
  // `listed` : l'appelant vient de lire les listes, elles ne se relisent pas.
  async load(links, { listed = false } = {}) {
    if (!listed) await Promise.all(APPS.filter(a => !a.heavy && a.tables.some(id => this.tables.has(id)) && links.some(l => l.app === a.id)).map(app => this.list(app)));
    const seen = new Set();
    const once = new Map();
    const rows = table => { if (!once.has(table)) once.set(table, this.cards.read(table)); return once.get(table); };
    for (const link of links) {
      const id = `${link.app}/${link.id}`;
      if (seen.has(id) || link.app === 'publipostage') continue;
      seen.add(id);
      try { this.known.set(id, await this.read(link, rows)); } catch (error) { this.known.set(id, null); } // une table fermée à cette personne : la carte garde son nom
    }
  }
  refresh(force = false) {
    if (this.busy) return force ? this.busy.then(() => this.refresh(true)) : this.busy;
    const used = this.used();
    if (!used.length || (!force && Date.now() - this.at < EVERY && used.every(l => l.app === 'publipostage' || this.known.has(`${l.app}/${l.id}`)))) return Promise.resolve();
    this.busy = this.load(used).catch(() => {}).then(() => { this.at = Date.now(); this.onChange(); }).finally(() => { this.busy = null; });
    return this.busy;
  }
}
