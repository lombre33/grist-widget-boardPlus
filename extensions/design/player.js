// Lire une maquette : un écran à la fois, à la taille de la fenêtre ; ses liens se cliquent, les cases se cochent. Les éléments sont ceux du tableau, recopiés : un changement fait par une autre personne se voit tout de suite.
import { h } from '../../kit/js/dom.js';
import { GfsLink } from '../../kit/js/gfs-link.js';
import { inFrame } from '../../js/core/geometry.js';
import { Walk, goOf, screensOf } from '../../js/core/proto.js';
import { bar, button, say } from '../../js/ui/widgets.js';

const PAD = { x: 24, top: 16, bottom: 64 };
export class Player {
  constructor(app, design) {
    this.app = app;
    this.design = design;
    this.view = h('div', { class: 'bp-play-view' });
    this.bar = h('div', { class: 'bp-present bp-float-bar' });
    this.node = h('div', { class: 'bp-reader', role: 'region', hidden: true }, this.view, this.bar);
    this.live = new Map(); // les activités de l'écran lu : on y répond pour de vrai
    this.states = new Map(); // les cases cochées pendant la lecture, jamais enregistrées
    app.on('elements', () => { if (this.playing) this.show('none'); });
    app.on('language', () => { if (this.playing) this.show('none'); });
    new ResizeObserver(() => { if (this.playing) { this.size(); app.video.follow(); } }).observe(this.node);
  }
  get playing() { return this.app.mode === 'play'; }
  get screens() { return screensOf(this.app.store.list()); }
  get screen() { return this.app.store.get(this.walk?.now); }
  start(key = null) {
    const { app } = this;
    const { screens } = this;
    if (!screens.length) { say(app.t('proto.noScreens')); return; }
    this.walk = new Walk(screens.some(s => s.key === key) ? key : screens[0].key);
    this.states.clear();
    this.back = document.activeElement;
    app.select([]);
    app.setMode('play');
    this.node.hidden = false;
    GfsLink.hideBar(true);
    // En plein écran, le navigateur garde Échap pour lui : la vidéo se ferme d'abord.
    this.leave = () => { if (!document.fullscreenElement && this.full && !app.video.stop()) this.stop(); this.full = Boolean(document.fullscreenElement); };
    this.full = false;
    document.addEventListener('fullscreenchange', this.leave);
    document.documentElement.requestFullscreen?.().catch(() => {});
    this.show('none');
    this.bar.querySelector('[data-id="play-stop"]').focus({ preventScroll: true });
  }
  stop() {
    if (!this.playing) return;
    document.removeEventListener('fullscreenchange', this.leave);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    GfsLink.hideBar(false);
    this.node.hidden = true;
    this.view.replaceChildren();
    this.live.clear();
    this.app.video.stop();
    this.app.setMode('edit');
    if (this.back?.isConnected) this.back.focus({ preventScroll: true }); else this.app.stage.focus({ preventScroll: true });
  }
  // La copie d'un élément sur l'écran lu.
  nodeOf(key) { return this.view.lastChild?.querySelector(`[data-key="${CSS.escape(key ?? '')}"]`) ?? null; }
  // Ce que les autres voient suivre : l'écran lu.
  frameBox() { const s = this.screen; return s ? [s.x, s.y, s.w, s.h].map(Math.round) : null; }

