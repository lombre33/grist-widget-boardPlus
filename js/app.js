// L'application : le tableau ouvert, l'outil choisi, la sélection, et ce qui relie l'interface (js/ui/), l'état (js/core/store.js) et Grist (js/grist/).
import { Autosave, guardPage } from '../kit/js/autosave.js';
import { Dialogs } from '../kit/js/dialogs.js';
import { GfsLink } from '../kit/js/gfs-link.js';
import { h } from '../kit/js/dom.js';
import { I18n } from '../kit/js/i18n.js';
import { extentOf } from './core/svg.js';
import { isDenied, missingTables } from './grist/port.js';
import { canHoldLink, isKnown, isLocked, normalize, round } from './core/model.js';
import { sizeOf, textHeight } from './core/textfit.js';
import { settle } from './core/settle.js';
import { isScreen } from './core/design.js';
import { scaleAt } from './core/geometry.js';
import { OPTION_MAX } from './core/activity.js';
import { TEMPLATES, fromTemplate } from './core/templates.js';
import { Store } from './core/store.js';
import { Boards } from './grist/boards.js';
import { BoardSync } from './grist/sync.js';
import { CardData } from './grist/cards.js';
import { AppData } from './grist/apps.js';
import { ownerOf } from './core/apps.js';
import { Charts } from './ui/charts.js';
import { Reports } from './ui/report.js';
import { Live } from './grist/live.js';
import { buildLayout } from './ui/layout.js';
import { ZOOM } from './ui/camera.js';
import { closeFloating, openMenu } from './ui/menu.js';
import { unguarded } from './core/rows.js';
import { measure } from './ui/render.js';
import { say } from './ui/widgets.js';
import * as windows from './ui/windows.js';
import { startHint } from './ui/start.js';
import { EventWindow } from './ui/events.js';
import { TaskWindow } from './ui/tasks.js';
import { InsertWindow } from './ui/insert.js';
import { VersionWindow } from './ui/versions.js';
import { RightsWindow } from './ui/rights.js';
import { assign, canAssign } from './ui/who.js';
import { MindWindow } from './ui/mindmap.js';
import { isFree } from './core/table.js';
import { canTag } from './core/tags.js';
import { linkPanel } from './ui/links.js';

const HURRY = 250;
const OPTIONS = Object.freeze({ noteColor: 'yellow', shape: 'rect', fill: 'paper', shapeColor: 'blue', lineColor: 'gray', route: 'elbow', end: 'arrow', penColor: 'blue', penWidth: 4, markerColor: 'yellow', snap: true, map: true });

export class App {
  constructor(root, port) {
    Object.assign(this, { root, port, store: new Store(), sel: new Set(), tool: 'select', mode: 'home', readOnly: false, locked: false, rights: new Map(), gesture: false, board: null, boards: null, failure: null, following: null, cursor: null, lastCursor: null, goneFiles: new Set(), listeners: new Map(), options: { ...OPTIONS }, me: { name: '', email: '' } });
    this.t = (key, vars) => I18n.t(key, vars);
    this.say = say;
    this.store.settle = (before, els) => settle(before, els, { textHeight: el => textHeight(el, measure) });
    this.sync = new BoardSync(port, this.store);
    this.sync.author = () => this.me.name;
    this.sync.held = key => Boolean((this.editor?.key === key && this.editor.composing) || (this.pointer?.gesture && this.store.busy && this.sel.has(key)));
    this.sync.kept = key => this.editor?.key === key;
    this.sync.stamp = () => this.live.stamp();
    this.sync.onOwed = () => { if (!this.readOnly) this.autosave.touch(); };
    this.sync.onExtras = () => this.extras();
    this.sync.onImages = keys => keys.forEach(k => this.renderer.draw(k));
    this.listing = new Boards(port, () => this.me.name);
    this.cards = new CardData(port, this.store);
    this.cards.onChange = () => this.redrawCards();
    this.apps = new AppData(port, this.cards, this.store);
    this.apps.onChange = () => this.charts.again();
    this.charts = new Charts(this);
    this.reports = new Reports(this);
    this.live = new Live({ port, sync: this.sync, me: this.me, state: () => this.presence(), onPeers: peers => this.peers(peers), onIdentity: me => { Object.assign(this.me, me); this.emit('extras'); }, onDenied: error => { const denied = isDenied(error); if (denied) this.setReadOnly(true); return denied; }, onGranted: () => this.granted(), mayAsk: () => !(this.locked && port.hosted) });
    this.autosave = new Autosave({ exists: () => Boolean(this.board?.id), write: () => this.write(), delay: 400, maxWait: 1200 });
    this.autosave.onState(() => this.emit('save'));
    guardPage(this.autosave);
    buildLayout(this, root);
    this.wire();
  }
  on(type, fn) { if (!this.listeners.has(type)) this.listeners.set(type, new Set()); this.listeners.get(type).add(fn); return () => this.listeners.get(type).delete(fn); }
  emit(type) { for (const fn of this.listeners.get(type) ?? []) fn(); }
  redrawCards() { for (const el of this.store.list()) if (el.type === 'card' || el.link?.kind === 'data' || el.style.page) this.renderer.draw(el.key); }
  // Dans la suite, une app n'écrit que dans ses tables et celles de la personne : pour la table d'une autre app, la raison d'être grisé ; sinon null.
  lockOf(table) { const owner = this.port.hosted ? ownerOf(table) : null; return owner ? this.t('apps.locked', { app: owner.name }) : null; }
  get lang() { return I18n.language; }
  get editing() { return Boolean(this.editor?.key); }

