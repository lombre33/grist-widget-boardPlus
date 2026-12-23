// N'importe quel SVG en éléments modifiables : formes reconnues à leur tracé, flèches rattachées aux formes, textes, images. Les lettres dessinées et les dessins trop libres restent de
// petites images, refaites ici de leur seule géométrie : rien du fichier (script, adresse, police) ne passe. Une illustration entière rend null : elle se pose en image.
import { penFrom } from '../geometry.js';
import { newKey, normalize } from '../model.js';
import { nearestColor } from '../excalidraw.js';
import { estimate, LINE, wrap } from '../textfit.js';
import { base64, groupUp, label, MOST, paintOf, Tally, utf8, widest } from './common.js';
import { boxAround, corners, shapeOf } from './svg-shapes.js';
import { flatten } from './svg-tree.js';
import { boldBlocks, decodeLetters, sizeOfLetters } from './svg-letters.js';

export const isSvg = text => /<svg[\s>]/.test(text.slice(0, 5000));
const R = v => Math.round(v * 100) / 100;
const around = boxes => { const b = boxAround(boxes.flatMap(o => [[o.x, o.y], [o.x + o.w, o.y + o.h]])); return b; };
const holds = (a, b, slack = 1) => b.x >= a.x - slack && b.y >= a.y - slack && b.x + b.w <= a.x + a.w + slack && b.y + b.h <= a.y + a.h + slack;
const has = (a, [x, y]) => x >= a.x && y >= a.y && x <= a.x + a.w && y <= a.y + a.h;
const dark = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)); return r * 0.3 + g * 0.59 + b * 0.11 < 110; };
const mid = b => [b.x + b.w / 2, b.y + b.h / 2];
const apart = (a, b) => [Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w), Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h)];
const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
const pack = m => ({ d: m.subs.map(s => s.d).join(''), fill: m.fill, stroke: m.stroke, width: m.width, opacity: m.opacity });
// Le dessin de quelques tracés, seul dans son fichier : que des chemins réécrits et des couleurs en #rrggbb.
function drawing(parts, b) {
  const paths = parts.map(p => `<path d="${p.d}" fill="${p.fill || 'none'}" fill-rule="${p.rule ?? 'nonzero'}"${p.stroke ? ` stroke="${p.stroke}" stroke-width="${R(p.width)}"` : ''}${p.opacity < 1 ? ` opacity="${R(p.opacity)}"` : ''}/>`).join('');
  return `data:image/svg+xml;base64,${base64(utf8(`<svg xmlns="http://www.w3.org/2000/svg" width="${R(b.w)}" height="${R(b.h)}" viewBox="${R(b.x)} ${R(b.y)} ${R(b.w)} ${R(b.h)}">${paths}</svg>`))}`;
}
const grown = (b, by) => ({ x: b.x - by, y: b.y - by, w: b.w + 2 * by, h: b.h + 2 * by });

// 1. Ranger les marques : formes, traits, textes, images, lettres dessinées, dessins libres.
function sort(marks) {
  const [shapes, strokes, texts, images, letters, art] = [[], [], [], [], [], []];
  // Une suite de `use` remplis sans bord, dont la plupart n'ont pas une forme simple : des lettres.
  const known = marks.map(m => (m.k === 'path' && m.subs.length === 1 && (m.subs[0].closed || m.fill) ? shapeOf(m.subs[0]) : null));
  const letter = new Set();
  for (let i = 0; i < marks.length;) {
    let j = i;
    const run = [];
    for (; j < marks.length && (marks[j].k === 'gap' || (marks[j].k === 'path' && ((marks[j].glyph && marks[j].fill && !marks[j].stroke) || (!marks[j].fill && !marks[j].stroke)))); j++) if (marks[j].fill) run.push(j);
    if (run.length && run.filter(k => !known[k]).length >= run.length * 0.3 && run.every(k => around(marks[k].subs.map(s => boxAround(s.pts))).h < 200)) for (const k of run) letter.add(k);
    i = Math.max(j, i + 1);
  }
  marks.forEach((m, z) => {
    if (m.k === 'text') texts.push({ ...m, z });
    else if (m.k === 'image') images.push({ ...m, z });
    if (m.k !== 'path' || !(m.fill || m.stroke)) return;
    const box = around(m.subs.map(s => boxAround(s.pts)));
    if (letter.has(z)) { letters.push({ ...pack(m), sign: m.glyph, origin: m.origin, box, z }); return; }
    const paint = { fill: m.fill, stroke: m.stroke, width: m.width, dash: m.dash, opacity: m.opacity, clear: m.clear, z };
    if (known[z]) { shapes.push({ ...known[z], ...paint, box: { x: known[z].x, y: known[z].y, w: known[z].w, h: known[z].h } }); return; }
    if (!m.fill) { for (const s of m.subs) { const simple = s.closed ? shapeOf(s) : null; if (simple) shapes.push({ ...simple, ...paint, box: boxAround(s.pts) }); else strokes.push({ ...paint, pts: s.pts, nodes: s.nodes, curved: s.curved, closed: s.closed, start: m.start, end: m.end, box: boxAround(s.pts) }); } return; }
    // Un trait plein plat (deux points) n'a pas de surface : c'est une ligne.
    if (m.stroke && m.subs.every(s => corners(s.nodes, false).length === 2 && !s.curved)) { for (const s of m.subs) strokes.push({ ...paint, pts: s.pts, nodes: s.nodes, curved: false, start: m.start, end: m.end, box: boxAround(s.pts) }); return; }
    art.push({ ...pack(m), box, z, pts: m.subs[0].pts });
  });
  return { shapes, strokes, texts, images, letters, art };
}

