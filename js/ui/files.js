// Fichiers : poser des images, exporter le tableau (PNG, SVG, Board+, Excalidraw), en importer un. Les formats des autres outils passent par exchange.js.
import { AttachWindow } from './attach.js';
import { h } from '../../kit/js/dom.js';
import { GfsLink } from '../../kit/js/gfs-link.js';
import { readMap } from '../core/mindread.js';
import { cloneAll, newKey, normalize } from '../core/model.js';
import { MARK, unpack } from '../core/clipboard.js';
import { slidesOf } from '../core/slides.js';
import { WRITERS } from '../core/foreign/index.js';
import { toExcalidraw } from '../core/excalidraw.js';
import { inFrame } from '../core/geometry.js';
import { canPicture, pictured } from '../core/video.js';
import { toSvg } from '../core/svg.js';
import { isSheet } from '../core/design.js';
import { Exchange } from './exchange.js';
import { measure } from './render.js';
import { isPdf, PdfWindow } from './pdf-in.js';
import { say } from './widgets.js';

const SIDE = 1600; // une photo est réduite : elle vit dans une cellule de Grist
const HEAVY = 1_400_000; // signes de la donnée écrite
const TYPES = 'image/*,.excalidraw,.json,application/json,.opml,.xmind,.mm,.mmd,.md,.markdown,.pdf,application/pdf,.drawio,.dio,.xml,.vsdx,.vsdm,.vdx,.csv,.tsv,.xlsx,.zip,.bpmn,.canvas,.mermaid,.svg';
const MAP = /\.(opml|xmind|mm|mmd|mermaid|md|markdown|txt|xml)$/i;
const PIXELS = 6000; // le plus grand côté d'un PNG exporté
const slug = name => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'board';

