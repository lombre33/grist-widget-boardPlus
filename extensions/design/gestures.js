// Ce que le design et les maquettes ajoutent aux gestes : poser un cadre à format, un texte de style, une icône ou un élément d'interface ; empiler ; faire un composant et ses copies ; ranger les calques.
import { Dialogs } from '../../kit/js/dialogs.js';
import { hideMoves, showMoves } from '../../js/core/hide.js';
import { cloneAll, isLocked, newKey, normalize, round } from '../../js/core/model.js';
import { boxOf } from '../../js/core/geometry.js';
import { FORMATS, SCREENS, gradientOf, hexOr, inkOn, isSheet, roleStyle } from '../../js/core/design.js';
import { STACK, childrenOf, stackAround } from '../../js/core/stack.js';
import { asMaster, detached, masterParts, resetUnit, unitsOf } from '../../js/core/components.js';
import { UI_KINDS } from '../../js/core/uikit.js';
import { textHeight } from '../../js/core/textfit.js';
import { extentOf } from '../../js/core/svg.js';
import { measure } from '../../js/ui/render.js';
import { say } from '../../js/ui/widgets.js';

export class Gestures {
  constructor(app) { this.app = app; }
  get store() { return this.app.store; }
  get brand() { return this.app.brand.value; }
  sheetOf(el) { return this.app.design.sheetOf(el); }
  current() { return this.app.design.current(); }

