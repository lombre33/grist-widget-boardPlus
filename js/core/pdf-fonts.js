// Les lettres d'un PDF. Trois sortes de police : Helvetica, que tout lecteur de PDF porte (elle tient lieu de la police du système, à la même largeur) ; une police TrueType incluse dans le fichier ;
// et une police sans dessin, qui rend sélectionnable et cherchable un texte montré en image.
import { bytesOf, hexText, num } from './pdf.js';

const REGULAR = '278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584 750 556 0 222 556 333 1000 556 556 333 1000 667 333 1000 0 611 0 0 222 222 333 333 350 556 1000 333 1000 500 333 944 0 500 667 278 333 556 556 556 556 260 556 333 737 370 556 584 333 737 552 400 549 333 333 333 576 537 333 333 333 365 556 834 834 834 611 667 667 667 667 667 667 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 500 556 556 556 556 278 278 278 278 556 556 556 556 556 556 556 549 611 556 556 556 556 500 556 500'.split(' ').map(Number);
const BOLD = '278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584 750 556 0 278 556 500 1000 556 556 333 1000 667 333 1000 0 611 0 0 278 278 500 500 350 556 1000 333 1000 556 333 944 0 500 667 278 333 556 556 556 556 280 556 333 737 370 556 584 333 737 552 400 549 333 333 333 576 556 333 333 333 365 556 834 834 834 611 722 722 722 722 722 722 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 556 556 556 556 556 278 278 278 278 611 611 611 611 611 611 611 549 611 611 611 611 611 556 611 556'.split(' ').map(Number);
// Windows-1252, l'alphabet des polices de base : ses 32 places à part, puis Latin-1 tel quel.
const EXTRA = '€\0‚ƒ„…†‡ˆ‰Š‹Œ\0Ž\0\0‘’“”•–—˜™š›œ\0žŸ';
const SPACES = /[\u2000-\u200a\u202f\u205f]/; // les espaces fines du français s'écrivent comme une espace insécable
function ansi(ch) {
  const c = ch.codePointAt(0);
  if ((c >= 32 && c < 127) || (c >= 160 && c < 256)) return c;
  if (SPACES.test(ch)) return 160;
  const i = ch === '\0' ? -1 : EXTRA.indexOf(ch);
  return i < 0 ? null : 128 + i;
}
const hex = (n, size) => n.toString(16).padStart(size, '0');
const reader = bytes => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

// Une police de base, dans un fichier donné. `encode` rend { hex, width (à la taille 1) }, ou null si un signe lui manque.
export function baseFace(pdf, bold, italic) {
  const name = `Helvetica${bold || italic ? '-' : ''}${bold ? 'Bold' : ''}${italic ? 'Oblique' : ''}`;
  return pdf.once(`font:${name}`, () => {
    const widths = bold ? BOLD : REGULAR;
    const ref = pdf.add(`<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`);
    return { ref, skew: 0, encode(text) { const codes = [...text].map(ansi); return codes.includes(null) ? null : { hex: codes.map(c => hex(c, 2)).join(''), width: codes.reduce((s, c) => s + widths[c - 32], 0) / 1000 }; } };
  });
}