  wire() {
    this.store.on(({ keys, remote }) => {
      if (!remote) { if (this.readOnly) return; this.autosave.touch(); this.hurry(); } else if (this.editor.key && (!keys || keys.includes(this.editor.key))) this.editor.remote();
      const { away, seeing } = this.store;
      const gone = [...this.sel].filter(k => !this.store.has(k) || (!seeing && away.has(k) && k !== this.editor.key));
      if (gone.length) { for (const k of gone) this.sel.delete(k); this.emit('selection'); } else if (keys?.some(k => this.sel.has(k))) this.overlay.drawSelection();
      this.overlay.drawPins();
      this.emit('elements');
      this.emit('history');
      this.hint.hidden = this.store.size > 0;
    });
    this.store.onHistory = () => this.emit('history');
    this.on('selection', () => { this.renderer.select(this.sel); this.overlay.drawSelection(); });
    this.on('votes', () => { this.banner.replaceChildren(...this.workshop.banner()); this.contextbar.place(); });
    new ResizeObserver(() => { this.camera.resize(); this.camera.onChange(); }).observe(this.stage);
    I18n.onChange(() => { this.renderer.update(null); this.emit('language'); this.emit('selection'); this.emit('votes'); this.texts(); });
    setInterval(() => { if (this.mode !== 'home' && !document.hidden) { this.cards.refresh(); this.apps.refresh(); } }, 20000);
    window.addEventListener('focus', () => { if (this.mode !== 'home') { this.cards.refresh(); this.apps.refresh(); } });
  }

  // ---------- démarrer ----------
  async start() {
    this.texts();
    try {
      const stored = JSON.parse((await GfsLink.storageGet('boardplus_options')) || '{}');
      for (const k of Object.keys(OPTIONS)) if (typeof stored[k] === typeof OPTIONS[k]) this.options[k] = stored[k];
    } catch (error) { /* un confort : sans stockage, les réglages de départ */ }
    this.setMode('home');
    await this.reload();
    this.port.onAccess(() => { if (this.failure) this.reload(); });
  }
  async reload() {
    this.failure = null;
    this.boards = null;
    this.emit('state');
    await this.readRights();
    try { await this.readModel(); this.boards = this.hasTables ? await this.listing.list() : []; } catch (error) { this.failure = { denied: isDenied(error) }; }
    this.emit('state');
  }
  // Ce que la personne peut dans le document entier (`locked`) et, dans la suite, sur chaque tableau (`rights`, une indication : Grist seul refuse). La lecture seule d'un tableau s'arrête
  // quand on le quitte.
  async readRights() {
    this.locked = this.port.hosted ? Boolean(GfsLink.context()?.lectureSeule) : !(await this.port.writable());
    if (!this.board) this.setReadOnly(this.locked);
    if (this.port.hosted) GfsLink.origins().then(o => { this.rights = new Map((o.fichiers ?? []).map(f => [String(f.id), f.droit])); if (this.mode === 'home') this.emit('state'); }, () => {}); // une suite d'avant ne le dit pas
  }
  reads(board) { return this.rights.get(String(board.id)) === 'lecture'; }
  async readModel() { this.model = await this.port.model(); this.apps.setModel(this.model); await this.cards.setModel(this.model); await this.design.code?.readBrand(); }
  get hasTables() { return missingTables(this.model ?? [], { needed: true }).length === 0; }
  // Les tables de l'app : créées une fois, avec l'accord de la personne.
  async ensureTables() {
    if (!this.model) await this.reload();
    if (this.failure) return false;
    if (this.hasTables) return true;
    const names = missingTables(this.model).map(a => a[1]).join(', ');
    if (!(await Dialogs.confirm({ title: this.t('tables.title'), message: this.t('tables.why', { names }), confirmLabel: this.t('tables.ok') }))) return false;
    try { await this.port.createTables(this.model); await this.readModel(); return this.hasTables; } catch (error) { this.failed(error, false); return false; }
  }

