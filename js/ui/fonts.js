// Les polices libres vues du socle : savoir lesquelles un tableau emploie, les faire venir quand l'extension « Polices libres » est active, les donner à l'écran, aux exports et au PDF. Sans l'extension, un
// texte garde le nom de sa police et s'affiche dans celle du poste qui lui ressemble : rien n'est perdu.
import { h } from '../../kit/js/dom.js';
import { GfsLink } from '../../kit/js/gfs-link.js';
import { FONTS, fontOf, fontStack } from '../core/design.js';
import { FREE, familyOf, freeIn, isFree } from '../core/fonts.js';
import { embeddedFace } from '../core/pdf-fonts.js';
import { toTrueType } from '../core/woff.js';
import { button, say } from './widgets.js';

export const ID = 'polices';
const STYLES = { n: { weight: '400', style: 'normal' }, b: { weight: '700', style: 'normal' }, i: { weight: '400', style: 'italic' }, j: { weight: '700', style: 'italic' } };
// Le fichier qui tient lieu d'une graisse absente, et s'il faut pencher ses lettres.
const nearest = (files, bold, italic) => { for (const [s, slant] of bold ? (italic ? [['j', false], ['b', true]] : [['b', false]]) : italic ? [['i', false], ['n', true]] : [['n', false]]) if (files.has(s)) return [s, slant]; return null; };

export class Fonts {
  constructor(app) {
    this.app = app;
    this.files = new Map(); // police -> Map(graisse -> octets)
    this.plain = new Map(); // `police:graisse` -> le même fichier en TrueType, pour le PDF
    this.loading = new Map();
    this.failed = new Set();
    app.store.on(({ keys }) => this.see(keys ? keys.map(k => app.store.get(k)).filter(Boolean) : app.store.list()));
    GfsLink.onExtensions(() => { this.see(app.store.list()); app.emit('selection'); app.emit('fonts'); });
  }
  get active() { return GfsLink.extensions().includes(ID); }
  get reason() { return this.active ? null : this.app.t(GfsLink.hosted ? 'ext.off' : 'ext.alone', { name: this.app.t('ext.polices') }); }
  see(elements) { if (this.active) for (const id of freeIn(elements)) if (!this.files.has(id) && !this.failed.has(id)) this.load(id); }
  // Une police : lue une fois par visite. Un échec se dit une fois ; choisir la police de nouveau réessaie.
  load(id) {
    if (this.files.has(id) || !this.active || !isFree(id)) return Promise.resolve(this.files.has(id));
    if (!this.loading.has(id)) this.loading.set(id, this.#fetch(id).then(() => true, () => { this.failed.add(id); say(this.app.t('font.failed', { name: FREE[id].name }), { bad: true }); return false; }).finally(() => this.loading.delete(id)));
    return this.loading.get(id);
  }
  async #fetch(id) {
    const { fetchFont } = await import('../../extensions/polices/index.js');
    const files = await fetchFont(id);
    const faces = await Promise.all([...files].map(([s, bytes]) => new FontFace(familyOf(id), bytes, STYLES[s]).load()));
    faces.forEach(f => document.fonts.add(f));
    this.files.set(id, files);
    this.failed.delete(id);
    const { app } = this;
    for (const el of app.store.list()) if (el.style.font === id) app.renderer.draw(el.key);
    app.emit('selection');
  }
  ready(elements) { return Promise.all(freeIn(elements).map(id => this.load(id))); }

  // Le choix d'une police : celles du poste, puis les libres, grisées avec leur raison sans l'extension.
  select(value, run, attrs = {}) {
    const { t } = this.app;
    const option = (id, label, disabled = false) => h('option', { value: id, disabled }, label);
    const s = h('select', { class: 'bp-input', ...attrs, on: { change: () => { this.failed.delete(s.value); this.load(s.value); run(s.value); } } },
      h('optgroup', { label: t('font.own') }, Object.keys(FONTS).map(id => option(id, t(`font.${id}`)))),
      h('optgroup', { label: t(this.active ? 'font.free' : 'font.freeOff') }, Object.entries(FREE).map(([id, f]) => option(id, f.name, !this.active))));
    s.value = isFree(value) || Object.hasOwn(FONTS, value) ? value : 'system';
    return s;
  }
  // Sans l'extension : le bouton qui mène à elle dans la suite ; app seule, grisé avec la raison.
  offer() {
    if (this.active) return null;
    return button({ id: 'fonts-add', icon: 'plus', text: this.app.t('font.add'), kind: 'wide', reason: GfsLink.hosted ? null : this.reason, run: async () => { try { await GfsLink.install(ID); } catch (error) { if (error.code !== 'GFS_ANNULE') say(error.message, { bad: true }); } } });
  }

  // ---------- exporter ----------
  // Un SVG qui emporte les polices qu'il emploie : il garde son allure partout.
  dress(svg) {
    const used = [...this.files].filter(([id]) => svg.includes(familyOf(id)));
    if (!used.length) return svg;
    const rules = used.flatMap(([id, files]) => [...files].map(([s, bytes]) => `@font-face{font-family:'${familyOf(id)}';font-weight:${STYLES[s].weight};font-style:${STYLES[s].style};src:url(data:font/woff;base64,${this.#base64(bytes)}) format('woff')}`));
    return svg.replace(/^<svg [^>]*>/, head => `${head}<style>${rules.join('')}</style>`);
  }
  #base64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); }
  // Avant un PDF : les fichiers en TrueType, le seul format qu'il sait inclure.
  async prepare(elements) {
    await this.ready(elements);
    for (const id of freeIn(elements)) for (const [s, bytes] of this.files.get(id) ?? []) if (!this.plain.has(`${id}:${s}`)) this.plain.set(`${id}:${s}`, await toTrueType(bytes));
  }
  // La police d'un texte dans un PDF, ou null quand le navigateur ne donne pas ses lettres (une police du poste) : le texte passe alors en image.
  face(pdf, stack, bold, italic, base) {
    const id = stack === fontStack('system') || !stack ? 'system' : fontOf(stack);
    if (id === 'system') return base(bold, italic);
    const found = this.files.has(id) && nearest(this.files.get(id), bold, italic);
    if (!found) return null;
    const [s, slant] = found;
    return embeddedFace(pdf, `${id}-${s}`, this.plain.get(`${id}:${s}`), { bold, italic: 'ij'.includes(s), slant });
  }
}
