// Demander à Calendar+ de créer des événements (contrats de GFS 5.4, point 30) : ce qui part, et ce que la réponse veut dire pour chaque note. Pur : ni DOM ni Grist.
export const CALENDAR = { app: 'calendrier', table: 'Calendrier_Events' };
export const EVENTS_MAX = 200;
const LIMITS = { titre: 200, agenda: 120, note: 2000 };
const flat = text => String(text ?? '').replace(/\s+/g, ' ').trim();
const cut = (text, max) => (text.length <= max ? text : `${text.slice(0, max - 1).replace(/[\uD800-\uDBFF]$/, '')}…`);
const two = n => String(n).padStart(2, '0');

// L'heure de la personne, telle qu'elle la lit sur sa montre : `AAAA-MM-JJTHH:MM`, sans fuseau.
export const localTime = date => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}T${two(date.getHours())}:${two(date.getMinutes())}`;
export const nextHour = (date = new Date()) => localTime(new Date(Math.ceil(date.getTime() / 3600000) * 3600000));
// Des minutes de plus sur une heure sans fuseau ; '' si elle ne se lit pas.
export function later(when, minutes) {
  const at = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(when ?? '') ? Date.parse(`${when}Z`) : NaN;
  return Number.isFinite(at) ? new Date(at + minutes * 60000).toISOString().slice(0, 16) : '';
}
// Les notes se suivent, `minutes` chacune. Un texte trop long pour un titre part entier dans la note de l'événement. null : rien à demander.
export function eventsToAsk(notes, { start, minutes, agenda = '' }) {
  if (!later(start, 0) || !(minutes > 0) || !notes.length || notes.length > EVENTS_MAX || notes.some(n => !flat(n.text))) return null;
  return notes.map((n, i) => {
    const title = flat(n.text);
    return { titre: cut(title, LIMITS.titre), debut: later(start, i * minutes), fin: later(start, (i + 1) * minutes), ...(agenda && agenda.length <= LIMITS.agenda ? { agenda } : {}), ...(title.length > LIMITS.titre ? { note: cut(String(n.text).trim(), LIMITS.note) } : {}) };
  });
}
// La réponse, note par note, dans l'ordre demandé : `{ note, row }` pour une créée (`row` : sa ligne, null si son numéro ne se lit pas), `{ note, code, reason }` pour une refusée ou oubliée.
export function outcome(notes, { crees = [], refuses = [] } = {}) {
  const made = new Map(crees.map(x => [x.index, x]));
  const no = new Map(refuses.map(x => [x.index, x]));
  return notes.map((note, i) => {
    if (made.has(i)) { const row = Number(made.get(i).id); return { note, row: Number.isInteger(row) && row > 0 ? row : null }; }
    return { note, code: no.get(i)?.code ?? 'GFS_ECHEC', reason: no.get(i)?.raison ?? '' };
  });
}
// Après un échec dont on ne sait pas s'il a écrit (l'app n'a pas répondu à temps) : les lignes arrivées depuis la demande, retrouvées par leur titre, chacune comptée une fois.
export const unsure = code => code === 'GFS_ECHEC' || code === 'GFS_INACTIF';
export function reconcile(results, events, before, rows, titleColumn) {
  const known = new Set([...before, ...results.map(r => r.row)]);
  const fresh = rows.filter(r => !known.has(r.id));
  return results.map((r, i) => {
    if (!r.code || !unsure(r.code)) return r;
    const at = fresh.findIndex(x => flat(x[titleColumn]) === flat(events[i].titre));
    return at < 0 ? r : { note: r.note, row: fresh.splice(at, 1)[0].id };
  });
}