// Un contour tracé en plusieurs traits (Lucid dessine ainsi un cadre en pointillés, côté par côté) redevient une forme : des bouts qui se touchent deux à deux, jusqu'à revenir au départ.
function loops(d) {
  const open = d.strokes.filter(s => !s.closed && !s.start && !s.end);
  if (open.length < 2 || open.length > 3000) return;
  const ends = open.flatMap((s, i) => [{ i, s, p: s.pts[0] }, { i, s, p: s.pts.at(-1) }]);
  const cell = p => [Math.round(p[0] / 4), Math.round(p[1] / 4)];
  const grid = new Map();
  for (const e of ends) { const k = cell(e.p).join(); grid.set(k, [...(grid.get(k) ?? []), e]); }
  const mate = e => { const [x, y] = cell(e.p); const near = [-1, 0, 1].flatMap(a => [-1, 0, 1].flatMap(b => grid.get(`${x + a},${y + b}`) ?? [])).filter(o => o !== e && far(o.p, e.p) < Math.max(1, e.s.width * 1.2) && o.s.stroke === e.s.stroke && Math.abs(o.s.width - e.s.width) < 0.1); return near.length === 1 && near[0].i !== e.i ? near[0] : null; };
  const seen = new Set();
  open.forEach((s, i) => {
    if (seen.has(i)) return;
    const chain = [];
    let pts = [];
    let [at, tail] = [i, ends[2 * i + 1]];
    while (tail && !chain.includes(at)) { chain.push(at); const run = open[at].pts; pts = pts.concat(tail === ends[2 * at + 1] ? run : [...run].reverse()); const next = mate(tail); if (!next) { tail = null; break; } at = next.i; tail = next === ends[2 * at] ? ends[2 * at + 1] : ends[2 * at]; }
    if (!tail || at !== i || chain.length < 2) return;
    const curved = chain.some(k => open[k].curved);
    const simple = shapeOf({ pts, nodes: pts, curved, closed: true });
    if (!simple) return;
    for (const k of chain) seen.add(k);
    d.shapes.push({ ...simple, fill: '', stroke: s.stroke, width: s.width, dash: chain.some(k => open[k].dash), opacity: s.opacity, z: Math.min(...chain.map(k => open[k].z)), box: boxAround(pts) });
  });
  d.strokes = d.strokes.filter(s => !open.includes(s) || !seen.has(open.indexOf(s)));
}

