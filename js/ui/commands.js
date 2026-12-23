// Ce que la personne fait à la sélection : un geste = une étape d'annulation. Chaque commande vérifie elle-même qu'elle peut écrire.
import { align, boxOf, distribute, intersects, lineEnds, tidy } from '../core/geometry.js';
import { heldBy, isTidy, rootOf, tucked } from '../core/branch.js';
import { viaMoved } from '../core/route.js';
import { canon, cloneAll, isLocked, newKey, normalize } from '../core/model.js';
import { extentOf } from '../core/svg.js';
import { descendants } from '../core/stack.js';
import { masterParts } from '../core/components.js';
import { isMermaid, isOutline, readMap } from '../core/mindread.js';
import { isImageUrl } from '../core/video.js';
import { toList } from '../core/listing.js';
import { hideMoves, showMoves } from '../core/hide.js';
import { canSort, sortLayout } from '../core/sorting.js';
import { fromTemplate } from '../core/templates.js';
import { fromText, pack, unpack } from '../core/clipboard.js';
import { isFree, linesOf } from '../core/table.js';
import { dress, lookOf } from '../core/look.js';
import { say } from './widgets.js';

// Un lien copié ou glissé depuis une page porte son titre : `<a href>titre</a>`. Lu dans un document à part, où rien ne s'exécute ni ne se charge.
export function linkName(html, url) {
  if (!html || !/^https?:\/\/\S+$/i.test(url.trim())) return '';
  const a = new DOMParser().parseFromString(html, 'text/html').querySelector('a[href]');
  const name = a?.textContent.replace(/\s+/g, ' ').trim() ?? '';
  return /^https?:/i.test(name) ? '' : name.slice(0, 300);
}
export class Commands {
  constructor(app) { this.app = app; this.shelf = ''; }
  get store() { return this.app.store; }
  get list() { return this.app.selected(); }
  get free() { return this.list.filter(el => !isLocked(el)); }
  #can() { return this.app.canEdit(); }

