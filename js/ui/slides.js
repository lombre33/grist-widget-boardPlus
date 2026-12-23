// Préparer une présentation (l'ordre des écrans, ceux que l'on passe, les notes) et le pointeur laser. La présentation elle-même : present.js.
import { h } from '../../kit/js/dom.js';
import { moveSlide, notesOf, slidesOf } from '../core/slides.js';
import { button } from './widgets.js';
import { openPanel, refit } from './menu.js';
import { svg } from './icons.js';

export function slidePanel(app, anchor, key = null) {
  const { t, store } = app;
  const frames = () => store.frames().filter(f => !store.hidden.has(f.key));
  if (!frames().length) { app.presenter.start(); return; }
  const locked = app.readOnly ? t('state.readOnlyWhy') : null;
  let now = store.get(key)?.type === 'frame' ? key : slidesOf(frames())[0].key;
  const list = h('div', { class: 'bp-search-list bp-slides', role: 'group', 'aria-label': t('slides.order') });
  const move = (el, step, id) => { store.update(moveSlide(frames(), el.key, step)); fill(); const again = list.querySelector(`[data-key="${CSS.escape(el.key)}"] [data-id="${id}"]`); again?.focus(); };
  const pick = el => { save(); now = el.key; app.fit([el]); fill(); };
  const fill = () => {
    const all = slidesOf(frames());
    list.replaceChildren(...all.map((el, i) => h('div', { class: `bp-slide${el.key === now ? ' bp-slide-on' : ''}${el.style.skip ? ' bp-slide-skip' : ''}`, dataset: { key: el.key } },
      h('button', { type: 'button', class: 'bp-menu-item', 'aria-current': String(el.key === now), on: { click: () => pick(el) } }, h('b', null, String(i + 1)), h('span', { class: 'bp-menu-label' }, app.titleOf(el), notesOf(el) && h('small', null, t('slides.hasNotes')))),
      button({ id: 'up', icon: 'up', label: t('slides.up'), reason: locked ?? (i ? null : t('slides.first')), run: () => move(el, -1, 'up') }), button({ id: 'down', icon: 'down', label: t('slides.down'), reason: locked ?? (i < all.length - 1 ? null : t('slides.last')), run: () => move(el, 1, 'down') }),
      button({ id: 'skip', icon: el.style.skip ? 'eyeOff' : 'eye', label: t(el.style.skip ? 'slides.show' : 'slides.skip'), active: Boolean(el.style.skip), reason: locked, run: () => { store.set(el.key, { style: { skip: el.style.skip ? undefined : true } }); fill(); } }))));
    const el = store.get(now);
    area.value = notesOf(el);
    area.setAttribute('aria-label', t('slides.notesOf', { name: app.titleOf(el) }));
    title.textContent = t('slides.notesOf', { name: app.titleOf(el) });
    refit();
  };
  const save = () => { const el = store.get(now); const text = area.value.trim(); if (el && !locked && text !== notesOf(el)) store.set(now, { style: { notes: text || undefined } }); };
  const title = h('div', { class: 'bp-menu-title' });
  const area = h('textarea', { class: 'bp-input', rows: 4, maxlength: 4000, placeholder: t('slides.notesHint'), readonly: Boolean(locked), on: { change: save } });
  const present = button({ id: 'present-from', icon: 'play', text: t('do.presentFrom'), run: () => { save(); app.presenter.start(now); } });
  fill();
  openPanel(anchor, t('slides.title'), [h('div', { class: 'bp-menu-title' }, t('slides.order')), list, title, area, h('div', { class: 'bp-row' }, present)], { focus: false });
}

// Le laser : un point rouge et sa traîne, à l'écran seulement ; les autres le voient à la place du curseur de la personne qui présente.
const LIFE = 450;
export class Laser {
  constructor(app) {
    this.app = app;
    this.on = false;
    this.path = svg('path', {});
    this.dot = svg('circle', { r: 6 });
    this.node = svg('svg', { class: 'bp-laser', hidden: '', 'aria-hidden': 'true' }, this.path, this.dot);
    this.trail = [];
    app.stage.addEventListener('pointermove', e => { if (this.on) this.move(e); });
    app.stage.addEventListener('pointerleave', () => { this.trail = []; });
  }
  set(on) { this.on = on; this.trail = []; this.node.toggleAttribute('hidden', !on); this.app.stage.classList.toggle('bp-lasing', on); this.draw(); }
  move(e) { const r = this.app.camera.rect; this.trail.push({ x: e.clientX - r.left, y: e.clientY - r.top, at: performance.now() }); this.frame ||= requestAnimationFrame(() => { this.frame = 0; this.draw(); }); }
  draw() {
    const now = performance.now();
    const last = this.trail.at(-1);
    this.trail = this.trail.filter(p => now - p.at < LIFE || p === last);
    this.dot.toggleAttribute('hidden', !last);
    this.path.setAttribute('d', this.trail.length > 1 ? `M${this.trail.map(p => `${p.x} ${p.y}`).join('L')}` : 'M0 0');
    if (last) { this.dot.setAttribute('cx', last.x); this.dot.setAttribute('cy', last.y); }
    if (this.trail.length > 1) this.frame ||= requestAnimationFrame(() => { this.frame = 0; this.draw(); });
  }
}
