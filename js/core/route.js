// Le chemin d'un connecteur entre ses deux bouts : coudé, courbe ou droit, par les coudes posés à la main (`style.via` : [[x, y], …], dans le repère du tableau), et ses pointes. Pur, commun à l'écran et à l'export.
import { round } from './model.js';

export const VIA_MAX = 24;
const finite = v => Number.isFinite(Number(v));
export const viaOf = line => (Array.isArray(line.style.via) ? line.style.via.filter(p => Array.isArray(p) && finite(p[0]) && finite(p[1])).slice(0, VIA_MAX).map(p => ({ x: Number(p[0]), y: Number(p[1]) })) : []);
export const viaMoved = (via, dx, dy) => (Array.isArray(via) ? via.map(p => (Array.isArray(p) ? [round(p[0] + dx), round(p[1] + dy)] : p)) : via);
const at = (p, q, t) => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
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
function simplify(points, near, spikes = false) {
  const back = (r, q, p) => spikes && (q.x - r.x) * (p.x - q.x) + (q.y - r.y) * (p.y - q.y) < 0; // un coude posé en bout de course reste, même si le trait y revient sur ses pas
  const out = [];
  for (const p of points) {
    const q = out[out.length - 1];
    if (q && Math.abs(q.x - p.x) < near && Math.abs(q.y - p.y) < near) continue;
    const r = out[out.length - 2];
    if (r && !back(r, q, p) && ((Math.abs(r.x - q.x) < near && Math.abs(q.x - p.x) < near) || (Math.abs(r.y - q.y) < near && Math.abs(q.y - p.y) < near))) out.pop();
    out.push(p);
  }
  return out;
}
export const P = p => `${round(p.x)} ${round(p.y)}`;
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
export function middle(pts) {
  const lengths = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
  let left = lengths.reduce((a, b) => a + b, 0) / 2;
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i] && lengths[i]) { const t = left / lengths[i]; return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * t, y: pts[i].y + (pts[i + 1].y - pts[i].y) * t }; }
    left -= lengths[i];
  }
  return pts[0];
}
// Coudé par des points choisis : chaque tronçon part dans le sens où l'on arrive, puis tourne une fois ; jamais de demi-tour quand on peut l'éviter.
function elbowLegs(e1, e2, via, stub) {
  const a = { x: e1.p.x + e1.d[0] * stub, y: e1.p.y + e1.d[1] * stub };
  const b = { x: e2.p.x + e2.d[0] * stub, y: e2.p.y + e2.d[1] * stub };
  const legs = [];
  let dir = e1.d;
  const go = (from, to, before = [], after = [], turn = null) => {
    const [dx, dy] = [to.x - from.x, to.y - from.y];
    const pts = [...before, from];
    if (Math.abs(dx) > 0.5 && Math.abs(dy) > 0.5) {
      const flat = turn ? turn[0] === 0 : dir[0] ? dx * dir[0] > 0 : dy * dir[1] < 0; // d'abord à l'horizontale ?
      pts.push(flat ? { x: to.x, y: from.y } : { x: from.x, y: to.y });
      dir = flat ? [0, Math.sign(dy)] : [Math.sign(dx), 0];
    } else if (dx || dy) dir = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
    pts.push(to, ...after);
    legs.push(pts);
  };
  go(a, via[0], [e1.p]);
  for (let i = 1; i < via.length; i++) go(via[i - 1], via[i]);
  go(via.at(-1), b, [], [e2.p], e2.d);
  return legs;
}
// Une courbe qui passe par chaque point (Catmull-Rom), droite à la sortie de chaque bout.
function curveLegs(e1, e2, via) {
  const nodes = [e1.p, ...via, e2.p];
  const far = i => Math.hypot(nodes[i + 1].x - nodes[i].x, nodes[i + 1].y - nodes[i].y) * 0.35;
  return nodes.slice(0, -1).map((p, i) => {
    const q = nodes[i + 1];
    const c1 = i ? { x: p.x + (q.x - nodes[i - 1].x) / 6, y: p.y + (q.y - nodes[i - 1].y) / 6 } : { x: p.x + e1.d[0] * far(i), y: p.y + e1.d[1] * far(i) };
    const c2 = nodes[i + 2] ? { x: q.x - (nodes[i + 2].x - p.x) / 6, y: q.y - (nodes[i + 2].y - p.y) / 6 } : { x: q.x + e2.d[0] * far(i), y: q.y + e2.d[1] * far(i) };
    return [p, c1, c2, q];
  });
}
const onCurve = ([p, a, b, q], t) => { const [x, y, z] = [at(p, a, t), at(a, b, t), at(b, q, t)]; return at(at(x, y, t), at(y, z, t), t); };