  // Les clés à déplacer ensemble : la sélection, le contenu des cadres choisis et le reste de leurs groupes. Les éléments verrouillés restent.
  moving(keys = this.app.sel) {
    const all = this.store.list();
    const out = new Set();
    for (const key of keys) {
      const el = this.store.get(key);
      if (!el || isLocked(el)) continue;
      out.add(key);
      if (el.type === 'stack') for (const k of descendants(key, all)) out.add(k);
      if (el.type === 'frame') for (const k of heldBy(el, all)) if (!isLocked(this.store.get(k))) out.add(k);
    }
    for (const key of [...out]) { const el = this.store.get(key); if (el.type !== 'frame' && this.store.folded(el)) for (const k of this.#tucked(el)) out.add(k); } // ce qu'un élément replié cache le suit, même quand c'est son cadre qui bouge
    for (const el of all) if (el.type === 'line' && el.style.via && !isLocked(el) && out.has(el.from) && out.has(el.to)) out.add(el.key); // ses coudes suivent ses deux bouts
    return out;
  }
  endpoint = (line, end) => { const [a, b] = lineEnds(line, k => this.store.get(k)); const p = (end === 'from' ? a : b).p; return [p.x, p.y]; };
  #tucked(el) { const { hidden, kin } = this.store; return el.type === 'frame' ? this.store.list().filter(o => o.style.in === el.key).map(o => o.key) : [...tucked(kin, el.key, this.store.folded(el))].filter(k => hidden.has(k)); }
  #withContents(list) {
    const keys = new Set(list.map(el => el.key));
    for (const k of this.moving(keys)) keys.add(k);
    for (const el of this.store.list()) if (el.type === 'line' && keys.has(el.from) && keys.has(el.to)) keys.add(el.key);
    return [...keys].map(k => this.store.get(k)).filter(el => el && !this.app.workshop.veils(el));
  }

  uses = id => masterParts(id, this.store.list()).length;
  moveBy(dx, dy) {
    const keys = this.moving();
    if (!this.#can() || !keys.size) return;
    this.store.update([...keys].map(k => this.store.get(k)).map(el => this.shifted(el, dx, dy, keys)));
  }
  // La nouvelle place d'un élément déplacé ; un connecteur ne bouge que par ses bouts libres.
  shifted(el, dx, dy) {
    if (el.type !== 'line') return { key: el.key, x: Math.round((el.x + dx) * 100) / 100, y: Math.round((el.y + dy) * 100) / 100 };
    const style = {};
    if (!el.from && el.style.p1) style.p1 = [el.style.p1[0] + dx, el.style.p1[1] + dy];
    if (!el.to && el.style.p2) style.p2 = [el.style.p2[0] + dx, el.style.p2[1] + dy];
    if (el.style.via) style.via = viaMoved(el.style.via, dx, dy);
    return { key: el.key, style };
  }
  // Retirer une pile retire ce qu'elle range.
  remove() {
    const keys = [...new Set(this.free.flatMap(el => [el.key, ...(el.type === 'stack' ? descendants(el.key, this.store.list()) : []), ...(this.store.folded(el) ? this.#tucked(el) : [])]))];
    if (!this.#can() || !keys.length) return;
    // Une carte rangée le reste quand un sujet s'en va.
    const { kin } = this.store;
    const gone = new Set(keys);
    const fold = el => this.store.folded(el);
    const roots = new Set(keys.filter(k => kin.parents.has(k)).map(k => rootOf(kin, k)).filter(r => r && !gone.has(r) && isTidy(kin, r, fold)));
    this.store.run(s => { s.remove(keys); for (const r of roots) if (s.kin.kids.has(r)) this.app.map.tidy(r); });
    this.app.select([]);
  }
  duplicate() {
    if (!this.#can() || !this.free.length) return;
    const copies = cloneAll(this.#withContents(this.free), { dx: 24, dy: 24, zFrom: this.store.topZ(), endpoint: this.endpoint, uses: this.uses });
    this.store.addAll(copies);
    this.app.select(copies.map(el => el.key));
  }
  patch(fn, filter = () => true) {
    if (!this.#can()) return;
    this.store.update(this.free.filter(filter).map(el => ({ key: el.key, ...fn(el) })));
  }
  style(style, filter) { this.patch(() => ({ style }), filter); }
  // Le pinceau : l'allure d'un élément, gardée jusqu'à la suivante, appliquée à toute une sélection.
  copyLook() {
    const { t } = this.app;
    if (this.list.length !== 1) { say(t(this.list.length ? 'look.one' : 'look.pick')); return; }
    this.look = lookOf(this.list[0]);
    say(t('look.copied'));
  }
  // Rien à appliquer, ou rien n'y changerait : la raison du grisé.
  lookWhy() {
    const { t } = this.app;
    if (!this.look) return t('look.none');
    return this.free.some(el => { const now = lookOf(el).style; const next = dress(el, this.look); return (next.color && next.color !== el.color) || Object.entries(next.style).some(([k, v]) => JSON.stringify(v) !== JSON.stringify(now[k])); }) ? undefined : t('look.same');
  }
  pasteLook() {
    const { t } = this.app;
    if (!this.look) { say(t('look.none')); return; }
    if (!this.free.length) { say(t('look.pick')); return; }
    this.patch(el => dress(el, this.look));
    this.app.emit('selection');
  }
  lock(on) {
    if (!this.#can()) return;
    this.store.update(this.list.map(el => ({ key: el.key, style: { locked: on || undefined } })));
    this.app.emit('selection');
  }
  // Cacher vaut pour tout le monde ; un seul message à la fois propose de revenir, et le bouton œil près du zoom reste là tant que quelque chose est caché.
  hide() {
    const keys = this.free.map(el => el.key);
    if (!this.#can() || !keys.length) return;
    const { t } = this.app;
    this.store.update(hideMoves(keys, this.store.list(), this.store.kin));
    this.told?.();
    this.told = say(t('hide.done'), { action: { label: t('hide.show'), run: () => this.show(keys) } });
    this.app.emit('selection');
    if (!this.app.sel.size) this.app.stage.focus({ preventScroll: true });
  }
  show(keys = null) {
    if (!this.#can()) return;
    this.told?.();
    const moves = showMoves(keys, this.store.list());
    this.store.update(moves);
    this.app.select((keys ?? moves.map(m => m.key)).filter(k => this.store.has(k)));
    this.app.emit('selection');
  }
  group() { if (this.free.length > 1) { const g = newKey(); this.patch(() => ({ group: g })); } }
  ungroup() { this.patch(() => ({ group: '' })); }
  stack(front) {
    const list = [...this.free].sort((a, b) => a.z - b.z);
    if (!this.#can()) return;
    const base = front ? this.store.topZ() + 1 : this.store.bottomZ() - list.length;
    this.store.update(list.map((el, i) => ({ key: el.key, z: base + i })));
  }
  // Une tête repliée emmène ce qu'elle cache.
  #together(moves) {
    const done = new Set(moves.map(m => m.key));
    return [...moves, ...moves.flatMap(m => {
      const el = this.store.get(m.key);
      if (!this.store.folded(el)) return [];
      const [dx, dy] = [(m.x ?? el.x) - el.x, (m.y ?? el.y) - el.y];
      return this.#tucked(el).filter(k => !done.has(k)).map(k => { done.add(k); return this.shifted(this.store.get(k), dx, dy); });
    })];
  }
  arrange(how) {
    const list = this.free.filter(el => el.type !== 'line');
    if (!this.#can() || list.length < 2) return;
    const moves = how === 'tidy' ? tidy(list) : how === 'spreadX' ? distribute(list, 'x') : how === 'spreadY' ? distribute(list, 'y') : align(list, how);
    this.store.update(this.#together(moves));
  }
  // Des listes : chaque ligne écrite prend sa puce, son numéro ou sa case, à gauche ; une seconde fois les retire.
  makeList(kind) {
    if (this.app.editing) this.app.editor.stop();
    this.patch(el => ({ text: toList(el.text, kind), ...(kind && !el.style.align ? { style: { align: 'left' } } : {}) }), el => ['note', 'text', 'shape'].includes(el.type) && el.text.trim());
  }
  // Trier : une colonne titrée par valeur ; les titres d'un tri d'avant laissent la place aux nouveaux.
  sort(by) {
    const list = this.free.filter(canSort);
    if (!this.#can() || list.length < 2) return;
    const { t, workshop, me } = this.app;
    const { moves, titles, old } = sortLayout(list, by, { none: t({ who: 'who.nobody', tag: 'sort.untagged' }[by] ?? 'sort.none'), author: me.name, all: this.store.list(), votesOf: key => workshop.countOf(key), nameOf: c => t(`color.${c}`) });
    this.store.run(s => { if (old.length) s.remove(old); s.update(this.#together(moves)); const z = s.topZ() + 1; s.addAll(titles.map((el, i) => ({ ...el, z: z + i }))); });
    this.app.select(list.map(el => el.key));
    this.app.fit([...list.map(el => this.store.get(el.key)), ...titles]);
  }
  undo() { if (this.app.editing) this.app.editor.stop(); this.#travel(this.store.undo()); }
  redo() { this.#travel(this.store.redo()); }
  #travel(keys) { if (!keys || !this.app.canEdit()) return; const { hidden } = this.store; this.app.select(keys.filter(k => this.store.has(k) && !hidden.has(k))); }

  // ---------- modèles ----------
  // Le centre d'une place libre pour une page : le milieu de l'écran, ou à droite de tout quand quelque chose y est déjà.
  room(w, h) {
    const c = this.app.middle;
    const all = extentOf(this.store.list(), k => this.store.get(k));
    if (!all || !this.store.list().some(el => intersects({ x: c.x - w / 2, y: c.y - h / 2 - 28, w, h: h + 28 }, boxOf(el)))) return c;
    return { x: all.x + all.w + 120 + w / 2, y: all.y + h / 2 };
  }
  addTemplate(id, at = null) {
    const { app } = this;
    if (!this.#can()) return;
    const list = fromTemplate(id, app.t);
    const map = new Map(list.map(el => [el.key, el]));
    const u = extentOf(list, k => map.get(k));
    this.drop(list, at ?? this.room(u.w, u.h));
    app.fit(app.selected());
    app.stage.focus({ preventScroll: true });
  }

  // ---------- presse-papiers ----------
  copy(event) {
    const list = this.#withContents(this.list);
    if (!list.length) return false;
    const plain = list.map(el => { const c = { ...el }; if (el.type === 'line') { c.style = { ...el.style, p1: this.endpoint(el, 'from'), p2: this.endpoint(el, 'to') }; } return c; });
    this.shelf = pack(plain);
    event?.clipboardData?.setData('text/plain', list.map(el => (isFree(el) ? linesOf(el).map(r => r.join('\t')).join('\n') : el.text)).filter(Boolean).join('\n') || ' ');
    event?.clipboardData?.setData('application/x-boardplus', this.shelf);
    event?.clipboardData?.setData('text/html', '');
    return true;
  }
  async paste(data) {
    if (!this.#can()) return;
    const files = [...(data.files ?? [])].filter(f => f.type.startsWith('image/'));
    if (files.length) { await this.app.files.addImages(files); return; }
    const own = unpack(data.getData('application/x-boardplus')) ?? null;
    if (own) { this.drop(cloneAll(own, { endpoint: this.endpoint, uses: this.uses })); return; }
    const text = data.getData('text/plain');
    if (isMermaid(text) || isOutline(text)) { const map = await readMap(new TextEncoder().encode(text), '.md'); if (map) { await this.app.files.placeMap(map, this.app.t('mind.pasted')); return; } }
    this.dropText(text, null, linkName(data.getData('text/html'), text));
  }
  // Un texte ou une adresse, collé ou glissé depuis une autre page.
  dropText(text, at = null, name = '') {
    if (!this.#can()) return;
    const list = fromText(text, { color: this.app.options.noteColor, by: this.app.me.name });
    if (name && list.length === 1 && list[0].type === 'card') list[0].text = name;
    this.drop(list, at);
    if (list.length === 1 && isFree(list[0])) say(this.app.t('table.pasted'), { action: { label: this.app.t('table.asNotes'), run: () => this.tableToNotes(this.store.list().filter(isFree).at(-1)) } });
    if (isImageUrl(text.trim())) this.app.say(this.app.t('image.byLink'), { sticky: true });
  }
  // Une table libre redevient des notes, une par case écrite, à la même place dans la grille.
  tableToNotes(el) {
    if (!el || !this.#can()) return;
    const color = this.app.options.noteColor;
    const notes = linesOf(el).flatMap((r, j) => r.map((text, i) => (text.trim() ? normalize({ type: 'note', x: el.x + i * 200, y: el.y + j * 200, z: el.z + 1 + j * r.length + i, text: text.trim(), color, by: this.app.me.name }) : null))).filter(Boolean);
    if (!notes.length) { say(this.app.t('list.empty')); return; }
    this.store.run(s => { s.addAll(notes); s.remove([el.key]); });
    this.app.select(notes.map(n => n.key));
    this.app.fit(notes);
  }
  // Le milieu de la place libre à droite de ce qui est déjà là : un fichier ou un modèle ne se pose pas par-dessus le travail en cours.
  beside(list) {
    if (!this.store.size) return null;
    const map = new Map(list.map(el => [el.key, el]));
    const u = extentOf(list, k => map.get(k));
    const all = extentOf(this.store.list(), k => this.store.get(k));
    return { x: all.x + all.w + 120 + u.w / 2, y: all.y + u.h / 2 };
  }
  // Pose une liste d'éléments au milieu de l'écran (ou autour de `at`), et la choisit.
  // `next` : l'endroit choisi avant d'ouvrir une fenêtre, pour le prochain ajout.
  drop(list, at = this.next ?? null) {
    this.next = null;
    if (!list.length || !this.#can()) return [];
    const map = new Map(list.map(el => [el.key, el]));
    const u = extentOf(list, k => map.get(k));
    const mid = this.app.middle;
    // Dans une page ou un écran assez grand, ce qui arrive se pose dedans plutôt qu'à cheval sur son bord.
    const sheet = at ? null : this.app.design.current();
    const c = at ?? (sheet && u.w <= sheet.w && u.h <= sheet.h ? { x: sheet.x + sheet.w / 2, y: Math.min(sheet.y + sheet.h - u.h / 2, Math.max(sheet.y + u.h / 2, mid.y)) } : mid);
    const dx = Math.round(c.x - u.x - u.w / 2);
    const dy = Math.round(c.y - u.y - u.h / 2);
    const top = this.store.topZ();
    const placed = list.map((el, i) => normalize({ ...el, ...this.shifted(el, dx, dy), z: top + i + 1, style: canon({ ...el.style, ...(el.type === 'line' ? this.shifted(el, dx, dy).style : {}) }) }));
    this.store.addAll(placed);
    this.app.select(placed.map(el => el.key));
    this.app.setTool('select');
    const { z, rect } = this.app.camera;
    const [w, tall] = [u.w * z, u.h * z];
    if (w > rect.width || tall > rect.height || Math.max(w, tall) < 12) this.app.fit(placed);
    return placed;
  }
  // Une forme reliée, posée à côté de l'élément du côté `side` (clic sur un point bleu, ou Ctrl + flèche).
  sprout(el, side) {
    if (!this.#can()) return null;
    if (this.app.map.grows(el)) { this.app.map.extend(el, side); return null; }
    const [dx, dy] = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] }[side];
    const { scale } = this.app;
    const gap = 80 * scale;
    const card = ['card', 'image', 'frame', 'text', 'activity', 'ui', 'icon', 'stack'].includes(el.type);
    const base = card ? { type: 'note', w: 180 * scale, h: 180 * scale, color: this.app.options.noteColor, style: {} } : { type: el.type, w: el.w, h: el.h, color: el.color, style: { ...el.style, locked: undefined } };
    const box = { ...base, x: el.x + el.w / 2 - base.w / 2 + dx * (el.w / 2 + base.w / 2 + gap), y: el.y + el.h / 2 - base.h / 2 + dy * (el.h / 2 + base.h / 2 + gap) };
    const busy = b => this.store.seen().some(o => o.type !== 'frame' && o.type !== 'line' && Math.abs(boxOf(o).x - b.x) < b.w * 0.6 && Math.abs(boxOf(o).y - b.y) < b.h * 0.6);
    for (let i = 0; busy(box) && i < 20; i++) { if (dx) box.y += base.h + 24 * scale; else box.x += base.w + 24 * scale; }
    const opposite = { n: 's', s: 'n', e: 'w', w: 'e' }[side];
    let made = null;
    this.store.run(s => {
      made = s.add({ ...box, z: s.topZ() + 1, by: this.app.me.name });
      s.add({ type: 'line', from: el.key, to: made.key, z: s.topZ() + 1, style: { ...this.app.lineStyle(), s1: side, s2: opposite } });
    });
    this.app.select([made.key]);
    this.app.editor.start(made.key);
    return made;
  }
}
