// Une activité (sondage, quiz…) dans le dessin SVG exporté : la même mise en page qu'à l'écran, sans ses boutons.
import { AREA, cloud, isChoice, layoutOf, PAD, WIDTH } from './activity.js';
import { LINE } from './textfit.js';

const LINES = 6; // réponses ouvertes montrées
const round = v => Math.round(v * 100) / 100;
// tools : { esc, ink, soft, strong, textLines(texte, boîte, style) }. view : viewOf ; words : { kind, status, average } déjà traduits.
export function drawActivity(el, { view, labels }, measure, { esc, ink, soft, strong, textLines }) {
  const place = layoutOf(view, measure);
  const inner = WIDTH - 2 * PAD;
  const text = (value, x, y, size, { anchor = 'start', color = ink, bold = false } = {}) => `<text x="${round(x)}" y="${round(y)}" font-size="${size}" text-anchor="${anchor}" fill="${color}"${bold ? ' font-weight="700"' : ''}>${esc(value)}</text>`;
  const muted = '#5f6b7e';
  const cut = (value, width, size) => { let v = value; while (v.length > 1 && measure(v, size, false) > width) v = v.slice(0, -1); return v === value ? v : `${v.trimEnd()}…`; };
  const parts = [`<rect width="${WIDTH}" height="${place.h}" rx="12" fill="#ffffff" stroke="${strong}" stroke-opacity="0.5"/>`, `<rect width="${WIDTH}" height="5" rx="2.5" fill="${strong}"/>`,
    text(labels.kind, PAD, 24, 11, { color: strong, bold: true }), textLines(place.question.lines.join('\n'), { x: PAD, y: place.question.y, w: inner + 2, h: place.question.h }, { size: 17, bold: true, color: ink })];
  const y0 = place.body.y;
  if (isChoice(view.kind)) place.rows.forEach((r, i) => {
    const row = view.rows[i];
    const good = view.kind === 'quiz' && view.phase === 'closed' && row.right;
    parts.push(`<g transform="translate(${PAD} ${y0 + r.y})"><rect width="${inner}" height="${r.h}" rx="8" fill="#f3f5f8"/>${view.shown && row.n ? `<rect width="${round(Math.max(8, inner * row.part))}" height="${r.h}" rx="8" fill="${soft}"/>` : ''}${good ? `<rect width="${inner}" height="${r.h}" rx="8" fill="none" stroke="#1e7b3c" stroke-width="2"/>` : ''}`,
      text(String.fromCharCode(65 + i), 14, r.h / 2 + 4.5, 12, { bold: true, color: strong }), textLines(r.lines.join('\n'), { x: 34, y: 8, w: inner - 90, h: r.h - 16 }, { size: 13, color: ink }), view.shown ? text(`${Math.round(row.part * 100)} %`, inner - 10, r.h / 2 + 4.5, 12, { anchor: 'end', bold: true }) : '', '</g>');
  });
  if (view.kind === 'scale') {
    const w = inner / view.max;
    const most = Math.max(1, ...view.rows.map(r => r.n));
    view.rows.forEach((r, i) => {
      const x = PAD + i * w;
      const tall = view.shown ? 52 * r.n / most : 0;
      parts.push(`<rect x="${round(x + 2)}" y="${round(y0 + 56 - tall)}" width="${round(w - 4)}" height="${round(tall)}" rx="3" fill="${soft}"/><rect x="${round(x + 2)}" y="${y0 + 60}" width="${round(w - 4)}" height="34" rx="8" fill="#f3f5f8"/>`, text(r.text, x + w / 2, y0 + 82, 14, { anchor: 'middle', bold: true }));
    });
    parts.push(text(cut(view.low, inner / 2, 11), PAD, y0 + 112, 11, { color: muted }), text(cut(view.high, inner / 2, 11), PAD + inner, y0 + 112, 11, { anchor: 'end', color: muted }));
  }
  if (view.kind === 'words' && view.shown) for (const w of cloud(view.words, { w: inner, h: AREA.words }, measure)) parts.push(text(w.text, PAD + w.x, y0 + w.y + w.size * 0.35, w.size, { anchor: 'middle', bold: true, color: strong }));
  if (view.kind === 'open' && view.shown) view.entries.slice(-LINES).forEach((e, i) => parts.push(`<rect x="${PAD}" y="${y0 + i * 32}" width="${inner}" height="28" rx="7" fill="${soft}"/>`, text(cut(e.name ? `${e.name} : ${e.text}` : e.text, inner - 30, 13), PAD + 10, y0 + i * 32 + 19, 13)));
  if (view.kind === 'ranking') view.ranking.list.slice(0, 5).forEach((p, i) => parts.push(text(String(p.rank), PAD + 12, y0 + i * 33 + 19, 14, { anchor: 'middle', bold: true, color: strong }), text(cut(p.name || '?', inner - 130, 14), PAD + 34, y0 + i * 33 + 19, 14, { bold: i === 0 }), text(String(p.points), PAD + inner - 4, y0 + i * 33 + 19, 14, { anchor: 'end', bold: true })));
  parts.push(text(labels.status, PAD, place.foot.y + 14 * LINE + 10, 12, { color: muted }));
  const k = Math.min(el.w / WIDTH, el.h / place.h);
  return `<g transform="scale(${round(k * 1000) / 1000})">${parts.join('')}</g>`;
}