  // Une table facultative (réponses, versions) : absente des documents d'avant, créée une fois, avec l'accord de la personne.
  async ensureTable(id, why) {
    try {
      await this.readModel();
      if (!missingTables(this.model, { only: id }).length) return true;
      if (!(await Dialogs.confirm({ title: this.t('tables.title'), message: [this.t(why, { names: id }), unguarded(this.model, id) && this.t('tables.exposed')].filter(Boolean).join(' '), confirmLabel: this.t('tables.ok') }))) return false;
      await this.port.createTables(this.model, id);
      await this.readModel();
      return true;
    } catch (error) { this.failed(error, false); return false; }
  }

  // ---------- ouvrir, créer ----------
  // Un tableau neuf : à l'écran tout de suite, dans le document au premier geste (un tableau où rien n'a été fait ne laisse rien).
  async newBoard(template = null) {
    if (this.locked) { say(this.t('state.readOnlyWhy')); return false; }
    if (this.design.reason && TEMPLATES.find(m => m.id === template)?.kind) { await this.design.explain(); return false; }
    if (!(await this.ensureTables()) || !(await this.leave())) return false;
    this.sync.draft();
    this.board = { id: null, name: template ? this.t(`tpl.${template}`) : this.t('board.untitled'), settings: {} };
    this.show([]);
    if (template) { this.store.addAll(fromTemplate(template, this.t)); this.fit(null, false); }
    return true;
  }
  show(list) {
    if (list) this.store.load(list);
    this.select([]);
    this.setMode('edit');
    this.extras();
    this.camera.resize();
    this.fit(null, false);
    this.stage.focus({ preventScroll: true });
    this.hint.hidden = this.store.size > 0;
  }
  async openBoard(board) {
    if (!(await this.leave())) return false;
    try {
      await this.sync.open(board, this.model);
      if (board.gone) { this.sync.close(); say(this.t('board.gone'), { bad: true }); await this.reload(); return false; }
      this.board = board;
      if (this.reads(board)) this.setReadOnly(true);
      this.show(null);
      this.cards.refresh(true);
      this.apps.refresh(true);
      this.faces.learn();
      this.live.start(board.id);
      GfsLink.storageSet('boardplus_last', String(board.id));
      return true;
    } catch (error) { this.sync.close(); this.failed(error, false); this.setMode('home'); return false; }
  }
  // Le dernier tableau ouvert par cette personne : la suite refait parfois le cadre de l'app, qui doit retrouver le sien.
  async lastBoard() { try { return await GfsLink.storageGet('boardplus_last'); } catch (error) { return null; } }
  async openId(id) {
    if (!this.boards) await this.reload();
    const board = this.boards?.find(b => String(b.id) === String(id)) ?? (this.hasTables ? (await this.listing.list()).find(b => String(b.id) === String(id)) : null);
    if (!board) { if (!this.failure) say(this.t('board.gone'), { bad: true }); return false; }
    return this.openBoard(board);
  }
  // Grist n'a pas les derniers gestes : la personne choisit de rester ou de les perdre.
  async mayLeave(kept) {
    if (kept && !(this.board && this.owed)) return true;
    const go = await Dialogs.confirm({ title: this.t('save.error'), message: this.t('save.leave'), confirmLabel: this.t('save.leaveAnyway'), danger: true });
    if (go) this.owed = false;
    return go;
  }
  // Quitte le tableau en cours, une fois tout écrit. Faux si Grist refuse et que la personne préfère rester.
  async leave() {
    if (this.editing) this.editor.stop();
    if (this.mode === 'present') this.presenter.stop();
    if (this.mode === 'play') this.player.stop();
    const kept = !this.board || !this.autosave.dirty || (!this.readOnly && await this.autosave.flush());
    if (!(await this.mayLeave(kept))) return false;
    closeFloating(false);
    this.following = null;
    await this.live.stop();
    this.sync.close();
    this.board = null;
    this.setReadOnly(this.locked);
    return true;
  }
  async goHome() { if (await this.leave()) { this.setMode('home'); this.store.load([]); await this.reload(); } }

