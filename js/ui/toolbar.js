// La barre d'outils, à gauche du tableau : choisir un outil, et ses réglages dans un volet à côté.
import { h } from '../../kit/js/dom.js';
import { bar, button, divider } from './widgets.js';
import { closeFloating, openPanel } from './menu.js';
import { dashes, fills, routes, shapes, swatches, widths, caps } from './styles.js';

const TOOLS = [['select', 'V'], ['hand', 'H'], null, ['note', 'N'], ['text', 'T'], ['shape', 'R'], ['line', 'L'], ['frame', 'F'], null, ['pen', 'P'], ['marker', 'M'], ['eraser', 'E'], null, ['comment', 'C']];
const OPTIONS = ['note', 'shape', 'line', 'pen', 'marker'];
export class Toolbar {
  constructor(app) {
    this.app = app;
    this.node = h('div', { class: 'bp-toolbar bp-float-bar', role: 'toolbar', 'aria-orientation': 'vertical', 'aria-label': app.t('bar.tools') });
    app.on('tool', () => this.render());
    app.on('state', () => this.render());
    app.on('drawers', () => this.render());
    app.on('language', () => { this.node.setAttribute('aria-label', app.t('bar.tools')); this.render(); });
    app.on('history', () => this.history());
  }
  render() {
    const { app } = this;
    const { t } = app;
    this.node.hidden = app.mode !== 'edit';
    const reason = app.readOnly ? t('state.readOnlyWhy') : null;
    bar(this.node, TOOLS.map(tool => {
      if (!tool) return divider();
      const [id, key] = tool;
      return button({ id: `tool-${id}`, icon: id, label: t(`tool.${id}`), key, active: app.tool === id, reason: ['select', 'hand'].includes(id) ? null : reason, run: node => this.choose(id, node) });
    }), button({ id: 'tool-insert', icon: 'insert', label: t('tool.insert'), key: 'I', reason, run: () => app.insert() }),
    button({ id: 'tool-activity', icon: 'rapport', label: t('activity.add'), key: 'Q', reason, run: () => app.activities.create() }),
    app.design.button({ id: 'tool-studio', icon: 'studio', label: t('tool.studio'), key: 'S', active: app.studioOpen, run: () => app.openStudio(!app.studioOpen) }), divider(),
    button({ id: 'undo', icon: 'undo', label: t('tool.undo'), key: t('key.undo'), reason: reason ?? (app.store.canUndo ? null : t('why.undo')), run: () => app.commands.undo() }),
    button({ id: 'redo', icon: 'redo', label: t('tool.redo'), key: t('key.redo'), reason: reason ?? (app.store.canRedo ? null : t('why.redo')), run: () => app.commands.redo() }));
  }
  history() { const now = `${this.app.store.canUndo}${this.app.store.canRedo}`; if (now !== this.last) { this.last = now; this.render(); } }
  choose(id, node) {
    const same = this.app.tool === id;
    this.app.setTool(id);
    if (!OPTIONS.includes(id)) { closeFloating(false); return; }
    const flat = this.node.offsetWidth > this.node.offsetHeight; // en rangée, sur un téléphone
    openPanel(this.node.querySelector(`[data-id="tool-${id}"]`) ?? node, this.app.t(`tool.${id}`), this.options(id), flat ? { focus: same } : { side: 'right', focus: same, edge: this.node });
  }
  options(id) {
    const { app } = this;
    const { t, options: o } = app;
    const set = patch => { app.setOptions(patch); closeFloating(false); app.stage.focus({ preventScroll: true }); };
    return {
      note: () => [swatches(t, o.noteColor, noteColor => set({ noteColor }))],
      shape: () => [shapes(t, o.shape, shape => set({ shape })), fills(t, o.fill, fill => set({ fill })), swatches(t, o.shapeColor, shapeColor => set({ shapeColor }), true)],
      line: () => [routes(t, o.route, route => set({ route })), caps(t, 'end', o.end, end => set({ end })), dashes(t, o.dash, dash => set({ dash })), swatches(t, o.lineColor, lineColor => set({ lineColor }), true)],
      pen: () => [swatches(t, o.penColor, penColor => set({ penColor }), true), widths(t, o.penWidth, penWidth => set({ penWidth }))],
      marker: () => [swatches(t, o.markerColor, markerColor => set({ markerColor }))],
    }[id]();
  }
}
