// Un PDF page par page : le dessin SVG d'un cadre traduit en tracés et en lettres (js/core/svg-pdf.js). Ici, ce que seul le navigateur sait faire : mesurer un texte, décoder une image, dessiner un morceau
// en image. Une page que la traduction ne comprend pas sort en image entière, comme avant : jamais fausse, jamais absente.
import { h } from '../../kit/js/dom.js';
import { Pdf, jpegSize } from '../core/pdf.js';
import { closeFonts } from '../core/pdf-fonts.js';
import { drawPage } from '../core/svg-pdf.js';
import { boxOf } from '../core/geometry.js';
import { safeUrl } from '../core/clipboard.js';
import { POINTS, fontOf, isSheet } from '../core/design.js';
import { loadImage } from './files.js';
import { measure } from './render.js';

const LONG = 842; // le grand côté d'un A4, en points
const PHOTO = 250_000; // au-delà de ces points d'image, une image opaque se garde en JPEG
const binary = data => Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), c => c.charCodeAt(0));
const canvasOf = (img, w, tall) => { const canvas = h('canvas', { width: w, height: tall }); canvas.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, w, tall); return canvas; };
// Les points d'un canevas : couleurs et transparence à part ; null s'il est vide.
function pixels(canvas) {
  const { width: w, height: tall } = canvas;
  const { data } = canvas.getContext('2d').getImageData(0, 0, w, tall);
  const rgb = new Uint8Array(w * tall * 3);
  const alpha = new Uint8Array(w * tall);
  let [low, high] = [255, 0];
  for (let i = 0, j = 0; i < alpha.length; i++, j += 3) { const a = data[i * 4 + 3]; alpha[i] = a; low = Math.min(low, a); high = Math.max(high, a); rgb[j] = data[i * 4]; rgb[j + 1] = data[i * 4 + 1]; rgb[j + 2] = data[i * 4 + 2]; }
  return high ? { w, h: tall, rgb, alpha: low < 255 ? alpha : null } : null;
}
const jpegOf = canvas => ({ w: canvas.width, h: canvas.height, jpeg: binary(canvas.toDataURL('image/jpeg', 0.92)) });

export class Book {
  constructor(files, title) {
    this.files = files;
    this.app = files.app;
    this.pdf = new Pdf({ title, lang: this.app.lang });
    this.tools = {
      measure: (text, size, bold, family) => measure(text, size, bold, family ? fontOf(family) : undefined),
      face: (family, bold, italic, base) => this.app.fonts.face(this.pdf, family, bold, italic, base),
      raster: async (svg, w, tall) => pixels(canvasOf(await loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(this.app.fonts.dress(svg))}`), w, tall)),
      picture: src => this.picture(src),
    };
  }
  async picture(src) {
    if (/^data:image\/jpeg;base64,/.test(src)) { const jpeg = binary(src); const size = jpegSize(jpeg); if (size) return { ...size, jpeg }; }
    let img;
    try { img = await loadImage(src); } catch (error) { return null; } // une image illisible laisse sa place vide, comme à l'écran
    const canvas = canvasOf(img, img.naturalWidth || 300, img.naturalHeight || 200);
    const found = pixels(canvas);
    return found && !found.alpha && found.w * found.h > PHOTO ? jpegOf(canvas) : found;
  }
  async add(list, frame) {
    await Promise.all([this.files.ready(list), this.app.fonts.prepare(list)]);
    const { svg, width, height } = this.files.svg(list, frame);
    const scale = frame && isSheet(frame) ? POINTS : LONG / Math.max(width, height);
    const links = list.filter(el => el.link?.kind === 'url' && safeUrl(el.link.url)).map(el => ({ ...boxOf(el), url: safeUrl(el.link.url) }));
    try { await drawPage(this.pdf, svg, { scale, links, tools: this.tools }); } catch (error) {
      console.warn(`[board] page de PDF en image : ${error.message}`);
      const { canvas } = await this.files.paint(list, frame);
      await this.pdf.photo(jpegOf(canvas), width * scale, height * scale);
    }
  }
  async blob() { await closeFonts(this.pdf); return new Blob([this.pdf.finish()], { type: 'application/pdf' }); }
}
