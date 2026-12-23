// Une idée de question toute prête pour une activité, lue d'une ligne de texte : « question|réponse|*bonne réponse ». Pur : ni DOM ni Grist.
export const IDEAS = 3; // par sorte d'activité (js/texts-ideas.js)
export function readIdea(kind, line) {
  const [question, ...rest] = line.split('|').map(s => s.trim());
  if (kind === 'scale') return { question, low: rest[0] ?? '', high: rest[1] ?? '' };
  return { question, options: rest.map(s => ({ text: s.replace(/^\*/, ''), right: s.startsWith('*') })) };
}
// Une idée ne prend la place que de rien, ou d'une autre idée : jamais de ce que la personne a écrit.
export const canSuggest = (def, given) => { const written = [def.question, ...def.options.map(o => o.text), def.low, def.high].some(s => s.trim()); return !written || given === stamp(def); };
export const stamp = def => JSON.stringify([def.question, def.options.map(o => o.text), def.low, def.high]);
