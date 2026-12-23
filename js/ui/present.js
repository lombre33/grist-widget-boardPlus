// Présenter : chaque cadre du tableau est un écran, dans l'ordre de lecture (de haut en bas, puis de gauche à droite).
import { h } from '../../kit/js/dom.js';
import { Dialogs } from '../../kit/js/dialogs.js';
import { GfsLink } from '../../kit/js/gfs-link.js';
import { inFrame, readingOrder } from '../core/geometry.js';
import { ZOOM } from './camera.js';
import { bar, button } from './widgets.js';

export class Presenter {
  constructor(app) { this.app = app; this.node = h('div', { class: 'bp-present bp-float-bar', hidden: true }); app.on('language', () => this.render()); app.on('state', () => { if (app.mode !== 'present') this.node.hidden = true; }); }
  async start(from = null) {
    const { app } = this;
    app.store.see(false);
    this.slides = readingOrder(app.store.frames().filter(f => !app.store.folded(f) && !app.store.hidden.has(f.key))).map(f => f.key);
    if (!this.slides.length) {
      const go = await Dialogs.confirm({ title: app.t('present.empty'), message: app.t('present.emptyWhy'), confirmLabel: app.t('present.makeFrame') });
      if (go && app.canEdit()) app.setTool('frame');
      return;
    }
    this.index = Math.max(0, this.slides.indexOf(from));
    this.before = { x: app.camera.x, y: app.camera.y, z: app.camera.z };
    app.select([]);
    app.setMode('present');
    GfsLink.hideBar(true);
    document.documentElement.requestFullscreen?.().catch(() => {});
    this.leave = () => { if (!document.fullscreenElement && this.full) this.stop(); this.full = Boolean(document.fullscreenElement); setTimeout(() => this.show(false), 60); };
    this.full = false;
    document.addEventListener('fullscreenchange', this.leave);
    app.stage.focus({ preventScroll: true });
    this.show();
  }
  stop() {
    const { app } = this;
    if (app.mode !== 'present') return;
    document.removeEventListener('fullscreenchange', this.leave);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    GfsLink.hideBar(false);
    this.only(null);
    app.store.unpeek();
    app.setMode('edit');
    this.render(); // la barre s'en va avec la présentation
    app.camera.goto(this.before.x, this.before.y, this.before.z);
  }
  // On ne montre que le cadre présenté et ce qu'il contient ; `null` remontre tout.
  only(frame) {
    for (const [key, n] of this.app.renderer.nodes) { const o = this.app.store.get(key); n.classList.toggle('bp-aside', Boolean(frame && o && !inFrame(frame, o, k => this.app.store.get(k)))); }
  }
  go(step) { const next = this.index + step; if (next < 0 || next >= this.slides.length) return; this.index = next; this.app.video.stop(); this.show(); }
  // Un lien du tableau : le cadre visé, ou celui qui contient l'élément visé.
  goTo(el) {
    const at = this.slides.findIndex(k => k === el.key || inFrame(this.app.store.get(k), el, o => this.app.store.get(o)));
    if (at < 0) return false;
    this.go(at - this.index);
    return true;
  }
  show(smooth = true) {
    const { app } = this;
    if (app.mode !== 'present') return;
    this.slides = this.slides.filter(k => app.store.has(k));
    const el = app.store.get(this.slides[this.index]);
    if (!el) { this.stop(); return; }
    app.camera.resize();
    app.camera.fit(el, { max: ZOOM.max, pad: [24, 24, 56, 24], smooth });
    this.only(el);
    this.render();
  }
  render() {
    const { app } = this;
    this.node.hidden = app.mode !== 'present';
    if (this.node.hidden) return;
    const { t } = app;
    const [n, total] = [this.index + 1, this.slides.length];
    bar(this.node, button({ id: 'prev', icon: 'left', label: t('present.prev'), key: '←', reason: n === 1 ? t('present.first') : null, run: () => this.go(-1) }), h('span', { class: 'bp-present-count' }, `${n} / ${total}`), button({ id: 'next', icon: 'right', label: t('present.next'), key: '→', reason: n === total ? t('present.last') : null, run: () => this.go(1) }),
      h('span', { class: 'bp-present-name' }, app.store.get(this.slides[this.index])?.text ?? ''), button({ id: 'stop', icon: 'close', text: t('present.stop'), run: () => this.stop() }));
  }
  key(e) {
    const step = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ' ': 1, Enter: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key];
    if (e.key === 'Escape' && this.app.video.stop()) { e.preventDefault(); return; }
    if (e.key === 'Escape') { e.preventDefault(); this.stop(); } else if (step && !(e.target.closest?.('button') && [' ', 'Enter'].includes(e.key))) { e.preventDefault(); this.go(step); }
  }
}
