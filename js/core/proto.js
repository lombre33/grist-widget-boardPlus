// Le prototype : ce qu'un clic fait dans une maquette en lecture. `style.go` = { to: clé d'un écran ou 'back', fx: 'none' | 'fade' | 'slide' }. Pur.
import { isScreen } from './design.js';
import { readingOrder } from './geometry.js';

export const FX = Object.freeze(['none', 'fade', 'slide']);
export const BACK = 'back';
export const screensOf = list => readingOrder(list.filter(isScreen));
const read = go => (go && typeof go === 'object' && typeof go.to === 'string' && go.to ? { to: go.to, fx: FX.includes(go.fx) ? go.fx : 'none' } : null);
// Le lien d'un élément : le sien, à défaut celui de la pile qui le contient (une boucle de piles s'arrête d'elle-même).
export function goOf(el, get) {
  const seen = new Set();
  for (let now = el; now && !seen.has(now.key); now = now.style.pile ? get(now.style.pile) : null) { seen.add(now.key); const go = read(now.style.go); if (go) return go; }
  return null;
}
// Le chemin suivi pendant une lecture : `go` rend l'écran à montrer, 'gone' si l'écran visé n'existe plus, null s'il n'y a rien à faire.
export class Walk {
  constructor(first) { this.path = [first]; }
  get now() { return this.path[this.path.length - 1]; }
  get canBack() { return this.path.length > 1; }
  go(link, screens) {
    if (!link) return null;
    if (link.to === BACK) { if (!this.canBack) return null; this.path.pop(); return this.now; }
    if (!screens.some(s => s.key === link.to)) return 'gone';
    if (link.to === this.now) return null;
    this.path.push(link.to);
    return this.now;
  }
  restart() { this.path.length = 1; return this.now; }
}
