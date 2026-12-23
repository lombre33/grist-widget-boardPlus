// Lucidchart et Lucidspark : leurs exports « JSON » et « CSV of shape data ». Les deux disent les formes, les textes et les liens, jamais les places : le tableau est rangé par js/core/foreign/flow.js. Le Visio de Lucidchart, lui, garde tout (visio.js).
import { safeUrl } from '../clipboard.js';
import { newKey, normalize } from '../model.js';
import { paged, richText, Tally } from './common.js';
import { lay } from './flow.js';

const SHAPES = [[/decision|diamond|gateway/, 'diamond'], [/terminator|rounded|start|\bend\b/, 'round'], [/database|storage|stored data|cylinder/, 'cylinder'], [/circle|ellipse|connector|event/, 'ellipse'], [/^data|parallelogram|input|output|manual operation/, 'parallelogram'], [/hexagon|preparation/, 'hexagon'], [/triangle|merge|extract/, 'triangle'], [/cloud/, 'blob'], [/star(?!t)/, 'star'], [/heart/, 'heart'], [/callout/, 'bubble']];
const BARE = /^(text|block|shape|rectangle|process|square|svg path|user image|image|minimal text|sticky note|group|page)$/;
const fold = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
// « ManualOperationBlockNew » → « manual operation » : le nom de la forme, dans le JSON comme dans le CSV.
const named = kind => fold(String(kind ?? '').replace(/^com\.lucidchart\./, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/Block ?(New|V?\d+)?\b/g, '').replace(/([A-Za-z])\d+$/, '$1')).replace(/^(default|shape) (?=\w)/, '');
const cap = v => { const k = fold(v); return !k || k === 'none' ? 'none' : /^(open )?arrow$|^open/.test(k) ? 'arrow' : /arrow|triangle|generalization|block/.test(k) ? 'triangle' : 'dot'; };
// pages : [{ name, shapes: [{ id, kind, text, parent }], lines: [{ text, from, to, start, end }] }].
export function fromLucid(pages, tally) {
  const list = pages.map(p => {
    const holds = new Set(p.shapes.map(s => s.parent));
    const tied = new Set(p.lines.flatMap(l => [l.from, l.to]));
    const nodes = p.shapes.flatMap(s => {
      const name = named(s.kind);
      if (!s.text && !holds.has(s.id) && /image|icon/.test(name)) { tally.skip('images'); return []; }
      if (!s.text && !holds.has(s.id) && !tied.has(s.id) && BARE.test(name)) { tally.skip('empty'); return []; } // un aplat de couleur, dont le fichier ne dit ni la couleur ni la place
      const note = /sticky|post it/.test(name);
      const free = /^(minimal )?text$/.test(name);
      const text = s.text || (BARE.test(name) ? '' : name.replace(/^./, c => c.toUpperCase()));
      return [{ id: s.id, parent: s.parent, raw: { key: newKey(), type: note ? 'note' : free ? 'text' : 'shape', text, link: safeUrl(s.url) ? { kind: 'url', url: safeUrl(s.url) } : null, ...(note ? { w: 180, h: 180, color: 'yellow', style: {} } : free ? { color: 'gray', style: { size: 14 } } : { ...(text || holds.has(s.id) ? {} : { w: 40, h: 40 }), color: text ? 'blue' : 'gray', style: { shape: SHAPES.find(([re]) => re.test(name))?.[1] ?? 'rect', fill: 'soft', size: 14 } }) } }];
    });
    const ids = new Set(nodes.map(n => n.id));
    const links = p.lines.filter(l => ids.has(l.from) && ids.has(l.to) && l.from !== l.to).map(l => ({ from: l.from, to: l.to, raw: { text: l.text.replace(/\n/g, ' → '), style: { route: 'elbow', start: cap(l.start), end: cap(l.end) } } }));
    tally.skip('links', p.lines.length - links.length);
    return { name: p.name, nodes, links };
  }).filter(p => p.nodes.length);
  return list.map((p, i) => ({ name: p.name || `Page ${i + 1}`, elements: lay(p.nodes, p.links, { framed: list.length > 1 }).map(normalize) }));
}

