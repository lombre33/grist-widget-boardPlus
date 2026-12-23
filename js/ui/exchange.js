// Venir d'un autre outil, et y repartir : draw.io, Visio, Lucid, Miro, Klaxoon, tout SVG… Lit le fichier, prépare ses images, dit ce qui n'a pas pu être repris ; écrit les mêmes formats, et montre le guide outil par outil.
import { isTable } from '../core/table.js';
import { isKanban } from '../core/kanban.js';
import { h } from '../../kit/js/dom.js';
import { fromExcalidraw } from '../core/excalidraw.js';
import { closedOf, fromJson, isDrawioPicture, readForeign, readSvg, WRITERS } from '../core/foreign/index.js';
import { unbase64 } from '../core/foreign/common.js';
import { textBox } from '../core/geometry.js';
import { inFont, sizeOf } from '../core/textfit.js';
import { shrink } from './files.js';
import { measure } from './render.js';
import { button, heading, say } from './widgets.js';
import { reader } from './windows.js';

const OTHERS = /\.(drawio|dio|xml|vsdx|vsdm|vdx|csv|tsv|xlsx|xlsm|zip|bpmn|bpmn2|mmd|mermaid)$|\.(drawio|dio)\.(png|svg)$/i;
const FINE = 1_000_000; // au-delà, une image est réduite avant d'être rangée dans le document
const SVG = /\.svg$/i;
export const isDrawing = f => SVG.test(f.name) || f.type === 'image/svg+xml';
export const isPictureFile = f => f.type.startsWith('image/') && !isDrawing(f) && !isDrawioPicture(f.name);
export { closedOf };

export class Exchange {
  constructor(app) { this.app = app; }
  bad(file, key = 'import.bad') { const { t } = this.app; say(t(key, { name: file.name }), { bad: true, action: { label: t('foreign.guide'), run: () => this.guide() } }); return null; }
  // Le contenu d'un fichier venu d'ailleurs. undefined : aucun de ces formats, à d'autres de le lire ; null : lu sans succès, et dit. `words` : les textes d'un fichier frère (js/core/foreign/svg-letters.js).
  async read(file, { words = [] } = {}) {
    const closed = closedOf(file.name);
    if (closed) return this.bad(file, `foreign.closed.${closed}`);
    if (!OTHERS.test(file.name) && !isDrawing(file)) return undefined;
    let own;
    try {
      own = await readForeign(new Uint8Array(await file.arrayBuffer()), file.name);
      if (own === null && isDrawing(file)) own = readSvg(await file.text(), { words });
    } catch (error) { if (isDrawing(file) && !isDrawioPicture(file.name)) return undefined; return this.bad(file, 'import.broken'); }
    if (own === null) return /\.(xml|mmd|mermaid|svg)$/i.test(file.name) || isDrawing(file) ? undefined : this.bad(file);
    if (!own.elements.length) return this.bad(file, 'import.empty');
    return this.pictures(own);
  }
  json(doc) { const own = fromJson(doc) ?? fromExcalidraw(doc); return own?.elements.length ? this.pictures(own) : own; }
  // Les images d'un autre outil, au format et au poids du document ; une illisible s'en va, et se compte.
  async pictures(own) {
    const lost = new Set();
    const images = [];
    for (const { key, data } of own.images) {
      const [, mime, coded] = /^data:(image\/[\w+.-]+);base64,([\s\S]+)$/.exec(data) ?? [];
      if (/^image\/(png|jpeg|gif|webp)$/.test(mime) && data.length < FINE) { images.push({ key, data }); continue; }
      try { images.push({ key, data: (await shrink(new Blob([unbase64(coded)], { type: mime }))).data }); } catch (error) { lost.add(key); }
    }
    return { ...own, images, elements: own.elements.filter(el => !(el.type === 'image' && lost.has(el.style.image))), ignored: { ...own.ignored, images: (own.ignored?.images ?? 0) + lost.size } };
  }
  // Les fichiers déposés ensemble. Rend { images, boards: [{ file, own, drawn }] } : un SVG qui n'est pas un schéma reste une image ; un CSV ou un JSON de Lucid déposé avec son SVG lui prête ses textes.
  async sort(files) {
    const [images, boards] = [files.filter(isPictureFile), []];
    const drawings = files.filter(f => isDrawing(f) && !isDrawioPicture(f.name));
    let rest = files.filter(f => !images.includes(f) && !drawings.includes(f));
    const words = [];
    const lenders = [];
    if (drawings.length) for (const f of rest) if (/\.(csv|json)$/i.test(f.name)) try {
      const own = /json$/i.test(f.name) ? fromJson(JSON.parse(await f.text())) : await readForeign(new Uint8Array(await f.arrayBuffer()), f.name);
      if (own) { lenders.push(f); words.push(...own.elements.map(el => el.text).filter(Boolean)); }
    } catch (error) { /* il sera lu, ou refusé, à son tour */ }
    for (const file of drawings) {
      const own = await this.read(file, { words });
      if (own === undefined) images.push(file); else if (own) { boards.push({ file, own, drawn: true }); if (own.spelled) rest = rest.filter(f => !lenders.includes(f)); }
    }
    return { images, boards: [...boards, ...rest.map(file => ({ file }))] };
  }
  // « 12 éléments importés. Non repris : 2 images. » : rien ne manque en silence.
  tell(own, n, { keepImage = null } = {}) {
    const { t } = this.app;
    const lost = Object.entries(own.ignored ?? {}).filter(([, k]) => k > 0).map(([kind, k]) => t(`foreign.lost.${kind}`, { n: k }));
    const notes = [t('import.done', { n }), lost.length > 0 && t('foreign.lost', { list: lost.join(', ') }), own.placeless && t('foreign.placeless'), own.letters > 0 && t('foreign.letters')].filter(Boolean);
    say(notes.join(' '), { sticky: notes.length > 1, action: keepImage ? { label: t('foreign.asImage'), run: keepImage } : null });
  }

