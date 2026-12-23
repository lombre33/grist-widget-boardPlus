// Les listes dans un texte : une ligne qui commence par « • », « 1. » ou « [ ] ». Le texte reste du texte : il se copie, s'exporte et se lit dans Grist tel quel. Pur.
const ITEM = /^(\s*)(?:([•*-])\s+(\[[ xX]?\]\s?)?|(\[[ xX]?\]\s?)|(\d{1,3})([.)])\s+)/;
export const KINDS = Object.freeze(['bullet', 'number', 'check']);
const kindOf = m => (!m ? null : m[3] || m[4] ? 'check' : m[5] ? 'number' : 'bullet');
const lines = text => text.split('\n');

// La sorte de liste d'un texte entier : celle de toutes ses lignes écrites, sinon null.
export function listOf(text) {
  const kinds = new Set(lines(text).filter(l => l.trim()).map(l => kindOf(ITEM.exec(l))));
  return kinds.size === 1 ? [...kinds][0] : null;
}
// Change chaque ligne écrite en élément de liste, ou l'inverse (`kind` null). Une case déjà cochée le reste.
export function toList(text, kind) {
  let n = 0;
  return lines(text).map(line => {
    if (!line.trim()) return line;
    const m = ITEM.exec(line);
    const [lead, rest] = m ? [m[1], line.slice(m[0].length)] : [/^\s*/.exec(line)[0], line.trimStart()];
    n++;
    const mark = !kind ? '' : kind === 'bullet' ? '• ' : kind === 'number' ? `${n}. ` : kindOf(m) === 'check' ? `${(m[3] ?? m[4]).trim()} ` : '[ ] ';
    return `${lead}${mark}${rest}`;
  }).join('\n');
}
// Entrée dans une liste : l'élément suivant, ou la fin de la liste si la ligne est vide. Rend { text, at } (le texte et la place du curseur), ou null quand on n'est pas dans une liste.
export function enter(text, start, end = start) {
  const from = text.lastIndexOf('\n', start - 1) + 1;
  const stop = text.indexOf('\n', start) < 0 ? text.length : text.indexOf('\n', start);
  const line = text.slice(from, stop);
  const m = ITEM.exec(line);
  if (!m || start < from + m[0].length) return null;
  if (!line.slice(m[0].length).trim()) return { text: text.slice(0, from) + text.slice(stop), at: from };
  const mark = m[3] || m[4] ? `${m[2] ? `${m[2]} ` : ''}[ ] ` : m[5] ? `${Number(m[5]) + 1}${m[6]} ` : `${m[2]} `;
  const head = `${text.slice(0, start)}\n${m[1]}${mark}`;
  return { text: head + text.slice(end), at: head.length };
}
// « - » ou « * » puis une espace, en début de ligne : une puce.
export function space(text, at) {
  const from = text.lastIndexOf('\n', at - 1) + 1;
  if (!/^\s*[-*]$/.test(text.slice(from, at))) return null;
  return { text: `${text.slice(0, at - 1)}• ${text.slice(at)}`, at: at + 1 };
}
