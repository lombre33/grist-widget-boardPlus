// Les graphiques d'un rapport de Grist BI, dessinés dans leur carte sur les données du moment. Le dessin est celui du module commun du kit (le même que dans Grist BI et Publipostage+) ; son moteur vient de
// l'extension « graphique » de la suite. La carte ne garde que l'adresse du graphique : { kind: 'chart', app: 'bi', id, tile, name }.
import { GfsLink } from '../../kit/js/gfs-link.js';
import { chartBox, chartSource } from '../core/apps.js';
import { isActive, loadLibrary, reasonOf } from './extensions.js';

const REASONS = ['jointure', 'dessin', 'colonne', 'vide', 'volume', 'v1', 'version', 'moteur']; // les refus du module qui ont leur phrase (chart.why.…)
export class Charts {
  constructor(app) {
    this.app = app;
    this.images = new Map(); // clé d'élément -> { src, why, sig, box }
    this.line = Promise.resolve();
    this.pending = new Set();
    app.on('language', () => { this.kit = null; this.again(); });
    GfsLink.onExtensions(() => this.again());
  }
  why(reason) { return this.app.t(`chart.why.${REASONS.includes(reason) ? reason : 'autre'}`); }
  // Tout redessiner : une langue, une extension qui arrive, des données relues.
  again() { for (const im of this.images.values()) im.sig = null; this.app.redrawCards(); }
  // Ce que la carte montre maintenant : { chart, src } ou { chart, why } ; `wait` tant que rien n'est prêt. Demande le dessin s'il a vieilli.
  view(el) {
    const { app } = this;
    const { apps } = app;
    const chart = apps.chart(el.link);
    if (!chart) return { chart, why: app.t(apps.rows.has('bi') || !apps.tables.has('BI_Dashboard_Config') ? 'chart.gone' : 'image.loading'), missing: apps.rows.has('bi') || !apps.tables.has('BI_Dashboard_Config') };
    if (chart.why) return { chart, why: this.why(chart.why) };
    const off = reasonOf('graphique', app.t);
    if (off) return { chart, why: off, off: true };
    const known = this.images.get(el.key);
    const { w, h: tall } = chartBox(el);
    if (!known || known.sig === null || known.box !== `${w}x${tall}` || known.definition !== chart.definition) this.ask(el.key);
    return { chart, src: known?.src ?? null, why: known?.src ? null : known?.why ?? app.t('image.loading') };
  }
  ask(key) {
    if (this.pending.has(key)) return;
    this.pending.add(key);
    // Un dessin à la fois, et seulement une fois le geste fini : une carte qu'on étire ne se redessine pas à chaque pixel.
    this.line = this.line.then(() => new Promise(resolve => { setTimeout(resolve, this.app.gesture ? 250 : 0); })).then(() => { this.pending.delete(key); return this.draw(key); }).catch(error => { console.warn('Board+ : graphique non dessiné', error); });
  }
  async module() {
    const [echarts, { drawer }] = await Promise.all([loadLibrary('graphique'), import('../../extensions/graphique/index.js')]);
    return drawer(echarts, this.app.lang);
  }
  // Avant un export : tous les graphiques de la liste, dessinés ou refusés.
  async ready(list) {
    const charts = list.filter(el => el.link?.kind === 'chart');
    if (!charts.length) return;
    await this.app.apps.refresh();
    for (const el of charts) this.view(el);
    await this.line;
  }
  async draw(key) {
    const { app } = this;
    const el = app.store.get(key);
    const chart = el?.link?.kind === 'chart' && app.apps.chart(el.link);
    if (!chart || chart.why || !isActive('graphique')) return;
    const { w, h: tall } = chartBox(el);
    const was = this.images.get(key);
    const next = { src: null, why: null, sig: '', box: `${w}x${tall}`, definition: chart.definition };
    try {
      const table = app.cards.tables.get(chart.table);
      if (!table) next.why = this.why('colonne');
      else {
        const source = chartSource(table, await app.cards.read(table.id), app.cards.refs);
        next.sig = JSON.stringify([source.lignes, app.lang]);
        if (was?.data === next.sig && was.box === next.box && was.definition === chart.definition) { was.sig = next.sig; return; }
        this.kit ??= this.module().catch(error => { this.kit = null; throw error; });
        const made = (await this.kit)(chart.definition, source, { w, h: tall });
        if (made.src) next.src = made.src; else next.why = this.why(made.reason);
      }
    } catch (error) { next.why = this.why('moteur'); next.sig = 'failed'; }
    next.data = next.sig;
    this.images.set(key, next);
    if (app.store.has(key)) app.renderer.draw(key);
  }
}
