// Lire une carte mentale : OPML, plan en Markdown, FreeMind et Freeplane, XMind (nouveau et ancien), Mermaid. Le format se reconnaît au contenu, pas à l'extension. Tous rendent la même carte :
// { title, roots: [nœud], relations: [{ from, to, text }], groups: [{ ids, text }], ignored: { sorte: nombre }, images: Map } ; nœud : { id, text, color, note, link, image, side, children }.
import { safeUrl } from './clipboard.js';
import { htmlText, kid, kids, parseXml, rawText } from './xml.js';
import { isZip, unzip } from './zip.js';

const DEEP = 200;
const hex = v => (/^#[0-9a-f]{6}/i.test(v ?? '') ? v.slice(0, 7) : '');
class Reading {
  constructor(title = '') { this.title = title; this.roots = []; this.relations = []; this.groups = []; this.ignored = {}; this.images = new Map(); this.next = 0; }
  skip(kind, n = 1) { if (n) this.ignored[kind] = (this.ignored[kind] ?? 0) + n; }
  node(text, { id, ...more } = {}) { this.next += 1; return { id: id || `n${this.next}`, text: String(text ?? '').replace(/\r\n?/g, '\n').trim(), color: '', note: '', link: '', image: '', side: '', children: [], ...more }; }
  link(value) { if (!value) return ''; const url = safeUrl(value); if (!url) this.skip('links'); return url ?? ''; }
  // Plusieurs sujets de tête sans sujet central : le titre du fichier en devient un.
  root(nodes) { if (nodes.length === 1) this.roots.push(nodes[0]); else if (nodes.length) this.roots.push(this.node(this.title, { children: nodes })); return this; }
}

function readOpml(doc, title) {
  const map = new Reading(rawText(kid(kid(doc, 'head'), 'title')).trim() || title);
  const read = (o, deep) => {
    const { text, title: name, _note, note, url, htmlUrl, xmlUrl, link } = o.attrs;
    const el = map.node(text ?? name ?? '', { note: (_note ?? note ?? '').trim(), link: map.link(url || htmlUrl || link || xmlUrl) });
    if (deep < DEEP) el.children = kids(o, 'outline').map(c => read(c, deep + 1)).filter(Boolean);
    return el.text || el.children.length ? el : null;
  };
  return map.root(kids(kid(doc, 'body'), 'outline').map(o => read(o, 0)).filter(Boolean));
}

function readFreemind(doc, title) {
  const map = new Reading(title);
  const read = (n, deep) => {
    const a = n.attrs;
    const rich = kind => kids(n, 'richcontent').filter(r => (r.attrs.TYPE ?? 'NODE') === kind).map(htmlText).filter(Boolean).join('\n');
    const el = map.node(a.TEXT || rich('NODE'), { id: a.ID, color: hex(kid(n, 'edge')?.attrs.COLOR) || hex(a.BACKGROUND_COLOR), note: [rich('DETAILS'), rich('NOTE')].filter(Boolean).join('\n'), side: ({ left: 'left', right: 'right' })[a.POSITION] ?? '' });
    if (a.LINK?.startsWith('#')) map.relations.push({ from: el.id, to: a.LINK.slice(1), text: '' }); else el.link = map.link(a.LINK);
    for (const r of kids(n, 'arrowlink')) map.relations.push({ from: el.id, to: r.attrs.DESTINATION, text: r.attrs.MIDDLE_LABEL ?? '' });
    if (a.FOLDED === 'true') el.folded = true;
    map.skip('icons', kids(n, 'icon').length);
    map.skip('attributes', kids(n, 'attribute').length);
    map.skip('images', kids(n, 'hook').filter(x => /ExternalObject/.test(x.attrs.NAME)).length);
    if (deep < DEEP) el.children = kids(n, 'node').map(c => read(c, deep + 1));
    if (kid(n, 'cloud')) map.groups.push({ ids: ids(el), text: '' });
    return el;
  };
  return map.root(kids(doc, 'node').map(n => read(n, 0)));
}
export const ids = node => [node.id, ...node.children.flatMap(ids)];

// Une plage d'enfants, comme XMind l'écrit : « (1,3) » ; « master » : la branche entière.
function range(map, el, value, text) {
  const m = /^\((\d+),(\d+)\)$/.exec(value ?? '');
  const list = m ? el.children.slice(Number(m[1]), Number(m[2]) + 1).flatMap(ids) : ids(el);
  if (list.length) map.groups.push({ ids: list, text: text ?? '' });
}
function readXmind(sheets, files, title) {
  const map = new Reading(title);
  const read = (x, deep) => {
    const p = x.style?.properties ?? {};
    const el = map.node(x.title, { id: x.id, color: hex(p['line-color']) || hex(p['svg:fill']), note: (x.notes?.plain?.content ?? '').trim() });
    if (x.href?.startsWith('xmind:#')) map.relations.push({ from: el.id, to: x.href.slice(7), text: '' }); else el.link = map.link(x.href);
    const src = x.image?.src?.replace(/^xap:/, '');
    if (src && files.has(src)) { el.image = src; map.images.set(src, files.get(src)); } else if (src) map.skip('images');
    if (x.branch === 'folded') el.folded = true;
    map.skip('icons', x.markers?.length ?? 0);
    map.skip('labels', x.labels?.length ?? 0);
    map.skip('summaries', x.children?.summary?.length ?? 0);
    if (deep < DEEP) el.children = (x.children?.attached ?? []).map(c => read(c, deep + 1));
    for (const b of x.boundaries ?? []) range(map, el, b.range, b.title);
    if (deep === 0) for (const c of x.children?.detached ?? []) loose.push(read(c, 1));
    return el;
  };
  const loose = [];
  for (const s of sheets) {
    if (!s?.rootTopic) continue;
    map.roots.push(read(s.rootTopic, 0));
    for (const r of s.relationships ?? []) map.relations.push({ from: r.end1Id, to: r.end2Id, text: r.title ?? '' });
  }
  map.roots.push(...loose);
  return map;
}
// L'ancien XMind : le même arbre, en XML. On le ramène à la forme du nouveau.
function fromXmind8(doc) {
  const topic = (n, deep = 0) => {
    const groups = Object.fromEntries((deep < DEEP ? kids(kid(n, 'children'), 'topics') : []).map(g => [g.attrs.type, kids(g, 'topic').map(c => topic(c, deep + 1))]));
    return { id: n.attrs.id, title: rawText(kid(n, 'title')), href: n.attrs.href, branch: n.attrs.branch, notes: { plain: { content: rawText(kid(kid(n, 'notes'), 'plain')) } }, image: kid(n, 'img') ? { src: kid(n, 'img').attrs.src } : undefined,
      markers: kids(kid(n, 'marker-refs'), 'marker-ref'), labels: kids(kid(n, 'labels'), 'label'), boundaries: kids(kid(n, 'boundaries'), 'boundary').map(b => ({ range: b.attrs.range, title: rawText(kid(b, 'title')) })), children: groups };
  };
  return kids(doc, 'sheet').filter(s => kid(s, 'topic')).map(s => ({ rootTopic: topic(kid(s, 'topic')), relationships: kids(kid(s, 'relationships'), 'relationship').map(r => ({ end1Id: r.attrs.end1, end2Id: r.attrs.end2, title: rawText(kid(r, 'title')) })) }));
}

const HEADING = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const ITEM = /^(\s*)(?:[-*+]|\d{1,9}[.)])\s+(.*)$/;
// Le texte d'une ligne de Markdown, sans ses signes, et son premier lien.
export function plain(line) {
  let link = '';
  // Un signe protégé par « \\ » est mis de côté avant le reste : ce n'est pas une mise en forme.
  const text = line.replace(/\\([\\`*_{}[\]()#+\-.!<>~=|])/g, (_, c) => String.fromCharCode(0xe000 + c.charCodeAt(0))).replace(/!?\[([^\]]*)\]\(<?((?:[^()\s>]|\([^()\s]*\))*)>?(?:\s+"[^"]*")?\)/g, (_, label, url) => { link ||= url; return label; }).replace(/<(https?:[^>\s]+)>/g, (_, url) => { link ||= url; return url; })
    .replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2').replace(/(\*\*|__|~~|==)(?=\S)(.*?\S)\1/g, '$2').replace(/(^|[^\w*])\*(?=\S)([^*]*\S)\*(?!\w)/g, '$1$2').replace(/(^|\W)_(?=\S)([^_]*\S)_(?!\w)/g, '$1$2').replace(/`([^`]*)`/g, '$1');
  const back = v => v.replace(/[\ue000-\ue07f]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xe000));
  return { text: back(text).trim(), link: back(link) };
}
const indentOf = s => [...s].reduce((n, c) => (c === '\t' ? n + 4 - (n % 4) : n + 1), 0);
export function readMarkdown(source, title = '') {
  const map = new Reading(title);
  const top = [];
  const open = []; // { level, el } : les titres de 1 à 6, puis les listes selon leur retrait
  let fence = '';
  const put = (level, line) => {
    const task = /^\[([ xX])\]\s+/.exec(line); // une case reste une case
    const { text, link } = plain(task ? line.slice(4) : line);
    const el = map.node(task ? `[${task[1].trim() && 'x' || ' '}] ${text}` : text, { link: map.link(link) });
    while (open.length && open[open.length - 1].level >= level) open.pop();
    const parent = open.length <= DEEP ? open[open.length - 1]?.el : open[DEEP].el;
    (parent ? parent.children : top).push(el);
    open.push({ level, el });
  };
  for (const line of source.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/^---\n[\s\S]*?\n---(?:\n|$)/, '').split('\n')) {
    const mark = /^\s*(```+|~~~+)/.exec(line)?.[1];
    if (mark && (!fence || mark.startsWith(fence))) { fence = fence ? '' : mark; continue; }
    const head = !fence && HEADING.exec(line);
    const item = !fence && !head && ITEM.exec(line);
    if (head) put(head[1].length, head[2]); else if (item) put(10 + indentOf(item[1]), item[2]); else if (line.trim() && !/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      const el = open[open.length - 1]?.el;
      if (el) el.note += `${el.note ? '\n' : ''}${fence ? line : plain(line).text}`; else map.skip('texts');
    }
  }
  return top.length ? map.root(top) : null;
}
// Un texte collé n'est une carte que s'il a une hiérarchie : une liste plate reste des notes.
export function isOutline(source) {
  const map = /^\s*(#{1,6}\s|[-*+]\s|\d+[.)]\s)/m.test(source) && readMarkdown(source);
  if (!map || map.ignored.texts) return false;
  const [root] = map.roots;
  return root.text ? root.children.length > 0 : root.children.some(c => c.children.length);
}

const MERMAID = /^\ufeff?\s*(?:---\n[\s\S]*?\n---\s*)?(?:%%[^\n]*\n\s*)*mindmap\b[^\n]*\n/;
export const isMermaid = source => MERMAID.test(source.replace(/\r\n?/g, '\n'));
const SHAPES = [['((', '))'], ['))', '(('], ['{{', '}}'], ['(-', '-)'], ['(', ')'], [')', '('], ['[', ']']];
export function readMermaid(source, title = '') {
  const map = new Reading(title);
  const open = [];
  const top = [];
  for (const line of source.replace(/\r\n?/g, '\n').replace(MERMAID, '').split('\n')) {
    const body = line.trim();
    if (!body || body.startsWith('%%')) continue;
    if (body.startsWith(':::')) continue;
    if (body.startsWith('::icon')) { map.skip('icons'); continue; }
    let text = body;
    const at = body.search(/[([{)]/);
    if (at >= 0) for (const [a, b] of SHAPES) if (body.startsWith(a, at) && body.endsWith(b) && body.length >= at + a.length + b.length) { text = body.slice(at + a.length, body.length - b.length); break; }
    text = text.replace(/^"([\s\S]*)"$/, '$1');
    if (/^`[\s\S]*`$/.test(text)) text = plain(text.slice(1, -1)).text;
    text = text.replace(/<br\s*\/?>/gi, '\n').replace(/#quot;/g, '"');
    const level = indentOf(/^\s*/.exec(line)[0]);
    while (open.length && open[open.length - 1].level >= level) open.pop();
    const el = map.node(text);
    (open[Math.min(open.length - 1, DEEP)]?.el.children ?? top).push(el);
    open.push({ level, el });
  }
  return top.length ? map.root(top) : null;
}

export function decode(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
  const said = /^\s*<\?xml[^>]*encoding=["']([\w-]+)["']/.exec(new TextDecoder('latin1').decode(bytes.subarray(0, 200)))?.[1];
  // Sans encodage annoncé, un texte qui n'est pas de l'UTF-8 vient d'un vieux Windows : ses accents se lisent autrement.
  for (const code of [said, 'utf-8']) try { if (code) return new TextDecoder(code, { fatal: true }).decode(bytes); } catch (error) { /* le suivant */ }
  return new TextDecoder('windows-1252').decode(bytes);
}
// Rend la carte, ou null quand le fichier n'en est pas une. Lève une erreur quand il en est une, mais abîmée.
export async function readMap(bytes, name = '') {
  const title = name.replace(/\.[^.]*$/, '');
  let map = null;
  if (isZip(bytes)) {
    const files = await unzip(bytes, n => /^content\.(json|xml)$/.test(n) || /^(resources|attachments)\/[^/]+\.(png|jpe?g|webp|gif)$/i.test(n));
    // Un XMind récent garde aussi un content.xml qui dit seulement « mettez à jour » : content.json d'abord.
    if (files.has('content.json')) map = readXmind([].concat(JSON.parse(decode(files.get('content.json')))), files, title);
    else if (files.has('content.xml')) map = readXmind(fromXmind8(parseXml(decode(files.get('content.xml')))), files, title);
  } else {
    const text = decode(bytes);
    if (/^\ufeff?\s*</.test(text) && !/\.(md|markdown|txt)$/i.test(name)) {
      if (!/<(opml|map)[\s>]/.test(text.slice(0, 4000))) return null;
      const doc = parseXml(text);
      map = doc.name === 'opml' ? readOpml(doc, title) : doc.name === 'map' ? readFreemind(doc, title) : null;
    } else if (isMermaid(text)) map = readMermaid(text, title);
    else if (/\.(md|markdown|txt)$/i.test(name)) map = readMarkdown(text, title);
  }
  if (!map?.roots.length) return null;
  const known = new Set(map.roots.flatMap(ids));
  const all = map.relations.length;
  map.relations = map.relations.filter(r => known.has(r.from) && known.has(r.to) && r.from !== r.to);
  map.skip('links', all - map.relations.length);
  map.count = known.size;
  return map;
}
