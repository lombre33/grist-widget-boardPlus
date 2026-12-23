// Lire et écrire un petit XML (OPML, FreeMind, XMind 8), sans DOM : les essais lisent les mêmes fichiers que la page. Aucune entité définie par le fichier n'est suivie, un fichier
// mal formé est refusé en entier. Un nœud : { name, attrs, children } où un enfant est un nœud ou un texte ; les préfixes d'espace de noms sont retirés des noms.
const TOKEN = /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>[]*(?:\[[^\]]*\])?[^>]*>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>|([^<]+)/gy;
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
const MAX_NODES = 200_000;
const MAX_DEPTH = 1000;

const point = n => (n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '');
export const unescapeXml = s => s.replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|(\w{1,8}));/gi, (all, hex, dec, name) => (hex ? point(parseInt(hex, 16)) : dec ? point(Number(dec)) : NAMED[name] ?? all));
export const escapeXml = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"\n\t]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\n': '&#10;', '\t': '&#9;' }[c]));
const local = name => name.slice(name.indexOf(':') + 1);

export function parseXml(text) {
  const root = { name: '', attrs: {}, children: [] };
  const open = [root];
  const src = text.replace(/^\ufeff/, '');
  let count = 0;
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < src.length) {
    const m = TOKEN.exec(src);
    if (!m) throw new Error('XML mal formé');
    const [, cdata, close, name, attrs, empty, chars] = m;
    const top = open[open.length - 1];
    if (chars !== undefined || cdata !== undefined) { const s = cdata ?? unescapeXml(chars); if (open.length > 1) top.children.push(s); else if (s.trim()) throw new Error('XML mal formé'); } else if (close) {
      if (open.length < 2 || top.name !== local(close)) throw new Error('XML mal formé');
      open.pop();
    } else if (name) {
      if (++count > MAX_NODES || open.length > MAX_DEPTH) throw new Error('XML trop grand');
      const node = { name: local(name), attrs: {}, children: [] };
      for (const a of attrs.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) node.attrs[local(a[1])] = unescapeXml(a[2] ?? a[3]);
      top.children.push(node);
      if (!empty) open.push(node);
    }
  }
  const [main] = root.children;
  if (open.length !== 1 || !main) throw new Error('XML mal formé');
  return main;
}
export const kids = (node, name) => (node?.children ?? []).filter(c => typeof c === 'object' && c.name === name);
export const kid = (node, name) => kids(node, name)[0] ?? null;
export const rawText = node => (node?.children ?? []).map(c => (typeof c === 'string' ? c : rawText(c))).join('');
// Le texte d'un fragment HTML (une note, un nœud riche) : un paragraphe par ligne.
const BLOCKS = new Set(['p', 'div', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'tr']);
export function htmlText(node) {
  const walk = n => (typeof n === 'string' ? n.replace(/\s+/g, ' ') : ['head', 'style', 'script'].includes(n.name) ? '' : n.name === 'br' ? '\n' : BLOCKS.has(n.name) ? `\n${n.children.map(walk).join('')}\n` : n.children.map(walk).join(''));
  return walk(node).split('\n').map(l => l.trim()).filter(Boolean).join('\n');
}
