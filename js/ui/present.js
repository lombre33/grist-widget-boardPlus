// Présenter : chaque cadre du tableau est un écran, dans l'ordre de lecture (de haut en bas, puis de gauche à droite).
import { h } from '../../kit/js/dom.js';
import { Dialogs } from '../../kit/js/dialogs.js';
import { GfsLink } from '../../kit/js/gfs-link.js';
import { inFrame } from '../core/geometry.js';
import { notesOf, shownSlides } from '../core/slides.js';
import { ZOOM } from './camera.js';
import { bar, button, say } from './widgets.js';
import { Laser } from './slides.js';

export class Presenter {
  constructor(app) { this.app = app; this.node = h('div', { class: 'bp-present bp-float-bar', hidden: true }); this.laser = new Laser(app); this.notes = h('div', { class: 'bp-present-notes', role: 'note', hidden: true }); this.reading = false; app.on('language', () => this.render()); app.on('state', () => { if (app.mode !== 'present') this.node.hidden = true; }); }
  async start(from = null) {
    const { app } = this;
    app.store.see(false);
    const frames = app.store.frames().filter(f => !app.store.folded(f) && !app.store.hidden.has(f.key));
    this.slides = shownSlides(frames).map(f => f.key);
    if (from && frames.some(f => f.key === from) && !this.slides.includes(from)) this.slides = [from]; // présenter à partir d'un écran passé : lui seul
    if (frames.length && !this.slides.length) { say(app.t('slides.allSkipped')); return; }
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
    // En plein écran, le navigateur garde Échap pour lui : la vidéo se ferme d'abord, ici comme au clavier.
    this.leave = () => { if (!document.fullscreenElement && this.full && !app.video.stop()) this.stop(); this.full = Boolean(document.fullscreenElement); setTimeout(() => this.show(false), 60); };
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
    this.laser.set(false);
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
    this.notes.hidden = true;
    if (this.node.hidden) return;
    const { t } = app;
    const notes = notesOf(app.store.get(this.slides[this.index]));
    const [n, total] = [this.index + 1, this.slides.length];
    bar(this.node, button({ id: 'prev', icon: 'left', label: t('present.prev'), key: '←', reason: n === 1 ? t('present.first') : null, run: () => this.go(-1) }), h('span', { class: 'bp-present-count' }, `${n} / ${total}`), button({ id: 'next', icon: 'right', label: t('present.next'), key: '→', reason: n === total ? t('present.last') : null, run: () => this.go(1) }),
      h('span', { class: 'bp-present-name' }, app.store.get(this.slides[this.index])?.text ?? ''), button({ id: 'laser', icon: 'laser', label: t('laser.do'), key: 'L', active: this.laser.on, run: () => this.lase() }), button({ id: 'notes', icon: 'note', label: t('notes.do'), key: 'N', active: this.reading && Boolean(notes), reason: notes ? null : t('notes.none'), run: () => this.read() }), button({ id: 'stop', icon: 'close', text: t('present.stop'), run: () => this.stop() }));
    this.notes.hidden = !this.reading || !notes;
    this.notes.textContent = notes;
  }
  lase() { this.laser.set(!this.laser.on); this.render(); }
  read() { this.reading = !this.reading; this.render(); }
  key(e) {
    const step = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ' ': 1, Enter: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key];
    if (!e.ctrlKey && !e.metaKey && !e.altKey && ['l', 'n'].includes(e.key.toLowerCase())) { e.preventDefault(); if (e.key.toLowerCase() === 'l') this.lase(); else if (notesOf(this.app.store.get(this.slides[this.index]))) this.read(); else say(this.app.t('notes.none')); return; }
    if (e.key === 'Escape' && this.app.video.stop()) { e.preventDefault(); return; }
    if (e.key === 'Escape') { e.preventDefault(); this.stop(); } else if (step && !(e.target.closest?.('button') && [' ', 'Enter'].includes(e.key))) { e.preventDefault(); this.go(step); }
  }
}
