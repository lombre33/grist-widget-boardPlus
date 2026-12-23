// Ce qu'un collage devient. Pur : le DOM donne des textes, ces fonctions rendent des éléments à poser autour de l'origine (0, 0).
import { cloneAll, normalize } from './model.js';
import { linkCard, parseVideo, watchUrl } from './video.js';

export const MARK = 'boardplus/1';
const MAX = 300;
export const pack = elements => JSON.stringify({ [MARK]: true, elements });
export function unpack(text) {
  if (!text || !text.includes(MARK)) return null;
  try { const v = JSON.parse(text); return v[MARK] && Array.isArray(v.elements) ? v.elements.map(normalize) : null; } catch (error) { return null; }
}
export function safeUrl(text) {
  const value = String(text ?? '').trim();
  if (!/^(https?:\/\/|mailto:)\S+$/i.test(value)) return null;
  try { return new URL(value).href; } catch (error) { return null; }
}
// Un texte collé : une adresse seule → une carte de lien ; un tableau (tabulations) → une note par cellule, en grille ; plusieurs lignes → une note par ligne ; sinon une note.
export function fromText(text, { color = 'yellow', by = '' } = {}) {
  const clean = String(text).replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  if (!clean.trim()) return [];
  const video = parseVideo(clean); // une adresse, ou le code « intégrer » du site
  const url = video ? watchUrl(video) : safeUrl(clean);
  if (url) return [normalize(linkCard(url, { by }))];
  const lines = clean.split('\n').filter(l => l.trim());
  const note = (value, col, row) => normalize({ type: 'note', x: col * 200, y: row * 200, text: value.trim(), color, by });
  if (lines.some(l => l.includes('\t'))) return lines.flatMap((l, row) => l.split('\t').map((cell, col) => (cell.trim() ? note(cell, col, row) : null))).filter(Boolean).slice(0, MAX);
  if (lines.length === 1) return [note(lines[0], 0, 0)];
  const cols = Math.ceil(Math.sqrt(lines.length));
  return lines.slice(0, MAX).map((l, i) => note(l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, ''), i % cols, Math.floor(i / cols)));
}
export { cloneAll };