  // ---------- enregistrer ----------
  // Refusé : des gestes restent à l'écran sans être dans Grist (`owed`), et ne se perdent pas sans le dire (mayLeave).
  async write() {
    if (!this.board) return;
    if (this.readOnly) { this.owed = true; return; } // le droit a été retiré entre le geste et son enregistrement
    try { await this.ensureBoard(); await this.sync.push(); this.owed = false; } catch (error) {
      if (isDenied(error)) { this.owed = true; this.setReadOnly(true); this.live.refused(); say(this.t('state.denied'), { bad: true }); return; }
      throw error;
    }
  }
  // À plusieurs, on n'attend pas la fin du geste pour écrire : les autres le voient se faire. Seul, le rythme calme de l'enregistrement suffit.
  hurry() { if (this.rush || !this.live.peers.length) return; this.rush = setTimeout(() => { this.rush = null; if (this.board?.id && !this.readOnly && this.autosave.state !== 'error') this.write().catch(() => {}); }, HURRY); } // un refus : l'enregistrement automatique réessaie et le dit
  // La ligne du tableau, créée au premier geste. Une seule création, même demandée de deux endroits à la fois.
  ensureBoard() {
    if (this.board.id) return Promise.resolve();
    const { board } = this;
    this.creating ??= this.listing.create(board.name).then(made => { Object.assign(board, { id: made.id, key: made.key, name: made.name }); if (this.board !== board) return; this.sync.adopt(board, this.model); this.live.start(board.id); GfsLink.storageSet('boardplus_last', String(board.id)); this.emit('board'); }).finally(() => { this.creating = null; });
    return this.creating;
  }
  saveStatus() { return this.readOnly ? 'readonly' : { saved: 'saved', error: 'error' }[this.autosave.state] ?? 'saving'; }
  saveNow() { if (this.saveStatus() === 'saved') say(this.t('save.saved.why')); else if (!this.readOnly) this.autosave.flush(); }
  setReadOnly(on) { if (this.readOnly === on) return; this.readOnly = on; if (on && this.editing) this.editor.stop(); this.emit('state'); this.emit('selection'); this.emit('save'); }
  async retryWrite() {
    if (!this.board) { await this.reload(); return; }
    this.setReadOnly(false);
    if (this.board.id) { this.autosave.touch(); await this.live.start(this.board.id); }
  }
  // Grist vient d'accepter notre ligne de présence : on écrit dans ce tableau. Ce qui restait à l'écran sans être enregistré part maintenant.
  granted() {
    if (!this.readOnly || (this.locked && this.port.hosted)) return; // la suite a ouvert le document en lecture seule : sa réponse passe avant
    this.locked = false;
    this.rights.delete(String(this.board?.id));
    this.setReadOnly(false);
    if (this.owed) this.autosave.touch();
    say(this.t('state.granted'));
  }
  failed(error, denied = true) {
    if (isDenied(error)) { if (denied && this.board) { this.setReadOnly(true); this.live.refused(); } say(this.t('state.denied'), { bad: true }); return; }
    console.warn('Board+ : une écriture a été refusée', error);
    say(this.t('save.failed'), { bad: true });
  }

  // ---------- à plusieurs ----------
  viewState() { const v = this.camera.view(); return [v.x, v.y, v.w, v.h].map(Math.round); }
  presence() {
    const c = this.cursor && [Math.round(this.cursor.x), Math.round(this.cursor.y)];
    const { private: hush, anonymous } = this.workshop.settings; // montrer qui est sur quelle note dirait qui l'écrit
    return { c: hush || anonymous ? null : c, s: hush || anonymous ? [] : [...this.sel].slice(0, 30), v: (this.mode === 'play' && this.player.frameBox()) || this.viewState(), e: this.workshop.mine ?? null, k: this.workshop.calling ?? null, ...(this.presenter.laser.on ? { l: 1 } : {}) };
  }
  peers(peers) {
    this.workshop.hear(peers);
    this.overlay.drawPeers();
    const sig = JSON.stringify([peers.map(p => [p.client, p.name]), this.following]);
    if (this.following) { const p = peers.find(x => x.client === this.following); if (p?.view) this.lookAt(p.view); else if (!p) this.follow(null); }
    if (sig !== this.peerSig) { this.peerSig = sig; this.emit('peers'); }
  }
  // Ce que la barre de la suite et les outils recouvrent n'est pas de la place pour le tableau.
  pads(small) {
    const [top, right, bottom, left] = this.camera.rect.width <= 520 && this.camera.rect.height > 460 ? [100, 14, 110, 14] : small ? [60, 24, 24, 64] : [76, 40, 64, 84];
    const { top: t = 0, right: r = 0, bottom: b = 0, left: l = 0 } = this.clear ?? {};
    const edge = Math.max(0, ...[this.toolbar.node, this.studio?.node].filter(n => n && n.offsetHeight >= n.offsetWidth).map(n => n.getBoundingClientRect().right));
    const props = this.props?.open ? this.props.node.offsetWidth + 12 : 0;
    const banner = this.banner.offsetHeight ? this.banner.offsetTop + this.banner.offsetHeight + 12 : 0;
    return [Math.max(top + t, banner), right + r + props, bottom + b, Math.max(left + l, edge ? edge - this.stage.getBoundingClientRect().left + 16 : 0)];
  }
  // Le milieu de ce qui se voit du tableau : entre les volets quand il y en a d'ouverts.
  get middle() {
    if (!this.studioOpen && !this.props?.open) return this.camera.center;
    const { rect } = this.camera;
    const [, right, , left] = this.pads(true);
    return this.camera.toWorld(rect.left + (left + rect.width - right) / 2, rect.top + rect.height / 2);
  }
  lookAt([x, y, w, height]) { this.camera.fit({ x, y, w, h: height }, { max: ZOOM.max, pad: [0, 0, 0, 0] }); }
  follow(client) { if (this.following === client) return; this.following = client; if (client) this.peers(this.live.peers); this.emit('peers'); }
  // Les textes se cachent et se montrent avec une séance privée.
  redrawTexts() { for (const el of this.store.list()) if (el.style.veil && el.key !== this.editor.key) this.renderer.draw(el.key); }
  extras() {
    this.workshop.recall();
    this.emit('extras');
    this.emit('votes');
    this.stage.dataset.background = this.board?.settings?.background ?? 'dots';
    for (const el of this.store.list()) if (['note', 'card', 'image', 'shape', 'activity', 'text'].includes(el.type) && el.key !== this.editor.key) this.renderer.draw(el.key);
    this.overlay.drawPins();
    this.emit('selection');
    if (this.board?.gone && this.mode !== 'home') { this.leaveGone(); }
  }

