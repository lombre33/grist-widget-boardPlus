// Les pages d'un PDF sur le tableau : lesquelles, et où. Pur : ni DOM ni pdf.js.
export const MOST = 60; // pages posées d'un coup : chacune est une image dans le document
const WIDE = 480; // largeur d'une page posée
const GAP = 40;
const ROOM = 24; // autour d'une page dans son cadre

// « 1-3, 5, 8- » parmi `total` pages : les numéros, dans l'ordre écrit et sans double. Vide : toutes. Null quand ce n'est pas lisible ou qu'aucune page n'y est.
export function pagesOf(text, total) {
  const clean = String(text ?? '').trim().replace(/\s*[-–]\s*(?=\d|$)/g, '-');
  const parts = clean ? clean.split(/[,;\s]+/).filter(Boolean) : ['1-'];
  const out = new Set();
  for (const part of parts) {
    const m = part.match(/^(\d*)(-?)(\d*)$/);
    if (!m || (!m[1] && !m[3])) return null;
    const from = m[1] ? Number(m[1]) : 1;
    const to = m[2] ? (m[3] ? Number(m[3]) : total) : from;
    for (let n = Math.max(1, Math.min(from, to)); n <= Math.min(total, Math.max(from, to)); n++) out.add(n);
  }
  return out.size ? [...out] : null;
}
// Une page par case, en lignes presque carrées ; `frames` : chacune dans son cadre, pour présenter le PDF. `pages` : [{ key, frame?, n, w, h }].
export function layPages(pages, { name = '', frames = false, by = '' } = {}) {
  const columns = Math.ceil(Math.sqrt(pages.length));
  const pad = frames ? ROOM : 0;
  const out = [];
  let y = 0;
  for (let i = 0; i < pages.length; i += columns) {
    const row = pages.slice(i, i + columns);
    row.forEach((p, k) => {
      const x = k * (WIDE + 2 * pad + GAP);
      const tall = Math.round(WIDE * p.h / p.w);
      const text = `${name} (${p.n})`.trim();
      if (frames) out.push({ key: p.frame, type: 'frame', x, y, w: WIDE + 2 * pad, h: tall + 2 * pad, text, by });
      out.push({ key: p.key, type: 'image', x: x + pad, y: y + pad, w: WIDE, h: tall, text, style: { image: p.image ?? p.key }, by });
    });
    y += Math.max(...row.map(p => Math.round(WIDE * p.h / p.w))) + 2 * pad + GAP;
  }
  return out;
}
