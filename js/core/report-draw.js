// Une page de rapport dans le dessin SVG exporté : la même place et les mêmes chiffres qu'à l'écran, toujours sur fond clair. Ce qui défile à l'écran s'arrête au bord de la carte.
import { REPORT } from './report.js';

const n = v => Math.round(v * 100) / 100;
const [MUTED, EDGE, SUNK] = ['#5f6b7e', '#dde2ea', '#eef1f6'];
const LEVELS = { good: '#1e7b3c', warn: '#b25e09', bad: '#b42318' };
// report : { title, note, tiles: [{ x, y, w, h, title, model, src, why }] }, déjà placé et traduit. tools : { esc, ink, measure }.
export function drawReport(el, report, { esc, ink, measure }) {
  const cut = (value, width, size, bold = false) => { let v = String(value); if (measure(v, size, bold) <= width) return v; while (v.length > 1 && measure(`${v}…`, size, bold) > width) v = v.slice(0, -1); return `${v.trimEnd()}…`; };
  const text = (value, x, y, size, width, { bold = false, color = ink, anchor = 'start' } = {}) => (width > 8 && value ? `<text x="${n(x)}" y="${n(y)}" font-size="${size}" fill="${color}" text-anchor="${anchor}"${bold ? ' font-weight="700"' : ''}>${esc(cut(value, width, size, bold))}</text>` : '');
  const bar = (x, y, w, part, color) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="6" rx="3" fill="${EDGE}"/>${part > 0 ? `<rect x="${n(x)}" y="${n(y)}" width="${n(Math.max(6, w * part))}" height="6" rx="3" fill="${color}"/>` : ''}`;
  const table = (box, head, rows, numbers, heat) => {
    // Chaque colonne a la largeur de ce qu'elle porte ; ce qui dépasse, ou ce qui reste, se partage.
    const wish = head.map((c, i) => Math.max(...[c, ...rows.slice(0, 12).map(r => r[i])].map(v => measure(String(v ?? ''), 11.5, true))) + 14);
    const share = box.w / wish.reduce((a, b) => a + b, 0);
    const wide = wish.map(v => v * share);
    const from = wide.map((_, i) => box.x + wide.slice(0, i).reduce((a, b) => a + b, 0));
    const at = i => (numbers[i] ? from[i] + wide[i] - 6 : from[i] + 6);
    const line = (cells, y, more) => cells.map((c, i) => text(c, at(i), y, 11.5, wide[i] - 12, { anchor: numbers[i] ? 'end' : 'start', ...more })).join('');
    const fits = Math.max(0, Math.floor((box.h - 24) / 22));
    return `<rect x="${n(box.x)}" y="${n(box.y)}" width="${n(box.w)}" height="22" fill="${SUNK}"/>${line(head, box.y + 15, { bold: true, color: MUTED })}${rows.slice(0, fits).map((r, i) => r.map((_, k) => (heat?.[i]?.[k] ? `<rect x="${n(from[k])}" y="${n(box.y + 24 + i * 22)}" width="${n(wide[k])}" height="21" fill="#2f6fed" fill-opacity="${n(0.08 + 0.42 * heat[i][k])}"/>` : '')).join('') + line(r, box.y + 39 + i * 22)).join('')}`;
  };
  const inside = (t, box) => {
    const m = t.model;
    if (t.src) return `<image x="${n(box.x)}" y="${n(box.y)}" width="${n(box.w)}" height="${n(box.h)}" preserveAspectRatio="xMidYMid meet" href="${esc(t.src)}"/>`;
    if (t.why) return text(t.why, box.x, box.y + 14, 11.5, box.w, { color: MUTED });
    if (!m) return '';
    if (m.kind === 'text') return m.text.split('\n').slice(0, Math.floor(box.h / 17)).map((l, i) => text(l, box.x, box.y + 13 + i * 17, 12.5, box.w)).join('');
    if (m.kind === 'figure') return text(m.value, box.x, box.y + 26, 26, box.w, { bold: true }) + (m.scale ? bar(box.x, box.y + 36, box.w, m.scale.part, '#2f6fed') : m.goal ? bar(box.x, box.y + 36, box.w, m.goal.fill, LEVELS[m.goal.level]) : '') + text(t.sub, box.x, box.y + 58, 11, box.w, { color: MUTED });
    if (m.kind === 'bars') return m.rows.slice(0, Math.floor(box.h / 34)).map((r, i) => { const y = box.y + i * 34; return text(r.name, box.x, y + 12, 12, box.w * 0.6) + text([r.value, r.goal?.text].filter(Boolean).join(' · '), box.x + box.w, y + 12, 12, box.w * 0.4, { anchor: 'end', bold: true }) + bar(box.x, y + 18, box.w, r.goal?.fill ?? 0, LEVELS[r.goal?.level] ?? MUTED); }).join('');
    if (m.kind === 'grid') return table(box, m.cols.map(c => c.name), m.rows, m.cols.map(c => c.number));
    return table(box, ['', ...m.cols], m.rows.map(r => [r.name, ...r.cells.map(c => c.text)]), [false, ...m.cols.map(() => true)], m.rows.map(r => [null, ...r.cells.map(c => c.heat)]));
  };
  const { head, title } = REPORT;
  const tiles = report.tiles.filter(t => head + t.y + t.h <= el.h + 1).map(t => `<rect x="${n(t.x)}" y="${n(head + t.y)}" width="${n(t.w)}" height="${n(t.h)}" rx="8" fill="#ffffff" stroke="${EDGE}"/>${text(t.title, t.x + 10, head + t.y + 18, 12, t.w - 20, { bold: true })}${inside(t, { x: t.x + 10, y: head + t.y + title, w: t.w - 20, h: t.h - title - 8 })}`).join('');
  return `<rect width="${el.w}" height="${el.h}" rx="8" fill="#f7f8fa" stroke="#c3cad6"/>${text(report.title, 12, 25, 14, el.w * 0.55, { bold: true })}${text(report.note, el.w - 12, 25, 11, el.w * 0.4, { color: MUTED, anchor: 'end' })}${tiles}`;
}