// 2. Les pointes : une petite forme pleine au bout d'un trait en devient l'embout.
function heads(d) {
  const small = m => m.fill && Math.max(m.box.w, m.box.h) <= 30;
  const used = new Set();
  const spots = [...d.shapes, ...d.art].filter(small);
  const turns = d.strokes.filter(s => s.nodes.length === 3 && !s.curved && !s.closed && Math.max(s.box.w, s.box.h) <= 30);
  for (const s of d.strokes) {
    if (s.closed || used.has(s)) continue;
    const long = Math.max(s.box.w, s.box.h);
    s.p = [s.pts[0], s.pts.at(-1)];
    s.caps = [s.start ? 'triangle' : 'none', s.end ? 'triangle' : 'none'];
    [0, 1].forEach(i => {
      const p = s.p[i];
      const from = i ? s.pts.findLast(q => far(q, p) > 1) ?? s.p[0] : s.pts.find(q => far(q, p) > 1) ?? s.p[1];
      const [ux, uy] = [(p[0] - from[0]) / (far(p, from) || 1), (p[1] - from[1]) / (far(p, from) || 1)];
      const ahead = q => (q[0] - p[0]) * ux + (q[1] - p[1]) * uy;
      const reach = Math.max(3, s.width * 1.5);
      const open = turns.find(t => t !== s && !used.has(t) && far(t.nodes[1], p) < reach);
      if (open && long > 8) { used.add(open); s.caps[i] = 'arrow'; return; }
      const head = spots.filter(h => !used.has(h) && has(grown(h.box, reach), p) && Math.max(h.box.w, h.box.h) <= Math.max(14, s.width * 9) && Math.max(h.box.w, h.box.h) < long * 1.5).sort((a, b) => far(mid(a.box), p) - far(mid(b.box), p))[0];
      if (!head) return;
      used.add(head);
      const size = Math.max(head.box.w, head.box.h);
      // Un bout plus petit que cela n'est que la coupe du trait.
      if (size > Math.max(5, s.width * 3)) s.caps[i] = head.shape === 'ellipse' || head.shape === 'rect' || head.shape === 'diamond' ? 'dot' : 'triangle';
      const tip = Math.max(0, ...(head.pts ?? [[head.x, head.y], [head.x + head.w, head.y], [head.x, head.y + head.h], [head.x + head.w, head.y + head.h]]).map(ahead));
      s.p[i] = [p[0] + ux * tip, p[1] + uy * tip];
    });
  }
  for (const k of ['shapes', 'strokes', 'art']) d[k] = d[k].filter(m => !used.has(m));
}

// 3. Une forme écrite deux fois (son fond, puis son bord) n'en fait qu'une ; le fond de la page s'en va.
function tidyShapes(d, page) {
  const out = [];
  for (const s of d.shapes) {
    if (s.fill && !s.stroke && s.box.w >= page.w * 0.95 && s.box.h >= page.h * 0.95 && !out.length && !dark(s.fill)) continue; // un fond sombre reste : ce qu'il porte est écrit en clair
    const twin = out.findLast(o => o.shape === s.shape && Math.abs(o.x - s.x) < 1.5 && Math.abs(o.y - s.y) < 1.5 && Math.abs(o.w - s.w) < 3 && Math.abs(o.h - s.h) < 3);
    if (twin && !(twin.fill && s.fill)) { twin.fill ||= s.fill; if (s.stroke && !twin.stroke) Object.assign(twin, { stroke: s.stroke, width: s.width, dash: s.dash }); continue; }
    out.push(s);
  }
  // Une forme transparente posée sur d'autres passe dessous : la nôtre est opaque.
  for (const s of out) if (s.clear && s.fill) s.z = Math.min(s.z, ...out.filter(o => o !== s && holds(s, o)).map(o => o.z - 0.5));
  d.shapes = out;
}

// Les lignes d'un même paragraphe, écrites l'une sous l'autre.
function paragraphs(texts) {
  const out = [];
  for (const t of texts) {
    const step = t.size * 1.75;
    const last = out.at(-1);
    if (last && !t.turn && !last.turn && !t.middle && !last.middle && last.anchor === t.anchor && Math.abs(last.x - t.x) < 1 && Math.abs(last.size - t.size) < 0.5 && last.color === t.color && last.bold === t.bold && t.y > last.last && t.y - last.last < step) { last.text += `\n${t.text}`; last.last = t.y + (t.text.split('\n').length - 1) * t.size * LINE; } else out.push({ ...t, last: t.y + (t.text.split('\n').length - 1) * t.size * LINE });
  }
  for (const t of out) {
    const w = widest(t.text, t.size, t.bold);
    const h = t.text.split('\n').length * t.size * LINE;
    t.box = { x: t.x - (t.anchor === 'center' ? w / 2 : t.anchor === 'right' ? w : 0), y: t.middle ? t.y - h / 2 : t.y - t.size, w, h };
  }
  return out;
}
// Des morceaux proches réunis : [{ parts, box, z }].
function clusters(parts, near) {
  const out = [];
  for (const p of parts) {
    const touching = out.filter(c => { const [dx, dy] = apart(c.box, p.box); const [gx, gy] = near(c, p); return dx <= gx && dy <= gy; });
    const c = { parts: [...touching.flatMap(t => t.parts), p], box: around([...touching.map(t => t.box), p.box]), z: Math.min(p.z, ...touching.map(t => t.z)) };
    for (const t of touching) out.splice(out.indexOf(t), 1);
    out.push(c);
  }
  return out.map(c => ({ ...c, parts: c.parts.sort((a, b) => a.z - b.z) }));
}