export const isLucidJson = doc => Array.isArray(doc?.pages) && doc.pages.length > 0 && doc.pages.every(p => p && typeof p === 'object' && (p.items ? Array.isArray(p.items.shapes) || Array.isArray(p.items.lines) : Array.isArray(p.shapes)));
// Une forme laissée vide sort avec le texte « Text » : il n'est pas repris.
const words = o => (Array.isArray(o.textAreas) ? o.textAreas.map(a => richText(typeof a === 'string' ? a : a?.text)) : [richText(typeof o.text === 'string' ? o.text : o.text?.text)]).filter(Boolean).join('\n');
export function readLucidJson(doc) {
  if (!isLucidJson(doc)) return null;
  const tally = new Tally();
  const pages = doc.pages.map(p => {
    const items = p.items ?? p;
    const inside = new Map(); // un groupe qui dit ses membres : ses formes restent ensemble
    const groups = (items.groups ?? []).filter(g => Array.isArray(g?.members ?? g?.items) && (g.members ?? g.items).length > 1);
    for (const g of groups) for (const m of g.members ?? g.items) inside.set(String(m?.id ?? m), String(g.id));
    for (const s of items.shapes ?? []) for (const m of Array.isArray(s?.contains) ? s.contains : []) if (!inside.has(String(m?.id ?? m))) inside.set(String(m?.id ?? m), String(s.id)); // un conteneur
    const end = e => String(e?.connectedTo ?? e?.shapeId ?? '');
    return { name: String(p.title ?? ''), shapes: [...groups.map(g => ({ id: String(g.id), kind: 'group', text: '', parent: inside.get(String(g.id)) ?? '' })), ...(items.shapes ?? []).filter(s => s?.id !== undefined).map(s => ({ id: String(s.id), kind: s.class ?? s.type, text: words(s).replace(/^Text$/, ''), url: s.linkUrl, parent: String(s.containedBy ?? s.parent ?? inside.get(String(s.id)) ?? '') }))],
      lines: (items.lines ?? []).filter(Boolean).map(l => ({ text: words(l), from: end(l.endpoint1), to: end(l.endpoint2), start: l.endpoint1?.style, end: l.endpoint2?.style })) };
  });
  return { elements: paged(fromLucid(pages, tally)), images: [], ignored: tally.ignored, placeless: true };
}
export const isLucidCsv = head => ['id', 'shape library', 'line source'].every(k => head.includes(k));
// Les lignes du CSV ; `head` : les titres de ses colonnes, en minuscules.
export function lucidRows(rows, head, tally) {
  const get = (r, name) => r[head.indexOf(name)] ?? '';
  const areas = head.map((n, i) => (/^text area \d+$/.test(n) ? i : -1)).filter(i => i >= 0);
  const text = r => areas.map(i => r[i]).filter(Boolean).join('\n');
  const pages = new Map();
  const page = (id, name = '') => { if (!pages.has(id)) pages.set(id, { name, shapes: [], lines: [] }); return pages.get(id); };
  for (const r of rows) {
    const kind = fold(get(r, 'name'));
    if (kind === 'document' || !get(r, 'id')) continue;
    if (kind === 'page') page(get(r, 'id'), text(r));
    else if (kind === 'line' || get(r, 'line source') || get(r, 'line destination')) page(get(r, 'page id')).lines.push({ text: text(r), from: get(r, 'line source'), to: get(r, 'line destination'), start: get(r, 'source arrow'), end: get(r, 'destination arrow') });
    else page(get(r, 'page id')).shapes.push({ id: get(r, 'id'), kind: get(r, 'name'), text: text(r), parent: get(r, 'contained by').split(/[^\w-]+/).filter(Boolean).at(-1) ?? '' });
  }
  return fromLucid([...pages.values()], tally);
}
