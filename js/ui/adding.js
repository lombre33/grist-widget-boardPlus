// Tout ce que l'on peut ajouter, en un seul endroit : le menu du clic droit (« Ajouter », son deuxième volet s'ouvre au survol), la touche A, et les raccourcis.
import { normalize, round, SHAPES } from '../core/model.js';
import { shapeIcon } from './styles.js';
import { h } from '../../kit/js/dom.js';
import { placeFree } from './live-tabs.js';
import { reasonOf } from './extensions.js';
import { openMenu } from './menu.js';

export class Adding {
  constructor(app) { this.app = app; }
  // Où poser : sous le pointeur s'il est sur le tableau, sinon au milieu de l'écran.
  get spot() { const { cursor, camera } = this.app; const v = camera.view(); return cursor && cursor.x > v.x && cursor.x < v.x + v.w && cursor.y > v.y && cursor.y < v.y + v.h ? { ...cursor } : { ...camera.center }; }
  shape(p, shape = this.app.options.shape) {
    const { app } = this;
    const k = app.scale;
    app.writeAt(normalize({ type: 'shape', w: 180 * k, h: 110 * k, color: app.options.shapeColor, by: app.me.name, z: app.store.topZ() + 1, style: { shape, fill: app.options.fill, ...(k === 1 ? {} : { width: round(2 * k), size: round(14 * k) }) } }), p);
  }
  frame(p) { const { app } = this; const k = app.scale; app.writeAt(normalize({ type: 'frame', w: 760 * k, h: 500 * k, text: app.t('el.frame'), by: app.me.name, z: app.store.topZ() + 1 }), p); }
  // Les entrées, posées au point `p` ; `el` : l'élément sous le clic, pour lui ajouter un enfant ou un frère.
  items(p, el = null) {
    const { app } = this;
    const { t } = app;
    const reason = app.readOnly ? t('state.readOnlyWhy') : undefined;
    const one = (label, name, key, run) => ({ label, icon: name, key, reason, run });
    const insert = (source, name, key) => one(t(`insert.${source}`), name, key, () => app.insert(source, p));
    const tiles = () => h('div', { class: 'bp-menu-tiles', role: 'group', 'aria-label': t('tool.shape') }, SHAPES.map(s => h('button', { type: 'button', class: 'bp-tile', role: 'menuitem', title: t(`shape.${s}`), 'aria-label': t(`shape.${s}`), dataset: { shape: s } }, shapeIcon(s))));
    return [
      ...(el ? [one(t('map.child'), 'child', 'Tab', () => app.map.child(el)), ...(app.store.kin.parents.has(el.key) ? [one(t('map.sibling'), 'sibling', app.map.isTopic(el) ? t('key.enter') : '', () => app.map.sibling(el))] : []), null] : []),
      one(t('tool.note'), 'note', 'N', () => app.addNote(p)), one(t('tool.text'), 'text', 'T', () => app.addText(p)), { node: tiles, pick: b => this.shape(p, b.dataset.shape), reason },
      one(t('tool.frame'), 'frame', 'F', () => this.frame(p)), one(t('map.new'), 'map', 'D', () => app.map.root(p)), one(t('tool.line'), 'line', 'L', () => app.setTool('line')), one(t('add.table'), 'table', 'G', () => placeFree(app, p)), null,
      one(t('insert.image'), 'image', 'U', () => app.files.pick('image', p)), { ...one(t('insert.pdf'), 'document', '', () => app.files.pick('pdf', p)), ...(!reason && reasonOf('pdf', t) ? { reason: reasonOf('pdf', t), explain: () => app.files.addPdf(null, p) } : {}) }, one(t('add.link'), 'link', 'K', () => app.insert('link', p)), one(t('board.templates'), 'grid', 'W', () => app.pickTemplate(p)), one(t('activity.add'), 'words', 'Q', () => { app.commands.next = p; app.activities.create(); }), null,
      insert('task', 'task', 'J'), insert('event', 'event'), insert('calendar', 'month'), insert('kanban', 'kanban'), insert('grid', 'table'), insert('person', 'person'), insert('row', 'row'), insert('file', 'document', 'I'), insert('chart', 'rapport'), null,
      one(t('tool.comment'), 'comment', 'C', () => app.comments.compose(p, el?.key ?? null)),
    ];
  }
  entry(p, el = null) { return { label: this.app.t('add.title'), icon: 'plus', key: 'A', sub: () => this.items(p, el) }; }
  // Touche A : le même menu, sous le pointeur, au clavier.
  open() { const { app } = this; const p = this.spot; const s = app.camera.toScreen(p); const r = app.stage.getBoundingClientRect(); openMenu({ x: s.x + r.left, y: s.y + r.top }, [{ title: app.t('add.title') }, ...this.items(p)], { label: app.t('add.title') }); }
  // Une touche = un ajout. Rend vrai si la touche en est un.
  key(k) {
    const { app } = this;
    const run = { a: () => this.open(), d: () => app.map.root(this.spot), k: () => app.insert('link', this.spot), g: () => placeFree(app, this.spot), u: () => app.files.pick('image', this.spot), j: () => app.insert('task', this.spot), w: () => app.pickTemplate(this.spot) }[k];
    if (!run) return false;
    if (app.readOnly) app.say(app.t('state.readOnlyWhy')); else run();
    return true;
  }
}