  follow(link) {
    const from = this.walk.now;
    this.app.video.stop();
    const to = this.walk.go(link, this.screens);
    if (to === 'gone') { say(this.app.t('play.gone'), { bad: true }); return; }
    if (to) this.show(link.to === 'back' && link.fx === 'slide' ? 'slide-back' : link.fx, from);
  }
  // Pose l'écran en cours ; avec une transition, l'ancien reste dessous le temps qu'elle dure.
  show(fx = 'none') {
    const { app } = this;
    if (!this.screen) { this.walk = this.screens.length ? new Walk(this.screens[0].key) : null; if (!this.walk) { this.stop(); return; } }
    const focus = this.view.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    const layer = h('div', { class: `bp-play-screen${fx === 'none' ? '' : ` bp-play-${fx}`}` }, this.paint(this.screen));
    const old = this.view.lastChild;
    if (fx === 'none' || !old) this.view.replaceChildren(layer);
    else {
      this.view.replaceChildren(old, layer);
      old.inert = true;
      const done = () => { if (layer.isConnected) old.remove(); };
      layer.addEventListener('animationend', done, { once: true });
      setTimeout(done, 500);
    }
    this.size();
    this.render();
    if (focus) layer.querySelector(`[data-key="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  }
  paint(screen) {
    const { app } = this;
    const get = k => app.store.get(k);
    const world = h('div', { class: 'bp-world' });
    for (const el of app.store.list()) {
      if (!inFrame(screen, el, get) || app.store.away.has(el.key)) continue;
      if (el.type === 'activity') { world.append(this.activity(el)); continue; }
      const source = app.renderer.node(el.key);
      if (!source) continue;
      const n = source.cloneNode(true);
      const drawn = source.querySelectorAll('canvas'); // la copie d'un graphique vivant naît vide
      n.querySelectorAll('canvas').forEach((c, i) => { if (drawn[i].width && drawn[i].height) c.getContext('2d').drawImage(drawn[i], 0, 0); });
      n.classList.remove('bp-off', 'bp-selected', 'bp-peer-sel', 'bp-aside', 'bp-ghost');
      n.removeAttribute('tabindex');
      n.querySelectorAll('.bp-votes').forEach(v => v.remove());
      const link = el.key === screen.key ? null : goOf(el, get);
      const box = el.type === 'ui' && ['check', 'toggle'].includes(el.style.ui);
      if (box && this.states.has(el.key)) app.renderer.ui(n, { ...el, style: { ...el.style, on: this.states.get(el.key) } });
      if (link || box) this.hot(n, el, link);
      n.querySelector('.bp-play')?.addEventListener('click', e => { e.stopPropagation(); app.video.play(el); });
      n.querySelector('.bp-page-show')?.addEventListener('click', e => { e.stopPropagation(); app.pages.show(el); this.show('none'); });
      n.querySelector(':scope > .bp-link')?.addEventListener('click', e => { e.stopPropagation(); app.openCard(el); });
      world.append(n);
    }
    world.style.transform = `translate(${-screen.x}px, ${-screen.y}px)`;
    return h('div', { class: 'bp-play-zoom' }, world);
  }
  // Un sondage garde son nœud d'une lecture à l'autre : ce qu'on y tape et le bouton choisi ne se perdent pas quand une réponse arrive.
  activity(el) {
    const { renderer } = this.app;
    let n = this.live.get(el.key);
    if (!n) { n = renderer.node(el.key)?.cloneNode(false) ?? h('div', { class: 'bp-node' }); n.classList.remove('bp-off', 'bp-selected', 'bp-peer-sel', 'bp-aside', 'bp-ghost'); n.removeAttribute('tabindex'); this.live.set(el.key, n); }
    Object.assign(n.style, { left: '', top: '', width: `${el.w}px`, height: `${el.h}px`, transform: `translate(${el.x}px, ${el.y}px)` });
    renderer.activity(n, el);
    return n;
  }
  // Une réponse ou un lancement redessine l'activité du tableau, et sa copie avec.
  follows(el) { const n = this.playing && this.live.get(el.key); if (n?.isConnected) this.app.renderer.activity(n, el); }
  hot(n, el, link) {
    n.classList.add('bp-hot');
    n.tabIndex = 0;
    n.setAttribute('role', link ? 'link' : 'checkbox');
    if (!link) n.setAttribute('aria-checked', String(this.states.get(el.key) ?? el.style.on !== false));
    const run = () => { if (!link || (el.type === 'ui' && ['check', 'toggle'].includes(el.style.ui))) this.states.set(el.key, !(this.states.get(el.key) ?? el.style.on !== false)); if (link) this.follow(link); else this.show('none'); };
    n.addEventListener('click', run);
    n.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); run(); } });
  }
  size() {
    const s = this.screen;
    if (!s) return;
    const [w, tall] = [this.node.clientWidth, this.node.clientHeight];
    const k = Math.min(2, Math.max(0.05, Math.min((w - PAD.x * 2) / s.w, (tall - PAD.top - PAD.bottom) / s.h)));
    Object.assign(this.view.style, { width: `${s.w * k}px`, height: `${s.h * k}px`, transform: `translate(${Math.round((w - s.w * k) / 2)}px, ${Math.round(PAD.top + Math.max(0, tall - PAD.top - PAD.bottom - s.h * k) / 2)}px)` });
    for (const z of this.view.querySelectorAll('.bp-play-zoom')) z.style.transform = `scale(${k})`;
  }
  render() {
    const { t } = this.app;
    this.node.setAttribute('aria-label', t('play.label'));
    const first = this.walk.canBack ? null : t('play.first');
    bar(this.bar, button({ id: 'play-back', icon: 'left', label: t('play.back'), key: '←', reason: first, run: () => this.goBack() }), button({ id: 'play-restart', icon: 'refresh', label: t('play.restart'), reason: first, run: () => { this.app.video.stop(); this.walk.restart(); this.show('fade'); } }),
      h('span', { class: 'bp-present-name' }, this.screen.text), button({ id: 'play-stop', icon: 'close', text: t('play.stop'), run: () => this.stop() }));
  }
  goBack() { this.follow({ to: 'back', fx: 'slide' }); }
  key(e) {
    if (e.key === 'Escape') { e.preventDefault(); if (!this.app.video.stop()) this.stop(); } else if (e.key === 'ArrowLeft' || e.key === 'Backspace') { e.preventDefault(); this.goBack(); }
  }
}
