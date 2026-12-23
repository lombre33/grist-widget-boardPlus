// Les tracés d'un SVG : les lire (toute la grammaire de `d`), les placer (matrices), et reconnaître la forme simple qu'ils dessinent.
export const IDENTITY = [1, 0, 0, 1, 0, 0];
export const times = ([a, b, c, d, e, f], [g, h, i, j, k, l]) => [a * g + c * h, b * g + d * h, a * i + c * j, b * i + d * j, a * k + c * l + e, b * k + d * l + f];
export const apply = ([a, b, c, d, e, f], [x, y]) => [a * x + c * y + e, b * x + d * y + f];
export const scaleOf = ([a, b, c, d]) => Math.sqrt(Math.abs(a * d - b * c));
export const numbers = s => (String(s ?? '').match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(Number);
export function matrixOf(text) {
  let m = IDENTITY;
  for (const [, name, args] of String(text ?? '').matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = numbers(args);
    const turn = deg => { const r = (deg || 0) * Math.PI / 180; return [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]; };
    const next = { matrix: () => (v.length === 6 ? v : IDENTITY), translate: () => [1, 0, 0, 1, v[0] || 0, v[1] || 0], scale: () => [v[0] ?? 1, 0, 0, v[1] ?? v[0] ?? 1, 0, 0], rotate: () => (v.length > 1 ? times(times([1, 0, 0, 1, v[1], v[2] || 0], turn(v[0])), [1, 0, 0, 1, -v[1], -(v[2] || 0)]) : turn(v[0])), skewX: () => [1, 0, Math.tan((v[0] || 0) * Math.PI / 180), 1, 0, 0], skewY: () => [1, Math.tan((v[0] || 0) * Math.PI / 180), 0, 1, 0, 0] }[name];
    if (next) m = times(m, next());
  }
  return m;
}
const COUNT = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
const LIMIT = 4000; // points d'un seul tracé
// Un arc en courbes de Bézier (norme SVG, annexe B.2.4).
function arc([x1, y1], rx0, ry0, tilt, large, sweep, [x2, y2]) {
  if (!rx0 || !ry0 || (x1 === x2 && y1 === y2)) return [[[x1, y1], [x2, y2], [x2, y2]]];
  const f = tilt * Math.PI / 180;
  const [cos, sin] = [Math.cos(f), Math.sin(f)];
  const [dx, dy] = [(x1 - x2) / 2, (y1 - y2) / 2];
  const [px, py] = [cos * dx + sin * dy, -sin * dx + cos * dy];
  let [rx, ry] = [Math.abs(rx0), Math.abs(ry0)];
  const grow = (px / rx) ** 2 + (py / ry) ** 2;
  if (grow > 1) { rx *= Math.sqrt(grow); ry *= Math.sqrt(grow); }
  const k = Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * py * py - ry * ry * px * px) / (rx * rx * py * py + ry * ry * px * px))) * (large === sweep ? -1 : 1);
  const [cx0, cy0] = [k * rx * py / ry, -k * ry * px / rx];
  const [cx, cy] = [cos * cx0 - sin * cy0 + (x1 + x2) / 2, sin * cx0 + cos * cy0 + (y1 + y2) / 2];
  const a1 = Math.atan2((py - cy0) / ry, (px - cx0) / rx);
  let da = Math.atan2((-py - cy0) / ry, (-px - cx0) / rx) - a1;
  if (sweep && da < 0) da += 2 * Math.PI; else if (!sweep && da > 0) da -= 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(da) / (Math.PI / 2)));
  const t = 4 / 3 * Math.tan(da / n / 4);
  const at = (u, v) => [cx + cos * rx * u - sin * ry * v, cy + sin * rx * u + cos * ry * v];
  return Array.from({ length: n }, (_, i) => { const [a, b] = [a1 + da * i / n, a1 + da * (i + 1) / n]; return [at(Math.cos(a) - t * Math.sin(a), Math.sin(a) + t * Math.cos(a)), at(Math.cos(b) + t * Math.sin(b), Math.sin(b) - t * Math.cos(b)), at(Math.cos(b), Math.sin(b))]; });
}
// Les tracés d'un `d`, posés par la matrice : [{ pts (aplatis), nodes (les bouts des segments), curved, closed, d (sûr, réécrit) }].
export function readPath(d, m = IDENTITY) {
  const out = [];
  let [sub, cur, start, last, before] = [null, [0, 0], [0, 0], null, ''];
  const P = p => p.map(v => Math.round(v * 100) / 100).join(' ');
  const open = () => { if (!sub) { const p = apply(m, cur); sub = { pts: [p], nodes: [p], curved: false, closed: false, d: `M${P(p)}` }; out.push(sub); } };
  const line = p => { open(); cur = p; const q = apply(m, p); sub.pts.push(q); sub.nodes.push(q); sub.d += `L${P(q)}`; };
  const curve = (c1, c2, p) => {
    open();
    const [a, b, c, e] = [cur, c1, c2, p].map(q => apply(m, q));
    for (let i = 1; i <= 8; i++) { const t = i / 8; const u = 1 - t; sub.pts.push([0, 1].map(k => u ** 3 * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t ** 3 * e[k])); }
    sub.nodes.push(e); sub.curved = true; sub.d += `C${P(b)} ${P(c)} ${P(e)}`; cur = p;
  };
  let total = 0;
  for (const [, letter, args] of String(d ?? '').matchAll(/([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/gi)) {
    const kind = letter.toUpperCase();
    const rel = letter !== kind;
    // Les deux drapeaux d'un arc peuvent être collés à la suite : « a5 5 0 015-5 ».
    const v = kind === 'A' ? [...args.matchAll(/([-+]?[\d.]+(?:e[-+]?\d+)?)[\s,]*([-+]?(?:\d+\.?\d*|\.\d+))[\s,]*([-+]?(?:\d+\.?\d*|\.\d+))[\s,]*([01])[\s,]*([01])[\s,]*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)[\s,]*([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)/gi)].flatMap(a => a.slice(1).map(Number)) : numbers(args);
    if (kind === 'Z') { if (sub) { sub.closed = true; sub.d += 'Z'; } cur = start; sub = null; before = kind; continue; }
    for (let i = 0; i + COUNT[kind] <= v.length; i += COUNT[kind]) {
      if (++total > LIMIT) return out;
      const a = v.slice(i, i + COUNT[kind]);
      const q = (x, y) => (rel ? [cur[0] + x, cur[1] + y] : [x, y]);
      if (kind === 'M' && i === 0) { cur = q(a[0], a[1]); start = cur; sub = null; } else if (kind === 'M' || kind === 'L') line(q(a[0], a[1])); else if (kind === 'H') line([rel ? cur[0] + a[0] : a[0], cur[1]]); else if (kind === 'V') line([cur[0], rel ? cur[1] + a[0] : a[0]]);
      else if (kind === 'C' || kind === 'S') { const c1 = kind === 'C' ? q(a[0], a[1]) : /[CS]/.test(before) && last ? [2 * cur[0] - last[0], 2 * cur[1] - last[1]] : cur; const r = kind === 'C' ? a.slice(2) : a; const [c2, p] = [q(r[0], r[1]), q(r[2], r[3])]; curve(c1, c2, p); last = c2; } else if (kind === 'Q' || kind === 'T') {
        const c = kind === 'Q' ? q(a[0], a[1]) : /[QT]/.test(before) && last ? [2 * cur[0] - last[0], 2 * cur[1] - last[1]] : cur; const p = kind === 'Q' ? q(a[2], a[3]) : q(a[0], a[1]); const s = cur;
        curve([0, 1].map(k => s[k] + 2 / 3 * (c[k] - s[k])), [0, 1].map(k => p[k] + 2 / 3 * (c[k] - p[k])), p); last = c;
      } else if (kind === 'A') { const p = q(a[5], a[6]); for (const [c1, c2, e] of arc(cur, a[0], a[1], a[2], a[3] === 1, a[4] === 1, p)) curve(c1, c2, e); cur = p; }
      before = kind;
    }
  }
  // Un contour revenu à son départ sans « Z » est fermé aussi.
  for (const s of out) if (!s.closed && s.nodes.length > 3 && Math.hypot(s.pts[0][0] - s.pts.at(-1)[0], s.pts[0][1] - s.pts.at(-1)[1]) < 0.5) s.closed = true;
  return out.filter(s => s.pts.length > 1 && s.pts.every(p => p.every(Number.isFinite)));
}
export function boxAround(pts) {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
// Les vrais coins : sans doublon ni point au milieu d'un côté.
export function corners(pts, closed = true) {
  const near = (p, q, e) => Math.hypot(p[0] - q[0], p[1] - q[1]) < e;
  const b = boxAround(pts);
  const e = Math.max(0.05, Math.min(b.w, b.h) * 0.01);
  let list = pts.filter((p, i) => !i || !near(p, pts[i - 1], e));
  if (closed && list.length > 1 && near(list[0], list.at(-1), e)) list = list.slice(0, -1);
  return list.filter((p, i) => {
    if (!closed && (i === 0 || i === list.length - 1)) return true;
    const [a, c] = [list.at(i - 1), list[(i + 1) % list.length]];
    const l = Math.hypot(c[0] - a[0], c[1] - a[1]);
    return !l || Math.abs((c[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (c[1] - a[1])) / l > e;
  });
}
// { shape, x, y, w, h, rot, radius } pour un contour fermé qu'une forme du tableau rend bien ; null sinon.
export function shapeOf(sub) {
  const b = boxAround(sub.pts);
  if (!(b.w > 0.5 && b.h > 0.5)) return null;
  const { pts } = sub;
  const area = Math.abs(pts.reduce((s, [x, y], i) => { const [u, v] = pts[(i + 1) % pts.length]; return s + x * v - u * y; }, 0) / 2);
  const fill = area / (b.w * b.h);
  const [cx, cy] = [b.x + b.w / 2, b.y + b.h / 2];
  const at = ([x, y], u, v, e = 0.05) => Math.abs((x - b.x) / b.w - u) < e && Math.abs((y - b.y) / b.h - v) < e;
  if (sub.curved) {
    if (pts.every(([x, y]) => Math.abs(Math.hypot((x - cx) / (b.w / 2), (y - cy) / (b.h / 2)) - 1) < 0.05)) return { shape: 'ellipse', ...b };
    const r = Math.sqrt(Math.max(0, 1 - fill) * b.w * b.h / (4 - Math.PI));
    const small = Math.min(b.w, b.h);
    // Des bords droits et quatre coins ronds : chaque point touche un bord, ou l'arc d'un coin.
    const good = r <= small / 2 * 1.05 && pts.every(([x, y]) => { const [dx, dy] = [Math.max(0, Math.abs(x - cx) - (b.w / 2 - r)), Math.max(0, Math.abs(y - cy) - (b.h / 2 - r))]; const slack = small * 0.05 + 0.3; return dx && dy ? Math.abs(Math.hypot(dx, dy) - r) < slack : Math.min(Math.abs(Math.abs(x - cx) - b.w / 2), Math.abs(Math.abs(y - cy) - b.h / 2)) < slack; });
    return good ? { shape: r / small > 0.2 ? 'round' : 'rect', ...b } : null;
  }
  const c = corners(sub.nodes);
  const every = spots => c.length === spots.length && spots.every(([u, v]) => c.some(p => at(p, u, v)));
  if (every([[0, 0], [1, 0], [1, 1], [0, 1]])) return { shape: 'rect', ...b };
  if (every([[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]])) return { shape: 'diamond', ...b };
  if (every([[0.5, 0], [1, 1], [0, 1]])) return { shape: 'triangle', ...b };
  if (c.length === 4) {
    const side = i => { const [p, q] = [c[i], c[(i + 1) % 4]]; return [q[0] - p[0], q[1] - p[1]]; };
    const [s0, s1, s2] = [side(0), side(1), side(2)];
    const [w, h] = [Math.hypot(...s0), Math.hypot(...s1)];
    if (Math.hypot(s0[0] + s2[0], s0[1] + s2[1]) > Math.max(w, h) * 0.03) return null;
    if (Math.abs(s0[0] * s1[0] + s0[1] * s1[1]) < w * h * 0.03) { let rot = Math.atan2(s0[1], s0[0]) * 180 / Math.PI; let [rw, rh] = [w, h]; if (Math.abs(rot) > 45 && Math.abs(rot) <= 135) { [rw, rh] = [h, w]; rot -= Math.sign(rot) * 90; } else if (Math.abs(rot) > 135) rot -= Math.sign(rot) * 180; return { shape: 'rect', x: cx - rw / 2, y: cy - rh / 2, w: rw, h: rh, rot }; }
    return c.some(p => at(p, 0, 1)) && c.some(p => at(p, 1, 0)) && c.filter(p => Math.abs(p[1] - b.y) < b.h * 0.03).length === 2 ? { shape: 'parallelogram', ...b } : null;
  }
  if (c.length === 6 && c.some(p => at(p, 0, 0.5)) && c.some(p => at(p, 1, 0.5)) && c.filter(p => Math.abs(p[1] - b.y) < b.h * 0.03).length === 2) return { shape: 'hexagon', ...b };
  return c.length === 10 && fill > 0.25 && fill < 0.5 && c.some(p => at(p, 0.5, 0)) ? { shape: 'star', ...b } : null;
}