  // Le tableau a été supprimé (ou mis à la corbeille), ou son accès vient d'être retiré : Grist ne dit pas lequel. On ne le recrée pas.
  async leaveGone() { this.sync.close(); this.board = null; this.owed = false; await this.live.stop(); this.setMode('home'); this.store.load([]); say(this.t('board.goneNow'), { bad: true, sticky: true }); await this.reload(); }

  // ---------- sélection, outils, vues ----------
  canEdit() { return !this.readOnly && this.mode === 'edit'; }
  selected() { return [...this.sel].map(k => this.store.get(k)).filter(Boolean); }
  withGroup(key) { const el = this.store.get(key); return el?.group ? this.store.list().filter(o => o.group === el.group).map(o => o.key) : [key]; }
  select(keys) {
    const next = [...new Set(keys)].filter(k => this.store.has(k) && !this.workshop.veils(this.store.get(k))); // ce qu'une autre personne écrit en privé ne se prend pas
    if (next.length === this.sel.size && next.every(k => this.sel.has(k))) return;
    this.sel = new Set(next);
    this.emit('selection');
  }
  pick(key, single = false) { this.select(single ? [key] : this.withGroup(key)); }
  toggle(key) { const group = this.withGroup(key); this.select(this.sel.has(key) ? [...this.sel].filter(k => !group.includes(k)) : [...this.sel, ...group]); }
  setTool(tool) {
    if (this.readOnly && !['select', 'hand'].includes(tool)) { say(this.t('state.readOnlyWhy')); return; }
    if (this.editing) this.editor.stop();
    this.tool = tool;
    this.stage.dataset.tool = tool;
    if (!['select', 'hand'].includes(tool)) this.select([]);
    this.emit('tool');
  }
  setOptions(patch) { Object.assign(this.options, patch); GfsLink.storageSet('boardplus_options', JSON.stringify(this.options)); this.emit('options'); }
  setMode(mode) {
    this.mode = mode;
    this.root.dataset.mode = mode;
    this.stage.hidden = mode === 'home';
    closeFloating(false);
    if (mode !== 'edit') this.setTool('select');
    this.emit('state');
    this.emit('selection');
    this.overlay.drawPins();
  }
  fit(list = null, smooth = true) {
    const all = list ?? this.store.seen();
    const small = this.camera.rect.width < 760;
    this.camera.fit(extentOf(all, k => this.store.get(k)), { smooth, max: list?.length === 1 ? Math.max(1.5, this.camera.z) : 1.25, pad: this.pads(small), avoid: { left: this.zoombar.node.offsetLeft, top: this.zoombar.node.offsetTop } });
  }
  closeMenus() { return closeFloating(); }
  // L'échelle de ce qu'on crée au zoom du moment (js/core/geometry.js).
  get scale() { return scaleAt(this.camera.z); }
  thin(width = 2) { return this.scale === 1 ? undefined : round(width * this.scale); }
  lineStyle() { const { route, end, dash } = this.options; const width = this.thin(); return { route, end, ...(dash ? { dash: true } : {}), ...(width ? { width } : {}) }; }