  // ---------- poser ----------
  // Ce qui vient d'être posé est choisi, et le clavier passe au tableau : Suppr et les flèches agissent dessus tout de suite.
  #show(keys) { this.app.select(keys); this.app.stage.focus({ preventScroll: true }); }
  addTemplate(id) { this.app.commands.addTemplate(id); }
  // Un cadre de plus se pose à droite des autres de sa sorte ; le premier, au milieu de l'écran.
  addSheet(kind, id) {
    const { app } = this;
    if (!app.canEdit()) return;
    const { w, h } = (kind === 'screen' ? SCREENS : FORMATS)[id];
    const others = this.store.frames().filter(f => f.style.kind === kind);
    const last = others.reduce((a, b) => (!a || b.x + b.w > a.x + a.w ? b : a), null);
    const free = this.app.commands.room(w, h);
    const name = app.t(`format.${id}`);
    const same = others.filter(f => f.text.startsWith(name)).length;
    const el = this.store.add({ type: 'frame', x: round(last ? last.x + last.w + 80 : free.x - w / 2), y: round(last ? last.y : free.y - h / 2), w, h, text: same ? `${name} ${same + 1}` : name, z: this.store.topZ() + 1, by: app.me.name, style: { kind } });
    this.#show([el.key]);
    app.fit([el]);
  }
  // Au milieu de l'écran, dans le cadre en cours s'il y en a un, sans se poser exactement sur un autre.
  #place(raw) {
    const { app } = this;
    if (!app.canEdit()) return null;
    const sheet = this.current();
    const born = normalize({ ...raw, by: app.me.name, z: this.store.topZ() + 1 });
    // Hors d'un cadre, la taille suit le zoom, comme une note ; un élément d'interface garde ses vrais points.
    const k = sheet || born.type === 'ui' ? 1 : app.scale;
    const el = k === 1 ? born : { ...born, w: round(born.w * k), h: round(born.h * k), style: { ...born.style, ...(born.style.size ? { size: round(born.style.size * k) } : {}) } };
    const c = app.middle;
    const within = (v, low, high) => (high < low ? (low + high) / 2 : Math.min(high, Math.max(low, v)));
    let x = (sheet ? sheet.x + sheet.w / 2 : c.x) - el.w / 2;
    let y = sheet ? within(c.y - el.h / 2, sheet.y, sheet.y + sheet.h - el.h) : c.y - el.h / 2;
    const taken = () => this.store.list().some(o => o.type !== 'frame' && Math.abs(o.x - x) < 6 && Math.abs(o.y - y) < 6);
    for (let i = 0; i < 40 && taken(); i++) { x += 18; y += 18; }
    const made = this.store.add({ ...el, x: round(x), y: round(y) });
    app.setTool('select');
    this.#show([made.key]);
    return made;
  }
  addRole(role) {
    const sheet = this.current();
    // Sur un cadre foncé, le texte naît clair.
    const back = sheet && (gradientOf(sheet)?.from ?? hexOr(sheet.style.paint));
    const style = { ...roleStyle(role, this.brand), ...(back && inkOn(back) === '#ffffff' ? { ink: '#ffffff' } : {}) };
    const el = normalize({ type: 'text', text: this.app.t(`role.${role}`), w: Math.min(Math.max(280, style.size * 9), sheet ? sheet.w * 0.9 : 600), style });
    this.#place({ ...el, h: textHeight(el, measure) });
  }
  // Un titre et son sous-titre, posés l'un sous l'autre et groupés.
  addPair({ id, title, sub }) {
    const { app } = this;
    const sheet = this.current();
    const back = sheet && (gradientOf(sheet)?.from ?? hexOr(sheet.style.paint));
    const ink = back && inkOn(back) === '#ffffff' ? { ink: '#ffffff' } : {};
    const w = Math.round(sheet ? Math.min(sheet.w * 0.86, 900) : 560);
    const group = newKey();
    const words = app.t(`pair.${id}`).split('\n');
    // Sur une petite page, la paire rétrécit pour y tenir en une ou deux lignes.
    const k = Math.min(1.6, Math.max(0.3, w / 560));
    let y = 0;
    const list = [[title, 'title'], [sub, 'subtitle']].map(([look, role], i) => {
      const el = normalize({ type: 'text', text: words[i], x: 0, y, w, group, by: app.me.name, style: { ...look, size: Math.round(look.size * k), role, align: 'center', ...ink } });
      const tall = textHeight(el, measure);
      y += tall + 4;
      return { ...el, h: tall };
    });
    app.commands.drop(list);
    app.stage.focus({ preventScroll: true });
  }
  // Un fond pour la page en cours : une couleur ou un dégradé. Une image de fond le cacherait : elle s'en va avec.
  ground({ paint, paint2, angle }) {
    const sheet = this.current();
    if (!sheet || !this.app.canEdit()) return;
    this.store.set(sheet.key, { style: { paint, paint2, angle, fill: paint2 ? 'gradient' : undefined, image: undefined } });
  }
  // Contre un bord de sa page, ou au milieu.
  alignIn(el, how) {
    const sheet = this.sheetOf(el);
    if (!sheet || !this.app.canEdit()) return;
    const b = boxOf(el);
    const [dx, dy] = { left: [sheet.x - b.x, 0], centerX: [sheet.x + (sheet.w - b.w) / 2 - b.x, 0], right: [sheet.x + sheet.w - b.x - b.w, 0], top: [0, sheet.y - b.y], centerY: [0, sheet.y + (sheet.h - b.h) / 2 - b.y], bottom: [0, sheet.y + sheet.h - b.y - b.h] }[how];
    this.store.update([...this.app.commands.moving([el.key])].map(k => this.app.commands.shifted(this.store.get(k), dx, dy)));
  }
  addShape(shape) { const paint = this.brand.colors[0]; this.#place({ type: 'shape', w: 160, h: 120, color: this.app.options.shapeColor, style: { shape, fill: 'solid', width: 0, ...(paint ? { paint } : {}) } }); }
  addIcon(name) { const paint = this.brand.colors[0]; this.#place({ type: 'icon', style: { icon: name, ...(paint ? { paint } : {}) } }); }
  // Une barre prend la largeur de l'écran où elle se pose.
  addUi(kind) {
    const sheet = this.current();
    const size = { ...UI_KINDS[kind] };
    const bar = ['nav', 'tabbar'].includes(kind) && sheet;
    if (sheet) size.w = bar ? sheet.w : Math.min(size.w, sheet.w);
    const made = this.#place({ type: 'ui', ...size, text: this.app.t(`uitext.${kind}`), style: { ui: kind } });
    if (made && bar) this.store.set(made.key, { x: sheet.x, y: kind === 'nav' ? sheet.y : sheet.y + sheet.h - size.h });
  }

  // ---------- piles ----------
  // Pourquoi la sélection ne peut pas devenir une pile ou un composant : le socle le sait déjà, son menu le montre.
  whyNot(use) { return this.app.design.whyNot(use); }
  #whole(list) { return this.app.design.whole(list); }
  makeStack() {
    const why = this.whyNot('stack');
    if (why) { say(why); return; }
    const chosen = this.app.selected().filter(el => !isLocked(el) && el.type !== 'line');
    const keys = new Set(chosen.map(el => el.key));
    const list = chosen.filter(el => !keys.has(el.style.pile)); // une pile emporte déjà ce qu'elle contient
    if (!list.length) return;
    const { dir, x, y } = stackAround(list);
    const parents = new Set(list.map(el => el.style.pile));
    const parent = parents.size === 1 ? [...parents][0] : undefined;
    const stack = normalize({ type: 'stack', x: round(x), y: round(y), w: 100, h: 100, z: Math.min(...list.map(el => el.z)) - 0.5, by: this.app.me.name, style: { dir, gap: STACK.gap, pad: STACK.pad, ...(parent ? { pile: parent } : {}) } });
    this.store.run(() => { this.store.add(stack); this.store.update(list.map(el => ({ key: el.key, group: '', style: { pile: stack.key } }))); });
    this.app.select([stack.key]);
  }
  unstack(key) {
    if (!this.app.canEdit()) return;
    const kids = childrenOf(key, this.store.list());
    const { pile: parent } = this.store.get(key).style;
    this.store.run(() => { this.store.update(kids.map(el => ({ key: el.key, style: { pile: parent } }))); this.store.remove([key]); });
    this.app.select(kids.map(el => el.key));
  }

  // ---------- composants ----------
  async makeComponent() {
    const { app } = this;
    const why = this.whyNot('component');
    if (why) { say(why); return; }
    const list = this.#whole(app.selected());
    const name = await Dialogs.prompt({ title: app.t('comp.make'), label: app.t('comp.name'), message: app.t('comp.why'), value: list.map(el => (el.text ?? '').split('\n')[0].trim()).find(Boolean)?.slice(0, 40) ?? app.t('comp.untitled') });
    if (name === null || !app.canEdit()) return;
    const group = list.length > 1 && !list.some(el => el.type === 'stack') ? newKey() : null;
    this.store.update(asMaster(list, name.trim() || app.t('comp.untitled')).map(p => (group ? { ...p, group } : p)));
    app.emit('selection');
  }
  placeComponent(id) {
    const { app } = this;
    const parts = masterParts(id, this.store.list());
    if (!app.canEdit() || !parts.length) return;
    // À côté du modèle quand il est sous le milieu de l'écran, jamais dessus.
    const u = extentOf(parts, k => this.store.get(k));
    const c = app.middle;
    const over = c.x > u.x - u.w / 2 && c.x < u.x + u.w * 1.5 && c.y > u.y - u.h / 2 && c.y < u.y + u.h * 1.5;
    const right = [...unitsOf(id, this.store.list()).values()].flat().filter(el => el.type !== 'line' && el.y < u.y + u.h && el.y + el.h > u.y).reduce((x, el) => Math.max(x, el.x + el.w), u.x + u.w);
    const placed = app.commands.drop(cloneAll(parts, { uses: app.commands.uses }), over ? { x: right + 40 + u.w / 2, y: u.y + u.h / 2 } : null);
    this.#show(placed.map(el => el.key));
  }
  goMaster(id) { const parts = masterParts(id, this.store.list()); if (parts.length) { this.app.select(parts.map(el => el.key)); this.app.fit(parts); } }
  // Les morceaux de la copie, ou du modèle, dont `el` fait partie.
  partsOf(el) { const { master, use, unit } = el.style; return master ? masterParts(master, this.store.list()) : use ? unitsOf(use, this.store.list()).get(unit) ?? [] : []; }
  detach(el) { if (this.app.canEdit()) { this.store.update(detached(this.partsOf(el))); this.app.emit('selection'); } }
  reset(el) {
    if (!this.app.canEdit()) return;
    const fresh = resetUnit(el.style.use, el.style.unit, this.store.list());
    this.store.addAll(fresh);
    this.app.select(fresh.map(o => o.key));
  }

  // ---------- calques ----------
  hide(el) { if (this.app.canEdit()) this.store.update(el.style.hidden ? showMoves([el.key], this.store.list()) : hideMoves([el.key], this.store.list(), this.store.kin)); }
  // Échange le rang d'un calque avec son voisin dans la liste montrée.
  swap(el, other) {
    if (!this.app.canEdit() || !other) return;
    const [a, b] = [el.z, other.z];
    this.store.update(a === b ? [{ key: el.key, z: a + (el.key < other.key ? 0.01 : -0.01) }] : [{ key: el.key, z: b }, { key: other.key, z: a }]);
  }
  async rename(el) {
    const { app } = this;
    const name = await Dialogs.prompt({ title: app.t('layer.rename'), label: app.t('layer.name'), value: el.style.name ?? '' });
    if (name !== null && app.canEdit()) this.store.set(el.key, { style: { name: name.trim().slice(0, 80) || undefined } });
  }

  // ---------- image de fond ----------
  toBack(el) {
    const sheet = this.sheetOf(el);
    if (!sheet || !this.app.canEdit()) return;
    const { image, bright, contrast, gray } = el.style;
    this.store.run(() => { this.store.set(sheet.key, { style: { image, bright, contrast, gray, crop: undefined } }); this.store.remove([el.key]); });
    this.app.select([sheet.key]);
  }
  // Les polices de la marque sur les textes d'un cadre : les titres selon leur style, le reste en police de texte.
  applyBrand(sheet) {
    const list = this.store.list().filter(el => ['text', 'shape', 'note', 'ui'].includes(el.type) && this.sheetOf(el)?.key === sheet.key && !isLocked(el));
    const font = el => { const id = ['title', 'subtitle', 'heading'].includes(el.style.role) ? this.brand.heading : this.brand.body; return id === 'system' ? undefined : id; };
    this.store.update(list.map(el => ({ key: el.key, style: { font: font(el) } })));
    say(this.app.t('brand.applied', { n: list.length }));
  }
}
