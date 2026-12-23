// Le tableau vide : par quoi commencer, en un clic. Chaque départ est posé au milieu de ce qui se voit.
import { h } from '../../kit/js/dom.js';
import { icon } from './icons.js';
import { grey } from './widgets.js';

const STARTS = [['note', 'note', 'yellow', app => app.addNote(app.middle)], ['map', 'map', 'blue', app => app.map.root(app.middle)], ['activity', 'rapport', 'pink', app => { app.commands.next = app.middle; app.activities.create(); }], ['template', 'frame', 'green', app => app.pickTemplate()], ['import', 'import', 'purple', app => app.files.pick()]];
export function startHint(app) {
  const { t } = app;
  const reason = app.readOnly ? t('state.readOnlyWhy') : null;
  app.hint.replaceChildren(h('b', null, t('hint.title')), h('div', { class: 'bp-starts bp-ui' }, STARTS.map(([id, name, color, run]) => grey(h('button', { type: 'button', class: 'bp-start', dataset: { id: `start-${id}`, color }, on: { click: () => run(app) } }, h('span', { class: 'bp-start-icon' }, icon(name, 22)), h('span', null, t(`start.${id}`))), reason))), h('p', null, t('hint.text')));
}