export function loadImage(src) { return new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error('image')); img.src = src; }); }
export async function shrink(blob) {
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    const [w0, h0] = [img.naturalWidth || 300, img.naturalHeight || 200];
    for (let side = SIDE; ; side = Math.round(side * 0.7)) {
      const k = Math.min(1, side / Math.max(w0, h0));
      const canvas = h('canvas', { width: Math.max(1, Math.round(w0 * k)), height: Math.max(1, Math.round(h0 * k)) });
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      const webp = canvas.toDataURL('image/webp', 0.86);
      const data = webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png');
      if (data.length <= HEAVY || side < 300) return { data, w: w0, h: h0 };
    }
  } finally { URL.revokeObjectURL(url); }
}
function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export class Files {
  constructor(app) {
    this.app = app;
    this.exchange = new Exchange(app);
    this.input = h('input', { type: 'file', class: 'bp-hidden', multiple: true, accept: TYPES, tabindex: -1, 'aria-hidden': 'true', on: { change: () => { const list = [...this.input.files]; this.input.value = ''; this.dropped(list, this.at); } } });
  }
  pick(kind = '', at = null) { this.at = at; this.kind = kind; this.input.accept = kind === 'image' ? 'image/*' : kind === 'pdf' ? '.pdf,application/pdf' : TYPES; this.input.click(); }

  async dropped(files, at = null) {
    const { app } = this;
    if (app.readOnly) { say(app.t('state.readOnlyWhy')); return; }
    if (files.some(f => /^(video|audio)\//.test(f.type))) say(app.t('video.file'), { bad: true, sticky: true });
    const pdf = files.find(isPdf);
    if (pdf) this.addPdf(pdf, at);
    const kept = files.filter(f => !isPdf(f) && !/^(video|audio)\//.test(f.type));
    // Choisi comme image, un SVG reste une image ; sinon, un schéma en SVG devient modifiable.
    const asked = this.kind === 'image';
    this.kind = '';
    const { images, boards: others } = asked ? { images: kept.filter(f => f.type.startsWith('image/')), boards: [] } : await this.exchange.sort(kept);
    if (!images.length && !others.length) return;
    if (app.mode === 'home') { if (!images.length && others.length) { const first = others.shift(); await this.importBoard(first.file, first); } else if (!(await app.newBoard(null))) return; }
    if (!app.board) return;
    if (images.length) await this.addImages(images, at);
    for (const f of others) await this.importFile(f.file, at, f);
  }
  addPdf(file, at = null) { this.pdfWindow ??= new PdfWindow(this.app); return this.pdfWindow.open(file, at); }
  // `origin` : d'où vient l'image d'une page de Publipostage+, pour la refaire plus tard (js/ui/page-live.js).
  async addImages(files, at = null, origin = null) {
    const { app } = this;
    const { t } = app;
    const made = [];
    const items = [];
    let x = 0;
    for (const f of files.slice(0, 20)) {
      let img;
      try { img = await shrink(f); } catch (error) { say(t('image.bad', { name: f.name }), { bad: true }); continue; }
      const key = newKey();
      const k = Math.min(1, 420 / Math.max(img.w, img.h));
      items.push({ key, name: f.name, data: img.data });
      made.push(normalize({ type: 'image', x, y: 0, w: Math.max(24, img.w * k), h: Math.max(24, img.h * k), text: f.name.replace(/\.\w+$/, ''), style: { image: key, ...(origin ? { page: origin } : {}) }, by: app.me.name }));
      x += img.w * k + 20;
    }
    if (!made.length || !(await this.store(items))) return;
    // Une image collée quand la carte d'un lien est choisie en devient l'illustration ; sinon elle se pose à part.
    const [card, other] = app.selected();
    if (!at && made.length === 1 && !other && canPicture(card) && app.canEdit()) { app.store.update([{ key: card.key, ...pictured(card, items[0].key) }]); app.emit('selection'); return; }
    app.commands.drop(made, at);
  }
  async store(items) {
    const { app } = this;
    try { await app.ensureBoard(); await app.sync.addImages(items); return true; } catch (error) { app.failed(error); return false; }
  }

  // ---------- importer ----------
  // Le contenu d'un fichier Board+, Excalidraw ou de carte mentale, ou null après l'avoir dit : rien n'est créé pour un fichier illisible, ni quand la personne renonce.
  async readBoard(file) {
    const { t } = this.app;
    const foreign = await this.exchange.read(file);
    if (foreign !== undefined) return foreign;
    if (MAP.test(file.name)) return this.readMind(file);
    let doc;
    try { doc = JSON.parse(await file.text()); } catch (error) { return this.exchange.bad(file); }
    const own = doc?.[MARK] ? { elements: unpack(JSON.stringify(doc)), images: Object.entries(doc.images ?? {}).map(([key, data]) => ({ key, data })) } : await this.exchange.json(doc);
    if (!own?.elements?.length) return this.exchange.bad(file, own ? 'import.empty' : 'import.bad');
    return own;
  }
  async readMind(file) {
    const { t } = this.app;
    let map;
    try { map = await readMap(new Uint8Array(await file.arrayBuffer()), file.name); } catch (error) { say(t('import.broken', { name: file.name }), { bad: true }); return null; }
    if (map) return this.layMap(map, file.name.replace(/\.\w+$/, ''));
    // Un texte sans titre ni liste : une note, plutôt qu'un refus.
    const text = /\.(md|markdown|txt)$/i.test(file.name) ? (await file.text()).trim() : '';
    if (text) return { elements: [{ ...this.app.noteAt({ x: 0, y: 0 }), w: 320, h: 320, text: text.slice(0, 5000), style: { align: 'left' } }], images: [] };
    return this.exchange.bad(file);
  }
  // La carte lue, posée comme la personne le choisit dans l'aperçu.
  async layMap(map, name) {
    const { mind } = this.app;
    const layout = await mind.preview(map, name);
    if (!layout) return null;
    const found = new Map();
    for (const [src, bytes] of map.images) try { const img = await shrink(new Blob([bytes])); const k = Math.min(1, 240 / Math.max(img.w, img.h)); found.set(src, { key: newKey(), data: img.data, w: Math.max(24, img.w * k), h: Math.max(24, img.h * k) }); } catch (error) { /* une image illisible ne bloque pas la carte */ }
    return { elements: mind.elements(map, layout, src => found.get(src) ?? null), images: [...found.values()] };
  }
  async placeMap(map, name) { const own = await this.layMap(map, name); return own ? this.place(own) : false; }
  // Un tableau neuf fait du fichier, à son nom.
  async importBoard(file, { own = null, drawn = false } = {}) {
    own ??= await this.readBoard(file);
    if (!own || !(await this.app.newBoard())) return false;
    this.app.board.name = file.name.replace(/(\.board|\.drawio|\.dio)?\.\w+$/i, '') || this.app.board.name;
    this.app.emit('state');
    return this.place(own, null, drawn ? file : null);
  }
  async importFile(file, at, { own = null, drawn = false } = {}) { own ??= await this.readBoard(file); return own ? this.place(own, at, drawn ? file : null) : false; }
  // `source` : le SVG d'où vient le dessin, que la personne peut préférer garder en image.
  async place(own, at, source = null) {
    const { app } = this;
    const fresh = new Map(own.images.filter(i => /^data:image\/(png|jpeg|webp|gif);base64,/.test(i.data)).map(i => [i.key, { key: newKey(), data: i.data }]));
    const elements = cloneAll(own.elements, { uses: app.commands.uses }).map(el => (el.style.image ? { ...el, style: { ...el.style, image: fresh.get(el.style.image)?.key ?? el.style.image } } : el));
    if (fresh.size && !(await this.store([...fresh.values()]))) return false;
    const placed = app.commands.drop(elements, at ?? app.commands.beside(elements));
    app.stage.focus({ preventScroll: true });
    app.fit(placed);
    this.exchange.tell(own, placed.length, { keepImage: source && (() => { app.store.run(s => s.remove(placed.map(el => el.key))); this.addImages([source], at); }) });
    return true;
  }

  // ---------- exporter ----------
  scene(keys = null) {
    const all = this.app.store.list().map(el => this.app.workshop.shown(el));
    if (!keys) return all;
    const kept = new Set(keys);
    return all.filter(el => kept.has(el.key) || (el.type === 'line' && kept.has(el.from) && kept.has(el.to)));
  }
  seen() { return this.scene().filter(el => !this.app.store.unseen.has(el.key)); }
  svg(list, frame = null) { const { app } = this; return toSvg(list, { frame, get: k => app.store.get(k), measure, imageOf: el => app.sync.images.get(el.style.image), ratioOf: el => app.renderer.ratios.get(el.style.image), dataOf: el => app.cards.data(el.link, app.lang), cardOf: el => app.renderer.cardContent(el), activityOf: el => app.activities.sketch(el) }); }
  // Avant tout dessin : les polices, la vraie proportion des images et les graphiques, même de ce qui n'est jamais passé à l'écran (loin de la vue, ou dans un cadre caché).
  async ready(list) {
    const { fonts, sync, renderer, charts, reports } = this.app;
    const unseen = [...new Set(list.map(el => el.style.image))].filter(k => k && sync.images.get(k) && !renderer.ratios.has(k));
    await Promise.all([fonts.ready(list), charts.ready(list), reports.ready(list), ...unseen.map(async k => { try { const img = await loadImage(sync.images.get(k)); if (img.naturalHeight) renderer.ratios.set(k, img.naturalWidth / img.naturalHeight); } catch (error) { /* une image illisible laisse sa place vide */ } })]);
  }
  async paint(list, frame = null) {
    await this.ready(list);
    const { svg, width, height } = this.svg(list, frame);
    const img = await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(this.app.fonts.dress(svg))}`);
    const k = Math.min(2, PIXELS / Math.max(width, height));
    const canvas = h('canvas', { width: Math.round(width * k), height: Math.round(height * k) });
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return { canvas, width, height };
  }
  async bitmap(list, frame = null, type = 'image/png') {
    const { canvas } = await this.paint(list, frame);
    return new Promise((resolve, reject) => { canvas.toBlob(b => (b ? resolve(b) : reject(new Error('image'))), type, 0.92); });
  }
  inside(frame) { return this.scene().filter(o => inFrame(frame, o, k => this.app.store.get(k))); }
  // Une page par cadre, dans l'ordre de la présentation ; sans cadre, tout sur une page.
  pdf(list) {
    const frames = slidesOf(list.filter(el => el.type === 'frame'));
    return this.book((frames.length ? frames : [null]).map(f => ({ frame: f, list: f ? list.filter(o => inFrame(f, o, k => this.app.store.get(k))) : list })));
  }
  // Un PDF, une page par { frame, list }. Un cadre à format sort à sa vraie taille ; le reste, au grand côté d'un A4. Le module d'écriture ne se charge qu'ici.
  async book(sheets, onPage = () => {}, title = this.app.board?.name ?? '') {
    const { Book } = await import('./pdf-book.js');
    const book = new Book(this, title);
    for (const [i, { frame, list }] of sheets.entries()) { onPage(i + 1); await book.add(list, frame); }
    return book.blob();
  }
  // Un PDF, une page par remplissage du même cadre (« Une page par ligne »). Rien n'est posé sur le tableau.
  async fused(sheet, makes, onPage) {
    const sheets = makes.map(make => ({ frame: sheet, get list() { return make(); } }));
    download(await this.book(sheets, onPage), `${slug(sheet.text || this.app.t('fuse.title'))}.pdf`);
  }
  // Le fichier que « Importer » relit tel quel.
  boardFile(list) { return new Blob([JSON.stringify({ [MARK]: true, name: this.app.board?.name ?? '', elements: list, images: this.imagesOf(list) })], { type: 'application/json' }); }
  imagesOf(list) { return Object.fromEntries(list.filter(el => el.style.image && this.app.sync.images.get(el.style.image)).map(el => [el.style.image, this.app.sync.images.get(el.style.image)])); }
  // Le PDF dans une ligne : celle de la carte choisie, si elle peut le recevoir.
  attach(keys = null) {
    const { app } = this;
    const list = this.scene(keys).filter(el => !app.store.unseen.has(el.key));
    if (!list.length) { say(app.t('export.empty')); return; }
    const rows = keys ? list.filter(el => el.link?.kind === 'row').map(el => el.link) : [];
    this.attachWindow ??= new AttachWindow(app);
    this.attachWindow.open(async () => ({ blob: await this.pdf(list), name: `${slug(app.board?.name || app.t('board.untitled'))}.pdf` }), rows.length === 1 ? rows[0] : null);
  }
  // Une image montre ce que montre l'écran : ce qui est replié n'y est pas. Une carte mentale garde ce qui est replié, pas ce que l'œil cache ; un fichier à rouvrir garde tout.
  // format : 'png' | 'svg' | 'board' | 'excalidraw' | 'pdf' | 'gfs' (le PDF rangé dans GFS). keys : la sélection, ou tout.
  async export(format, keys = null) {
    const { app } = this;
    const { t } = app;
    // Un seul cadre à format : lui seul, à ses bords, sans titre ni marge.
    const only = [...new Set(keys ?? [])].map(k => app.store.get(k)).filter(el => el?.type === 'frame');
    const sheet = only.length === 1 && isSheet(only[0]) ? only[0] : null;
    const list = sheet ? this.inside(sheet) : this.scene(keys);
    if (!list.length) { say(t('export.empty')); return; }
    const seen = list.filter(el => !app.store.unseen.has(el.key));
    const name = slug(sheet?.text || app.board?.name || t('board.untitled'));
    if (format === 'mind') { app.mind.export(list.filter(el => !app.store.away.has(el.key)), (data, f) => { try { download(new Blob([data], { type: `${f.mime};charset=utf-8` }), `${name}.${f.ext}`); } catch (error) { say(t('export.failed'), { bad: true }); } }); return; }
    const json = value => new Blob([JSON.stringify(value)], { type: 'application/json' });
    try {
      if (format === 'gfs') { await this.deposit(await this.pdf(seen), `${name}.pdf`); return; }
      if (format === 'png') download(await this.bitmap(seen, sheet), `${name}.png`);
      else if (format === 'jpg') download(await this.bitmap(seen, sheet, 'image/jpeg'), `${name}.jpg`);
      else if (format === 'pdf') download(await this.pdf(seen), `${name}.pdf`);
      else if (format === 'svg') { await this.ready(seen); download(new Blob([app.fonts.dress(this.svg(seen, sheet).svg)], { type: 'image/svg+xml' }), `${name}.svg`); }
      else if (format === 'excalidraw') download(json(toExcalidraw(seen, { get: k => app.store.get(k), imageOf: el => app.sync.images.get(el.style.image), textOf: el => this.exchange.textOf(el) })), `${name}.excalidraw`);
      else if (WRITERS[format]) download(await this.exchange.write(format, seen), `${name}.${WRITERS[format].ext}`);
      else download(this.boardFile(list), `${name}.board.json`);
    } catch (error) { say(t('export.failed'), { bad: true }); }
  }
  async deposit(blob, name) {
    const { t } = this.app;
    try {
      const { statut } = await GfsLink.deposit({ fichier: new File([blob], name, { type: 'application/pdf' }), nom: name, type: 'pdf' });
      if (statut !== 'ignore') say(t('export.stored'));
    } catch (error) { if (error.code !== 'GFS_ANNULE') say(error.code === 'GFS_INCONNU' ? t('export.failed') : error.message, { bad: true }); }
  }
}
