// Géométrie du tableau : boîtes, ancres, tracés des formes et des connecteurs, alignement, magnétisme. Sans DOM : l'écran et l'export SVG dessinent avec les mêmes tracés.
import { isBox, round } from './model.js';

const RAD = Math.PI / 180;
// Ce qu'on crée se voit et s'écrit au zoom du moment : autour de 100 %, tout garde sa taille ; loin ou près, elle double ou se divise par deux autant de fois qu'il faut.
export const scaleAt = zoom => (zoom >= 0.35 && zoom <= 2.8 ? 1 : 2 ** Math.round(Math.log2(1 / zoom)));
export const center = b => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
export function rotate(p, c, deg) {
  if (!deg) return { x: p.x, y: p.y };
  const cos = Math.cos(deg * RAD);
  const sin = Math.sin(deg * RAD);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * cos - dy * sin, y: c.y + dx * sin + dy * cos };
}

// La boîte droite qui contient l'élément (tourné ou non).
export function boxOf(el) {
  if (!el.rot) return { x: el.x, y: el.y, w: el.w, h: el.h };
  const c = center(el);
  const pts = [[el.x, el.y], [el.x + el.w, el.y], [el.x, el.y + el.h], [el.x + el.w, el.y + el.h]].map(([x, y]) => rotate({ x, y }, c, el.rot));
  return boundsOfPoints(pts);
}
export function boundsOfPoints(pts) {
  const xs = pts.map(p => p.x);
  const ys = pts.map(p => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
export function union(boxes) {
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map(b => b.x));
  const y = Math.min(...boxes.map(b => b.y));
  return { x, y, w: Math.max(...boxes.map(b => b.x + b.w)) - x, h: Math.max(...boxes.map(b => b.y + b.h)) - y };
}
export const contains = (outer, b) => b.x >= outer.x && b.y >= outer.y && b.x + b.w <= outer.x + outer.w && b.y + b.h <= outer.y + outer.h;
export const intersects = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

// Le cadre où se trouve le centre de l'élément (le plus petit), ou null.
export function frameOf(el, frames, box = boxOf(el)) {
  // Dans un cadre replié : la place ne compte plus, l'élément garde le nom de son cadre.
  const kept = el.style?.in && frames.find(f => f.key === el.style.in && f.style.fold);
  if (kept) return kept;
  if (el.type === 'frame') return null;
  const c = center(box);
  let best = null;
  for (const f of frames) if (c.x >= f.x && c.x <= f.x + f.w && c.y >= f.y && c.y <= f.y + f.h && (!best || f.w * f.h < best.w * best.h)) best = f;
  return best;
}

// ---------- formes ----------
const poly = pts => `M${pts.map(p => `${round(p[0])} ${round(p[1])}`).join('L')}Z`;
const ROUNDED = (w, h, r) => { const q = Math.min(r, w / 2, h / 2); return `M${q} 0H${w - q}Q${w} 0 ${w} ${q}V${h - q}Q${w} ${h} ${w - q} ${h}H${q}Q0 ${h} 0 ${h - q}V${q}Q0 0 ${q} 0Z`; };
const SHAPE_PATHS = {
  rect: (w, h) => ROUNDED(w, h, Math.min(3, Math.min(w, h) * 0.08)),
  round: (w, h) => ROUNDED(w, h, Math.min(w, h) / 3),
  ellipse: (w, h) => `M0 ${h / 2}A${w / 2} ${h / 2} 0 1 1 ${w} ${h / 2}A${w / 2} ${h / 2} 0 1 1 0 ${h / 2}Z`,
  diamond: (w, h) => poly([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]),
  triangle: (w, h) => poly([[w / 2, 0], [w, h], [0, h]]),
  parallelogram: (w, h) => { const d = Math.min(w / 4, h / 2); return poly([[d, 0], [w, 0], [w - d, h], [0, h]]); },
  hexagon: (w, h) => { const d = Math.min(w / 4, h / 2); return poly([[d, 0], [w - d, 0], [w, h / 2], [w - d, h], [d, h], [0, h / 2]]); },
  cylinder: (w, h) => { const r = Math.min(h / 6, 18); return `M0 ${r}A${w / 2} ${r} 0 0 1 ${w} ${r}V${h - r}A${w / 2} ${r} 0 0 1 0 ${h - r}ZM0 ${r}A${w / 2} ${r} 0 0 0 ${w} ${r}`; },
  arrow: (w, h) => { const d = Math.min(w * 0.4, h * 0.6); return poly([[0, h * 0.25], [w - d, h * 0.25], [w - d, 0], [w, h / 2], [w - d, h], [w - d, h * 0.75], [0, h * 0.75]]); },
  star: (w, h) => poly(Array.from({ length: 10 }, (_, i) => { const r = i % 2 ? 0.4 : 1; const a = (i * 36 - 90) * RAD; return [w / 2 + Math.cos(a) * r * w / 2, h / 2 + Math.sin(a) * r * h / 2]; })),
  bubble: (w, h) => { const b = h * 0.8; const r = Math.min(w, b) / 5; return `M${r} 0H${w - r}Q${w} 0 ${w} ${r}V${b - r}Q${w} ${b} ${w - r} ${b}H${w * 0.42}L${w * 0.2} ${h}L${w * 0.24} ${b}H${r}Q0 ${b} 0 ${b - r}V${r}Q0 0 ${r} 0Z`; },
  heart: (w, h) => `M${w / 2} ${h}C${w * 0.1} ${h * 0.7} 0 ${h * 0.5} 0 ${h * 0.3}C0 ${h * -0.02} ${w * 0.38} ${h * -0.1} ${w / 2} ${h * 0.22}C${w * 0.62} ${h * -0.1} ${w} ${h * -0.02} ${w} ${h * 0.3}C${w} ${h * 0.5} ${w * 0.9} ${h * 0.7} ${w / 2} ${h}Z`,
  banner: (w, h) => { const d = Math.min(w * 0.12, h * 0.5); return poly([[0, 0], [w, 0], [w - d, h / 2], [w, h], [0, h], [d, h / 2]]); },
  burst: (w, h) => poly(Array.from({ length: 32 }, (_, i) => { const r = i % 2 ? 0.84 : 1; const a = (i * 11.25 - 90) * RAD; return [w / 2 + Math.cos(a) * r * w / 2, h / 2 + Math.sin(a) * r * h / 2]; })),
  blob: (w, h) => `M${w * 0.52} 0C${w * 0.8} ${h * -0.01} ${w} ${h * 0.2} ${w} ${h * 0.46}C${w} ${h * 0.76} ${w * 0.86} ${h * 0.98} ${w * 0.56} ${h}C${w * 0.26} ${h * 1.01} ${w * 0.02} ${h * 0.86} 0 ${h * 0.58}C${w * -0.01} ${h * 0.24} ${w * 0.22} ${h * 0.01} ${w * 0.52} 0Z`,
  arch: (w, h) => { const r = Math.min(w / 2, h); return `M0 ${h}V${r}A${w / 2} ${r} 0 0 1 ${w} ${r}V${h}Z`; },
  ring: (w, h) => { const [a, b] = [w * 0.34, h * 0.34]; return `M0 ${h / 2}A${w / 2} ${h / 2} 0 1 1 ${w} ${h / 2}A${w / 2} ${h / 2} 0 1 1 0 ${h / 2}ZM${w / 2 - a} ${h / 2}A${a} ${b} 0 1 0 ${w / 2 + a} ${h / 2}A${a} ${b} 0 1 0 ${w / 2 - a} ${h / 2}Z`; },
};
export const shapePath = (kind, w, h) => (SHAPE_PATHS[kind] ?? SHAPE_PATHS.rect)(w, h);
// La marge intérieure du texte, en part de la largeur et de la hauteur, pour qu'il reste dans la forme.
const INSETS = { ellipse: [0.14, 0.14], diamond: [0.24, 0.24], triangle: [0.24, 0.42], parallelogram: [0.16, 0.04], hexagon: [0.14, 0.04], cylinder: [0.03, 0.18], arrow: [0.05, 0.26], star: [0.28, 0.32], bubble: [0.06, 0.12], heart: [0.2, 0.24], banner: [0.14, 0.04], burst: [0.18, 0.18], blob: [0.12, 0.14], arch: [0.08, 0.2], ring: [0.22, 0.22] };
export function textBox(el) {
  if (el.type === 'ui') return { x: 0, y: 0, w: el.w, h: el.h };
  if (el.type === 'text') return { x: 2, y: 2, w: el.w - 4, h: el.h - 4 };
  const [ix, iy] = (el.type === 'shape' && INSETS[el.style.shape]) || [0, 0];
  const pad = Math.min(el.type === 'note' ? 12 : 8, Math.min(el.w, el.h) * 0.2); // une toute petite forme garde de la place pour son texte
  const top = el.type === 'shape' && el.style.shape === 'triangle' ? el.h * iy : Math.max(pad, el.h * iy);
  const signed = el.type === 'note' && el.by && el.h >= 110; // le nom de l'auteur est écrit en bas de la note
  const bottom = signed ? 24 : el.type === 'shape' && el.style.shape === 'triangle' ? pad : top;
  const side = Math.max(pad, el.w * ix);
  return { x: side, y: top, w: Math.max(4, el.w - 2 * side), h: Math.max(4, el.h - top - bottom) };
}

// ---------- connecteurs ----------
export const SIDES = Object.freeze({ n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] });
export function anchor(el, side) {
  const [dx, dy] = SIDES[side];
  const c = center(el);
  return rotate({ x: c.x + dx * el.w / 2, y: c.y + dy * el.h / 2 }, c, el.rot);
}
function borderToward(el, p) {
  const c = center(el);
  const q = rotate(p, c, -(el.rot || 0));
  const dx = q.x - c.x;
  const dy = q.y - c.y;
  if (!dx && !dy) return c;
  const round_ = el.type === 'shape' && el.style.shape === 'ellipse';
  const diamond = el.type === 'shape' && el.style.shape === 'diamond';
  let t = Math.min(dx ? el.w / 2 / Math.abs(dx) : Infinity, dy ? el.h / 2 / Math.abs(dy) : Infinity);
  if (round_) t = 1 / Math.hypot(dx / (el.w / 2), dy / (el.h / 2));
  if (diamond) t = 1 / (Math.abs(dx) / (el.w / 2) + Math.abs(dy) / (el.h / 2));
  return rotate({ x: c.x + dx * t, y: c.y + dy * t }, c, el.rot);
}
export function sideToward(el, p) {
  const c = center(el);
  const dx = (p.x - c.x) / Math.max(1, el.w);
  const dy = (p.y - c.y) / Math.max(1, el.h);
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'e' : 'w';
  return dy > 0 ? 's' : 'n';
}
const pointOf = p => (Array.isArray(p) ? { x: Number(p[0]) || 0, y: Number(p[1]) || 0 } : null);
const heading = (a, b) => { const dx = b.x - a.x; const dy = b.y - a.y; if (Math.abs(dx) >= Math.abs(dy)) return [Math.sign(dx) || 1, 0]; return [0, Math.sign(dy) || 1]; };

