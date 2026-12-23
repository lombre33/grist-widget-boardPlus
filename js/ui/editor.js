// Écrire dans un élément : le texte est modifié sur place, et chaque caractère passe par l'état du tableau (donc par l'enregistrement automatique). Une séance = une étape d'annulation.
import { canHoldText, isLocked, TEXT_MAX } from '../core/model.js';
import { measure } from './render.js';
import { linePath } from '../core/geometry.js';
import { h } from '../../kit/js/dom.js';
import { LINE, sizeOf, wrap } from '../core/textfit.js';

export class Editor {
  constructor(app) { this.app = app; this.key = null; }
  start(key, { select = true } = {}) {
    const { app } = this;
    const el = app.store.get(key);
    if (!el || (!canHoldText(el) && !(el.type === 'card' && el.link?.kind === 'url')) || isLocked(el) || !app.canEdit()) return;
    if (this.key) this.stop();
    app.store.begin();
    this.key = key;
    app.renderer.editing = key;
    const node = app.renderer.node(key);
    let field = node.querySelector(el.type === 'card' ? '.bp-card-title' : '.bp-text');
    if (!field) { // un connecteur sans libellé
      field = h('div', { class: 'bp-text bp-line-label' });
      const { mid } = linePath(el, k => app.store.get(k));
      field.style.transform = `translate(${mid.x}px, ${mid.y}px) translate(-50%, -50%)`;
      node.append(field);
    }
    this.field = field;
    this.before = el.text;
    field.textContent = el.text;
    field.contentEditable = 'plaintext-only';
    if (field.contentEditable !== 'plaintext-only') field.contentEditable = 'true';
    field.spellcheck = true;
    node.classList.add('bp-editing');
    field.addEventListener('input', this.#input);
    field.addEventListener('paste', this.#paste);
    field.addEventListener('blur', this.#blur);
    field.addEventListener('keydown', this.#keydown);
    field.focus({ preventScroll: true });
    const range = document.createRange();
    range.selectNodeContents(field);
    if (!select) range.collapse(false);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    app.emit('selection');
  }
  #value() { return this.field.innerText.replace(/\u00a0/g, ' ').replace(/\n$/, '').slice(0, TEXT_MAX); }
  #input = () => {
    const el = this.app.store.get(this.key);
    if (!el) { this.stop(); return; }
    const text = this.#value();
    this.app.store.update([{ key: this.key, text, ...this.#height(el, text) }]);
  };
  // Un texte libre grandit avec ce qu'on écrit.
  #height(el, text) {
    if (el.type !== 'text') return {};
    const size = sizeOf(el, null, measure);
    return { h: Math.max(size * LINE + 8, wrap(text, el.w - 4, size, measure, el.style.bold).length * size * LINE + 8) };
  }
  #paste = event => {
    event.preventDefault();
    event.stopPropagation();
    const text = event.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n');
    document.execCommand('insertText', false, text);
  };
  #blur = () => { if (this.key) this.stop(); };
  #keydown = event => {
    event.stopPropagation();
    const single = ['frame', 'line', 'card'].includes(this.app.store.get(this.key)?.type);
    if (event.key === 'Escape' || (event.key === 'Enter' && !event.isComposing && (single || event.ctrlKey || event.metaKey))) { event.preventDefault(); this.stop(); this.app.stage.focus({ preventScroll: true }); return; }
    if (event.key === 'Tab') { // Tab : une note de plus à droite, pour écrire à la suite
      event.preventDefault();
      const el = this.app.store.get(this.key);
      this.stop();
      if (el?.type === 'note') this.app.addNote({ x: el.x + el.w * 1.5 + 20, y: el.y + el.h / 2 }, el);
    }
  };
  stop() {
    const { app, field, key } = this;
    if (!key) return;
    this.key = null;
    for (const [type, fn] of [['input', this.#input], ['paste', this.#paste], ['blur', this.#blur], ['keydown', this.#keydown]]) field.removeEventListener(type, fn);
    app.renderer.editing = null;
    const el = app.store.get(key);
    if (el?.type === 'text' && !el.text.trim()) { app.store.remove([key]); app.select([]); }
    app.store.end();
    if (app.store.has(key)) app.renderer.draw(key);
    app.renderer.order();
    app.emit('selection');
  }
}
