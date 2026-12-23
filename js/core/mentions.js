// Citer quelqu'un dans un commentaire : « @[Zoé Martin] » dans le texte enregistré, lisible aussi dans Grist. Pur.
const TOKEN = /@\[([^\]\n]{1,120})\]/g;
export const fold = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

// Le texte découpé : ['du texte', { who: 'Zoé Martin' }, …].
export function partsOf(text) {
  const out = [];
  let at = 0;
  for (const m of String(text ?? '').matchAll(TOKEN)) { if (m.index > at) out.push(text.slice(at, m.index)); out.push({ who: m[1] }); at = m.index + m[0].length; }
  if (at < String(text ?? '').length) out.push(text.slice(at));
  return out;
}
export const plain = text => String(text ?? '').replace(TOKEN, '@$1');
export const cites = (text, name) => Boolean(fold(name)) && partsOf(text).some(p => p.who && fold(p.who) === fold(name));
// Ce que l'on tape après un « @ », jusqu'au curseur : { from, query }, ou null. Pas au milieu d'une adresse (« nom@site »).
export function typing(text, caret) {
  const m = /(^|[\s(«"'])@([^\s@[\]][^@[\]\n]{0,40}|)$/.exec(text.slice(0, caret));
  return m ? { from: m.index + m[1].length, query: m[2] } : null;
}
// Les personnes choisies dans la liste (`names`) prennent leur marque à l'envoi ; la plus longue d'abord : « @Anne-Marie » n'est pas « @Anne ».
export function mark(text, names) {
  let out = String(text);
  for (const name of [...new Set(names)].sort((a, b) => b.length - a.length)) out = out.replace(new RegExp(`(?<!\\[)@${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu'), `@[${name.replace(/[[\]]/g, '')}]`);
  return out;
}
// Les messages qui attendent cette personne : elle y est citée, le fil est ouvert, et elle n'y a rien écrit depuis.
export function waiting(rows, name) {
  if (!fold(name)) return [];
  const roots = new Map(rows.filter(r => !r.ReplyTo).map(r => [r.Key, r]));
  return rows.filter(r => {
    const root = r.ReplyTo ? roots.get(r.ReplyTo) : r;
    if (!root || root.Resolved || fold(r.Author) === fold(name) || !cites(r.Text, name)) return false;
    return !rows.some(o => (o.ReplyTo || o.Key) === root.Key && o.id > r.id && fold(o.Author) === fold(name));
  });
}