// Les deux bouts d'un connecteur : { p, d } (point, direction de sortie). `get(key)` rend l'élément d'une clé. Un bout dont l'élément manque retombe sur son point gardé.
export function lineEnds(line, get) {
  const a = line.from ? get(line.from) : null;
  const b = line.to ? get(line.to) : null;
  const f1 = pointOf(line.style.p1) ?? { x: line.x, y: line.y };
  const f2 = pointOf(line.style.p2) ?? { x: line.x + 100, y: line.y };
  const c1 = a ? center(a) : f1;
  const c2 = b ? center(b) : f2;
  const straight = (line.style.route ?? 'elbow') === 'straight';
  const end = (el, free, other, side) => {
    if (!el) return { p: free, d: heading(free, other) };
    const s = SIDES[side] ? side : null;
    if (straight && !s) { const p = borderToward(el, other); return { p, d: heading(p, other) }; }
    const chosen = s ?? sideToward(el, other);
    const c = center(el);
    const v = rotate({ x: c.x + SIDES[chosen][0], y: c.y + SIDES[chosen][1] }, c, el.rot);
    const h = heading(c, v);
    return { p: anchor(el, chosen), d: h };
  };
  return [end(a, f1, c2, line.style.s1), end(b, f2, c1, line.style.s2)];
}

