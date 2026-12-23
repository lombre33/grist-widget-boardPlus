// Un organigramme Mermaid (`flowchart`, `graph`) : ses blocs, ses flèches et ses sous-graphes, rangés par js/core/foreign/flow.js. La carte mentale Mermaid, elle, se lit dans js/core/mindread.js.
import { newKey } from '../model.js';
import { paintOf, richText, Tally } from './common.js';
import { lay } from './flow.js';

const HEAD = /^\ufeff?\s*(?:---\n[\s\S]*?\n---\s*)?(?:%%[^\n]*\n\s*)*(?:flowchart(?:-elk)?|graph)\b[ \t]*(TB|TD|BT|LR|RL)?/;
export const isFlowchart = text => HEAD.test(text.slice(0, 5000).replace(/\r\n?/g, '\n'));
const FORMS = [['(((', ')))', 'ellipse'], ['((', '))', 'ellipse'], ['([', '])', 'round'], ['[(', ')]', 'cylinder'], ['[[', ']]', 'rect'], ['{{', '}}', 'hexagon'], ['[/', '/]', 'parallelogram'], ['[\\', '\\]', 'parallelogram'], ['[/', '\\]', 'parallelogram'], ['[\\', '/]', 'parallelogram'], ['{', '}', 'diamond'], ['(', ')', 'round'], ['[', ']', 'rect'], ['>', ']', 'rect']];
const ARROW = /^\s*(<|[ox](?=[-=]))?(--+|==+|-\.+-?|~~~)(?:([>xo])|(?=[\s|\w"]))?\s*(?:\|([^|]*)\|)?\s*/;
const LONG = /^\s*(<)?(--|==|-\.)\s+(?![->ox=.])(.+?)\s+(--+|==+|\.+-)([>xo])?\s*/; // A -- texte --> B
const clean = t => richText(t.trim().replace(/^"([\s\S]*)"$/, '$1').replace(/^`([\s\S]*)`$/, '$1').replace(/#quot;/g, '"').replace(/#(\d+);/g, '&#$1;'));
export function readFlowchart(source) {
  const text = source.replace(/\r\n?/g, '\n');
  const head = HEAD.exec(text);
  if (!head) return null;
  const tally = new Tally();
  const nodes = new Map();
  const links = [];
  const open = [];
  const classes = new Map();
  const paint = (id, css) => { const n = nodes.get(id); const fill = /fill:\s*([^,;]+)/.exec(css)?.[1]; if (n && fill) { const p = paintOf(fill, /stroke:\s*([^,;]+)/.exec(css)?.[1]); n.raw.color = p.color; n.raw.style.fill = p.fill; } };
  const node = (id, label, shape) => {
    if (!nodes.has(id)) nodes.set(id, { id, parent: open.at(-1) ?? '', raw: { key: newKey(), type: 'shape', text: id, color: 'blue', style: { shape: 'rect', fill: 'soft', size: 14 } } });
    const n = nodes.get(id);
    if (label !== undefined) { n.raw.text = clean(label); n.raw.style.shape = shape; }
    return n;
  };
  // Un ou plusieurs blocs (« A & B ») au début de `rest` : { ids, rest } ou null.
  function blocks(rest) {
    const ids = [];
    let left = rest;
    for (;;) {
      const m = /^\s*([\p{L}\p{N}_](?:[\p{L}\p{N}_.]|-(?![-.>])|=(?!=))*)/u.exec(left);
      if (!m) return ids.length ? { ids, rest: left } : null;
      left = left.slice(m[0].length);
      const form = FORMS.find(([a, b]) => { if (!left.startsWith(a)) return false; const q = left.slice(a.length).trimStart().startsWith('"') ? left.indexOf('"', left.indexOf('"') + 1) : a.length; return left.indexOf(b, Math.max(q, a.length)) > 0; });
      if (form) { const [a, b, shape] = form; const q = left.slice(a.length).trimStart().startsWith('"') ? left.indexOf('"', left.indexOf('"') + 1) : a.length; const end = left.indexOf(b, Math.max(q, a.length)); node(m[1], left.slice(a.length, end), shape); left = left.slice(end + b.length); } else node(m[1]);
      const data = /^@\{([^}]*)\}/.exec(left);
      if (data) { const label = /label:\s*"([^"]*)"/.exec(data[1])?.[1]; if (label) node(m[1], label, 'rect'); left = left.slice(data[0].length); }
      const cls = /^:::([\w-]+)/.exec(left);
      if (cls) { classes.set(m[1], cls[1]); left = left.slice(cls[0].length); }
      ids.push(m[1]);
      const more = /^\s*&/.exec(left);
      if (!more) return { ids, rest: left };
      left = left.slice(more[0].length);
    }
  }
  const styles = [];
  // Un point-virgule sépare deux instructions, sauf dans un texte entre guillemets.
  const lines = text.slice(head[0].length).split('\n').flatMap(l => (/^\s*(style|classDef|linkStyle|%%)/.test(l) ? [l] : l.match(/(?:"[^"]*"|[^;"])+/g) ?? []));
  for (const line of lines) {
    const body = line.trim();
    if (!body || body.startsWith('%%')) continue;
    const sub = /^subgraph\s+(?:([\p{L}\p{N}_-]+)\s*\[(.*)\]|(.+))$/u.exec(body);
    if (sub) { const id = sub[1] ?? clean(sub[3]); node(id, sub[2] ?? sub[3], 'rect'); open.push(id); continue; }
    if (body === 'subgraph') { const id = `sub${nodes.size}`; node(id, ' ', 'rect'); open.push(id); continue; }
    if (body === 'end') { open.pop(); continue; }
    if (/^(style|classDef|class)\s/.test(body)) { styles.push(body); continue; }
    if (/^(linkStyle|click|direction|accTitle|accDescr)\b/.test(body)) continue;
    let from = blocks(body);
    if (!from) { tally.skip('texts'); continue; }
    while (from.rest.trim()) {
      const long = LONG.exec(from.rest);
      const m = long ?? ARROW.exec(from.rest);
      if (!m) { tally.skip('texts'); break; }
      const [start, stroke, label, tip] = long ? [m[1], m[2], m[3], m[5]] : [m[1], m[2], m[4] ?? '', m[3]];
      const to = blocks(from.rest.slice(m[0].length));
      if (!to) { tally.skip('links'); break; }
      const cap = c => ({ '>': 'triangle', '<': 'triangle', o: 'dot', x: 'dot' }[c] ?? 'none');
      if (stroke !== '~~~') for (const a of from.ids) for (const b of to.ids) if (a !== b) links.push({ from: a, to: b, raw: { text: clean(label), style: { route: 'elbow', start: cap(start), end: cap(tip), dash: stroke.startsWith('-.'), width: stroke.startsWith('=') ? 4 : 2 } } });
      from = to;
    }
  }
  for (const s of styles) { const m = /^class\s+([\w,\s-]+?)\s+([\w-]+)$/.exec(s); if (m) for (const id of m[1].split(',')) classes.set(id.trim(), m[2]); }
  for (const s of styles) { const def = /^classDef\s+([\w,-]+)\s+(.*)$/.exec(s); if (def) for (const [id, c] of classes) if (def[1].split(',').includes(c)) paint(id, def[2]); }
  for (const s of styles) { const one = /^style\s+([\w-]+)\s+(.*)$/.exec(s); if (one) paint(one[1], one[2]); }
  if (!nodes.size) return null;
  return { elements: lay([...nodes.values()], links, { across: /LR|RL/.test(head[1] ?? '') }).map((el, i) => ({ ...el, z: i + 1 })), images: [], ignored: tally.ignored };
}