// Les couleurs : exactes quand le tableau sait les rendre, sinon la paire la plus proche de sa palette.
function dress(s) {
  const paint = paintOf(s.fill, s.stroke);
  const { fill } = paint;
  // Un fond pâle bordé d'une vraie couleur : la paire de la palette, bord compris.
  const pair = fill === 'soft' && s.stroke && nearestColor(s.stroke) !== 'gray';
  const color = pair && nearestColor(s.fill) === 'gray' ? nearestColor(s.stroke) : paint.color;
  const width = s.stroke ? Math.max(1, Math.min(12, Math.round(s.width * 2) / 2)) : 0;
  const own = !s.fill || fill === 'paper' ? s.stroke : !pair ? s.fill : '';
  return { color, style: { fill: fill === 'paper' && s.fill !== '#ffffff' && !s.stroke ? 'soft' : fill, width, dash: Boolean(s.dash && width), ...(own || s.fill ? { paint: own || (s.fill && !s.stroke ? s.fill : undefined) } : {}), ...(s.opacity < 0.99 ? { opacity: s.opacity } : {}) } };
}
const SIDES = b => ({ n: [b.x + b.w / 2, b.y], e: [b.x + b.w, b.y + b.h / 2], s: [b.x + b.w / 2, b.y + b.h], w: [b.x, b.y + b.h / 2] });
const edgeOf = (b, [x, y]) => { const inside = has(b, [x, y]); const d = { w: Math.abs(x - b.x), e: Math.abs(x - b.x - b.w), n: Math.abs(y - b.y), s: Math.abs(y - b.y - b.h) }; const side = Object.keys(d).sort((a, c) => d[a] - d[c])[0]; return { side, d: inside ? d[side] : Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), Math.max(b.y - y, 0, y - b.y - b.h)) }; };
const REACH = 12;

