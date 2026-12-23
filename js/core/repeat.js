// La prochaine fois d'un événement, répété ou non. La règle de répétition est celle de Calendar+ (colonnes Repeat et RepeatUntil de ses événements), dépliée par le noyau du calendrier du kit. Pur.
import { intervallesDeSerie } from '../../kit/js/calendrier/noyau/repetitions.js';

const YEAR = 366 * 86400;
// { start, end } en secondes, `row` la ligne de l'événement ; null quand il est passé. Une règle que le kit ne lit pas vaut un événement seul.
export function nextTime({ start, end }, zone, row, now) {
  const once = end > now || start >= now ? { start, end } : null;
  if (!row.Repeat) return once;
  const found = intervallesDeSerie({ debut: start, fin: end, fuseau: zone, regle: row.Repeat, jusquau: typeof row.RepeatUntil === 'number' ? row.RepeatUntil : null }, { de: now, a: Math.max(now, start) + YEAR });
  if (!found) return once;
  const [first] = found.intervalles;
  return first ? { start: first.debut, end: first.fin } : null;
}
