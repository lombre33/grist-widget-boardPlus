// Les raccourcis : ceux que tout le monde connaît de Miro ou de FigJam.
import { isLocked } from '../core/model.js';

export const TOOL_KEYS = Object.freeze({ v: 'select', h: 'hand', n: 'note', t: 'text', r: 'shape', l: 'line', p: 'pen', m: 'marker', e: 'eraser', f: 'frame', c: 'comment' });
const typing = target => target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target?.tagName ?? '');
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export class Keys {
  constructor(app) {
    this.app = app;
    this.touring = false; // le clavier passe d'élément en élément
    document.addEventListener('pointerdown', () => { this.touring = false; }, true);
    document.addEventListener('keydown', e => this.down(e));
    document.addEventListener('keyup', e => { if (e.code === 'Space') { app.pointer.space = false; app.stage.classList.remove('bp-space'); } });
    for (const type of ['copy', 'cut', 'paste']) document.addEventListener(type, e => this.clipboard(type, e));
  }
  blocked(e) { return this.app.mode === 'home' || typing(e.target) || document.querySelector('.pp-modal:not([style*="none"])') || e.defaultPrevented; }
  clipboard(type, e) {
    if (this.blocked(e) || this.app.mode !== 'edit') return;
    if (type === 'paste') { e.preventDefault(); this.app.commands.paste(e.clipboardData); return; }
    if (this.app.commands.copy(e)) { e.preventDefault(); if (type === 'cut') this.app.commands.remove(); }
  }
  down(e) {
    const { app } = this;
    if (this.blocked(e)) return;
    if (app.mode === 'play') { app.player.key(e); return; }
    if (app.mode === 'present') { app.presenter.key(e); return; }
    if (e.key === 'Escape') { this.escape(); return; }
    if (e.key !== 'Tab' && !ARROWS[e.key] && e.key !== 'Shift') this.touring = false;
    const inside = app.stage.contains(e.target) || e.target === document.body;
    const button = e.target.closest?.('button, [role="menuitem"]') && !e.target.closest('.bp-node');
    if (e.code === 'Space' && !button) { e.preventDefault(); app.pointer.space = true; app.stage.classList.add('bp-space'); return; }
    if (e.ctrlKey || e.metaKey ? this.command(e) : (inside || !button) && this.plain(e)) e.preventDefault();
    else if (e.key === 'Tab') this.touring = true;
  }
  escape() {
    const { app } = this;
    if (app.video.stop()) return;
    if (app.pointer.gesture) { app.pointer.abort(); return; }
    if (app.closeMenus()) return;
    if (app.tool !== 'select') { app.setTool('select'); return; }
    app.select([]);
    if (!app.stage.contains(document.activeElement)) app.stage.focus({ preventScroll: true }); // la barre de la sélection vient de partir, avec le bouton qui avait le clavier
  }
  command(e) {
    const { app } = this;
    const c = app.commands;
    const k = e.key.toLowerCase();
    if (ARROWS[e.key]) { const el = app.selected()[0]; if (app.sel.size !== 1 || el.type === 'line') return false; c.sprout(el, { ArrowLeft: 'w', ArrowRight: 'e', ArrowUp: 'n', ArrowDown: 's' }[e.key]); return true; }
    if (e.altKey && ['KeyC', 'KeyV'].includes(e.code)) { if (e.code === 'KeyC') c.copyLook(); else c.pasteLook(); return true; }
    const map = { z: () => (e.shiftKey ? c.redo() : c.undo()), y: () => c.redo(), d: () => c.duplicate(), a: () => { app.select(app.store.seen().filter(el => !isLocked(el)).map(el => el.key)); app.stage.focus({ preventScroll: true }); }, g: () => (e.shiftKey ? c.ungroup() : c.group()),
      '=': () => app.camera.zoomAt(app.camera.z * 1.25), '+': () => app.camera.zoomAt(app.camera.z * 1.25), '-': () => app.camera.zoomAt(app.camera.z / 1.25), 0: () => app.camera.zoomAt(1), b: () => app.toggleText('bold'), i: () => app.toggleText('italic'), l: () => (e.shiftKey ? c.lock(!app.selected().every(isLocked)) : null), h: () => (e.shiftKey ? (app.selected().length && app.selected().every(el => el.style.hidden) ? c.show(app.selected().map(el => el.key)) : c.hide()) : null), f: () => app.search(), k: () => app.search() };
    if (!map[k]) return false;
    map[k]();
    return true;
  }
  plain(e) {
    const { app } = this;
    const c = app.commands;
    const k = e.key.toLowerCase();
    if (e.shiftKey && e.code === 'Digit1') { app.fit(); return true; }
    if (e.shiftKey && e.code === 'Digit2') { if (app.sel.size) app.fit(app.selected()); return true; }
    if (ARROWS[e.key]) {
      const [x, y] = ARROWS[e.key];
      if (app.sel.size) { const s = e.shiftKey ? 10 : 1; c.moveBy(x * s, y * s); } else app.camera.pan(-x * 60, -y * 60);
      return true;
    }
    if (k === 'delete' || k === 'backspace') { c.remove(); return true; }
    const one = app.sel.size === 1 ? app.selected()[0] : null;
    // Qui fait le tour du tableau à Tab continue ; après un clic, Entrée ou une frappe, Tab ajoute un sujet.
    if (e.key === 'Tab' && !e.shiftKey && one && !this.touring && !['line', 'frame', 'pen'].includes(one.type) && app.canEdit()) { app.map.child(one); return true; }
    if (k === 'enter' && one && !e.shiftKey && app.map.isTopic(one) && app.canEdit()) { app.map.sibling(one); return true; }
    if (k === 'f2' && one) { app.editor.start(one.key); return true; }
    if ((k === '-' || k === '+') && app.sel.size) { for (const el of app.selected()) app.map.toggle(el, k === '-'); return true; }
    if (k === 'enter') { const node = e.target.closest?.('.bp-node'); if (node && !app.sel.has(node.dataset.key)) app.pick(node.dataset.key); const el = app.selected()[0]; if (app.sel.size !== 1) return false; if (el.type === 'card') app.openCard(el); else if (el.type === 'activity') app.activities.edit(el); else app.editor.start(el.key); return true; }
    if (k === ']' || k === '[') { c.stack(k === ']'); return true; }
    if (e.key === '#') { app.tagging.open(app.contextbar.node); return true; }
    if (k === '?') { app.help(); return true; }
    if (k === 'i') { app.insert(); return true; }
    if (k === 's' && !e.altKey) { app.openStudio(!app.studioOpen); return true; }
    if (k === 'a' && e.shiftKey) { app.design.run('makeStack'); return true; }
    if (k === 'q' && !e.altKey) { app.activities.create(); return true; }
    if (!e.altKey && !e.shiftKey && app.adding.key(k)) return true;
    if (k === 'o' && !e.altKey) { app.setOptions({ shape: 'ellipse' }); app.setTool('shape'); return true; }
    if (TOOL_KEYS[k] && !e.altKey) { app.setTool(TOOL_KEYS[k]); return true; }
    return false;
  }
}