// ---------- TrueType ----------
// Ce qu'un PDF demande d'une police : ses mesures, ses largeurs, et quel glyphe dessine quel signe.
export function readFont(bytes) {
  const v = reader(bytes);
  if (v.getUint32(0) !== 0x00010000) throw new Error('police : pas du TrueType');
  const tables = {};
  for (let i = 0; i < v.getUint16(4); i++) { const at = 12 + i * 16; tables[String.fromCharCode(...bytes.subarray(at, at + 4))] = v.getUint32(at + 8); }
  for (const t of ['head', 'hhea', 'hmtx', 'cmap', 'maxp', 'glyf']) if (!tables[t]) throw new Error(`police : table ${t} absente`);
  const unit = v.getUint16(tables.head + 18);
  const k = 1000 / unit;
  const count = v.getUint16(tables.hhea + 34);
  const glyphs = new Map();
  const maps = Array.from({ length: v.getUint16(tables.cmap + 2) }, (_, i) => tables.cmap + v.getUint32(tables.cmap + 8 + i * 8)).filter(at => [4, 12].includes(v.getUint16(at)));
  for (const at of maps) {
    if (v.getUint16(at) === 12) {
      for (let i = 0; i < Math.min(v.getUint32(at + 12), 20000); i++) { const g = at + 16 + i * 12; const [a, b, first] = [v.getUint32(g), v.getUint32(g + 4), v.getUint32(g + 8)]; for (let c = a; c <= b && c - a < 65536; c++) glyphs.set(c, first + c - a); }
      continue;
    }
    const n = v.getUint16(at + 6) / 2;
    for (let i = 0; i < n; i++) {
      const [end, start, delta, where] = [at + 14 + i * 2, at + 16 + n * 2 + i * 2, at + 16 + n * 4 + i * 2, at + 16 + n * 6 + i * 2];
      const shift = v.getUint16(where);
      for (let c = v.getUint16(start); c <= v.getUint16(end) && c < 0xffff; c++) {
        const raw = shift ? v.getUint16(where + shift + (c - v.getUint16(start)) * 2) : c;
        const g = raw || !shift ? (raw + v.getUint16(delta)) & 0xffff : 0;
        if (g) glyphs.set(c, g);
      }
    }
  }
  if (!glyphs.size || !count) throw new Error('police : aucun signe');
  return {
    bytes, glyph: c => glyphs.get(c) ?? glyphs.get({ 0xa0: 32, 0x202f: 32, 0x2009: 32 }[c]) ?? 0, width: g => v.getUint16(tables.hmtx + 4 * Math.min(g, count - 1)) * k,
    box: [36, 38, 40, 42].map(o => Math.round(v.getInt16(tables.head + o) * k)), ascent: Math.round(v.getInt16(tables.hhea + 4) * k), descent: Math.round(v.getInt16(tables.hhea + 6) * k),
  };
}
const unicodeMap = pairs => {
  const blocks = [];
  for (let i = 0; i < pairs.length; i += 100) blocks.push(pairs.slice(i, i + 100));
  return size => `/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def /CMapName /Adobe-Identity-UCS def /CMapType 2 def
1 begincodespacerange <${'00'.repeat(size)}> <${'ff'.repeat(size)}> endcodespacerange
${blocks.map(b => `${b.length} beginbfchar\n${b.map(([code, ch]) => `<${hex(code, size * 2)}> ${hexText(ch).replace('<FEFF', '<')}`).join('\n')}\nendbfchar`).join('\n')}
endcmap CMapName currentdict /CMap defineresource pop end end`;
};
// Une police incluse. Ses objets s'écrivent à la fin (`close`), quand les signes employés sont connus. `slant` : la police n'a pas d'italique, on penche ses lettres.
export function embeddedFace(pdf, name, bytes, { bold = false, italic = false, slant = false } = {}) {
  const face = pdf.once(`font:${name}`, () => {
    const font = readFont(bytes);
    const used = new Map();
    const ref = pdf.reserve();
    const label = `BOARDP+${name.replace(/[^A-Za-z0-9-]/g, '')}`;
    return {
      ref, used,
      encode(text) {
        const list = [...text].map(ch => [font.glyph(ch.codePointAt(0)), ch]);
        if (list.some(([g]) => !g)) return null;
        for (const [g, ch] of list) if (!used.has(g)) used.set(g, ch);
        return { hex: list.map(([g]) => hex(g, 4)).join(''), width: list.reduce((s, [g]) => s + font.width(g), 0) / 1000 };
      },
      async close() {
        const file = await pdf.stream(`/Length1 ${font.bytes.length}`, font.bytes);
        const about = pdf.add(`<< /Type /FontDescriptor /FontName /${label} /Flags ${32 + (italic ? 64 : 0)} /FontBBox [${font.box.join(' ')}] /ItalicAngle ${italic ? -12 : 0} /Ascent ${font.ascent} /Descent ${font.descent} /CapHeight ${Math.round(font.ascent * 0.75)} /StemV ${bold ? 140 : 80} /FontFile2 ${file} 0 R >>`);
        const list = [...used].sort((a, b) => a[0] - b[0]);
        const kid = pdf.add(`<< /Type /Font /Subtype /CIDFontType2 /BaseFont /${label} /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor ${about} 0 R /CIDToGIDMap /Identity /DW 500 /W [${list.map(([g]) => `${g} [${num(font.width(g))}]`).join(' ')}] >>`);
        const map = await pdf.stream('', unicodeMap(list)(2));
        pdf.set(ref, `<< /Type /Font /Subtype /Type0 /BaseFont /${label} /Encoding /Identity-H /DescendantFonts [${kid} 0 R] /ToUnicode ${map} 0 R >>`);
      },
    };
  });
  return { ref: face.ref, encode: face.encode, skew: slant ? 0.21 : 0 };
}

// ---------- le texte d'une image ----------
// Une police dont chaque signe est vide et large d'un cadratin ; 255 signes au plus par police, autant de polices qu'il faut.
export function blankFace(pdf) {
  const fonts = pdf.once('font:blank', () => []);
  const codeOf = ch => {
    for (const f of fonts) if (f.codes.has(ch)) return [f, f.codes.get(ch)];
    let f = fonts[fonts.length - 1];
    if (!f || f.codes.size >= 255) { f = { ref: pdf.reserve(), codes: new Map() }; fonts.push(f); }
    f.codes.set(ch, f.codes.size + 1);
    return [f, f.codes.size];
  };
  return {
    // -> [{ ref, hex, count }] : un morceau par police.
    encode(text) { const out = []; for (const ch of text) { const [f, code] = codeOf(ch); const last = out[out.length - 1]; if (last?.ref === f.ref) { last.hex += hex(code, 2); last.count += 1; } else out.push({ ref: f.ref, hex: hex(code, 2), count: 1 }); } return out; },
  };
}
export async function closeFonts(pdf) {
  for (const [key, face] of pdf.kept) {
    if (key === 'font:blank') {
      const glyph = face.length ? await pdf.stream('', bytesOf('1000 0 d0')) : null;
      for (const f of face) {
        const n = f.codes.size;
        const map = await pdf.stream('', unicodeMap([...f.codes].map(([ch, code]) => [code, ch]))(1));
        pdf.set(f.ref, `<< /Type /Font /Subtype /Type3 /FontBBox [0 0 1000 1000] /FontMatrix [0.001 0 0 0.001 0 0] /CharProcs << /g ${glyph} 0 R >> /Encoding << /Type /Encoding /Differences [1 ${'/g '.repeat(n)}] >> /FirstChar 1 /LastChar ${n} /Widths [${'1000 '.repeat(n)}] /Resources << >> /ToUnicode ${map} 0 R >>`);
      }
    } else if (key.startsWith('font:') && face.close) await face.close();
  }
}