  // ---------- créer et décrire ----------
  noteAt(p, like = null) { const w = like?.w ?? 180 * this.scale; const tall = like?.h ?? 180 * this.scale; return normalize({ type: 'note', x: round(p.x - w / 2), y: round(p.y - tall / 2), w, h: tall, color: like?.color ?? this.options.noteColor, z: this.store.topZ() + 1, by: this.me.name }); }
  #write(el) { this.store.begin(); this.store.add(el); this.setTool('select'); this.select([el.key]); this.editor.start(el.key); }
  // Pose un élément au point `p` (son centre) et s'y met à écrire.
  writeAt(el, p) { if (this.canEdit()) this.#write({ ...el, x: round(p.x - el.w / 2), y: round(p.y - el.h / 2) }); }
// Le moins de mouvement possible : le tableau glisse juste assez pour montrer l'élément, il ne se recentre pas dessus.
  keepInView(el) {
    const { x, y, z, rect } = this.camera;
    const p = this.camera.toScreen(el);
    const slide = (at, size, room, low, high) => (size > room - low - high ? (room - size) / 2 - at : Math.max(0, low - at) || Math.min(0, room - high - at - size));
    const [dx, dy] = [slide(p.x, el.w * z, rect.width, 90, 60), slide(p.y, el.h * z, rect.height, 120, 90)];
    if (dx || dy) this.camera.goto(x + dx, y + dy, z);
  }
  addNote(p, like = null) { if (this.canEdit()) this.#write(this.noteAt(p, like)); }
  addText(p) { if (this.canEdit()) this.#write(normalize({ type: 'text', x: round(p.x), y: round(p.y - 17 * this.scale), w: 280 * this.scale, h: 34 * this.scale, style: this.scale === 1 ? {} : { size: round(20 * this.scale) }, z: this.store.topZ() + 1, by: this.me.name })); }
  // Un texte libre : tirer un côté change sa largeur, tirer le coin change aussi la taille des lettres.
  textBoxFor(el, handle, box) {
    const size = handle === 'se' ? Math.max(0.5, Math.min(2000, round(sizeOf(el, null, measure) * box.w / el.w))) : sizeOf(el, null, measure);
    return { x: box.x, y: el.y, w: box.w, h: textHeight({ ...el, w: box.w, style: { ...el.style, size } }, measure), ...(handle === 'se' ? { style: { size } } : {}) };
  }
  titleOf(el) { if (this.workshop.veils(el)) return this.t('private.note'); return (el.style.name || (el.type === 'card' ? this.renderer.cardContent(el).title : el.text)).replace(/\s+/g, ' ').trim().slice(0, 120) || this.t(el.type === 'shape' ? `shape.${el.style.shape ?? 'rect'}` : el.type === 'ui' ? `ui.${el.style.ui ?? 'button'}` : `el.${isKnown(el) ? el.type : 'unknown'}`); }
  toggleText(name) { const list = this.selected().filter(el => ['note', 'text', 'shape'].includes(el.type)); if (list.length) this.commands.style({ [name]: list.every(el => el.style[name]) ? undefined : true }, el => list.some(o => o.key === el.key)); this.emit('selection'); }
  async describeImage(el) { const text = await Dialogs.prompt({ title: this.t('do.alt'), label: this.t('do.altLabel'), value: el.text }); if (text !== null) this.store.set(el.key, { text: text.trim() }); }
  get mind() { this.mindWindow ??= new MindWindow(this); return this.mindWindow; }
  setLink(el, anchor = this.contextbar.node) { linkPanel(this, el, anchor); }
  makeTasks(notes) { this.taskWindow ??= new TaskWindow(this); return this.taskWindow.open(notes); }
  makeEvents(notes, to) { this.eventWindow ??= new EventWindow(this); return this.eventWindow.open(notes, to); }
  insert(source, at) { this.insertWindow ??= new InsertWindow(this); this.insertWindow.open(source, at); }
  // ---------- l'extension « Design et maquettes » (js/ui/design-entry.js) ----------
  get studioOpen() { return Boolean(this.studio?.wanted); }
  async openStudio(on, tab = null) { if (on) await this.design.run('openStudio', true, tab); else this.design.code?.openStudio(false); }
  async openProps(on) { if (on) await this.design.run('openProps', true); else this.design.code?.openProps(false); }
  // Un volet qui s'ouvre ne cache pas ce qui est choisi : la vue glisse juste assez.
  reveal() {
    const box = this.sel.size ? extentOf(this.selected(), k => this.store.get(k)) : null;
    if (!box) return;
    const r = this.camera.rect;
    const [, right, , left] = this.pads(true);
    const p = this.camera.toScreen(box);
    const w = box.w * this.camera.z;
    if (w > r.width - left - right) { if (p.x > r.width - right || p.x + w < left) this.fit(this.selected()); return; }
    this.camera.pan(p.x + w > r.width - right ? r.width - right - p.x - w : p.x < left ? left - p.x : 0, 0);
  }
  drawers() { this.root.dataset.props = this.props?.open ? 'on' : 'off'; this.root.dataset.studio = !this.studio?.open ? 'off' : this.studio.folded ? 'rail' : 'on'; this.camera.resize(); this.reveal(); this.emit('drawers'); }
  play(key = null) { return this.design.run('play', key); }
  playButton(key = null) { return this.design.button({ id: 'play', icon: 'play', text: this.t('proto.play'), kind: 'wide', reason: this.store.frames().some(isScreen) ? null : this.t('proto.noScreens'), run: () => this.play(key) }); }
  versions() { this.versionWindow ??= new VersionWindow(this); return this.versionWindow.open(); }
  boardRights() { this.rightsWindow ??= new RightsWindow(this); return this.rightsWindow.open(); }
  assign(anchor) { assign(this, anchor); }
  help() { windows.help(this); }
  pickTemplate(at) { windows.pickTemplate(this, at); }
  search() { windows.search(this, this.root.querySelector('[data-id="search"]')); }
  openCard(el) { return windows.openCard(this, el); }
  statusMenu(key) { windows.statusMenu(this, key); }

  // ---------- menus ----------
  selectionMenu() {
    const { t, commands: c } = this;
    const list = this.selected();
    const locked = list.every(isLocked);
    const away = list.every(el => el.style.hidden);
    const reason = locked ? t('why.locked') : undefined;
    const off = this.design.reason;
    const more = off ? { reason: off, explain: () => this.design.explain() } : {};
    const design = locked ? [] : [...['stack', 'component'].map(use => ({ label: t(use === 'stack' ? 'stack.make' : 'comp.make'), icon: use, key: use === 'stack' ? t('key.stack') : undefined, reason: this.design.whyNot(use) ?? undefined, run: () => this.design.run(use === 'stack' ? 'makeStack' : 'makeComponent'), ...more })),
      { label: t('props.open'), icon: 'settings', run: () => this.openProps(true), ...more }];
    const notes = list.filter(el => ['note', 'text', 'shape'].includes(el.type) && el.text.trim());
    const [one, other] = list;
    const foldable = !other && this.map.canFold(one);
    const folded = foldable && this.store.folded(one);
    const cells = !other && isFree(one) ? [{ label: t('table.menu'), icon: 'table', reason, sub: () => this.tables.cellMenu(one) }, { label: t('table.asNotes'), icon: 'note', reason, run: () => c.tableToNotes(one) }, null] : [];
    const branch = !other && this.store.kin.kids.has(one.key);
    return [...cells, ...(foldable ? [{ label: t(folded ? 'map.unfold' : 'map.fold'), icon: folded ? 'plus' : 'minus', key: folded ? '+' : '−', run: () => this.map.toggle(one) }] : []), ...(branch ? [{ label: t('map.tidy'), icon: 'tidy', reason, run: () => this.map.tidy(one.key) }] : []), foldable ? null : undefined, notes.length > 1 && notes.length <= OPTION_MAX ? { label: t('activity.fromNotes'), icon: 'rapport', run: () => this.activities.fromNotes(notes) } : undefined, { label: t('do.duplicate'), icon: 'copy', key: t('key.duplicate'), reason, run: () => c.duplicate() }, { label: t('do.front'), icon: 'front', key: ']', reason, run: () => c.stack(true) }, { label: t('do.back'), icon: 'back', key: '[', reason, run: () => c.stack(false) }, null, { label: t('look.copy'), icon: 'brush', key: t('key.lookCopy'), reason: other ? t('look.one') : undefined, run: () => c.copyLook() }, { label: t('look.paste'), icon: 'brush', key: t('key.lookPaste'), reason: reason ?? c.lookWhy(), run: () => c.pasteLook() }, null, ...design, null,
      { label: t(locked ? 'do.unlock' : 'do.lock'), icon: locked ? 'unlock' : 'lock', key: t('key.lock'), run: () => c.lock(!locked) }, away ? { label: t('hide.show'), icon: 'eye', key: t('key.hide'), run: () => c.show(list.map(el => el.key)) } : { label: t('hide.do'), icon: 'eyeOff', key: t('key.hide'), reason, run: () => c.hide() }, ...(list.length === 1 && canHoldLink(list[0]) ? [{ label: t('do.link'), icon: 'link', reason, run: () => this.setLink(list[0]) }] : []), ...(list.some(canTag) ? [{ label: t('tags.do'), icon: 'tag', key: '#', reason, run: () => this.tagging.open(this.contextbar.node) }] : []), ...(list.some(canAssign) ? [{ label: t('do.assign'), icon: 'person', reason, run: () => this.assign(this.contextbar.node) }] : []), { label: t('do.exportSelection'), icon: 'export', run: () => this.exportMenu([...c.moving(), ...this.sel]) }, null,
      { label: t('do.delete'), icon: 'trash', key: t('key.delete'), danger: true, reason, run: () => c.remove() }];
  }
  contextMenu(e, key) {
    const at = { x: e.clientX, y: e.clientY };
    const { t } = this;
    if (key && !this.readOnly) { this.tables.aim(e, key); const el = this.sel.size === 1 && this.selected()[0]; openMenu(at, [this.adding.entry(this.camera.toWorld(e.clientX, e.clientY), el && !['line', 'frame', 'pen'].includes(el.type) ? el : null), null, ...this.selectionMenu()], { label: t('do.more') }); return; }
    const reason = this.readOnly ? t('state.readOnlyWhy') : undefined;
    const p = this.camera.toWorld(e.clientX, e.clientY);
    openMenu(at, [this.adding.entry(p), null, { label: t('tool.note'), icon: 'note', key: 'N', reason, run: () => this.addNote(p) }, { label: t('tool.text'), icon: 'text', key: 'T', reason, run: () => this.addText(p) }, { label: t('map.new'), icon: 'map', key: 'D', reason, run: () => this.map.root(p) }, { label: t('tool.comment'), icon: 'comment', key: 'C', reason, run: () => this.comments.compose(p) }, null,
      { label: t('do.selectAll'), icon: 'select', key: t('key.all'), run: () => this.select(this.store.seen().filter(el => !isLocked(el)).map(el => el.key)) }, { label: t('zoom.fit'), icon: 'fit', key: t('key.fit'), run: () => this.fit() }], { label: t('do.more') });
  }
  exportMenu(keys = null) {
    const { t } = this;
    const out = (format, icon = 'export') => ({ label: t(`export.${format}`), hint: t(`export.${format}.hint`), icon, run: () => this.files.export(format, keys) });
    openMenu(keys ? this.contextbar.node : this.topbar.node.querySelector('[data-id="name"]'), [{ title: t(keys ? 'do.exportSelection' : 'board.export') }, out('png', 'image'), out('jpg', 'image'), out('pdf', 'document'), out('svg', 'pen'), out('board', 'tableau'), { title: t('foreign.towards') }, out('drawio', 'shape'), out('vsdx', 'shape'), out('excalidraw', 'pen'), out('mind', 'align'), out('csv', 'tableau'), out('canvas', 'frame'), null, ...(GfsLink.hosted ? [out('gfs', 'import')] : []), { label: t('attach.title'), hint: t('attach.hint'), icon: 'import', reason: this.readOnly ? t('state.readOnlyWhy') : undefined, run: () => this.files.attach(keys) }]);
  }

  // ---------- le tableau lui-même ----------
  async renameBoard(board = this.board) {
    const name = (await Dialogs.prompt({ title: this.t('board.rename'), label: this.t('board.name'), value: board.name }))?.trim();
    if (!name || name === board.name) return;
    try {
      const open = board === this.board;
      if (open) { board.name = name; await this.ensureBoard(); }
      await this.listing.rename(board.id, name);
      if (open) { board.name = name; this.live.announce(); this.emit('board'); } else await this.reload();
    } catch (error) { this.failed(error, false); }
  }
  async duplicateBoard(board) {
    try {
      if (board === this.board && (!(await this.autosave.flush()) || !board.id)) { say(this.t(board.id ? 'save.failed' : 'board.nothing')); return; }
      const copy = await this.listing.duplicate(board, this.t('board.copyOf', { name: board.name }));
      if (this.mode === 'home') await this.reload(); else await this.openBoard(copy);
      say(this.t('board.duplicated', { name: copy.name }));
    } catch (error) { this.failed(error, false); }
  }
  async deleteBoard(board) {
    if (!(await Dialogs.confirm({ title: this.t('board.deleteTitle', { name: board.name }), message: this.t('board.deleteWhy'), confirmLabel: this.t('do.delete'), danger: true }))) return;
    try {
      const open = board === this.board;
      if (open) { await this.autosave.flush(); await this.live.stop(); this.sync.close(); this.board = null; this.setMode('home'); this.store.load([]); }
      if (board.id) await this.listing.remove(board.id);
      await this.reload();
    } catch (error) { this.failed(error, false); }
  }
  async setBackground(background) { try { await this.ensureBoard(); await this.sync.saveSettings({ background }); this.live.announce(); } catch (error) { this.failed(error); } }
  // « Toujours ouvrir ce tableau ici » : un réglage de la vue Grist, posé par un geste explicite.
  async pinBoard() {
    try { await this.ensureBoard(); const on = this.port.setting('board_open') === this.board.id; await this.port.saveSetting('board_open', on ? null : this.board.id); say(this.t(on ? 'board.unpinned' : 'board.pinned')); } catch (error) { this.failed(error, false); }
  }
  texts() { startHint(this); this.stage.setAttribute('aria-label', this.t('stage.label')); }
}