// { d, mid, legs, near, points, track } : `near` donne le sens des pointes, `points` contient tout le trait, `track` le suit de près.
export function trace(e1, e2, via, route, width) {
  const stub = stubOf(width);
  if (route === 'curve') {
    const k = Math.max(stub * 5 / 3, Math.hypot(e2.p.x - e1.p.x, e2.p.y - e1.p.y) * 0.4);
    const legs = via.length ? curveLegs(e1, e2, via) : [[e1.p, { x: e1.p.x + e1.d[0] * k, y: e1.p.y + e1.d[1] * k }, { x: e2.p.x + e2.d[0] * k, y: e2.p.y + e2.d[1] * k }, e2.p]];
    const mids = legs.map(l => onCurve(l, 0.5));
    const track = legs.flatMap(l => [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1].map(t => onCurve(l, t)));
    return { d: `M${P(e1.p)}${legs.map(l => `C${P(l[1])} ${P(l[2])} ${P(l[3])}`).join('')}`, legs: mids, mid: via.length ? middle(track) : mids[0], track, near: [legs[0][1], legs.at(-1)[2]], points: legs.flat() };
  }
  if (route === 'straight') {
    const points = [e1.p, ...via, e2.p];
    return { d: `M${points.map(P).join('L')}`, legs: points.slice(1).map((p, i) => at(points[i], p, 0.5)), mid: middle(points), near: [points[1], points.at(-2)], points, track: points };
  }
  const near = Math.min(0.5, stub / 48);
  const legs = via.length ? elbowLegs(e1, e2, via, stub) : [elbowPoints(e1, e2, stub)];
  const points = simplify(legs.flat(), near, via.length > 0);
  return { d: roundedPath(points, stub * 10 / 24), legs: legs.map(l => middle(l)), mid: middle(points), near: [points[1] ?? e2.p, points.at(-2) ?? e1.p], points, track: points };
}

// ---------- pointes ----------
// Les pointes d'un schéma : flèches, formes d'UML (triangle et losange creux) et cardinalités d'un modèle de données (barre, patte d'oie).
export const CAPS = Object.freeze(['none', 'arrow', 'triangle', 'dot', 'triangleOpen', 'diamond', 'diamondOpen', 'circle', 'one', 'many', 'zeroOne', 'zeroMany', 'oneMany']);
// Le tracé d'une pointe : { d, fill } ; `fill` vaut true (plein), false (un trait) ou 'open' (creux, de la couleur du fond).
export function capPath(kind, p, [dx, dy], width = 2) {
  const s = width < 1 ? width * 5.7 : 7 + width * 2.2;
  const to = (back, side) => ({ x: p.x - dx * back - dy * side, y: p.y - dy * back + dx * side });
  const on = (back, side) => P(to(back, side));
  const ring = (c, r) => `M${P({ x: c.x - r, y: c.y })}a${round(r)} ${round(r)} 0 1 0 ${round(2 * r)} 0a${round(r)} ${round(r)} 0 1 0 ${round(-2 * r)} 0Z`;
  const bar = back => `M${on(back, s * 0.55)}L${on(back, -s * 0.55)}`;
  const foot = `M${on(0, s * 0.6)}L${on(s, 0)}L${on(0, -s * 0.6)}M${on(s, 0)}L${P(p)}`;
  switch (kind) {
    case 'arrow': return { d: `M${on(s, s * 0.6)}L${P(p)}L${on(s, -s * 0.6)}`, fill: false };
    case 'triangle': case 'triangleOpen': return { d: `M${P(p)}L${on(s, s * 0.5)}L${on(s, -s * 0.5)}Z`, fill: kind === 'triangle' || 'open' };
    case 'diamond': case 'diamondOpen': return { d: `M${P(p)}L${on(s * 0.8, s * 0.45)}L${on(s * 1.6, 0)}L${on(s * 0.8, -s * 0.45)}Z`, fill: kind === 'diamond' || 'open' };
    case 'dot': return { d: ring(p, s / 2.4), fill: true };
    case 'circle': return { d: ring(to(s / 2.4, 0), s / 2.4), fill: 'open' };
    case 'one': return { d: `${bar(s * 0.5)}${bar(s)}`, fill: false };
    case 'many': return { d: foot, fill: false };
    case 'zeroOne': return { d: `${bar(s * 0.5)}${ring(to(s * 1.35, 0), s * 0.4)}`, fill: 'open' };
    case 'oneMany': return { d: `${foot}${bar(s * 1.35)}`, fill: false };
    case 'zeroMany': return { d: `${foot}${ring(to(s * 1.4, 0), s * 0.4)}`, fill: 'open' };
    default: return null;
  }
}
// ---------- textes aux bouts ----------
export const TIP_MAX = 40;
export const tipsOf = line => [['t1', 'start'], ['t2', 'end']].map(([k, end]) => ({ k, end, text: typeof line.style[k] === 'string' ? line.style[k].trim().slice(0, TIP_MAX) : '' })).filter(x => x.text);
// Où écrire le texte d'un bout : à côté du trait, jamais dessus. `x`, `y` : son milieu, d'après sa largeur.
export function tipAt(p, [dx, dy], w, h, width = 2) {
  const back = 10 + width * 3;
  const flat = Math.abs(dx) >= Math.abs(dy);
  return flat ? { x: p.x - Math.sign(dx || 1) * (back + w / 2), y: p.y - dy * (back + w / 2) - h / 2 - 4 - width / 2 } : { x: p.x - dx * (back + h / 2) + w / 2 + 6 + width / 2, y: p.y - Math.sign(dy) * (back + h / 2) };
}