  // ---------- écrire ----------
  textOf(el) { const { app } = this; return app.workshop.veils(el) ? '' : el.type === 'activity' ? app.activities.asText(el) : isTable(el) || isKanban(el) ? app.renderer.cardContent(el).lines.join('\n') : el.type === 'card' ? app.titleOf(el) : el.text; }
  // Les images et les icônes en PNG, à leur taille : les autres outils ne lisent pas tous le WebP, ni nos recadrages.
  async pngs(list) {
    const out = new Map();
    for (const el of list) if (['image', 'icon'].includes(el.type)) try {
      const { canvas, width, height } = await this.app.files.paint([{ ...el, rot: 0, x: 0, y: 0, style: { ...el.style, opacity: undefined } }]);
      const k = canvas.width / width;
      const [w, tall] = [Math.max(1, Math.round(el.w * k)), Math.max(1, Math.round(el.h * k))];
      const cut = h('canvas', { width: w, height: tall });
      cut.getContext('2d').drawImage(canvas, (width - el.w) / 2 * k, (height - el.h) / 2 * k, w, tall, 0, 0, w, tall);
      out.set(el.key, cut.toDataURL('image/png'));
    } catch (error) { /* une image illisible laisse sa place vide */ }
    return out;
  }
  async write(format, list) {
    const { app } = this;
    const { mime, write, pictures, skips = [] } = WRITERS[format];
    const left = list.filter(el => skips.includes(el.type)).length;
    if (left) say(app.t('foreign.unwritten', { n: left }));
    const drawn = pictures ? await this.pngs(list) : new Map();
    const data = write(list, { get: k => app.store.get(k), textOf: el => this.textOf(el), imageOf: el => drawn.get(el.key) ?? null, sizeOf: el => el.style.size ?? (['shape', 'note'].includes(el.type) ? sizeOf(el, textBox(el), inFont(measure, el)) : undefined) ?? 14, name: app.board?.name || app.t('board.untitled') });
    return new Blob([typeof data === 'string' || data instanceof Uint8Array ? data : JSON.stringify(data)], { type: mime });
  }

  // ---------- le guide ----------
  guide() {
    const { app } = this;
    const { t } = app;
    const win = reader('guide', 'lg', t);
    win.title.textContent = t('foreign.title');
    const tool = id => h('section', null, heading(t(`foreign.${id}`)), h('dl', { class: 'bp-howto' }, ['in', 'out'].map(way => h('div', null, h('dt', null, t(`foreign.${way}`)), h('dd', null, t(`foreign.${id}.${way}`))))));
    win.body.replaceChildren(h('p', { class: 'bp-note-line' }, t('foreign.why')), h('div', { class: 'bp-howtos' }, ['lucid', 'miro', 'klaxoon', 'drawio', 'visio', 'mural', 'excalidraw', 'svg', 'more'].map(tool)));
    win.extra.append(button({ text: t('foreign.pick'), icon: 'import', kind: 'primary', reason: app.readOnly ? t('state.readOnlyWhy') : undefined, run: () => { win.hide(); app.files.pick(); } }));
    win.show(win.close);
  }
}
