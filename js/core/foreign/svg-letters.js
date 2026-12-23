// Les lettres dessinées d'un SVG (Lucid n'y met aucun texte), relues grâce aux mots d'un autre export du même tableau : chaque dessin de lettre revient toujours sous la même
// référence, donc un bloc et son texte ont le même motif de répétitions. Les blocs sûrs donnent l'alphabet, qui lit les autres.
const bare = t => [...t.replace(/\s+/g, '')];
const agree = (signs, chars, map) => {
  const [to, back] = [new Map(), new Map()];
  for (let i = 0; i < signs.length; i++) {
    const c = to.get(signs[i]) ?? map.get(signs[i]);
    if (c !== undefined && c !== chars[i]) return null;
    // Une même lettre peut avoir deux dessins (gras, italique), jamais un dessin deux lettres.
    to.set(signs[i], chars[i]); back.set(chars[i], signs[i]);
  }
  return { to, spread: back.size / to.size };
};
// Le texte d'un bloc d'après l'alphabet seul : les blancs viennent des écarts, les lignes des hauteurs.
function spell(parts, map) {
  let out = '';
  let last = null;
  for (const p of parts) {
    const c = map.get(p.sign);
    if (c === undefined) return '';
    if (last) out += Math.abs(p.origin[1] - last.origin[1]) > last.box.h * 0.6 ? '\n' : p.box.x - (last.box.x + last.box.w) > Math.max(p.box.h, last.box.h) * 0.22 ? ' ' : '';
    out += c;
    last = p;
  }
  return out;
}
// blocks : [{ parts: [{ sign, origin, box }] }] ; rend un texte par bloc, '' quand il reste inconnu.
export function decodeLetters(blocks, words) {
  const out = blocks.map(() => '');
  if (!words.length) return out;
  const map = new Map();
  const pool = words.map(w => ({ text: w.trim(), chars: bare(w) })).filter(w => w.chars.length);
  const order = blocks.map((b, i) => ({ i, signs: b.parts.map(p => p.sign) })).sort((a, b) => b.signs.length - a.signs.length);
  const learn = (o, w) => { for (const [k, v] of agree(o.signs, w.chars, map).to) map.set(k, v); out[o.i] = w.text; };
  // Plusieurs passages : un bloc ambigu au premier se décide une fois l'alphabet connu.
  for (let again = true; again;) {
    again = false;
    for (const o of order) {
      if (out[o.i]) continue;
      const fit = pool.filter(w => w.chars.length === o.signs.length).map(w => ({ w, a: agree(o.signs, w.chars, map) })).filter(f => f.a && f.a.spread > 0.7);
      const texts = new Set(fit.map(f => f.w.chars.join('')));
      const sure = o.signs.length >= 5 || o.signs.every(s => map.has(s));
      if (texts.size === 1 && sure) { learn(o, fit[0].w); again = true; }
    }
  }
  for (const o of order) if (!out[o.i]) out[o.i] = spell(blocks[o.i].parts, map);
  // Ce qui reste, par élimination : le seul mot de cette longueur que rien n'a encore pris.
  for (const o of order) {
    if (out[o.i]) continue;
    const spare = pool.filter(w => w.chars.length === o.signs.length && !out.includes(w.text) && agree(o.signs, w.chars, map));
    if (new Set(spare.map(w => w.text)).size === 1) { learn(o, spare[0]); for (const q of order) if (!out[q.i] && q.signs.length === o.signs.length) out[q.i] = spell(blocks[q.i].parts, map); }
  }
  return out;
}
// Le corps d'un bloc relu, d'après la hauteur de ses lettres.
export function sizeOfLetters(parts, text) {
  const chars = bare(text);
  const sizes = parts.map((p, i) => p.box.h / (/[A-Z0-9bdfhkl]/.test(chars[i]) ? 0.73 : /[acemnorsuvwxz]/.test(chars[i]) ? 0.555 : NaN)).filter(Number.isFinite).sort((a, b) => a - b);
  return Math.max(6, Math.floor((sizes.length ? sizes[sizes.length >> 1] : Math.max(...parts.map(p => p.box.h)) / 0.95) * 2) / 2);
}
// Les blocs écrits en gras. Deux blocs qui partagent un dessin de lettre sont de la même police ; elle est grasse quand la barre d'un « l » ou d'un « I » est épaisse.
export function boldBlocks(blocks, read) {
  const font = blocks.map((b, i) => i);
  const root = i => { let r = i; while (font[r] !== r) r = font[r]; return r; };
  const first = new Map();
  blocks.forEach((b, i) => { if (read[i]) for (const p of b.parts) { if (first.has(p.sign)) font[root(i)] = root(first.get(p.sign)); else first.set(p.sign, i); } });
  const bars = new Map();
  blocks.forEach((b, i) => { if (!read[i]) return; const chars = bare(read[i]); b.parts.forEach((p, k) => { if (/[lI]/.test(chars[k])) bars.set(root(i), [...(bars.get(root(i)) ?? []), p.box.w / p.box.h]); }); });
  return blocks.map((b, i) => { const list = (bars.get(root(i)) ?? []).sort((x, y) => x - y); const bar = list[list.length >> 1] ?? 0; return bar > 0.165 && bar < 0.3; });
}
