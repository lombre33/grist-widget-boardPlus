// Les modèles de départ : des éléments prêts à poser. Les textes viennent de `t` (js/texts.js), dans la langue de la personne.
import { cloneAll, newKey, normalize } from './model.js';
import { DESIGNS } from './designs.js';
import { defOf, heightFor, WIDTH } from './activity.js';
import { estimate } from './textfit.js';
import { kinship, movesOf } from './branch.js';

const frame = (x, y, w, h, text, color = 'gray') => normalize({ type: 'frame', x, y, w, h, text, color });
const note = (x, y, text, color = 'yellow', extra = {}) => normalize({ type: 'note', x, y, w: 160, h: 160, text, color, ...extra });
const title = (x, y, text, w = 800) => normalize({ type: 'text', x, y, w, h: 48, text, style: { size: 32, bold: true } });
const shape = (kind, x, y, w, h, text, color = 'gray', style = {}) => normalize({ type: 'shape', x, y, w, h, text, color, style: { shape: kind, fill: 'soft', ...style } });
const link = (a, b, style = {}) => normalize({ type: 'line', from: a.key, to: b.key, style: { end: 'arrow', ...style } });
const lay = els => els.map((el, i) => ({ ...el, z: i + 1 }));

function columns(t, id, colors, { w = 420, h = 620, samples = 1 } = {}) {
  const names = [1, 2, 3, 4].map(n => t(`tpl.${id}.${n}`)).slice(0, colors.length);
  return lay([title(0, -120, t(`tpl.${id}`)), ...names.map((name, i) => frame(i * (w + 40), 0, w, h, name)),
    ...names.flatMap((_, i) => Array.from({ length: samples }, (__, k) => note(i * (w + 40) + 30 + k * 180, 40, k || i ? '' : t('tpl.sample'), colors[i])))]);
}
const retro = t => columns(t, 'retro', ['green', 'pink', 'blue'], { samples: 2 });
const kanban = t => columns(t, 'kanban', ['yellow', 'orange', 'green']);
function swot(t) {
  const colors = ['green', 'orange', 'blue', 'pink'];
  return lay([title(0, -120, t('tpl.swot')), ...colors.flatMap((c, i) => { const x = (i % 2) * 580; const y = Math.floor(i / 2) * 440; return [frame(x, y, 540, 380, t(`tpl.swot.${i + 1}`)), note(x + 30, y + 40, '', c)]; })]);
}
function empathy(t) {
  const who = shape('ellipse', 440, 262, 220, 150, t('tpl.empathy.who'), 'blue');
  const places = [[0, 0], [580, 0], [0, 520], [580, 520]]; // entre les deux rangées, la place des titres du bas, même vus de loin
  return lay([title(0, -120, t('tpl.empathy')), ...places.flatMap(([x, y], i) => [frame(x, y, 520, 360, t(`tpl.empathy.${i + 1}`)), note(x + (i % 2 ? 320 : 30), y + (i > 1 ? 170 : 40), '', ['yellow', 'green', 'pink', 'purple'][i])]), who]);
}
function timeline(t) {
  const steps = [1, 2, 3, 4].map(n => shape('ellipse', (n - 1) * 300, 200, 60, 60, String(n), 'blue', { fill: 'solid' }));
  const notes = steps.map((s, i) => note(s.x - 50, i % 2 ? 320 : -10, t(`tpl.timeline.${i + 1}`), i % 2 ? 'green' : 'yellow'));
  return lay([title(-50, -130, t('tpl.timeline')), ...steps.slice(1).map((s, i) => link(steps[i], s, { route: 'straight', width: 3 })), ...steps, ...notes]);
}
function mindmap(t) {
  const root = shape('round', 0, 0, 240, 90, t('tpl.mindmap.root'), 'blue', { fill: 'solid', bold: true, size: 18 });
  const places = [[360, -160, 'green'], [360, 100, 'orange'], [-340, -160, 'purple'], [-340, 100, 'pink']];
  const ideas = places.map(([x, y, c], i) => shape('round', x, y, 200, 70, `${t('tpl.mindmap.idea')} ${i + 1}`, c));
  const list = [root, ...ideas, ...ideas.map((el, i) => link(root, el, { route: 'curve', end: 'none', s1: i < 2 ? 'e' : 'w', s2: i < 2 ? 'w' : 'e' }))];
  // Rangée comme l'app range : la carte se réarrange alors toute seule à chaque sujet ajouté.
  const at = new Map(movesOf(kinship(list), root.key).map(m => [m.key, m]));
  return lay(list.map(el => ({ ...el, ...at.get(el.key) })));
}
function flow(t) {
  const a = shape('round', 0, 0, 180, 70, t('tpl.flow.start'), 'green');
  const b = shape('rect', 0, 150, 180, 90, t('tpl.flow.step'), 'blue');
  const c = shape('diamond', -20, 320, 220, 140, t('tpl.flow.test'), 'orange');
  const d = shape('rect', 320, 345, 180, 90, t('tpl.flow.fix'), 'pink');
  const e = shape('round', 0, 550, 180, 70, t('tpl.flow.end'), 'green');
  return lay([a, b, c, d, e, link(a, b), link(b, c), { ...link(c, e), text: t('common.yes') }, { ...link(c, d, { s1: 'e', s2: 'w' }), text: t('common.no') }, link(d, b, { s1: 'n', s2: 'e' })]);
}

const ask = (x, y, act, text, color, style = {}) => { const el = normalize({ type: 'activity', x, y, w: WIDTH, text, color, style: { act, ...style } }); return { ...el, h: heightFor(defOf(el), estimate) }; };
function meeting(t) {
  const m = k => t(`tpl.meeting.${k}`);
  const options = list => list.map((text, i) => ({ id: `o${i + 1}`, text }));
  const [w, h] = [440, 430];
  const at = i => i * (w + 40) + 40;
  const quiz = 2 * (w + 40);
  return lay([title(0, -150, t('tpl.meeting')), frame(0, 0, w, 2 * h - 50, m(1)), frame(w + 40, 0, w, 2 * h - 50, m(2)), frame(quiz, 0, w, 2 * h - 50, m(3)), frame(3 * (w + 40), 0, w, 2 * h - 50, m(4)),
    ask(at(0), 40, 'scale', m('mood'), 'orange', { low: m('low'), high: m('high') }), ask(at(0), 420, 'words', m('word'), 'green'),
    ask(at(1), 40, 'poll', m('topic'), 'blue', { options: options([m('a'), m('b'), m('c')]) }),
    ask(at(2), 40, 'quiz', m('quiz'), 'purple', { options: options(['1 240', '1 440', '2 400']), right: ['o2'], secs: 20 }), ask(at(2), 420, 'ranking', m('lead'), 'yellow'),
    ask(at(3), 40, 'open', m('idea'), 'pink')]);
}

export const TEMPLATES = Object.freeze([
  { id: 'retro', make: retro }, { id: 'kanban', make: kanban }, { id: 'mindmap', make: mindmap }, { id: 'flow', make: flow }, { id: 'swot', make: swot }, { id: 'timeline', make: timeline },
  { id: 'empathy', make: empathy }, { id: 'meeting', make: meeting }, ...DESIGNS,
]);
// Les modèles d'une sorte : 'board' (un tableau), 'design' ou 'screen'.
export const templatesOf = kind => TEMPLATES.filter(m => (m.kind ?? 'board') === kind);
export function fromTemplate(id, t) {
  const found = TEMPLATES.find(x => x.id === id);
  if (!found) return null;
  return cloneAll(found.make(t));
}
