// Les fichiers des autres tableaux blancs : reconnaître le format à son contenu, le lire, et la liste de ce qu'on sait écrire.
import { decode } from '../mindread.js';
import { isZip, unzip } from '../zip.js';
import { isBpmn, readBpmn } from './bpmn.js';
import { fromCanvas, toCanvas } from './canvas.js';
import { hiddenIn, isDrawio, readDrawio, toDrawio } from './drawio.js';
import { readLucidJson } from './lucid.js';
import { isFlowchart, readFlowchart } from './mermaid.js';
import { fromSheets, parseCsv, readCsv, readSheets, readXlsx, toCsv } from './table.js';
import { readVdx, readVsdx } from './visio.js';
import { isSvg, readSvg } from './svg.js';
import { toVsdx } from './visio-write.js';

// Un JSON déjà lu : le canevas d'Obsidian, ou l'export de Lucid. Rend null pour un autre.
export const fromJson = doc => fromCanvas(doc) ?? readLucidJson(doc);
export { hiddenIn, isSvg, readSvg };
// Les formats fermés, reconnus pour dire comment sortir le dessin autrement : extension → clé du texte qui l'explique.
export const CLOSED = Object.freeze({ rtb: 'miro', vsd: 'visio', klx: 'klaxoon', mural: 'mural', fig: 'figjam', jam: 'figjam', whiteboard: 'other', gliffy: 'other', graffle: 'other', lucid: 'lucid' });
export const closedOf = name => CLOSED[/\.(\w+)$/.exec(name)?.[1].toLowerCase()] ?? null;
export const isDrawioPicture = name => /\.(drawio|dio)\.(png|svg)$/i.test(name);
// Un .zip rendu par un outil (Klaxoon) : ses tableurs, le reste est laissé.
async function readArchive(bytes) {
  const found = await unzip(bytes, n => /\.(csv|xlsx)$/i.test(n) && !/(^|\/)(\.|__MACOSX)/.test(n), { files: 5000, bytes: 60 * 1024 * 1024 });
  const sheets = [];
  for (const [name, data] of found) { const title = name.split('/').pop().replace(/\.\w+$/, ''); if (/csv$/i.test(name)) sheets.push({ name: title, rows: parseCsv(decode(data)) }); else sheets.push(...await readSheets(data)); }
  return sheets.length ? fromSheets(sheets) : null;
}
// Rend { elements, images, ignored }, ou null quand le fichier n'est d'aucun de ces formats. Lève une erreur quand il en est un, mais abîmé.
export async function readForeign(bytes, name = '') {
  if (isDrawioPicture(name)) { const inside = await hiddenIn(bytes); return inside ? readDrawio(inside) : null; }
  if (isZip(bytes)) {
    let kind = '';
    await unzip(bytes, n => { kind ||= n === 'visio/document.xml' ? 'visio' : n === 'xl/workbook.xml' ? 'excel' : ''; return false; }, { files: 20000, bytes: 0 });
    return kind === 'visio' ? readVsdx(bytes) : kind === 'excel' ? readXlsx(bytes) : /\.zip$/i.test(name) ? readArchive(bytes) : null;
  }
  if (/\.(csv|tsv)$/i.test(name)) return readCsv(bytes, name.replace(/\.\w+$/, ''));
  const text = decode(bytes);
  if (isDrawio(text)) return readDrawio(text);
  if (/<VisioDocument[\s>]/.test(text.slice(0, 4000))) return readVdx(text);
  if (isBpmn(text)) return readBpmn(text);
  if (isFlowchart(text) && !/\.(md|markdown|txt)$/i.test(name)) return readFlowchart(text);
  return null;
}
// Ce qu'on sait écrire. `skips` : les sortes que le format ne connaît pas ; la personne en est prévenue. `pictures` : les images et les icônes doivent être prêtes en PNG avant d'écrire.
export const WRITERS = Object.freeze({
  drawio: { ext: 'drawio', mime: 'application/xml', write: toDrawio, pictures: true },
  vsdx: { ext: 'vsdx', mime: 'application/vnd.ms-visio.drawing', write: toVsdx, pictures: true },
  csv: { ext: 'csv', mime: 'text/csv', write: toCsv },
  canvas: { ext: 'canvas', mime: 'application/json', write: toCanvas, skips: ['image', 'icon', 'pen', 'stack'] },
});
