// Lire le SVG que l'app écrit elle-même (js/core/svg.js) : ses nœuds, ses tracés, ses transformations. Pas un lecteur de SVG quelconque : ce qu'il ne connaît pas, il le dit (une erreur), et l'appelant
// dessine alors la page en image plutôt que de la dessiner fausse.
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
export const unescape = s => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, d, x, name) => (d ? String.fromCodePoint(Number(d)) : x ? String.fromCodePoint(parseInt(x, 16)) : NAMED[name] ?? all));

// -> { tag, attrs, children: [nœud | texte], source: [début, fin] }
export function readSvg(source) {
  const root = { tag: '', attrs: {}, children: [] };
  const open = [root];
  const token = /<(\/?)([a-zA-Z]+)((?:\s+[\w:-]+="[^"]*")*)\s*(\/?)>/g;
  let last = 0;
  for (const m of source.matchAll(token)) {
    const parent = open[open.length - 1];
    const between = source.slice(last, m.index);
    if (between.includes('<')) throw new Error('svg : balise illisible');
    if (between) parent.children.push(unescape(between));
    last = m.index + m[0].length;
    if (m[1]) { if (parent.tag !== m[2]) throw new Error(`svg : ${m[2]} mal fermé`); parent.end = last; open.pop(); continue; }
    const node = { tag: m[2], attrs: Object.fromEntries([...m[3].matchAll(/([\w:-]+)="([^"]*)"/g)].map(a => [a[1], unescape(a[2])])), children: [], start: m.index, end: last };
    parent.children.push(node);
    if (!m[4]) open.push(node);
  }
  if (open.length !== 1) throw new Error('svg : balise jamais fermée');
  return root.children.find(c => c.tag === 'svg') ?? root;
}

// ---------- matrices [a b c d e f], comme en SVG et en PDF ----------
export const ONE = Object.freeze([1, 0, 0, 1, 0, 0]);
// `m` puis, à l'intérieur, `n`.
export const times = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3], m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
export const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
export function invert(m) { const d = m[0] * m[3] - m[1] * m[2] || 1e-9; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; }
export const scaleOf = m => Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
export function transformOf(text) {
  let out = ONE;
  for (const [, name, body] of String(text ?? '').matchAll(/(\w+)\(([^)]*)\)/g)) {
    const v = body.trim().split(/[\s,]+/).map(Number);
    if (v.some(x => !Number.isFinite(x))) throw new Error('svg : transformation illisible');
    if (name === 'translate') out = times(out, [1, 0, 0, 1, v[0], v[1] ?? 0]);
    else if (name === 'scale') out = times(out, [v[0], 0, 0, v[1] ?? v[0], 0, 0]);
    else if (name === 'rotate') {
      const a = v[0] * Math.PI / 180;
      const [cx, cy] = [v[1] ?? 0, v[2] ?? 0];
      out = times(times(times(out, [1, 0, 0, 1, cx, cy]), [Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0]), [1, 0, 0, 1, -cx, -cy]);
    } else throw new Error(`svg : transformation ${name}`);
  }
  return out;
}

// ---------- tracés ----------
const ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
const NUMBER = /[\s,]*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)/iy;
const FLAG = /[\s,]*([01])/y;
// Un arc d'ellipse en courbes de Bézier (la méthode de la norme SVG, annexe B.2.4).
function arc(x1, y1, rx, ry, turn, large, sweep, x2, y2) {
  if (!rx || !ry || (x1 === x2 && y1 === y2)) return [['L', x2, y2]];
  [rx, ry] = [Math.abs(rx), Math.abs(ry)];
  const phi = turn * Math.PI / 180;
  const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
  const [dx, dy] = [(x1 - x2) / 2, (y1 - y2) / 2];
  const [px, py] = [cos * dx + sin * dy, cos * dy - sin * dx];
  const grow = (px / rx) ** 2 + (py / ry) ** 2;
  if (grow > 1) { rx *= Math.sqrt(grow); ry *= Math.sqrt(grow); }
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * py * py - ry * ry * px * px) / (rx * rx * py * py + ry * ry * px * px)));
  const [ux, uy] = [k * rx * py / ry, -k * ry * px / rx];
  const [cx, cy] = [cos * ux - sin * uy + (x1 + x2) / 2, sin * ux + cos * uy + (y1 + y2) / 2];
  const from = Math.atan2((py - uy) / ry, (px - ux) / rx);
  let sweepBy = Math.atan2((-py - uy) / ry, (-px - ux) / rx) - from;
  if (sweep && sweepBy < 0) sweepBy += 2 * Math.PI;
  if (!sweep && sweepBy > 0) sweepBy -= 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(sweepBy) / (Math.PI / 2) - 1e-6));
  const step = sweepBy / n;
  const pull = 4 / 3 * Math.tan(step / 4);
  const at = (c, s) => [cx + rx * cos * c - ry * sin * s, cy + rx * sin * c + ry * cos * s];
  return Array.from({ length: n }, (_, i) => {
    const [a, b] = [from + i * step, from + (i + 1) * step];
    const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
    return ['C', ...at(ca - pull * sa, sa + pull * ca), ...at(cb + pull * sb, sb - pull * cb), ...(i === n - 1 ? [x2, y2] : at(cb, sb))];
  });
}
// Le `d` d'un tracé -> [['M', x, y] | ['L', x, y] | ['C', …6] | ['Z']], en coordonnées absolues.
export function readPath(d) {
  const out = [];
  let [x, y, sx, sy] = [0, 0, 0, 0];
  let [cx, cy, before] = [0, 0, ''];
  let at = 0;
  const read = re => { re.lastIndex = at; const m = re.exec(d); if (!m) throw new Error('svg : tracé illisible'); at = re.lastIndex; return Number(m[1]); };
  const more = () => { NUMBER.lastIndex = at; return NUMBER.test(d); };
  while (at < d.length) {
    if (/[\s,]/.test(d[at])) { at += 1; continue; }
    let letter = d[at];
    if (!Object.hasOwn(ARGS, letter.toUpperCase())) throw new Error('svg : tracé illisible');
    at += 1;
    do {
      const kind = letter.toUpperCase();
      const rel = letter !== kind;
      const v = Array.from({ length: ARGS[kind] }, (_, i) => read(kind === 'A' && (i === 3 || i === 4) ? FLAG : NUMBER));
      const [ox, oy] = rel ? [x, y] : [0, 0];
      const curve = (a, b, c, e, f, g) => { out.push(['C', a, b, c, e, f, g]); [cx, cy, x, y] = [c, e, f, g]; };
      if (kind === 'Z') { out.push(['Z']); [x, y] = [sx, sy]; }
      else if (kind === 'M') { [x, y] = [v[0] + ox, v[1] + oy]; [sx, sy] = [x, y]; out.push(['M', x, y]); letter = rel ? 'l' : 'L'; }
      else if (kind === 'L') { [x, y] = [v[0] + ox, v[1] + oy]; out.push(['L', x, y]); }
      else if (kind === 'H') { x = v[0] + ox; out.push(['L', x, y]); }
      else if (kind === 'V') { y = v[0] + oy; out.push(['L', x, y]); }
      else if (kind === 'C') curve(v[0] + ox, v[1] + oy, v[2] + ox, v[3] + oy, v[4] + ox, v[5] + oy);
      else if (kind === 'S') { const [a, b] = 'CS'.includes(before) && before ? [2 * x - cx, 2 * y - cy] : [x, y]; curve(a, b, v[0] + ox, v[1] + oy, v[2] + ox, v[3] + oy); }
      else if (kind === 'Q' || kind === 'T') {
        const [qx, qy] = kind === 'Q' ? [v[0] + ox, v[1] + oy] : 'QT'.includes(before) && before ? [2 * x - cx, 2 * y - cy] : [x, y];
        const [ex, ey] = kind === 'Q' ? [v[2] + ox, v[3] + oy] : [v[0] + ox, v[1] + oy];
        out.push(['C', x + 2 / 3 * (qx - x), y + 2 / 3 * (qy - y), ex + 2 / 3 * (qx - ex), ey + 2 / 3 * (qy - ey), ex, ey]);
        [cx, cy, x, y] = [qx, qy, ex, ey];
      } else { const [ex, ey] = [v[5] + ox, v[6] + oy]; out.push(...arc(x, y, v[0], v[1], v[2], v[3], v[4], ex, ey)); [x, y] = [ex, ey]; }
      before = kind;
    } while (ARGS[letter.toUpperCase()] && more());
  }
  return out;
}
export const rectPath = (x, y, w, h, r = 0) => {
  r = Math.min(r, w / 2, h / 2);
  if (!(r > 0)) return [['M', x, y], ['L', x + w, y], ['L', x + w, y + h], ['L', x, y + h], ['Z']];
  const c = r * 0.44771525;
  return [['M', x + r, y], ['L', x + w - r, y], ['C', x + w - c, y, x + w, y + c, x + w, y + r], ['L', x + w, y + h - r], ['C', x + w, y + h - c, x + w - c, y + h, x + w - r, y + h],
    ['L', x + r, y + h], ['C', x + c, y + h, x, y + h - c, x, y + h - r], ['L', x, y + r], ['C', x, y + c, x + c, y, x + r, y], ['Z']];
};
const v = (node, name) => { const n = Number(node.attrs[name] ?? 0); if (!Number.isFinite(n)) throw new Error(`svg : ${name}`); return n; };
export { v as value };
// Le tracé d'une forme, ou null si ce nœud n'en est pas une.
export function outlineOf(node) {
  if (node.tag === 'path') return readPath(node.attrs.d ?? '');
  if (node.tag === 'rect') return rectPath(v(node, 'x'), v(node, 'y'), Math.max(0, v(node, 'width')), Math.max(0, v(node, 'height')), v(node, 'rx'));
  if (node.tag === 'line') return [['M', v(node, 'x1'), v(node, 'y1')], ['L', v(node, 'x2'), v(node, 'y2')]];
  if (node.tag === 'circle' || node.tag === 'ellipse') {
    const [cx, cy] = [v(node, 'cx'), v(node, 'cy')];
    const [rx, ry] = node.tag === 'circle' ? [v(node, 'r'), v(node, 'r')] : [v(node, 'rx'), v(node, 'ry')];
    return [['M', cx - rx, cy], ...arc(cx - rx, cy, rx, ry, 0, 1, 1, cx + rx, cy), ...arc(cx + rx, cy, rx, ry, 0, 1, 1, cx - rx, cy), ['Z']];
  }
  return null;
}
