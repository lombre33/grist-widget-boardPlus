// Un PDF d'images, sans bibliothèque : une page par image JPEG, à la taille de l'image. Assez pour exporter un tableau ou ses cadres.
const text = s => new TextEncoder().encode(s);

// pages : [{ jpeg: Uint8Array, px: [largeur, hauteur] de l'image, w, h: taille de la page en points }]
export function toPdf(pages) {
  const parts = [];
  const offsets = [];
  let size = 0;
  const push = bytes => { parts.push(bytes); size += bytes.length; };
  const object = (n, ...body) => { offsets[n] = size; push(text(`${n} 0 obj\n`)); for (const b of body) push(typeof b === 'string' ? text(b) : b); push(text('\nendobj\n')); };
  push(text('%PDF-1.4\n'));
  const page = i => 3 + i * 3;
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${page(i)} 0 R`).join(' ')}] >>`);
  pages.forEach(({ jpeg, px, w, h }, i) => {
    const n = page(i);
    const draw = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} 0 0 cm /I Do Q`;
    object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w.toFixed(2)} ${h.toFixed(2)}] /Resources << /XObject << /I ${n + 1} 0 R >> >> /Contents ${n + 2} 0 R >>`);
    object(n + 1, `<< /Type /XObject /Subtype /Image /Width ${px[0]} /Height ${px[1]} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`, jpeg, '\nendstream');
    object(n + 2, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
  });
  const start = size;
  const count = 3 + pages.length * 3;
  push(text(`xref\n0 ${count}\n0000000000 65535 f \n${offsets.slice(1).map(o => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`));
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
