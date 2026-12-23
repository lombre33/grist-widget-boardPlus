// Traduire le SVG que l'app écrit (js/core/svg.js) en une page de PDF : traits, aplats, dégradés, transparences et textes y restent des tracés et des lettres, nets à toute taille. Ce qu'un PDF ne sait pas
// dire (une ombre floue, une image retouchée, un signe qu'aucune police incluse ne porte) est posé en image, à sa place, et le texte y reste sélectionnable.
import { baseFace, blankFace } from './pdf-fonts.js';
import { num } from './pdf.js';
import { ONE, apply, invert, outlineOf, readSvg, scaleOf, times, transformOf, value } from './svg-read.js';

const SHARP = 300 / 72; // points d'image par point de page, pour ce qui passe en image
const LIMIT = 3000; // le plus grand côté d'une de ces images
const INHERITED = ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'fill-opacity', 'stroke-opacity', 'fill-rule', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-anchor', 'text-decoration'];
const KNOWN = new Set(['svg', 'g', 'rect', 'path', 'circle', 'ellipse', 'line', 'text', 'tspan', 'image', 'defs']);
const escape = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const target = s => /^url\(#([\w-]+)\)$/.exec(s ?? '')?.[1] ?? null;
const rgb = hex => { const m = /^#([0-9a-f]{6})$/i.exec(hex); if (!m) throw new Error(`svg : couleur ${hex}`); return [0, 2, 4].map(i => num(parseInt(m[1].slice(i, i + 2), 16) / 255)).join(' '); };
const flat = path => path.map(([k, ...p]) => `${p.map(num).join(' ')}${p.length ? ' ' : ''}${{ M: 'm', L: 'l', C: 'c', Z: 'h' }[k]}`).join('\n');
const matrix = m => `${m.map(v => num2(v)).join(' ')}`;
const num2 = v => { const s = v.toFixed(6).replace(/\.?0+$/, ''); return s === '-0' ? '0' : s; };
const linesOf = node => [{ node, text: node.children.filter(c => typeof c === 'string').join('') }, ...node.children.filter(c => c.tag === 'tspan').map(c => ({ node: c, text: c.children.join('') }))].map(l => ({ x: value(l.node, 'x'), y: value(l.node, 'y'), text: l.text.replace(/\s+/g, ' ').trim() })).filter(l => l.text);

// tools : {
//   measure(texte, taille, gras, police) -> largeur à l'écran ; `police` est la valeur de font-family
//   face(police, gras, italique) -> une police (pdf-fonts.js) qui a la même allure, ou null : le texte passe alors en image
//   raster(svg, largeur, hauteur) -> { w, h, rgb, alpha } ; picture(adresse data:) -> { w, h, jpeg } ou { w, h, rgb, alpha } }
export async function drawPage(pdf, svg, { scale, links = [], tools }) {
  const root = readSvg(svg);
  const [vx, vy, vw, vh] = String(root.attrs.viewBox).split(' ').map(Number);
  const page = [scale, 0, 0, -scale, -vx * scale, (vy + vh) * scale]; // du dessin (y vers le bas) aux points de la page (y vers le haut)
  const defs = new Map();
  const collect = node => { for (const c of node.children ?? []) if (c.attrs) { if (c.attrs.id) defs.set(c.attrs.id, c); collect(c); } };
  root.children.filter(c => c.tag === 'defs').forEach(collect);
  const defsText = root.children.filter(c => c.tag === 'defs').map(d => svg.slice(d.start, d.end)).join('');
  const defOf = ref => { const id = target(ref); const d = defs.get(id); if (!d) throw new Error(`svg : ${ref} introuvable`); return d; };

  // Un flux de dessin et ce qu'il emploie. `m` va de l'espace en cours à celui du flux ; `full`, à la page.
  const fresh = () => ({ out: [], names: { Font: new Map(), XObject: new Map(), ExtGState: new Map(), Pattern: new Map() } });
  const use = (s, kind, ref) => { const names = s.names[kind]; if (!names.has(ref)) names.set(ref, `${kind[0]}${names.size}`); return `/${names.get(ref)}`; };
  const resources = s => Object.entries(s.names).filter(([, m]) => m.size).map(([kind, m]) => `/${kind} << ${[...m].map(([ref, name]) => `/${name} ${ref} 0 R`).join(' ')} >>`).join(' ');
  const alpha = (s, fill, stroke) => { if (fill < 1 || stroke < 1) s.out.push(`${use(s, 'ExtGState', pdf.once(`gs:${fill}:${stroke}`, () => pdf.add(`<< /Type /ExtGState /ca ${num(fill)} /CA ${num(stroke)} >>`)))} gs`); };
  function shade(s, ref, m) {
    const g = defOf(ref);
    if (g.tag !== 'linearGradient') throw new Error(`svg : ${g.tag}`);
    const [from, to] = g.children.map(c => rgb(c.attrs['stop-color']));
    const axis = ['x1', 'y1', 'x2', 'y2'].map(k => num(value(g, k))).join(' ');
    return use(s, 'Pattern', pdf.add(`<< /Type /Pattern /PatternType 2 /Matrix [${matrix(m)}] /Shading << /ShadingType 2 /ColorSpace /DeviceRGB /Coords [${axis}] /Extend [true true] /Function << /FunctionType 2 /Domain [0 1] /N 1 /C0 [${from}] /C1 [${to}] >> >> >>`));
  }
  const paint = (s, color, m, stroke) => (target(color) ? `/Pattern ${stroke ? 'CS' : 'cs'} ${shade(s, color, m)} ${stroke ? 'SCN' : 'scn'}` : `${rgb(color)} ${stroke ? 'RG' : 'rg'}`);

  function shape(s, node, look, m) {
    const path = outlineOf(node);
    const fill = look.fill !== 'none' && node.tag !== 'line';
    const width = Number(look['stroke-width'] ?? 1);
    const stroke = Boolean(look.stroke) && look.stroke !== 'none' && width > 0;
    if (!path.length || (!fill && !stroke)) return;
    s.out.push('q');
    alpha(s, Number(look['fill-opacity'] ?? 1), Number(look['stroke-opacity'] ?? 1));
    if (fill) s.out.push(paint(s, look.fill ?? '#000000', m, false));
    if (stroke) s.out.push(paint(s, look.stroke, m, true), `${num(width)} w ${{ round: 1, square: 2 }[look['stroke-linecap']] ?? 0} J ${{ round: 1, bevel: 2 }[look['stroke-linejoin']] ?? 0} j`, look['stroke-dasharray'] ? `[${look['stroke-dasharray'].split(/[\s,]+/).map(Number).map(num).join(' ')}] 0 d` : '');
    const odd = look['fill-rule'] === 'evenodd' ? '*' : '';
    s.out.push(flat(path), fill && stroke ? `B${odd}` : fill ? `f${odd}` : 'S', 'Q');
  }
  // Une image posée dans une boîte de l'espace en cours, son haut en haut.
  const stamp = (s, ref, x, y, w, h) => s.out.push(`q ${[w, 0, 0, -h, x, y + h].map(num2).join(' ')} cm ${use(s, 'XObject', ref)} Do Q`);
  // Ce morceau de SVG dessiné en image, posé à sa place.
  async function stick(s, inner, look, box, m, sharp = SHARP) {
    const wide = Math.max(box.w, box.h, 0.01);
    const k = Math.min(LIMIT / wide, Math.max(0.05, scaleOf(m) * sharp));
    const [w, h] = [Math.max(1, Math.ceil(box.w * k)), Math.max(1, Math.ceil(box.h * k))];
    const style = INHERITED.filter(a => look[a] !== undefined).map(a => ` ${a}="${escape(look[a])}"`).join('');
    const text = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[box.x, box.y, w / k, h / k].map(num2).join(' ')}" width="${w}" height="${h}">${defsText}<g${style}>${inner}</g></svg>`;
    const ref = await pdf.once(`raster:${text}`, async () => { const found = await tools.raster(text, w, h); return found ? pdf.image(found) : null; });
    if (ref) stamp(s, ref, box.x, box.y, w / k, h / k);
  }

  async function text(s, node, look, full) {
    const size = Number(look['font-size'] ?? 16);
    const [bold, italic, family] = [Number(look['font-weight'] ?? 400) >= 600, look['font-style'] === 'italic', look['font-family'] ?? ''];
    const face = tools.face(family, bold, italic, (b, i) => baseFace(pdf, b, i));
    for (const line of linesOf(node)) {
      const width = tools.measure(line.text, size, bold, family);
      if (!(width > 0)) continue;
      const x = line.x - (look['text-anchor'] === 'middle' ? width / 2 : look['text-anchor'] === 'end' ? width : 0);
      const code = face?.encode(line.text) ?? null;
      if (code?.width) s.out.push('q', `${rgb(look.fill ?? '#000000')} rg`, `BT ${use(s, 'Font', face.ref)} ${num(size)} Tf ${num(width / (code.width * size) * 100)} Tz 1 0 ${num(face.skew)} -1 ${num(x)} ${num(line.y)} Tm <${code.hex}> Tj ET Q`);
      else {
        const pad = size * 0.4;
        await stick(s, `<text x="${num2(line.x)}" y="${num2(line.y)}">${escape(line.text)}</text>`, { ...look, 'text-decoration': 'none' }, { x: x - pad, y: line.y - size * 1.15, w: width + 2 * pad, h: size * 1.6 }, full);
        const letters = [...line.text].length;
        s.out.push(`BT 3 Tr ${num(width / (letters * size) * 100)} Tz 1 0 0 -1 ${num(x)} ${num(line.y)} Tm`, ...blankFace(pdf).encode(line.text).map(b => `${use(s, 'Font', b.ref)} ${num(size)} Tf <${b.hex}> Tj`), 'ET 0 Tr');
      }
      if (/underline/.test(look['text-decoration'] ?? '')) s.out.push(`q ${rgb(look.fill ?? '#000000')} rg ${[x, line.y + size * 0.1, width, Math.max(0.5, size * 0.06)].map(num).join(' ')} re f Q`);
      if (/line-through/.test(look['text-decoration'] ?? '')) s.out.push(`q ${rgb(look.fill ?? '#000000')} rg ${[x, line.y - size * 0.32, width, Math.max(0.5, size * 0.06)].map(num).join(' ')} re f Q`);
    }
  }
  async function image(s, node, look, m) {
    const [x, y, w, h] = ['x', 'y', 'width', 'height'].map(k => value(node, k));
    if (!(w > 0 && h > 0)) return;
    const { href, filter, preserveAspectRatio: fit = 'xMidYMid meet' } = node.attrs;
    if (!/^data:image\//.test(href ?? '')) throw new Error('svg : image');
    if (filter) { await stick(s, svg.slice(node.start, node.end), {}, { x, y, w, h }, m, 200 / 72); return; }
    const found = await pdf.once(`size:${href}`, async () => { const p = await tools.picture(href); return p && { ref: await pdf.image(p), w: p.w, h: p.h }; });
    if (!found) return;
    if (fit === 'none') { stamp(s, found.ref, x, y, w, h); return; }
    const [place, how] = fit.split(' ');
    const k = Math[how === 'slice' ? 'max' : 'min'](w / found.w, h / found.h);
    const [iw, ih] = [found.w * k, found.h * k];
    s.out.push(`q ${[x, y, w, h].map(num).join(' ')} re W n`);
    stamp(s, found.ref, x + (w - iw) / 2, place.endsWith('YMin') ? y : y + (h - ih) / 2, iw, ih);
    s.out.push('Q');
  }
  // La boîte de ce qu'un nœud dessine, dans l'espace en cours (les poignées des courbes comptent : un peu large, jamais trop petite).
  function extent(node, look, m = ONE, box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }) {
    const see = (x, y) => { const [a, b] = apply(m, x, y); box.x0 = Math.min(box.x0, a); box.y0 = Math.min(box.y0, b); box.x1 = Math.max(box.x1, a); box.y1 = Math.max(box.y1, b); };
    const own = { ...look, ...node.attrs };
    if (node.tag === 'text') {
      const size = Number(own['font-size'] ?? 16);
      for (const l of linesOf(node)) { const w = tools.measure(l.text, size, Number(own['font-weight'] ?? 400) >= 600, own['font-family'] ?? ''); const x = l.x - (own['text-anchor'] === 'middle' ? w / 2 : own['text-anchor'] === 'end' ? w : 0); see(x - size / 2, l.y - size * 1.2); see(x + w + size / 2, l.y + size * 0.4); }
    } else if (node.tag === 'image') { const [x, y] = [value(node, 'x'), value(node, 'y')]; see(x, y); see(x + value(node, 'width'), y + value(node, 'height')); }
    else {
      const edge = Number(own['stroke-width'] ?? 1);
      for (const [, ...p] of outlineOf(node) ?? []) for (let i = 0; i < p.length; i += 2) { see(p[i] - edge, p[i + 1] - edge); see(p[i] + edge, p[i + 1] + edge); }
      for (const c of node.children) if (c.attrs) extent(c, own, times(m, transformOf(c.attrs.transform)), box);
    }
    return box;
  }
  // L'ombre seule, en image, sous un dessin qui reste net.
  async function shadow(s, node, look, m, drop) {
    const [dy, blur, dark] = [value(drop, 'dy'), value(drop, 'stdDeviation'), value(drop, 'flood-opacity')];
    const e = extent({ ...node, attrs: { ...node.attrs, opacity: undefined } }, look);
    if (!(e.x1 > e.x0)) return;
    const box = { x: e.x0 - 3 * blur, y: e.y0 - 3 * blur + Math.min(0, dy), w: e.x1 - e.x0 + 6 * blur, h: e.y1 - e.y0 + 6 * blur + Math.abs(dy) };
    const inside = node.children.map(c => (typeof c === 'string' ? '' : svg.slice(c.start, c.end))).join('');
    const only = `<filter id="only" filterUnits="userSpaceOnUse" x="${num2(box.x)}" y="${num2(box.y)}" width="${num2(box.w)}" height="${num2(box.h)}"><feGaussianBlur in="SourceAlpha" stdDeviation="${blur}"/><feOffset dy="${dy}" result="b"/><feFlood flood-color="${drop.attrs['flood-color']}" flood-opacity="${dark}"/><feComposite in2="b" operator="in"/></filter>`;
    await stick(s, `${only}<g filter="url(#only)">${inside}</g>`, look, box, m, Math.min(SHARP, 4 / blur / scaleOf(m)));
  }

  async function walk(s, node, look, m, full) {
    if (typeof node === 'string') { if (node.trim()) throw new Error('svg : texte hors d\'un texte'); return; }
    if (!KNOWN.has(node.tag)) throw new Error(`svg : ${node.tag}`);
    if (node.tag === 'defs') return;
    const a = node.attrs;
    const own = { ...look };
    for (const k of INHERITED) if (a[k] !== undefined) own[k] = a[k];
    const t = transformOf(a.transform);
    const [now, whole] = [times(m, t), times(full, t)];
    const moved = Boolean(a.transform) || Boolean(a['clip-path']);
    if (moved) s.out.push('q');
    if (a.transform) s.out.push(`${matrix(t)} cm`);
    if (a['clip-path']) for (const c of defOf(a['clip-path']).children) s.out.push(flat(outlineOf(c)), 'W n');
    const faint = Number(a.opacity ?? 1);
    let into = s;
    let at = now;
    if (faint < 1) { into = fresh(); at = ONE; }
    if (a.filter && node.tag !== 'image') { const drop = defOf(a.filter).children[0]; if (drop?.tag !== 'feDropShadow') throw new Error('svg : filtre'); await shadow(into, node, own, whole, drop); }
    if (node.tag === 'g' || node.tag === 'svg') for (const c of node.children) await walk(into, c, own, at, whole);
    else if (node.tag === 'text') await text(into, node, own, whole);
    else if (node.tag === 'image') await image(into, node, own, whole);
    else shape(into, node, own, at);
    if (faint < 1) { // un groupe entier pâli d'un bloc : ce qui s'y superpose ne transparaît pas
      const back = invert(whole);
      const corners = [[0, 0], [vw * scale, 0], [vw * scale, vh * scale], [0, vh * scale]].map(p => apply(back, ...p));
      const [xs, ys] = [corners.map(p => p[0]), corners.map(p => p[1])];
      const form = await pdf.stream(`/Type /XObject /Subtype /Form /BBox [${[Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(num).join(' ')}] /Group << /S /Transparency >> /Resources << ${resources(into)} >>`, into.out.join('\n'));
      s.out.push('q');
      alpha(s, faint, faint);
      s.out.push(`${use(s, 'XObject', form)} Do Q`);
    }
    if (moved) s.out.push('Q');
  }
  const s = fresh();
  s.out.push(`${matrix(page)} cm`);
  await walk(s, root, {}, page, page);
  await pdf.page({ w: vw * scale, h: vh * scale, content: s.out.filter(Boolean).join('\n'), resources: resources(s), links: links.map(l => { const [[x0, y1], [x1, y0]] = [apply(page, l.x, l.y), apply(page, l.x + l.w, l.y + l.h)]; return { x0, y0, x1, y1, url: l.url }; }) });
}
