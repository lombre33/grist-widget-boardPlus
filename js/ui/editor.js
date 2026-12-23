// Écrire dans un élément : le texte est modifié sur place, et chaque caractère passe par l'état du tableau (donc par l'enregistrement automatique). Une séance = une étape d'annulation.
import { canHoldText, isLocked, TEXT_MAX } from '../core/model.js';
import { measure } from './render.js';
import { linePath } from '../core/geometry.js';
import { isTidy, rootOf } from '../core/branch.js';
import { follow } from '../core/textmerge.js';
import { enter, space } from '../core/listing.js';
import { h } from '../../kit/js/dom.js';
import { textHeight } from '../core/textfit.js';
import { dressed, followed, wears } from '../core/rich.js';
import { richNodes, shownAs } from './rich.js';

export class Editor {
  constructor(app) { this.app = app; this.key = null; this.composing = false; }
  start(key, { select = true } = {}) {
    const { app } = this;
    const el = app.store.get(key);
    if (!el || (!canHoldText(el) && !(el.type === 'card' && el.link?.kind === 'url')) || isLocked(el) || !app.canEdit() || app.workshop.veils(el)) return;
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
    // Un sujet de carte mentale suit la taille de son texte, et sa carte se range à la fin, sauf si la personne les a arrangés elle-même.
    this.fits = app.map.fits(el);
    const root = app.map.isTopic(el) && rootOf(app.store.kin, key);
    this.neat = Boolean(root) && isTidy(app.store.kin, root, o => app.store.folded(o));
    this.#show(el);
    field.contentEditable = 'plaintext-only';
    if (field.contentEditable !== 'plaintext-only') field.contentEditable = 'true';
    field.spellcheck = true;
    node.classList.add('bp-editing');
    for (const type of ['compositionstart', 'compositionend']) field.addEventListener(type, this.#compose);
    field.addEventListener('input', this.#input);
    field.addEventListener('paste', this.#paste);
    field.addEventListener('blur', this.#blur);
    field.addEventListener('keydown', this.#keydown);
    document.addEventListener('selectionchange', this.#pick);
    this.shown = '';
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
    const now = this.app.store.get(this.key);
    if (this.composing || (!now?.style.spans && !this.rich)) return;
    if (shownAs(this.field.childNodes) === shownAs(this.#nodes(now))) { this.worn = JSON.stringify(now.style.spans); this.rich = Boolean(now.style.spans); return; }
    const marks = this.#selection(); // le navigateur a pu couper ou étendre un mot mis en forme : on remet le texte comme le tableau le garde
    this.#show(now);
    this.#mark(marks);
  };
  #show(el) { this.rich = Boolean(el.style.spans); this.worn = JSON.stringify(el.style.spans); this.field.replaceChildren(...this.#nodes(el)); }
  #nodes(el) { const nodes = richNodes(el.text, el.style.spans); return el.style.spans && el.text.endsWith('\n') ? [...nodes, '\n'] : nodes; }
  // Les mots choisis pendant l'écriture : { key, from, to }, ou null quand rien, ou tout, est choisi (la mise en forme vaut alors pour l'élément entier).
  picked() {
    const el = this.key && this.app.store.get(this.key);
    if (!el || !['note', 'text', 'shape'].includes(el.type)) return null;
    const [from, to] = this.#selection();
    return to > from && to - from < el.text.length ? { key: this.key, from, to: Math.min(to, el.text.length) } : null;
  }
  wears(mark) { const w = this.picked(); const el = w && this.app.store.get(w.key); return el ? wears(el.text, el.style.spans, w.from, w.to, mark) : undefined; }
  // Mettre en forme les mots choisis ; une seconde fois le retire.
  format(mark, value = true) {
    const w = this.picked();
    if (!w) return false;
    this.dress(w.key, w.from, w.to, mark, this.wears(mark) === value ? undefined : value);
    this.#show(this.app.store.get(w.key));
    this.#mark([w.from, w.to]);
    this.app.emit('selection');
    return true;
  }
  dress(key, from, to, mark, value) { const { store } = this.app; const el = store.get(key); if (!el) return; const spans = dressed(el.style.spans, el.text.length, from, to, mark, value); store.set(key, { style: { spans }, ...(el.type === 'text' ? { h: textHeight({ ...el, style: { ...el.style, spans } }, measure) } : {}) }); }
  // La barre suit les mots choisis : elle n'est refaite que si ce qu'elle montre change.
  #pick = () => {
    if (!this.key || this.composing) return;
    const w = this.picked();
    const now = w ? JSON.stringify([w, 'b', 'i', 's', 'c', 'u'].map(k => (k === w ? 1 : this.wears(k) ?? 0))) : '';
    if (now !== this.shown) { this.shown = now; this.app.contextbar.render(); }
  };
  // Un accent ou un idéogramme en train de se composer : rien ne touche au texte avant la fin.
  #compose = event => { this.composing = event.type === 'compositionstart'; };
  // Une autre personne écrit dans le même texte : ses mots arrivent, notre curseur reste où il était.
  remote() {
    const { field, key } = this;
    const el = this.app.store.get(key);
    if (!el || !field || this.composing) return;
    const now = this.#value();
    if (el.text === now && JSON.stringify(el.style.spans) === this.worn) return;
    const focused = document.activeElement === field;
    const marks = focused ? this.#selection().map(at => follow(at, now, el.text)) : null;
    this.#show(el);
    if (marks) this.#mark(marks);
  }
  // La sélection en nombre de signes depuis le début, et le chemin inverse.
  #selection() {
    const range = getSelection().rangeCount ? getSelection().getRangeAt(0) : null;
    const length = (node, offset) => { const r = document.createRange(); r.selectNodeContents(this.field); r.setEnd(node, offset); const box = r.cloneContents(); for (const br of box.querySelectorAll('br')) br.replaceWith('\n'); return box.textContent.length; };
    return range && this.field.contains(range.startContainer) ? [length(range.startContainer, range.startOffset), length(range.endContainer, range.endOffset)] : [0, 0];
  }
  #mark([start, end]) {
    const range = document.createRange();
    range.selectNodeContents(this.field);
    const set = (at, how) => {
      const walk = document.createTreeWalker(this.field, NodeFilter.SHOW_TEXT);
      let left = at;
      for (let node = walk.nextNode(); node; node = walk.nextNode()) { if (left <= node.length) { range[how](node, left); return; } left -= node.length; }
      if (!this.field.firstChild) return;
      range.setEnd(this.field, this.field.childNodes.length);
      if (how === 'setStart') range.collapse(false);
    };
    set(end, 'setEnd');
    set(start, 'setStart');
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  }
  // Un texte libre grandit avec ce qu'on écrit.
  #height(was, text) {
    const el = was.style.spans ? { ...was, style: { ...was.style, spans: followed(was.style.spans, was.text, text) } } : was;
    if (this.fits) return this.app.map.resized(el, text);
    return el.type === 'text' ? { h: textHeight({ ...el, text }, measure) } : {};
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
    const look = (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && { b: 'bold', i: 'italic' }[event.key.toLowerCase()];
    if (look) { event.preventDefault(); if (!this.format(look[0])) this.app.toggleText(look); return; }
    const single = ['frame', 'line', 'card'].includes(this.app.store.get(this.key)?.type);
    if (event.key === 'Escape' || (event.key === 'Enter' && !event.isComposing && (single || event.ctrlKey || event.metaKey || (!event.shiftKey && this.app.map.isTopic(this.app.store.get(this.key)))))) { event.preventDefault(); this.stop(); this.app.stage.focus({ preventScroll: true }); return; }
    // Dans une liste, Entrée commence l'élément suivant ; « - » puis une espace fait une puce.
    const listed = !single && !event.isComposing && !event.ctrlKey && !event.metaKey && { Enter: enter, ' ': space }[event.key];
    if (listed) {
      const [from, to] = this.#selection();
      const next = (listed === enter || from === to) && listed(this.#value(), from, to);
      if (next) { event.preventDefault(); this.field.textContent = next.text.endsWith('\n') ? `${next.text}\n` : next.text; this.#mark([next.at, next.at]); this.#input(); return; }
    }
    if (event.key === 'Tab') { // Tab : une note de plus à droite, pour écrire à la suite
      event.preventDefault();
      const el = this.app.store.get(this.key);
      if (this.app.map.isTopic(el)) { const { key } = this; this.stop(); const now = this.app.store.get(key); if (now) this.app.map.child(now); return; }
      this.stop();
      if (el?.type === 'note') this.app.addNote({ x: el.x + el.w * 1.5 + 20, y: el.y + el.h / 2 }, el);
    }
  };
  stop() {
    const { app, field, key } = this;
    if (!key) return;
    this.key = null;
    this.composing = false;
    document.removeEventListener('selectionchange', this.#pick);
    for (const [type, fn] of [['compositionstart', this.#compose], ['compositionend', this.#compose], ['input', this.#input], ['paste', this.#paste], ['blur', this.#blur], ['keydown', this.#keydown]]) field.removeEventListener(type, fn);
    app.renderer.editing = null;
    const el = app.store.get(key);
    if (el?.type === 'text' && !el.text.trim()) { app.store.remove([key]); app.select([]); }
    else if (el && !el.text.trim() && !this.before && app.map.isTopic(el) && !app.store.kin.kids.has(key)) { const parent = app.store.kin.parents.get(key)?.[0]; app.store.remove([key]); app.select(parent ? [parent] : []); if (this.neat && parent) app.map.tidy(parent); } else if (el && this.neat && el.text !== this.before) app.map.tidy(key);
    app.store.end();
    if (app.store.has(key)) app.renderer.draw(key);
    app.renderer.order();
    app.emit('selection');
  }
}
