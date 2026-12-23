// Les cartes mentales à l'écran : l'aperçu avant de poser une carte lue dans un fichier, et la fenêtre qui en écrit une. La lecture et l'écriture sont dans js/core/ (mindread, mindwrite, tree).
import { h } from '../../kit/js/dom.js';
import { ModalBase } from '../../kit/js/modal-base.js';
import { safeUrl } from '../core/clipboard.js';
import { FORMATS } from '../core/mindwrite.js';
import { toElements, toMap } from '../core/tree.js';
import { measure } from './render.js';
import { field, say, select } from './widgets.js';

const MANY = 2000; // au-delà, on prévient que ce sera long
export class MindWindow {
  constructor(app) { this.app = app; this.layout = 'tree'; this.format = 'opml'; this.loose = true; }
  // Une seule fenêtre pour les deux sens.
  open(title, ok, act) {
    const { t } = this.app;
    if (!this.win) {
      this.win = ModalBase.create({ id: 'bp-mind', titleId: 'bp-mind-title', onEscape: () => this.giveUp() });
      Object.assign(this, this.win.addButtons());
      this.cancel.addEventListener('click', () => this.giveUp());
      this.ok.addEventListener('click', () => this.act());
    }
    this.act = act;
    this.win.title.textContent = title;
    this.cancel.textContent = t('common.cancel');
    this.ok.textContent = ok;
    this.ok.disabled = false;
    this.ok.title = '';
  }
  giveUp() { this.win.hide(); this.closed?.(); }

  // ---------- importer ----------
  // Montre ce qui a été lu et demande la disposition. Rend `layout`, ou null si la personne renonce.
  preview(map, name) {
    const { t } = this.app;
    return new Promise(resolve => {
      this.closed = () => { this.closed = null; resolve(null); };
      this.open(t('mind.import'), t('insert.place'), () => { this.closed = null; const { layout } = this; this.win.hide(); resolve(layout); });
      if (map.roots.some(r => r.children.some(c => c.side === 'left'))) this.layout = 'radial';
      const lost = Object.entries(map.ignored).map(([kind, n]) => t(`mind.lost.${kind}`, { n }));
      const branches = map.roots.length > 1 ? map.roots : map.roots[0].children;
      this.win.body.replaceChildren(h('div', { class: 'bp-form' },
        h('div', { class: 'bp-mind-head' }, h('b', null, map.roots.length > 1 ? name : map.roots[0].text || name), h('small', null, [t('mind.count', { n: map.count }), map.relations.length && t('mind.relations', { n: map.relations.length })].filter(Boolean).join(' · '))),
        h('ul', { class: 'bp-task-list bp-mind-list' }, branches.slice(0, 6).map(b => h('li', null, b.text.replace(/\s+/g, ' ').slice(0, 80) || '…')), branches.length > 6 && h('li', null, t('mind.others', { n: branches.length - 6 }))),
        field(t('mind.layout'), select([{ value: 'tree', label: t('mind.tree') }, { value: 'radial', label: t('mind.radial') }], this.layout, v => { this.layout = v; })),
        lost.length > 0 && h('p', { class: 'bp-note-line' }, t('mind.lost', { list: lost.join(', ') })),
        map.count > MANY && h('p', { class: 'bp-note-line' }, t('mind.many', { n: map.count }))));
      this.win.show(this.ok);
    });
  }
  elements(map, layout, imageOf) { return toElements(map, { measure, layout, imageOf, by: this.app.me.name }); }

  // ---------- exporter ----------
  // Les textes tels qu'on les lit à l'écran : une carte vivante part avec son titre, une image avec sa description.
  read(list, more) {
    const { app } = this;
    return toMap(list, { title: app.board?.name ?? '', textOf: el => el.text.trim() || app.titleOf(el), linkOf: el => (el.link?.kind === 'url' ? safeUrl(el.link.url) ?? '' : ''), ...more });
  }
  export(list, save) {
    const { app } = this;
    const { t } = app;
    this.closed = null;
    const first = this.read(list);
    if (!first.count && !first.alone) { say(t('export.empty')); return; }
    const chosen = app.selected().filter(el => list.includes(el) && !['line', 'frame', 'pen'].includes(el.type));
    let root = chosen.length === 1 && first.roots.length ? chosen[0].key : first.roots[0]?.id ?? '';
    const make = () => { const format = FORMATS[this.format]; return { format, map: this.read(list, { rootKey: root || null, loose: this.loose || !first.roots.length ? t('mind.loose') : null }) }; };
    this.open(t('mind.export'), t('mind.download'), () => { const { format, map } = make(); this.win.hide(); save(format.write(map), format); });
    // Les sujets proposés au centre : les têtes possibles d'abord, puis tout ce qui est relié.
    const titled = key => { const el = app.store.get(key); return { value: key, label: app.titleOf(el).slice(0, 60) }; };
    const heads = [...new Set([root, ...first.tied, ...first.roots.map(r => r.id), ...first.roots.flatMap(r => r.children.map(c => c.id))])].filter(k => app.store.get(k)).slice(0, 60);
    const draw = () => {
      const { format, map } = make();
      const lost = [!format.relations && map.relations.length && t('mind.lost.relations', { n: map.relations.length }), !format.notes && list.some(el => el.type === 'note' && el.text) && map.roots.some(function has(n) { return Boolean(n.note) || n.children.some(has); }) && t('mind.lost.notes'),
        map.lost.pens && t('mind.lost.pens', { n: map.lost.pens }), map.lost.frames && t('mind.lost.frames', { n: map.lost.frames }), map.lost.alone && t('mind.lost.alone', { n: map.lost.alone })].filter(Boolean);
      this.win.body.replaceChildren(h('div', { class: 'bp-form' },
        field(t('mind.format'), select(Object.keys(FORMATS).map(id => ({ value: id, label: t(`mapfile.${id}`) })), this.format, id => { this.format = id; draw(); this.win.body.querySelector('select').focus(); }), t(`mapfile.${this.format}.hint`)),
        first.roots.length > 0 && field(t('mind.root'), select(heads.map(titled), root, key => { root = key; draw(); })),
        first.roots.length > 0 && first.alone > 0 && h('label', { class: 'bp-check' }, h('input', { type: 'checkbox', checked: this.loose, on: { change: e => { this.loose = e.target.checked; draw(); this.win.body.querySelector('[type="checkbox"]').focus(); } } }), h('span', null, t('mind.keepLoose', { n: first.alone, title: t('mind.loose') }))),
        h('p', { class: 'bp-note-line' }, [t('mind.count', { n: map.count }), lost.length && t('mind.lost', { list: lost.join(', ') })].filter(Boolean).join('. '))));
    };
    draw();
    this.win.show(this.win.body.querySelector('select'));
  }
}
