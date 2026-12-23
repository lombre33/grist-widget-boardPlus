// Réunir deux façons d'avoir changé le même texte, sans rien perdre de ce qui a été tapé. Pur, sans bibliothèque : on cherche ce que chacun a changé depuis la version commune, puis on
// applique les deux. Deux ajouts au même endroit se suivent ; ce que l'un efface reste effacé, ce que l'autre y a tapé reste.
const DEEP = 600; // au-delà de ce nombre de différences, le passage changé compte pour un seul bloc

// Les changements qui mènent de `a` à `b` : [{ from, to, text }], `from` et `to` dans `a`, dans l'ordre, sans se toucher.
export function edits(a, b) {
  if (a === b) return [];
  const most = Math.min(a.length, b.length);
  let head = 0;
  while (head < most && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < most - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  // jamais au milieu d'un signe fait de deux unités (un émoji)
  if (head && /[\ud800-\udbff]/.test(a[head - 1])) head--;
  if (tail && /[\udc00-\udfff]/.test(a[a.length - tail])) tail--;
  const [x, y] = [a.slice(head, a.length - tail), b.slice(head, b.length - tail)];
  const whole = [{ from: head, to: head + x.length, text: y }];
  if (!x || !y) return whole;
  return walk([...x], [...y], head) ?? whole;
}
// Le plus court chemin de `x` à `y` (Myers), ou null s'il est trop long pour valoir la peine.
function walk(x, y, start) {
  const [n, m] = [x.length, y.length];
  const v = new Map([[1, 0]]);
  const trace = [];
  let found = -1;
  for (let d = 0; d <= Math.min(DEEP, n + m) && found < 0; d++) {
    trace.push(new Map(v));
    for (let k = -d; k <= d; k += 2) {
      let i = k === -d || (k !== d && (v.get(k - 1) ?? -1) < (v.get(k + 1) ?? -1)) ? v.get(k + 1) : v.get(k - 1) + 1;
      while (i < n && i - k < m && x[i] === y[i - k]) i++;
      v.set(k, i);
      if (i >= n && i - k >= m) { found = d; break; }
    }
  }
  if (found < 0) return null;
  const steps = [];
  let [i, j] = [n, m];
  for (let d = found; d > 0; d--) {
    const w = trace[d];
    const k = i - j;
    const up = k === -d || (k !== d && (w.get(k - 1) ?? -1) < (w.get(k + 1) ?? -1));
    const pi = up ? w.get(k + 1) : w.get(k - 1);
    const pj = pi - (up ? k + 1 : k - 1);
    steps.push(up ? { at: pi, add: y[pj] } : { at: pi, cut: true });
    [i, j] = [pi, pj];
  }
  steps.reverse();
  const where = [0];
  for (const c of x) where.push(where.at(-1) + c.length);
  const out = [];
  for (const s of steps) {
    const at = start + where[s.at];
    const end = s.cut ? start + where[s.at + 1] : at;
    const last = out.at(-1);
    if (last && last.to === at) { last.to = end; last.text += s.add ?? ''; } else out.push({ from: at, to: end, text: s.add ?? '' });
  }
  return out;
}

export function mergeText(base, local, remote) {
  if (local === base || local === remote) return remote;
  if (remote === base) return local;
  const [mine, theirs] = [edits(base, local), edits(base, remote)];
  let out = '';
  let at = 0;
  let [i, j] = [0, 0];
  while (i < mine.length || j < theirs.length) {
    // Un bloc : des changements des deux côtés qui se chevauchent, ou un seul.
    let to = -1;
    const [a, b] = [[], []];
    const from = Math.min(mine[i]?.from ?? Infinity, theirs[j]?.from ?? Infinity);
    for (let more = true; more;) {
      more = false;
      const joins = e => e && (e.from < to || (to < 0 && e.from === from) || (e.from === from && e.to === from && !(a.length && b.length)));
      if (joins(mine[i])) { a.push(mine[i]); to = Math.max(to, mine[i].to); i++; more = true; }
      if (joins(theirs[j])) { b.push(theirs[j]); to = Math.max(to, theirs[j].to); j++; more = true; }
    }
    const [sayB, sayA] = [b, a].map(list => list.map(e => e.text).join(''));
    out += base.slice(at, from) + (a.length === b.length && a.every((e, n) => e.from === b[n].from && e.to === b[n].to && e.text === b[n].text) ? sayA : sayB + sayA);
    at = to;
  }
  return out + base.slice(at);
}
// Où se retrouve une place du texte `a` une fois devenu `b` : le curseur suit ce qui l'entoure, et reste devant ce qu'une autre personne ajoute juste à sa place.
export function follow(offset, a, b) {
  let shift = 0;
  for (const e of edits(a, b)) {
    if (e.from >= offset) break;
    if (e.to > offset) return e.from + shift;
    shift += e.text.length - (e.to - e.from);
  }
  return offset + shift;
}
