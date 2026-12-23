// Écrire un fichier PDF, sans bibliothèque : ses objets, ses images, ses liens et ses pages. Ce qui est dessiné sur une page vient de js/core/svg-pdf.js ; les polices, de js/core/pdf-fonts.js.
export const bytesOf = s => new TextEncoder().encode(s);
export const num = v => { const s = (Math.round(v * 1000) / 1000).toString(); return s === '-0' ? '0' : s.includes('e') ? '0' : s; };
// Un texte de service (titre, adresse) en UTF-16, sans caractère à échapper.
export const hexText = s => `<FEFF${[...Array(s.length).keys()].map(i => s.charCodeAt(i).toString(16).padStart(4, '0')).join('')}>`.toUpperCase();
export async function deflate(bytes) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()); }

export class Pdf {
  constructor({ title = '', lang = '' } = {}) {
    this.objects = [null]; // numéro -> [morceaux] ; 0 n'existe pas dans un PDF
    this.pages = [];
    this.kept = new Map(); // ce qui se partage entre les pages (images, polices) : une fois dans le fichier
    this.root = this.reserve();
    this.tree = this.reserve();
    this.info = title ? this.add(`<< /Title ${hexText(title)} /Producer (Board+) >>`) : null;
    this.lang = lang;
  }
  reserve() { return this.objects.push(null) - 1; }
  set(n, ...parts) { this.objects[n] = parts.map(p => (typeof p === 'string' ? bytesOf(p) : p)); return n; }
  add(...parts) { return this.set(this.reserve(), ...parts); }
  // Un flux : `dict` sans ses crochets ni sa longueur. Déjà compressé (`packed`) ou à compresser.
  async stream(dict, bytes, { packed = false, at = this.reserve() } = {}) {
    const body = packed ? bytes : await deflate(typeof bytes === 'string' ? bytesOf(bytes) : bytes);
    return this.set(at, `<< ${dict}${packed ? '' : ' /Filter /FlateDecode'} /Length ${body.length} >>\nstream\n`, body, '\nendstream');
  }
  once(key, make) { if (!this.kept.has(key)) this.kept.set(key, make()); return this.kept.get(key); }
  // { w, h, jpeg } ou { w, h, rgb, alpha? } en octets -> le numéro de l'image.
  async image({ w, h, jpeg = null, rgb = null, alpha = null }) {
    const size = `/Type /XObject /Subtype /Image /Width ${w} /Height ${h} /BitsPerComponent 8`;
    if (jpeg) return this.stream(`${size} /ColorSpace /DeviceRGB /Filter /DCTDecode`, jpeg, { packed: true });
    const mask = alpha ? await this.stream(`${size} /ColorSpace /DeviceGray`, alpha) : null;
    return this.stream(`${size} /ColorSpace /DeviceRGB${mask ? ` /SMask ${mask} 0 R` : ''}`, rgb);
  }
  // links : [{ x0, y0, x1, y1, url }] en points.
  async page({ w, h, content, resources = '', links = [] }) {
    const body = await this.stream('', content);
    const notes = links.map(l => this.add(`<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [${[l.x0, l.y0, l.x1, l.y1].map(num).join(' ')}] /A << /S /URI /URI (${encodeURI(decodeSafe(l.url)).replace(/[()\\]/g, c => `\\${c}`)}) >> >>`));
    this.pages.push(this.add(`<< /Type /Page /Parent ${this.tree} 0 R /MediaBox [0 0 ${num(w)} ${num(h)}] /Resources << ${resources} >> /Contents ${body} 0 R${notes.length ? ` /Annots [${notes.map(n => `${n} 0 R`).join(' ')}]` : ''} >>`));
  }
  // Une page faite d'une seule image, quand le dessin ne sait pas se traduire.
  async photo(image, w, h) {
    const n = await this.image(image);
    return this.page({ w, h, content: `q ${num(w)} 0 0 ${num(h)} 0 0 cm /I Do Q`, resources: `/XObject << /I ${n} 0 R >>` });
  }
  finish() {
    this.set(this.root, `<< /Type /Catalog /Pages ${this.tree} 0 R${/^[a-z]{2}$/.test(this.lang) ? ` /Lang (${this.lang})` : ''} >>`);
    this.set(this.tree, `<< /Type /Pages /Count ${this.pages.length} /Kids [${this.pages.map(n => `${n} 0 R`).join(' ')}] >>`);
    const parts = [];
    const offsets = [];
    let size = 0;
    const push = bytes => { parts.push(bytes); size += bytes.length; };
    push(new Uint8Array([...bytesOf('%PDF-1.5\n%'), 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
    this.objects.forEach((body, n) => { if (!n) return; offsets.push(size); push(bytesOf(`${n} 0 obj\n`)); (body ?? [bytesOf('null')]).forEach(push); push(bytesOf('\nendobj\n')); });
    const start = size;
    const count = this.objects.length;
    push(bytesOf(`xref\n0 ${count}\n0000000000 65535 f \n${offsets.map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${count} /Root ${this.root} 0 R${this.info ? ` /Info ${this.info} 0 R` : ''} >>\nstartxref\n${start}\n%%EOF\n`));
    const out = new Uint8Array(size);
    let at = 0;
    for (const p of parts) { out.set(p, at); at += p.length; }
    return out;
  }
}
// Une adresse déjà codée ne l'est pas deux fois.
function decodeSafe(url) { try { return decodeURI(url); } catch (error) { return url; } }

// Un JPEG ordinaire (trois couleurs, sans orientation) entre tel quel dans un PDF : sa taille, ou null s'il faut le redessiner.
export function jpegSize(bytes) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < bytes.length;) {
    if (bytes[i] !== 0xff) return null;
    const kind = bytes[i + 1];
    if (kind === 0xff) { i += 1; continue; }
    if (kind === 0xe1) return null; // Exif : une photo peut y être tournée
    if (kind === 0xee) return null; // Adobe : des couleurs peut-être inversées
    if ([0xc0, 0xc1, 0xc2].includes(kind)) return bytes[i + 4] === 8 && bytes[i + 9] === 3 ? { h: bytes[i + 5] * 256 + bytes[i + 6], w: bytes[i + 7] * 256 + bytes[i + 8] } : null;
    if (kind === 0xda) return null;
    i += 2 + bytes[i + 2] * 256 + bytes[i + 3];
  }
  return null;
}