// Ce qu'un connecteur coudé garde de droit à chaque bout ; à la mesure du trait quand il a été tracé de très près ou de très loin.
const stubOf = (width = 2) => (width < 1 ? width * 12 : Math.max(24, width));
function elbowPoints(e1, e2, STUB) {
  const a = { x: e1.p.x + e1.d[0] * STUB, y: e1.p.y + e1.d[1] * STUB };
  const b = { x: e2.p.x + e2.d[0] * STUB, y: e2.p.y + e2.d[1] * STUB };
  const h1 = e1.d[0] !== 0;
  const h2 = e2.d[0] !== 0;
  let mid;
  if (h1 && h2) mid = parallel(a, b, e1.d[0], e2.d[0], 'x', 'y');
  else if (!h1 && !h2) mid = parallel(a, b, e1.d[1], e2.d[1], 'y', 'x');
  else {
    const corner = h1 ? { x: b.x, y: a.y } : { x: a.x, y: b.y };
    const along = h1 ? (b.x - a.x) * e1.d[0] >= 0 && (a.y - b.y) * e2.d[1] >= 0 : (b.y - a.y) * e1.d[1] >= 0 && (a.x - b.x) * e2.d[0] >= 0;
    mid = [along ? corner : (h1 ? { x: a.x, y: b.y } : { x: b.x, y: a.y })];
  }
  return simplify([e1.p, a, ...mid, b, e2.p], Math.min(0.5, STUB / 48));
}
function parallel(a, b, d1, d2, main, cross) {
  const at = (m, c) => ({ [main]: m, [cross]: c });
  if (d1 === d2) { const m = d1 > 0 ? Math.max(a[main], b[main]) : Math.min(a[main], b[main]); return [at(m, a[cross]), at(m, b[cross])]; }
  if ((b[main] - a[main]) * d1 >= 0) { const m = (a[main] + b[main]) / 2; return [at(m, a[cross]), at(m, b[cross])]; }
  const c = (a[cross] + b[cross]) / 2;
  return [at(a[main], c), at(b[main], c)];
}
function simplify(points, near) {
  const out = [];
  for (const p of points) {
    const q = out[out.length - 1];
    if (q && Math.abs(q.x - p.x) < near && Math.abs(q.y - p.y) < near) continue;
    const r = out[out.length - 2];
    if (r && ((Math.abs(r.x - q.x) < near && Math.abs(q.x - p.x) < near) || (Math.abs(r.y - q.y) < near && Math.abs(q.y - p.y) < near))) out.pop();
    out.push(p);
  }
  return out;
}
const P = p => `${round(p.x)} ${round(p.y)}`;
function roundedPath(pts, radius = 10) {
  let d = `M${P(pts[0])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]];
    const l1 = Math.hypot(b.x - a.x, b.y - a.y);
    const l2 = Math.hypot(c.x - b.x, c.y - b.y);
    const r = Math.min(radius, l1 / 2, l2 / 2);
    if (!r) continue;
    d += `L${P({ x: b.x - (b.x - a.x) / l1 * r, y: b.y - (b.y - a.y) / l1 * r })}Q${P(b)} ${P({ x: b.x + (c.x - b.x) / l2 * r, y: b.y + (c.y - b.y) / l2 * r })}`;
  }
  return `${d}L${P(pts[pts.length - 1])}`;
}
function middle(pts) {
  const lengths = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
  let left = lengths.reduce((a, b) => a + b, 0) / 2;
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i] && lengths[i]) { const t = left / lengths[i]; return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * t, y: pts[i].y + (pts[i + 1].y - pts[i].y) * t }; }
    left -= lengths[i];
  }
  return pts[0];
}

// Le tracé complet d'un connecteur : { d, mid, start, end, dirStart, dirEnd, box }. dirStart et dirEnd : le sens d'arrivée des pointes (vecteurs unitaires).
export function linePath(line, get) {
  const [e1, e2] = lineEnds(line, get);
  const route = line.style.route ?? 'elbow';
  const stub = stubOf(line.style.width);
  let d;
  let mid;
  let near = [e2.p, e1.p];
  let points = [e1.p, e2.p];
  if (route === 'curve') {
    const k = Math.max(stub * 5 / 3, Math.hypot(e2.p.x - e1.p.x, e2.p.y - e1.p.y) * 0.4);
    const c1 = { x: e1.p.x + e1.d[0] * k, y: e1.p.y + e1.d[1] * k };
    const c2 = { x: e2.p.x + e2.d[0] * k, y: e2.p.y + e2.d[1] * k };
    d = `M${P(e1.p)}C${P(c1)} ${P(c2)} ${P(e2.p)}`;
    mid = { x: (e1.p.x + 3 * c1.x + 3 * c2.x + e2.p.x) / 8, y: (e1.p.y + 3 * c1.y + 3 * c2.y + e2.p.y) / 8 };
    near = [c1, c2];
    points = [e1.p, c1, c2, e2.p];
  } else if (route === 'straight') {
    d = `M${P(e1.p)}L${P(e2.p)}`;
    mid = middle(points);
  } else {
    points = elbowPoints(e1, e2, stub);
    d = roundedPath(points, stub * 10 / 24);
    mid = middle(points);
    near = [points[1] ?? e2.p, points[points.length - 2] ?? e1.p];
  }
  const unit = (from, to) => { const l = Math.hypot(to.x - from.x, to.y - from.y) || 1; return [(to.x - from.x) / l, (to.y - from.y) / l]; };
  return { d, mid, start: e1.p, end: e2.p, dirStart: unit(near[0], e1.p), dirEnd: unit(near[1], e2.p), box: boundsOfPoints(points) };
}
// Le tracé d'une pointe : `kind` vaut 'arrow', 'triangle', 'dot' ou rien.
export function capPath(kind, p, [dx, dy], width = 2) {
  const s = width < 1 ? width * 5.7 : 7 + width * 2.2;
  const at = (back, side) => P({ x: p.x - dx * back - dy * side, y: p.y - dy * back + dx * side });
  if (kind === 'arrow') return { d: `M${at(s, s * 0.6)}L${P(p)}L${at(s, -s * 0.6)}`, fill: false };
  if (kind === 'triangle') return { d: `M${P(p)}L${at(s, s * 0.5)}L${at(s, -s * 0.5)}Z`, fill: true };
  if (kind === 'dot') { const r = s / 2.4; return { d: `M${P({ x: p.x - r, y: p.y })}a${round(r)} ${round(r)} 0 1 0 ${round(2 * r)} 0a${round(r)} ${round(r)} 0 1 0 ${round(-2 * r)} 0Z`, fill: true }; }
  return null;
}

// ---------- crayon ----------
// Des points bruts [[x, y], …] à l'élément : le tracé est gardé dans le repère de sa boîte (pts, pw, ph), il s'étire donc avec elle.
// `scale` : l'échelle de scaleAt, pour garder le même détail à l'écran, de près comme de loin.
export function penFrom(points, scale = 1) {
  const pts = thin(points, 0.6 * scale);
  const fine = scale < 1 ? 100 : 10;
  const b = boundsOfPoints(pts.map(([x, y]) => ({ x, y })));
  return { x: round(b.x), y: round(b.y), w: Math.max(Math.min(1, scale), round(b.w)), h: Math.max(Math.min(1, scale), round(b.h)), pts: pts.map(([x, y]) => [Math.round((x - b.x) * fine) / fine, Math.round((y - b.y) * fine) / fine]) };
}
// Ramer-Douglas-Peucker : la main envoie des centaines de points, le tracé n'en garde que l'utile.
function thin(points, tolerance = 0.6) {
  if (points.length < 3) return points;
  const keep = new Set([0, points.length - 1]);
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    const [ax, ay] = points[i];
    const [bx, by] = points[j];
    const len = Math.hypot(bx - ax, by - ay);
    let far = 0;
    let at = -1;
    for (let k = i + 1; k < j; k++) {
      const d = len ? Math.abs((bx - ax) * (ay - points[k][1]) - (ax - points[k][0]) * (by - ay)) / len : Math.hypot(points[k][0] - ax, points[k][1] - ay);
      if (d > far) { far = d; at = k; }
    }
    if (far > tolerance) { keep.add(at); stack.push([i, at], [at, j]); }
  }
  return [...keep].sort((a, b) => a - b).map(i => points[i]);
}
export function penPath(el) {
  const raw = Array.isArray(el.style.pts) ? el.style.pts : [];
  if (!raw.length) return '';
  const sx = el.w / (el.style.pw || el.w || 1);
  const sy = el.h / (el.style.ph || el.h || 1);
  const pts = raw.map(p => ({ x: p[0] * sx, y: p[1] * sy }));
  if (pts.length < 3) return `M${P(pts[0])}L${P(pts[1] ?? { x: pts[0].x + 0.1, y: pts[0].y })}`;
  let d = `M${P(pts[0])}`;
  for (let i = 1; i < pts.length - 1; i++) d += `Q${P(pts[i])} ${P({ x: (pts[i].x + pts[i + 1].x) / 2, y: (pts[i].y + pts[i + 1].y) / 2 })}`;
  return `${d}L${P(pts[pts.length - 1])}`;
}

// L'ordre de lecture des cadres : rangée par rangée, de gauche à droite.
export function readingOrder(frames) {
  const rest = [...frames].sort((a, b) => a.y - b.y);
  const out = [];
  while (rest.length) {
    const row = rest.filter(f => f.y < rest[0].y + Math.max(1, rest[0].h || 0) / 2);
    out.push(...row.sort((a, b) => a.x - b.x));
    for (const f of row) rest.splice(rest.indexOf(f), 1);
  }
  return out;
}
// Ce qu'on voit d'un cadre : lui, et tout ce qui le touche (sauf les autres cadres).
export const inFrame = (frame, o, get) => o.key === frame.key || (o.type !== 'frame' && intersects(frame, o.type === 'line' ? linePath(o, get).box : boxOf(o)));

// ---------- redimensionner ----------
// Nouvelle boîte d'un élément (tourné ou non) quand la poignée `handle` ('n', 'se'…) va au point `p` ; le côté opposé ne bouge pas.
export function resizeBox(el, handle, p, { ratio = false, min = 24 } = {}) {
  const c = center(el);
  const q = rotate(p, c, -(el.rot || 0));
  const hx = handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0;
  const hy = handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0;
  const fixed = { x: hx === 1 ? el.x : el.x + el.w, y: hy === 1 ? el.y : el.y + el.h };
  let w = hx ? Math.max(min, (q.x - fixed.x) * hx) : el.w;
  let h = hy ? Math.max(min, (q.y - fixed.y) * hy) : el.h;
  if (ratio && el.w && el.h) {
    const k = hx && hy ? Math.max(w / el.w, h / el.h) : hx ? w / el.w : h / el.h;
    w = Math.max(min, el.w * k);
    h = Math.max(min, el.h * k);
  }
  const local = { x: hx ? (hx === 1 ? fixed.x : fixed.x - w) : c.x - w / 2, y: hy ? (hy === 1 ? fixed.y : fixed.y - h) : c.y - h / 2 };
  const nc = rotate({ x: local.x + w / 2, y: local.y + h / 2 }, c, el.rot);
  return { x: round(nc.x - w / 2), y: round(nc.y - h / 2), w: round(w), h: round(h) };
}

// ---------- aligner, distribuer, aimanter ----------
export function align(list, how) {
  const boxes = list.map(el => ({ el, b: boxOf(el) }));
  const u = union(boxes.map(x => x.b));
  const target = { left: b => [u.x - b.x, 0], right: b => [u.x + u.w - b.x - b.w, 0], centerX: b => [u.x + u.w / 2 - b.x - b.w / 2, 0], top: b => [0, u.y - b.y], bottom: b => [0, u.y + u.h - b.y - b.h], centerY: b => [0, u.y + u.h / 2 - b.y - b.h / 2] }[how];
  return boxes.map(({ el, b }) => { const [dx, dy] = target(b); return { key: el.key, x: round(el.x + dx), y: round(el.y + dy) }; });
}
export function distribute(list, axis) {
  if (list.length < 3) return [];
  const [pos, size] = axis === 'x' ? ['x', 'w'] : ['y', 'h'];
  const boxes = list.map(el => ({ el, b: boxOf(el) })).sort((a, b) => a.b[pos] - b.b[pos]);
  const first = boxes[0].b;
  const last = boxes[boxes.length - 1].b;
  const gap = (last[pos] + last[size] - first[pos] - boxes.reduce((n, x) => n + x.b[size], 0)) / (boxes.length - 1);
  let at = first[pos];
  return boxes.map(({ el, b }) => { const move = at - b[pos]; at += b[size] + gap; return { key: el.key, x: round(el.x + (axis === 'x' ? move : 0)), y: round(el.y + (axis === 'y' ? move : 0)) }; });
}
// Range des éléments en grille, dans l'ordre de lecture, à partir du coin de leur ensemble.
export function tidy(list, gap = 20) {
  const u = union(list.map(boxOf));
  const cols = Math.ceil(Math.sqrt(list.length));
  const w = Math.max(...list.map(el => el.w));
  const h = Math.max(...list.map(el => el.h));
  return [...list].sort((a, b) => (Math.abs(a.y - b.y) > h / 2 ? a.y - b.y : a.x - b.x)).map((el, i) => ({ key: el.key, x: round(u.x + (i % cols) * (w + gap)), y: round(u.y + Math.floor(i / cols) * (h + gap)) }));
}
// Le décalage qui aligne `box` sur ses voisins (bords et milieux) : { dx, dy, guides: [{ axis, at, from, to }] }.
export function snap(box, others, tolerance) {
  const best = { x: null, y: null };
  const lines = (b, pos, size) => [b[pos], b[pos] + b[size] / 2, b[pos] + b[size]];
  for (const o of others) {
    for (const [axis, pos, size, cross, crossSize] of [['x', 'x', 'w', 'y', 'h'], ['y', 'y', 'h', 'x', 'w']]) {
      for (const m of lines(box, pos, size)) for (const t of lines(o, pos, size)) {
        const d = t - m;
        if (Math.abs(d) > tolerance || (best[axis] && Math.abs(best[axis].d) <= Math.abs(d))) continue;
        best[axis] = { d, at: t, from: Math.min(box[cross], o[cross]), to: Math.max(box[cross] + box[crossSize], o[cross] + o[crossSize]) };
      }
    }
  }
  return { dx: best.x?.d ?? 0, dy: best.y?.d ?? 0, guides: ['x', 'y'].filter(a => best[a]).map(axis => ({ axis, at: best[axis].at, from: best[axis].from, to: best[axis].to })) };
}
export const boxesOf = list => list.filter(isBox).map(boxOf);

// ---------- cadrer ----------
// La vue { x, y, z } qui montre `box` en entier dans `rect`, marges [haut, droite, bas, gauche] retirées. `avoid` { left, top } : un coin en bas à droite que rien ne doit recouvrir ; on se décale vers le haut ou vers la gauche, selon ce qui garde le plus grand zoom.
export function fitView(rect, box, { max = 1.25, min = 0.01, pad = [72, 72, 72, 72], avoid = null } = {}) {
  const view = ([t, r, b, l]) => {
    const w = Math.max(80, rect.width - l - r);
    const h = Math.max(80, rect.height - t - b);
    const z = Math.max(min, Math.min(max, w / Math.max(1, box.w), h / Math.max(1, box.h)));
    return { x: l + w / 2 - (box.x + box.w / 2) * z, y: t + h / 2 - (box.y + box.h / 2) * z, z };
  };
  const plain = view(pad);
  if (!avoid || plain.x + (box.x + box.w) * plain.z <= avoid.left || plain.y + (box.y + box.h) * plain.z <= avoid.top) return plain;
  const [t, r, b, l] = pad;
  const above = view([t, r, Math.max(b, rect.height - avoid.top + 6), l]);
  const beside = view([t, Math.max(r, rect.width - avoid.left + 6), b, l]);
  return beside.z > above.z ? beside : above;
}