// `words` : les textes d'un autre export du même dessin (le CSV ou le JSON de Lucid), pour relire les lettres dessinées. Rend { elements, images, ignored, letters }, ou null.
export function readSvg(source, { words = [] } = {}) {
  const flat = flatten(source);
  if (!flat) return null;
  const tally = new Tally();
  tally.skip('images', flat.outside);
  const d = sort(flat.marks);
  const every = [...d.shapes, ...d.strokes, ...d.images, ...d.letters, ...d.art].map(m => m.box);
  if (!every.length && !d.texts.length) return null;
  loops(d);
  heads(d);
  tidyShapes(d, around(every.length ? every : [{ x: 0, y: 0, w: 1, h: 1 }]));
  const texts = paragraphs(d.texts);
  const drawn = d.shapes.length + d.strokes.length + texts.length;
  // Une illustration, un logo, une icône : mieux vaut l'image entière que cent morceaux.
  if (drawn + (d.letters.length ? 1 : 0) + d.images.length < 2 || d.art.length > drawn * 1.5) return null;

  const made = []; // { el, z }
  const images = [];
  const put = (el, z) => { const full = normalize({ key: newKey(), ...el }); made.push({ el: full, z }); return full; };
  for (const s of d.shapes) {
    const { color, style } = dress(s);
    const round = s.radius && (s.shape === 'round' || s.shape === 'rect') ? { radius: R(s.radius) } : {};
    s.group = '';
    s.el = put({ type: 'shape', x: s.x, y: s.y, w: s.w, h: s.h, rot: s.rot ?? 0, color, style: { ...style, ...round, shape: s.shape } }, s.z);
  }
  const area = s => s.w * s.h;
  const leaf = b => { const over = d.shapes.filter(s => has(s, mid(b)) && s.w >= b.w * 0.7 && s.h >= b.h * 0.7).sort((a, c) => area(a) - area(c))[0]; return over && !d.shapes.some(o => o !== over && area(o) > 60 && holds(over, o, 0.5) && area(o) < area(over) * 0.9) ? over : null; };
  // Les lettres dessinées, réunies par forme ou de proche en proche, puis relues si l'on a les mots.
  const owned = new Map();
  const free = [];
  for (const l of d.letters) { const s = leaf(l.box); if (s) owned.set(s, [...(owned.get(s) ?? []), l]); else free.push(l); }
  const blocks = [...[...owned].map(([shape, parts]) => ({ shape, parts, box: around(parts.map(p => p.box)), z: parts[0].z })), ...clusters(free, (c, p) => { const h = Math.max(p.box.h, Math.min(20, c.box.h)); return [h * 0.9, h * 0.8]; })];
  const read = decodeLetters(blocks, words);
  const bold = boldBlocks(blocks, read);
  let left = 0;
  blocks.forEach((b, i) => {
    if (read[i]) { texts.push({ text: read[i], box: b.box, size: sizeOfLetters(b.parts, read[i]), bold: bold[i], color: b.parts[0].fill, anchor: b.shape ? 'center' : 'left', opacity: 1, z: b.z, shape: b.shape, turn: 0 }); return; }
    left += 1;
    const box = grown(b.box, 1);
    const key = newKey();
    images.push({ key, data: drawing(b.parts, box) });
    if (b.shape) b.shape.group ||= newKey();
    put({ type: 'image', ...box, group: b.shape?.group ?? '', style: { image: key, radius: 0 } }, b.z);
  });
  for (const c of clusters(d.art, () => [2, 2])) {
    const box = grown(c.box, Math.max(1, ...c.parts.map(p => (p.stroke ? p.width : 0))));
    const key = newKey();
    images.push({ key, data: drawing(c.parts, box) });
    put({ type: 'image', ...box, style: { image: key, radius: 0 } }, c.z);
  }
  for (const i of d.images) { const key = newKey(); images.push({ key, data: i.data }); put({ type: 'image', ...i.box, style: { image: key, radius: 0 } }, i.z); }

  // Les traits, rattachés aux formes qu'ils touchent.
  const lines = [];
  for (const s of d.strokes) {
    const { color } = paintOf('', s.stroke);
    const style = { width: Math.max(1, Math.min(12, Math.round(s.width * 2) / 2)), dash: s.dash, paint: s.stroke, ...(s.opacity < 0.99 ? { opacity: s.opacity } : {}) };
    // Une courbe toute droite est une droite, même avec un petit pont là où elle en croise une autre.
    const [o, e] = [s.pts[0], s.pts.at(-1)];
    const flat = s.curved && s.pts.every(k => Math.abs((e[0] - o[0]) * (o[1] - k[1]) - (o[0] - k[0]) * (e[1] - o[1])) < Math.max(1, Math.min(6, far(o, e) * 0.03)) * far(o, e));
    const curved = s.curved && !flat;
    const turns = flat ? 2 : corners(s.nodes, false).length;
    const [p, q] = s.p ?? [];
    const pointed = s.caps?.some(c => c !== 'none');
    const touch = pt => d.shapes.map(o => ({ o, ...edgeOf(o, pt) })).filter(t => t.d <= REACH && t.o.w > 6 && t.o.h > 6).sort((a, b) => a.d - b.d || area(a.o) - area(b.o))[0] ?? null;
    let ends = s.p ? [touch(p), touch(q)] : [null, null];
    if (ends[0] && ends[0].o === ends[1]?.o) ends = pointed ? [null, ends[1]] : [null, null];
    if (!pointed && !(ends[0] && ends[1])) ends = [null, null];
    const tied = ends.some(Boolean);
    if (s.closed || (!tied && !pointed && (turns > 2 || curved))) { const pen = penFrom(s.closed ? [...s.pts, s.pts[0]] : s.pts); put({ type: 'pen', color, x: pen.x, y: pen.y, w: pen.w, h: pen.h, style: { ...style, pts: pen.pts, pw: pen.w, ph: pen.h } }, s.z); continue; }
    const straight = turns === 2 && !curved;
    // Des coudes adoucis par de petits arcs restent des coudes : tous ses longs segments sont droits, à l'équerre.
    const square = s.nodes.slice(1).every((n, i) => { const [dx, dy] = [Math.abs(n[0] - s.nodes[i][0]), Math.abs(n[1] - s.nodes[i][1])]; return Math.min(dx, dy) < 1 || Math.hypot(dx, dy) < 26; });
    const [a, b] = ends;
    const el = put({ type: 'line', w: 0, h: 0, color, from: a?.o.el.key ?? '', to: b?.o.el.key ?? '', style: { ...style, route: straight ? 'straight' : curved && !square ? 'curve' : 'elbow', start: s.caps[0], end: s.caps[1], s1: a?.side, s2: b?.side, p1: p, p2: q } }, s.z);
    lines.push({ el, at: made.length - 1, pts: s.pts, tied });
  }

  // Les textes : dans leur forme, au milieu de leur flèche, ou seuls.
  const inside = new Map();
  const near = (l, c) => Math.min(...l.pts.slice(1).map((e, i) => { const o = l.pts[i]; const n = (e[0] - o[0]) ** 2 + (e[1] - o[1]) ** 2 || 1; const k = Math.max(0, Math.min(1, ((c[0] - o[0]) * (e[0] - o[0]) + (c[1] - o[1]) * (e[1] - o[1])) / n)); return far(c, [o[0] + k * (e[0] - o[0]), o[1] + k * (e[1] - o[1])]); }));
  for (const t of texts) {
    const s = t.turn ? null : t.shape ?? leaf(t.box);
    // Un petit fond blanc posé sur une flèche n'est que le support de son étiquette.
    const patch = s && !s.stroke && !dark(s.fill) && s.w < t.box.w + 40 && s.h < t.box.h + 24 && !lines.some(l => [l.el.from, l.el.to].includes(s.el.key)) && lines.some(l => l.tied && near(l, mid(s)) < 6) && !inside.has(s);
    if (patch) made.splice(made.findIndex(m => m?.el === s.el), 1, null);
    if (s && !patch) { inside.set(s, [...(inside.get(s) ?? []), t]); continue; }
    const c = mid(t.box);
    const line = t.turn ? null : lines.filter(l => l.tied && !made[l.at].el.text).map(l => ({ l, d: near(l, c) })).sort((a, b) => a.d - b.d)[0];
    const letters = { size: Math.max(4, R(t.size)), bold: t.bold, italic: t.italic, ink: t.color || undefined };
    if (line && line.d < t.size * 1.2 && t.box.w < 260) { const m = made[line.l.at]; m.el = normalize({ ...m.el, text: t.text.replace(/\n/g, ' '), style: { ...m.el.style, ...letters } }); continue; }
    const el = label(t.text, { x: t.anchor === 'center' ? t.box.x + t.box.w / 2 : t.anchor === 'right' ? t.box.x + t.box.w : t.box.x, y: t.box.y, size: letters.size, align: t.anchor, color: nearestColor(t.color || '#1d2228'), rot: 0, max: Math.max(600, t.box.w * 1.3), style: { ...letters, ...(t.opacity < 0.99 ? { opacity: t.opacity } : {}) } });
    // Un texte tourné : il pivote autour de son point d'attache.
    if (t.turn) { const r = t.turn * Math.PI / 180; const [hx, hy] = [t.box.x + t.box.w / 2 - t.x, t.box.y + t.box.h / 2 - t.y]; el.x = t.x + hx * Math.cos(r) - hy * Math.sin(r) - el.w / 2; el.y = t.y + hx * Math.sin(r) + hy * Math.cos(r) - el.h / 2; el.rot = t.turn; }
    put(el, t.z);
  }
  for (const [s, list] of inside) {
    const m = made.find(o => o?.el === s.el);
    const [first] = list;
    const box = around(list.map(t => t.box));
    const off = mid(box)[0] - mid(s)[0];
    const align = list.every(t => t.anchor === 'center') || Math.abs(off) < s.w * 0.06 ? 'center' : off < 0 ? 'left' : 'right';
    const text = list.sort((a, b) => (Math.abs(a.box.y - b.box.y) < a.size / 2 ? a.box.x - b.box.x : a.box.y - b.box.y)).map((t, i) => (i && Math.abs(t.box.y - list[i - 1].box.y) < t.size / 2 ? ' ' : i ? '\n' : '') + t.text).join('');
    // Le texte garde son corps, réduit au besoin pour tenir dans la forme : nos marges ne sont pas celles du fichier.
    let size = Math.max(4, R(first.size));
    while (size > 6 && wrap(text, Math.max(10, s.w - 16), size, estimate, first.bold).length * size * LINE > s.h) size -= 0.5;
    m.el = normalize({ ...m.el, text, style: { ...m.el.style, size, bold: first.bold, italic: first.italic, align, ink: first.color || undefined } });
  }
  for (const s of d.shapes) if (s.group) { const m = made.find(o => o?.el.key === s.el.key); if (m) m.el = { ...m.el, group: s.group }; }
  const elements = groupUp(made.filter(Boolean).sort((a, b) => a.z - b.z).map((m, i) => ({ ...m.el, z: i + 1 })));
  tally.skip('rest', Math.max(0, elements.length - MOST));
  return { elements: elements.slice(0, MOST), images, ignored: tally.ignored, letters: left, spelled: read.filter(Boolean).length };
}
