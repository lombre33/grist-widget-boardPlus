// L'extension « Design et maquettes » vue du socle : le seul point par lequel le reste de l'app l'atteint. Son code (extensions/design/) ne se charge qu'au premier usage, et seulement si la suite dit
// l'extension active ; app seule, elle ne l'est jamais. Le socle, lui, sait toujours dessiner, déplacer, copier et exporter ce qu'elle a posé : un tableau s'ouvre et se garde entier sans elle.
import { Dialogs } from '../../kit/js/dialogs.js';
import { h } from '../../kit/js/dom.js';
import { GfsLink } from '../../kit/js/gfs-link.js';
import { frameOf } from '../core/geometry.js';
import { isSheet } from '../core/design.js';
import { isLocked } from '../core/model.js';
import { button } from './widgets.js';

export const ID = 'design';
const STYLES = ['kit/css/color-picker.css', 'extensions/design/design.css'];
// La version des fichiers est celle de la page : la même `?v=` partout.
const version = () => new URL(document.querySelector('link[href^="css/app.css"]').href).search;
const loadStyle = path => new Promise((resolve, reject) => {
  const link = h('link', { rel: 'stylesheet', href: `${path}${version()}`, on: { load: () => resolve(), error: () => { link.remove(); reject(new Error(path)); } } });
  const last = document.querySelector('link[href^="kit/css/composants.css"]');
  last.before(link); // les composants du kit restent la dernière feuille : leur grisé l'emporte
});

export class DesignEntry {
  constructor(app) {
    this.app = app;
    this.code = null;
    GfsLink.onExtensions(() => this.changed());
  }
  get active() { return GfsLink.extensions().includes(ID); }
  // Pourquoi ses fonctions sont grisées ; null quand elle est active.
  get reason() { return this.active ? null : this.app.t(GfsLink.hosted ? 'ext.off' : 'ext.alone', { name: this.app.t('ext.design') }); }
  // Éteinte pendant qu'on s'en sert : ses volets se ferment, le tableau reste.
  changed() {
    if (!this.active) this.code?.close();
    this.app.emit('state');
    this.app.emit('selection');
  }
  // Dans la suite, un clic sur une fonction grisée ouvre sa fenêtre d'installation ; seule, une fenêtre dit où la trouver.
  async explain() {
    if (GfsLink.hosted && GfsLink.isAnswering()) {
      try { await GfsLink.install(ID); return; } catch (error) { /* la suite ne répond pas : on le dit nous-mêmes */ }
    }
    const { t } = this.app;
    await Dialogs.notice({ title: t('ext.title', { name: t('ext.design') }), message: t('ext.message', { name: t('ext.design') }) });
  }
  async #load() {
    const [{ DesignTools }] = await Promise.all([import('../../extensions/design/index.js'), ...STYLES.map(loadStyle)]);
    const code = new DesignTools(this.app);
    await code.start();
    this.code = code;
  }
  // Appelle une fonction de l'extension ; sans elle, explique. Un chargement raté se réessaie au clic suivant.
  async run(name, ...args) {
    if (!this.active) { await this.explain(); return undefined; }
    if (!this.code) {
      this.loading ??= this.#load();
      try { await this.loading; } catch (error) { this.app.failed(error, false); return undefined; } finally { this.loading = null; }
    }
    return this.active ? this.code[name](...args) : undefined;
  }
  // Un bouton de l'extension : grisé avec sa raison sans elle, mais son clic mène quelque part.
  button(options) {
    return button(this.reason ? { ...options, active: undefined, reason: this.reason, explain: () => this.explain() } : options);
  }

  // ---------- ce que le socle demande à tout moment ----------
  sheetOf(el) { return el ? (isSheet(el) ? el : frameOf(el, this.app.store.frames().filter(isSheet))) : null; }
  // Le cadre où l'on travaille : celui de la sélection, à défaut celui du milieu de l'écran.
  current() {
    const [first] = this.app.selected();
    const c = this.app.middle;
    return this.sheetOf(first) ?? this.app.store.frames().filter(isSheet).reverse().find(s => c.x >= s.x && c.x <= s.x + s.w && c.y >= s.y && c.y <= s.y + s.h) ?? null;
  }
  // Pourquoi la sélection ne peut pas devenir une pile ou un composant ; null si elle le peut.
  whyNot(use) {
    const { app } = this;
    const list = app.selected().filter(el => !isLocked(el));
    if (app.readOnly) return app.t('state.readOnlyWhy');
    if (!list.length) return app.t('props.none');
    if (list.some(el => el.type === 'frame')) return app.t('why.frameIn');
    if (use === 'stack' && list.every(el => el.type === 'line')) return app.t('why.onlyLines');
    if (use === 'component' && this.whole(list).some(el => el.style.master || el.style.use)) return app.t('why.already');
    return null;
  }
  // Une sélection et ce que ses piles contiennent.
  whole(list) { return [...this.app.commands.moving(list.map(el => el.key))].map(k => this.app.store.get(k)).filter(el => el && el.type !== 'frame'); }
}
