// En bas à droite : le zoom et la carte du tableau (cliquer ou glisser dedans déplace la vue).
import { h } from '../../kit/js/dom.js';
import { boxOf, union } from '../core/geometry.js';
import { extentOf } from '../core/svg.js';
import { PALETTE } from '../core/palette.js';
import { button, divider, refill } from './widgets.js';
import { openMenu } from './menu.js';

const [W, H] = [168, 104];
export class ZoomBar {
  constructor(app) {
    this.app = app;
    this.canvas = h('canvas', { class: 'bp-map', width: W * 2, height: H * 2, 'aria-hidden': 'true' });
    this.bar = h('div', { class: 'bp-zoom bp-float-bar', role: 'toolbar' });
    this.node = h('div', { class: 'bp-corner' }, this.canvas, this.bar);
    const jump = e => { if (e.buttons !== 1 || !this.scale) return; const r = this.canvas.getBoundingClientRect(); app.follow(null); app.camera.centerOn({ x: (e.clientX - r.left) / this.scale + this.origin.x, y: (e.clientY - r.top) / this.scale + this.origin.y }, app.camera.z, false); };
    this.canvas.addEventListener('pointerdown', e => { this.canvas.setPointerCapture(e.pointerId); jump(e); });
    this.canvas.addEventListener('pointermove', jump);
    for (const type of ['state', 'language', 'options']) app.on(type, () => this.render());
    app.on('camera', () => this.later());
    app.on('elements', () => this.later());
  }
  render() {
    const { app } = this;
    const { t, camera } = app;
    this.node.hidden = app.mode !== 'edit';
    this.canvas.hidden = !app.options.map || !app.store.size;
    this.bar.setAttribute('aria-label', t('zoom.label'));
    refill(this.bar, button({ id: 'zoom-out', icon: 'minus', label: t('zoom.out'), key: t('key.zoomOut'), run: () => camera.zoomAt(camera.z / 1.25) }),
      button({ id: 'zoom', text: `${Math.round(camera.z * 100)} %`, label: t('zoom.label'), run: n => openMenu(n, [{ label: t('zoom.fit'), key: t('key.fit'), icon: 'fit', run: () => app.fit() }, { label: t('zoom.selection'), key: t('key.fitSelection'), icon: 'select', reason: app.sel.size ? undefined : t('why.selection'), run: () => app.fit(app.selected()) }, null, ...[10, 50, 100, 200, 400].map(p => ({ label: `${p} %`, run: () => camera.zoomAt(p / 100) }))]) }),
      button({ id: 'zoom-in', icon: 'plus', label: t('zoom.in'), key: t('key.zoomIn'), run: () => camera.zoomAt(camera.z * 1.25) }), divider(), button({ id: 'fit', icon: 'fit', label: t('zoom.fit'), key: t('key.fit'), run: () => app.fit() }));
    this.draw();
  }
  later() { if (this.frame) return; this.frame = requestAnimationFrame(() => { this.frame = 0; const label = this.bar.querySelector('[data-id="zoom"] .bp-btn-text'); if (label) label.textContent = `${Math.round(this.app.camera.z * 100)} %`; this.canvas.hidden = !this.app.options.map || !this.app.store.size; this.draw(); }); }
  draw() {
    const { app, canvas } = this;
    if (canvas.hidden || this.node.hidden) return;
    const g = canvas.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W * 2, H * 2);
    const list = app.store.seen();
    const view = app.camera.view();
    const u = union([extentOf(list, k => app.store.get(k)), view].filter(Boolean));
    this.scale = Math.min(W / u.w, H / u.h) * 0.94;
    this.origin = { x: u.x - (W / this.scale - u.w) / 2, y: u.y - (H / this.scale - u.h) / 2 };
    const k = this.scale * 2;
    g.setTransform(k, 0, 0, k, -this.origin.x * k, -this.origin.y * k);
    for (const el of list) {
      if (el.type === 'line') continue;
      const b = boxOf(el);
      const p = PALETTE[el.color] ?? PALETTE.gray;
      if (el.type === 'frame') { g.strokeStyle = p.strong; g.lineWidth = 2 / k; g.globalAlpha = 0.5; g.strokeRect(b.x, b.y, b.w, b.h); g.globalAlpha = 1; continue; }
      g.fillStyle = el.type === 'note' ? p.soft : p.strong;
      g.globalAlpha = el.type === 'note' ? 1 : 0.55;
      g.fillRect(b.x, b.y, Math.max(b.w, 3 / k), Math.max(b.h, 3 / k));
      g.globalAlpha = 1;
    }
    g.strokeStyle = getComputedStyle(canvas).color;
    g.lineWidth = 3 / k;
    g.strokeRect(view.x, view.y, view.w, view.h);
  }
}
