// Un tableau en tout petit, sans ses textes : la carte en bas à droite et les vignettes de l'accueil. Sans texte, une séance privée ne se trahit pas, et 2 000 éléments se dessinent d'un trait.
import { hexOr } from '../core/design.js';
import { boxOf } from '../core/geometry.js';
import { viaOf } from '../core/route.js';
import { PALETTE } from '../core/palette.js';

const middle = b => [b.x + b.w / 2, b.y + b.h / 2];
// g : le contexte, déjà à l'échelle `k` (points de l'image par unité du tableau). get(clé) rend un élément. paper : la couleur du papier.
export function drawMini(g, list, get, k, paper) {
  const shown = new Set(list.map(el => el.key));
  const line = (path, color, alpha = 1, width = 1.6) => { g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = width / k; g.stroke(path); g.globalAlpha = 1; };
  const wires = new Path2D();
  for (const el of list) {
    if (el.type !== 'line' || !shown.has(el.from) || !shown.has(el.to)) continue;
    wires.moveTo(...middle(boxOf(get(el.from))));
    for (const p of viaOf(el)) wires.lineTo(p.x, p.y);
    wires.lineTo(...middle(boxOf(get(el.to))));
  }
  const frames = list.filter(el => el.type === 'frame');
  const shape = el => {
    const b = boxOf(el);
    const [w, h] = [Math.max(b.w, 3 / k), Math.max(b.h, 3 / k)];
    const path = new Path2D();
    if (el.type === 'shape' && el.style.shape === 'ellipse') path.ellipse(b.x + w / 2, b.y + h / 2, w / 2, h / 2, 0, 0, 2 * Math.PI); else path.roundRect(b.x, b.y, w, h, Math.min(3 / k, w / 4, h / 4));
    return path;
  };
  const fill = (path, color, alpha = 1) => { g.globalAlpha = alpha; g.fillStyle = color; g.fill(path); g.globalAlpha = 1; };
  for (const el of frames) { const path = shape(el); fill(path, hexOr(el.style.paint) ?? paper); line(path, (PALETTE[el.color] ?? PALETTE.gray).strong, 0.45); }
  line(wires, PALETTE.gray.strong, 0.5);
  for (const el of list) {
    if (el.type === 'line' || el.type === 'frame') continue;
    const p = PALETTE[el.color] ?? PALETTE.gray;
    const path = shape(el);
    const paint = hexOr(el.style.paint);
    if (el.type === 'text') fill(path, paint ?? p.strong, 0.3);
    else if (el.type === 'pen') line(path, p.strong, 0.5);
    else if (el.type === 'card' || el.type === 'activity') { fill(path, paper); line(path, p.strong, 0.7); }
    else if (paint || el.style.fill === 'solid') fill(path, paint ?? p.strong);
    else if (el.type === 'image') fill(path, PALETTE.gray.strong, 0.35);
    else { fill(path, p.soft); if (el.type === 'shape') line(path, p.strong, 0.8); }
  }
}
