// Écrire une carte mentale (celle que rend `toMap`, js/core/tree.js) : OPML, plan en Markdown, FreeMind, XMind, Mermaid.
import { PALETTE } from './palette.js';
import { single } from './tree.js';
import { escapeXml as x } from './xml.js';
import { zip } from './zip.js';

const attr = (name, value) => (value ? ` ${name}="${x(value)}"` : '');
const strong = name => PALETTE[name]?.strong ?? '';
const tab = n => '  '.repeat(n);

export function toOpml(map) {
  const line = (n, d) => { const head = `${tab(d)}<outline text="${x(n.text)}"${attr('_note', n.note)}${n.link ? ` type="link"${attr('url', n.link)}` : ''}`; return n.children.length ? `${head}>\n${n.children.map(c => line(c, d + 1)).join('')}${tab(d)}</outline>\n` : `${head}/>\n`; };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head>\n    <title>${x(map.title)}</title>\n  </head>\n  <body>\n${line(single(map), 2)}  </body>\n</opml>\n`;
}

// Un titre pour le sujet central, des listes dessous. Ce que Markdown lirait comme un signe est protégé.
const safe = s => s.replace(/\s*\n\s*/g, ' ').replace(/([\\`*_[\]<>])/g, '\\$1').replace(/^(#+|[+-])(?=\s|$)/, '\\$1').replace(/^(\d+)([.)])(?=\s|$)/, '$1\\$2');
const linked = n => (n.link ? `[${safe(n.text) || n.link}](${n.link.replace(/[()\s]/g, encodeURIComponent).replace(/\(/g, '%28').replace(/\)/g, '%29')})` : safe(n.text));
const boxed = n => { const m = /^\[([ xX]?)\]\s+/.exec(n.text); return m ? `[${m[1].trim() ? 'x' : ' '}] ${linked({ ...n, text: n.text.slice(m[0].length) })}` : linked(n); };
export function toMarkdown(map) {
  const memo = (n, d) => (n.note ? n.note.split('\n').filter(l => l.trim()).map(l => `${tab(d)}${safe(l.trim())}\n`).join('') : '');
  const line = (n, d) => `${tab(d)}- ${boxed(n)}\n${memo(n, d + 1)}${n.children.map(c => line(c, d + 1)).join('')}`;
  const root = single(map);
  return `# ${linked(root)}\n\n${memo(root, 0)}${root.note ? '\n' : ''}${root.children.map(c => line(c, 0)).join('')}`;
}

export function toFreemind(map) {
  const id = key => `ID_${key}`;
  const from = new Map();
  for (const r of map.relations) from.set(r.from, [...(from.get(r.from) ?? []), r]);
  const line = (n, d) => {
    const inside = [d && n.color ? `<edge${attr('COLOR', strong(n.color))}/>` : '', n.note ? `<richcontent TYPE="NOTE"><html><head/><body>${n.note.split('\n').map(p => `<p>${x(p)}</p>`).join('')}</body></html></richcontent>` : '',
      ...(from.get(n.id) ?? []).map(r => `<arrowlink DESTINATION="${x(id(r.to))}" STARTARROW="None" ENDARROW="Default"${attr('MIDDLE_LABEL', r.text)}/>`)].filter(Boolean).map(s => `${tab(d + 1)}${s}\n`).join('') + n.children.map(c => line(c, d + 1)).join('');
    const head = `${tab(d)}<node ID="${x(id(n.id))}" TEXT="${x(n.text)}"${attr('LINK', n.link)}${d === 1 ? attr('POSITION', n.side || 'right') : ''}${n.folded && n.children.length ? ' FOLDED="true"' : ''}`;
    return inside ? `${head}>\n${inside}${tab(d)}</node>\n` : `${head}/>\n`;
  };
  return `<map version="1.0.1">\n${line(single(map), 0)}</map>\n`;
}

export function toXmind(map) {
  const topic = (n, d) => ({ id: n.id, class: 'topic', title: n.text, ...(n.folded && n.children.length ? { branch: 'folded' } : {}), ...(d === 0 ? { structureClass: n.children.some(c => c.side === 'left') ? 'org.xmind.ui.map.unbalanced' : 'org.xmind.ui.logic.right' } : {}), ...(n.link ? { href: n.link } : {}), ...(n.note ? { notes: { plain: { content: n.note } } } : {}),
    ...(d && strong(n.color) ? { style: { id: `${n.id}-s`, properties: { 'svg:fill': PALETTE[n.color].soft, 'line-color': strong(n.color) } } } : {}), ...(n.children.length ? { children: { attached: n.children.map(c => topic(c, d + 1)) } } : {}) });
  const root = single(map);
  const sheet = { id: 'sheet-1', class: 'sheet', title: map.title || root.text, rootTopic: topic(root, 0), relationships: map.relations.map((r, i) => ({ id: `relation-${i + 1}`, end1Id: r.from, end2Id: r.to, title: r.text, controlPoints: {} })) };
  return zip([['content.json', JSON.stringify([sheet])], ['metadata.json', JSON.stringify({ creator: { name: 'Board+' } })], ['manifest.json', JSON.stringify({ 'file-entries': { 'content.json': {}, 'metadata.json': {} } })]]);
}

export function toMermaid(map) {
  let n = 0;
  const label = s => `"${s.replace(/"/g, '#quot;').replace(/\s*\n\s*/g, '<br/>') || ' '}"`;
  const line = (node, d) => { n += 1; const [a, b] = d === 0 ? ['((', '))'] : ['[', ']']; return `${tab(d + 1)}n${n}${a}${label(node.text)}${b}\n${node.children.map(c => line(c, d + 1)).join('')}`; };
  return `mindmap\n${line(single(map), 0)}`;
}

// Ce que chaque format ne sait pas garder, pour le dire avant d'écrire le fichier.
export const FORMATS = Object.freeze({
  opml: { ext: 'opml', mime: 'text/x-opml', write: toOpml, relations: false, notes: true },
  markdown: { ext: 'md', mime: 'text/markdown', write: toMarkdown, relations: false, notes: true },
  freemind: { ext: 'mm', mime: 'application/x-freemind', write: toFreemind, relations: true, notes: true },
  xmind: { ext: 'xmind', mime: 'application/vnd.xmind.workbook', write: toXmind, relations: true, notes: true },
  mermaid: { ext: 'mmd', mime: 'text/plain', write: toMermaid, relations: false, notes: false },
});
