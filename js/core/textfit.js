// Couper un texte en lignes et choisir sa taille. `measure(texte, taille, gras)` rend une largeur : le canevas du navigateur à l'écran, une estimation dans les essais.
export const LINE = 1.3;
const SIZES = [40, 32, 28, 24, 20, 18, 16, 14, 12, 10, 8];

export function wrap(text, width, size, measure, bold = false) {
  const out = [];
  for (const paragraph of String(text).split('\n')) {
    let line = '';
    for (const word of paragraph.split(/(?<=\s)/)) {
      if (measure((line + word).trimEnd(), size, bold) <= width) { line += word; continue; }
      if (line) { out.push(line.trimEnd()); line = ''; }
      let rest = word;
      while (measure(rest.trimEnd(), size, bold) > width && rest.length > 1) { // un mot plus long que la ligne se coupe
        let n = rest.length - 1;
        while (n > 1 && measure(rest.slice(0, n), size, bold) > width) n = Math.min(n - 1, Math.floor(n * 0.9));
        out.push(rest.slice(0, n));
        rest = rest.slice(n);
      }
      line = rest;
    }
    out.push(line.trimEnd());
  }
  return out;
}

// La plus grande taille qui fait tenir le texte dans la boîte sans couper de mot (la plus petite, sinon).
export function fitSize(text, box, measure, { bold = false, max = 28, scale = 1 } = {}) {
  const sizes = SIZES.filter(s => s <= max).map(s => s * scale);
  const words = String(text).split(/\s+/).filter(Boolean);
  for (const size of sizes) {
    if (words.some(w => measure(w, size, bold) > box.w)) continue;
    if (wrap(text, box.w, size, measure, bold).length * size * LINE <= box.h) return size;
  }
  return sizes[sizes.length - 1];
}
// La hauteur qu'un texte libre garde en plus de ses lignes.
export const textPad = size => Math.min(8, size);
// La hauteur d'un texte libre : ses lignes, à sa taille et à son interligne.
export function textHeight(el, measure) {
  const size = sizeOf(el, null, measure);
  return Math.round((Math.max(1, wrap(el.text, el.w - 4, size, inFont(measure, el), el.style.bold).length) * size * leadOf(el) + textPad(size)) * 100) / 100;
}
const leadOf = el => (typeof el.style.leading === 'number' && el.style.leading >= 0.8 && el.style.leading <= 3 ? el.style.leading : LINE);
// La même mesure, dans la police de l'élément.
export const inFont = (measure, el) => (el.style.font ? (text, size, bold) => measure(text, size, bold, el.style.font) : measure);
const FIXED = { text: 20, shape: 14, frame: 14, line: 12 };
// Une note bien plus grande ou plus petite que les autres (posée de loin ou de près) écrit à son échelle.
const noteScale = el => { const side = Math.min(el.w, el.h); return side >= 60 && side <= 480 ? 1 : 2 ** Math.round(Math.log2(side / 180)); };
export function sizeOf(el, box, measure) {
  if (typeof el.style.size === 'number') return el.style.size;
  if (el.type === 'note') return fitSize(el.text, box, inFont(measure, el), { bold: el.style.bold, scale: noteScale(el) });
  return FIXED[el.type] ?? 14;
}
export const estimate = (text, size, bold) => text.length * size * (bold ? 0.6 : 0.54);
