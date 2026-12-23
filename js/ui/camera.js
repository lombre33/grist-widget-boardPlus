// La caméra : où l'on regarde le tableau. Elle convertit écran ↔ tableau et pose la transformation du monde.
export const ZOOM = Object.freeze({ min: 0.01, max: 16 });
// L'échelle inverse des titres de cadre : lisibles de loin, jamais énormes de près.
const inverse = z => (z < 1 ? Math.min(12, 1 / z) : z > 2 ? 2 / z : 1);
export class Camera {
  constructor(stage, world, onChange) { this.stage = stage; this.world = world; this.onChange = onChange; this.x = 0; this.y = 0; this.z = 1; this.anim = 0; this.resize(); }
  resize() { this.rect = this.stage.getBoundingClientRect(); }
  get inverse() { return inverse(this.z); }
  toWorld(cx, cy) { return { x: (cx - this.rect.left - this.x) / this.z, y: (cy - this.rect.top - this.y) / this.z }; }
  toScreen(p) { return { x: p.x * this.z + this.x, y: p.y * this.z + this.y }; }
  get center() { return this.toWorld(this.rect.left + this.rect.width / 2, this.rect.top + this.rect.height / 2); }
  view() { return { x: -this.x / this.z, y: -this.y / this.z, w: this.rect.width / this.z, h: this.rect.height / this.z }; }
  // Une vue impossible (un calcul raté en amont) est refusée : acceptée, elle figerait le tableau jusqu'au rechargement.
  set(x, y, z = this.z) {
    if (![x, y, z].every(Number.isFinite)) return;
    this.x = x; this.y = y; this.z = Math.min(ZOOM.max, Math.max(ZOOM.min, z));
    this.world.style.transform = `translate(${this.x}px, ${this.y}px) scale(${this.z})`;
    this.world.style.setProperty('--inv', String(this.inverse));
    this.onChange();
  }
  stop() { cancelAnimationFrame(this.anim); }
  pan(dx, dy) { this.stop(); this.set(this.x + dx, this.y + dy); }
  zoomAt(z, cx = this.rect.left + this.rect.width / 2, cy = this.rect.top + this.rect.height / 2) {
    this.stop();
    const p = this.toWorld(cx, cy);
    const next = Math.min(ZOOM.max, Math.max(ZOOM.min, z));
    this.set(cx - this.rect.left - p.x * next, cy - this.rect.top - p.y * next, next);
  }
  // Va à une vue, en douceur sauf si la personne préfère sans mouvement.
  goto(x, y, z, smooth = true) {
    this.stop();
    const target = Math.min(ZOOM.max, Math.max(ZOOM.min, z));
    if (!smooth || matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) { this.set(x, y, target); return; }
    const from = [this.x, this.y, this.z];
    const start = performance.now();
    const step = now => {
      const t = Math.min(1, (now - start) / 260);
      const k = 1 - (1 - t) ** 3;
      this.set(from[0] + (x - from[0]) * k, from[1] + (y - from[1]) * k, from[2] + (target - from[2]) * k);
      if (t < 1) this.anim = requestAnimationFrame(step);
    };
    this.anim = requestAnimationFrame(step);
  }
  fit(box, { max = 1.25, pad = [72, 72, 72, 72], smooth = true } = {}) {
    if (!box) { this.goto(this.rect.width / 2, this.rect.height / 2, 1, smooth); return; }
    const [t, r, b, l] = pad;
    const w = Math.max(80, this.rect.width - l - r);
    const h = Math.max(80, this.rect.height - t - b);
    const z = Math.max(ZOOM.min, Math.min(max, w / Math.max(1, box.w), h / Math.max(1, box.h)));
    this.goto(l + w / 2 - (box.x + box.w / 2) * z, t + h / 2 - (box.y + box.h / 2) * z, z, smooth);
  }
  centerOn(p, z = this.z, smooth = true) { this.goto(this.rect.width / 2 - p.x * z, this.rect.height / 2 - p.y * z, z, smooth); }
}
