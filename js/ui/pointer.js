// Les gestes de la souris, du stylet et des doigts sur le tableau. Un geste est un objet { move, up, cancel } créé à l'appui ; l'outil choisi dit lequel.
import { isCalendar } from '../core/calendar.js';
import { isTable } from '../core/table.js';
import { boundsOfPoints, boxOf, center, contains, linePath, penFrom, resizeBox, rotate, snap, straighten, union } from '../core/geometry.js';
import { viaOf } from '../core/route.js';
import { safeUrl } from '../core/clipboard.js';
import { linkName } from './commands.js';
import { isLocked, normalize, round } from '../core/model.js';
import { marginBox } from '../core/design.js';

const SLOP = 4; // px d'écran avant qu'un appui devienne un glisser
const PRESS = 550; // un appui long, en millisecondes
const point = p => [round(p.x), round(p.y)];

export class Pointer {
  constructor(app, stage) {
    Object.assign(this, { app, stage, gesture: null, touches: new Map(), space: false, long: false });
    stage.addEventListener('pointerdown', e => this.down(e));
    // L'appui vient d'ouvrir un volet où écrire (commentaire) : Firefox rendrait aussitôt le clavier au tableau.
    stage.addEventListener('mousedown', e => { if (document.activeElement?.closest('.bp-float, .pp-modal') && !e.target.closest('.bp-float, .pp-modal')) e.preventDefault(); });
    stage.addEventListener('pointermove', e => this.move(e));
    stage.addEventListener('pointerup', e => this.up(e));
    stage.addEventListener('pointercancel', e => { this.touches.delete(e.pointerId); this.abort(); });
    stage.addEventListener('dblclick', e => this.double(e));
    stage.addEventListener('wheel', e => this.wheel(e), { passive: false });
    stage.addEventListener('pointerleave', () => { app.cursor = null; });
    stage.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
    stage.addEventListener('drop', e => { e.preventDefault(); const at = app.camera.toWorld(e.clientX, e.clientY); if (e.dataTransfer.files.length) app.files.dropped([...e.dataTransfer.files], at); else app.commands.dropText(e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain'), at, linkName(e.dataTransfer.getData('text/html'), e.dataTransfer.getData('text/uri-list'))); });
  }
  get store() { return this.app.store; }
  at(e) { return this.app.camera.toWorld(e.clientX, e.clientY); }
  keyAt(e) { return document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.bp-node')?.dataset.key ?? null; }

  wheel(e) {
    e.preventDefault();
    const { camera } = this.app;
    this.app.follow(null);
    const unit = e.deltaMode === 1 ? 24 : 1;
    if (e.ctrlKey || e.metaKey) camera.zoomAt(camera.z * Math.exp(-Math.max(-60, Math.min(60, e.deltaY * unit)) * 0.008), e.clientX, e.clientY);
    else if (e.shiftKey && !e.deltaX) camera.pan(-e.deltaY * unit, 0);
    else camera.pan(-e.deltaX * unit, -e.deltaY * unit);
  }

  down(e) {
    const { app } = this;
    const live = e.target.closest('.bp-ui');
    if (live && !(e.button && live.closest('.bp-starts')) && !(live.closest('.bp-rep') && this.over(e))) return; // un clic droit ou la molette sur un départ vaut pour le tableau
    const pin = e.target.closest('[data-comment]');
    if (pin) { app.comments.open(pin.dataset.comment); return; }
    if (e.pointerType === 'touch') { this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (this.touches.size === 2) { this.abort(); this.gesture = this.pinch(); return; } }
    if (app.editing) { if (e.target.closest('.bp-editing .bp-text, .bp-editing .bp-card-title')) return; app.editor.stop(); }
    app.follow(null);
    app.closeMenus();
    app.camera.resize();
    app.camera.stop();
    this.stage.setPointerCapture?.(e.pointerId);
    this.stage.focus({ preventScroll: true });
    this.twice = false;
    this.gesture = this.begin(e);
    if (e.pointerType === 'touch') this.press(e);
    app.gesture = Boolean(this.gesture && !this.gesture.quiet);
  }
  // Sur un rapport vivant, le tableau garde la main pour le clic droit, la molette, l'espace, un autre outil que la flèche et le vote : on annote un rapport comme le reste.
  over(e) { const { app } = this; return Boolean(e.button || this.space || (app.mode !== 'present' && (app.tool !== 'select' || app.workshop.voting))); }
  spot(e) { const top = document.elementsFromPoint(e.clientX, e.clientY).find(n => n.closest('.bp-node:not([data-type="line"]), .bp-float-bar, .bp-studio, .bp-props')); return top?.closest('.bp-word-u, .bp-link, .bp-play, .bp-page-show, .bp-fold, .bp-tick, .bp-tab-turn') ?? null; }
  begin(e) {
    const { app } = this;
    // La pastille d'un lien et le bouton d'une vidéo répondent au premier clic, même sous la bordure de la sélection.
    app.video.stop();
    app.commands.next = null;
    const link = e.button === 0 && ['select', 'hand'].includes(app.tool) && this.spot(e);
    if (link && link.matches('.bp-word-u') && !link.closest('.bp-editing')) { const url = safeUrl(link.dataset.url); if (url) window.open(url, '_blank', 'noopener,noreferrer'); return null; }
    if (link) { const el = this.store.get(link.closest('.bp-node').dataset.key); if (el && link.matches('.bp-tab-turn')) app.tables.turn(el, link.dataset.act); else if (el && link.matches('.bp-fold')) app.map.toggle(el, null, el.type === 'frame' ? null : link.dataset.side); else if (el && link.matches('.bp-tick')) app.map.check(el, Number(link.dataset.line)); else if (el && link.matches('.bp-page-show')) app.pages.show(el); else if (el) app.openCard(el); return null; }
    if (e.button === 1 || e.button === 2 || this.space || app.tool === 'hand' || app.mode === 'present') return app.presenter.laser.on ? null : e.button === 2 ? this.menu(e) : this.pan(e);
    if (e.button !== 0) return null;
    const act = e.target.closest('[data-act]')?.dataset.act;
    const key = this.keyAt(e);
    // Au relâché : à l'appui, le navigateur donnerait ensuite le clavier à l'élément visé, et l'on écrirait dans la note.
    if (app.tool === 'comment') { const at = this.at(e); return { quiet: true, up: () => app.comments.compose(at, key) }; }
    const month = act && key && app.tool === 'select' && isCalendar(this.store.get(key)) ? this.store.get(key) : null;
    if (month && act.startsWith('month-')) { app.calendars.turn(month, act); return null; }
    if (month && act === 'rest') { app.calendars.rest(month, e.target); return null; }
    if (month && act === 'event') return app.calendars.hold(e, month, e.target.closest('.bp-cal-event'));
    const live = act && key && app.tool === 'select' && this.store.get(key);
    const taken = live && (app.tables.press(e, live, act, e.target.closest('[data-act]')) ?? app.kanbans.press(e, live, act, e.target.closest('[data-act]')));
    if (taken) return taken === true ? null : taken;
    if (act === 'vote' && key) { app.workshop.toggle(key); return null; }
    if (app.workshop.voting && key && app.tool === 'select' && ['note', 'card', 'image', 'shape'].includes(this.store.get(key)?.type)) { app.workshop.toggle(key); return null; }
    if (app.tool !== 'select' && !app.canEdit()) return this.pan(e);
    const { handle, anchor, end, bend } = e.target.dataset;
    if (handle === 'rotate') return this.turn();
    if (handle) return this.resize(handle);
    if (anchor) return this.connect(e, app.selected()[0], anchor);
    if (bend) return this.bend(app.selected()[0], bend, e);
    if (end) return this.reconnect(app.selected()[0], end);
    const tools = { note: () => this.stamp(e), text: () => this.stamp(e), shape: () => this.box(e, 'shape'), frame: () => this.box(e, 'frame'), pen: () => this.ink(e, false), marker: () => this.ink(e, true), eraser: () => this.erase(e), line: () => this.connect(e, key ? this.store.get(key) : null, null) };
    if (tools[app.tool]) return tools[app.tool]();
    if (e.pointerType === 'touch' && !key) return this.pan(e, true);
    return key ? this.drag(e, key, act) : this.lasso(e);
  }
  move(e) {
    const { app } = this;
    app.cursor = this.at(e);
    if (this.touches.has(e.pointerId)) this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pressed && Math.hypot(e.clientX - this.pressed.x, e.clientY - this.pressed.y) > SLOP * 2) this.release();
    this.gesture?.move?.(e);
  }
  up(e) {
    this.release();
    this.touches.delete(e.pointerId);
    const g = this.gesture;
    this.gesture = null;
    this.app.gesture = false;
    g?.up?.(e);
    this.app.overlay.setGuides([]);
    this.app.overlay.setLasso(null);
    this.app.overlay.setTarget(null);
    this.app.emit('selection');
  }
  // Un doigt qui reste posé ouvre le menu du clic droit : il n'y a pas d'autre bouton sur un écran tactile.
  press(e) {
    this.release();
    this.long = false;
    if (this.app.mode !== 'edit' || !['select', 'hand'].includes(this.app.tool)) return;
    const at = { x: e.clientX, y: e.clientY, clientX: e.clientX, clientY: e.clientY };
    this.pressed = { ...at, timer: setTimeout(() => { this.long = true; const key = this.keyAt(at); this.abort(); if (key && !this.app.sel.has(key)) this.app.pick(key); this.app.contextMenu(at, key); }, PRESS) };
  }
  release() { clearTimeout(this.pressed?.timer); this.pressed = null; }
  abort() { this.release(); const g = this.gesture; this.gesture = null; this.app.gesture = false; if (g?.writes) this.store.cancel(); g?.stop?.(); for (const land of this.app.lands) land.lamp.off(); this.app.overlay.setGuides([]); this.app.overlay.setLasso(null); this.app.overlay.setTarget(null); this.app.emit('selection'); return Boolean(g); }

  // ---------- se déplacer ----------
  pan(e, tap = false) {
    let last = { x: e.clientX, y: e.clientY };
    let far = 0;
    this.stage.classList.add('bp-panning');
    return { quiet: true, move: ev => { far += Math.abs(ev.clientX - last.x) + Math.abs(ev.clientY - last.y); this.app.camera.pan(ev.clientX - last.x, ev.clientY - last.y); last = { x: ev.clientX, y: ev.clientY }; },
      up: () => { this.stage.classList.remove('bp-panning'); if (tap && far < SLOP) this.app.select([]); } };
  }
  pinch() {
    const read = () => { const [a, b] = [...this.touches.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
    let last = read();
    return { quiet: true, move: () => { if (this.touches.size < 2) return; const now = read(); const { camera } = this.app; camera.pan(now.x - last.x, now.y - last.y); camera.zoomAt(camera.z * now.d / last.d, now.x, now.y); last = now; } };
  }
  menu(e) {
    const key = this.keyAt(e);
    if (key && !this.app.sel.has(key)) this.app.pick(key);
    const pan = this.pan(e);
    let far = 0;
    return { quiet: true, move: ev => { far += Math.abs(ev.movementX) + Math.abs(ev.movementY); pan.move(ev); }, up: ev => { pan.up(); if (far < SLOP * 2) this.app.contextMenu(ev, key); } };
  }

  // ---------- choisir et déplacer ----------
  lasso(e) {
    const from = this.at(e);
    const kept = e.shiftKey ? new Set(this.app.sel) : new Set();
    if (!e.shiftKey) this.app.select([]);
    return { quiet: true, move: ev => {
      const box = boundsOfPoints([from, this.at(ev)]);
      this.app.overlay.setLasso(box);
      const inside = this.store.seen().filter(el => contains(box, el.type === 'line' ? linePath(el, k => this.store.get(k)).box : boxOf(el)));
      this.app.select([...kept, ...inside.flatMap(el => this.app.withGroup(el.key))]);
    } };
  }
  drag(e, key, act) {
    const { app } = this;
    const was = app.sel.has(key);
    const cell = act === 'cell' ? e.target.closest('.bp-tab-cell') : null;
    if (e.shiftKey) { app.toggle(key); return null; }
    if (!was) app.pick(key);
    const click = { x: e.clientX, y: e.clientY };
    const from = this.at(e);
    let keys = null;
    let start;
    let others;
    let whole;
    const open = ev => {
      if (!app.canEdit()) return false;
      this.store.begin();
      if (ev.altKey) app.commands.duplicate();
      keys = app.commands.moving();
      start = [...keys].map(k => this.store.get(k));
      const boxes = start.filter(el => el.type !== 'line').map(boxOf);
      whole = union(boxes);
      const view = app.camera.view();
      others = app.options.snap && whole ? this.store.seen().filter(el => !keys.has(el.key) && el.type !== 'line' && el.type !== 'pen').flatMap(el => [boxOf(el), marginBox(el)]).filter(b => b && b.x < view.x + view.w && b.x + b.w > view.x && b.y < view.y + view.h && b.y + b.h > view.y).slice(0, 300) : [];
      return true;
    };
    const g = { writes: false, move: ev => {
      if (!keys && Math.hypot(ev.clientX - click.x, ev.clientY - click.y) < SLOP) return;
      if (!keys) { if (!open(ev)) return; g.writes = true; }
      const p = this.at(ev);
      let dx = p.x - from.x;
      let dy = p.y - from.y;
      if (ev.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      if (whole && others.length && !ev.ctrlKey && !ev.metaKey) {
        const s = snap({ ...whole, x: whole.x + dx, y: whole.y + dy }, others, 6 / app.camera.z);
        dx += s.dx; dy += s.dy;
        app.overlay.setGuides(s.guides);
      }
      this.store.update(start.map(el => app.commands.shifted(el, dx, dy)));
      for (const land of app.lands) land.over(ev, start);
    }, up: ev => {
      if (keys) { if (!app.lands.some(land => land.drop(ev, start))) this.store.end(); return; }
      if (act === 'status') { app.statusMenu(key); return; }
      if (was && app.sel.size > 1) app.pick(key);
      else if (was && act === 'cell') app.tables.mark(app.tables.spot(cell, key));
    } };
    return g;
  }
  resize(handle) {
    const el = this.app.selected()[0];
    this.store.begin();
    const keep = ['image', 'pen', 'icon'].includes(el.type);
    const whole = el.type === 'activity'; // une activité s'agrandit d'un bloc, sans se déformer
    return { writes: true, move: ev => {
      const box = resizeBox(el, handle, this.at(ev), { ratio: whole || (keep !== ev.shiftKey && handle.length === 2), min: whole ? 90 : (el.type === 'pen' ? 4 : 24) * Math.min(1, this.app.scale) });
      if (el.type === 'text') { const patch = this.app.textBoxFor(el, handle, box); this.store.set(el.key, patch); return; }
      this.store.set(el.key, box);
    }, up: () => this.store.end() };
  }
  turn() {
    const el = this.app.selected()[0];
    const c = center(el);
    this.store.begin();
    return { writes: true, move: ev => { const p = this.at(ev); let a = Math.atan2(p.y - c.y, p.x - c.x) * 180 / Math.PI + 90; const step = ev.shiftKey ? 15 : 90; const near = Math.round(a / step) * step; if (ev.shiftKey || Math.abs(near - a) < 4) a = near; this.store.set(el.key, { rot: round((a + 360) % 360) }); }, up: () => this.store.end() };
  }

  // ---------- créer ----------
  stamp(e) {
    const p = this.at(e);
    const kind = this.app.tool;
    return { up: () => (kind === 'note' ? this.app.addNote(p) : this.app.addText(p)) };
  }
  box(e, type) {
    const { app } = this;
    const from = this.at(e);
    const { scale } = app;
    const least = 8 * Math.min(1, scale);
    this.store.begin();
    const made = this.store.add({ type, ...from, w: least, h: least, z: this.store.topZ() + 1, by: app.me.name, text: type === 'frame' ? app.t('el.frame') : '', color: type === 'shape' ? app.options.shapeColor : 'gray', style: type === 'shape' ? { shape: app.options.shape, fill: app.options.fill, ...(scale === 1 ? {} : { width: app.thin(), size: round(14 * scale) }) } : {} });
    const g = { writes: true, moved: false, move: ev => {
      const p = this.at(ev);
      if (Math.hypot(p.x - from.x, p.y - from.y) * app.camera.z > SLOP) g.moved = true;
      if (ev.shiftKey) { const d = Math.max(Math.abs(p.x - from.x), Math.abs(p.y - from.y)); p.x = from.x + d * Math.sign(p.x - from.x || 1); p.y = from.y + d * Math.sign(p.y - from.y || 1); }
      const b = boundsOfPoints([from, p]);
      this.store.set(made.key, { x: round(b.x), y: round(b.y), w: Math.max(least, round(b.w)), h: Math.max(least, round(b.h)) });
    }, up: () => {
      if (!g.moved) { const d = (type === 'frame' ? [760, 500] : [180, 110]).map(v => v * scale); this.store.set(made.key, { x: round(from.x - d[0] / 2), y: round(from.y - d[1] / 2), w: d[0], h: d[1] }); }
      this.store.end();
      app.select([made.key]);
      app.setTool('select');
      app.editor.start(made.key);
    } };
    return g;
  }
  ink(e, marker) {
    const { app } = this;
    const { scale } = app;
    const pts = [point(this.at(e))];
    const style = { width: round((marker ? 18 : app.options.penWidth) * scale), ...(marker ? { marker: true } : {}) };
    this.store.begin();
    const made = this.store.add({ type: 'pen', x: pts[0][0], y: pts[0][1], w: 1, h: 1, z: this.store.topZ() + 1, by: app.me.name, color: marker ? app.options.markerColor : app.options.penColor, style });
    const redraw = () => { const p = penFrom(pts, scale); this.store.set(made.key, { x: p.x, y: p.y, w: p.w, h: p.h, style: { pts: p.pts, pw: p.w, ph: p.h } }); };
    return { writes: true, move: ev => {
      for (const c of ev.getCoalescedEvents?.() ?? [ev]) pts.push(point(this.at(c)));
      if (ev.shiftKey) pts.splice(1, pts.length - 2);
      redraw();
    }, up: () => { if (pts.length === 1) pts.push([pts[0][0] + 0.5 * scale, pts[0][1] + 0.5 * scale]); redraw(); this.store.end(); } };
  }
  erase(e) {
    this.store.begin();
    const wipe = ev => { const key = this.keyAt(ev); const el = key && this.store.get(key); if (el?.type === 'pen' && !isLocked(el)) this.store.remove([key]); };
    wipe(e);
    return { writes: true, move: wipe, up: () => this.store.end() };
  }

  // ---------- connecteurs ----------
  connect(e, source, side) {
    const { app } = this;
    const from = this.at(e);
    const src = source && source.type !== 'line' ? source : null;
    this.store.begin();
    const style = { ...app.lineStyle(), ...(side ? { s1: side } : {}), p1: point(from), p2: point(from) };
    const made = this.store.add(normalize({ type: 'line', from: src?.key ?? '', z: this.store.topZ() + 1, by: app.me.name, color: app.options.lineColor, style }));
    let moved = false;
    return { writes: true, move: ev => {
      const p = this.at(ev);
      if (Math.hypot(p.x - from.x, p.y - from.y) * app.camera.z > SLOP) moved = true;
      this.aim(made.key, 'to', ev, src?.key);
    }, up: () => {
      if (!moved) { this.store.cancel(); if (side && src) app.commands.sprout(src, side); return; }
      const line = this.store.get(made.key);
      app.setTool('select');
      if (!line.to && src) { this.landNote(line); return; }
      this.store.end();
      app.select([made.key]);
    } };
  }
  // Lâché dans le vide : une note reliée naît sous le pointeur (la convention de Miro et de FigJam).
  landNote(line) {
    const [x, y] = line.style.p2;
    const note = this.app.noteAt({ x, y });
    this.store.add(note);
    this.store.set(line.key, { to: note.key, style: { p2: undefined } });
    this.store.end();
    this.app.select([note.key]);
    this.app.editor.start(note.key);
  }
  aim(key, end, ev, other) {
    const hit = document.elementsFromPoint(ev.clientX, ev.clientY).map(n => n.closest?.('.bp-node')?.dataset.key).find(k => k && k !== key && k !== other && !['line', 'frame'].includes(this.store.get(k)?.type));
    this.app.overlay.setTarget(hit ?? null);
    const p = end === 'to' ? 'p2' : 'p1';
    this.store.set(key, { [end]: hit ?? '', style: { [p]: hit ? undefined : point(this.at(ev)), [end === 'to' ? 's2' : 's1']: hit ? this.sideUnder(ev, hit) : undefined } });
  }
  // Près du milieu d'un bord, le connecteur s'y accroche ; ailleurs, le côté se choisit tout seul.
  sideUnder(ev, key) {
    const el = this.store.get(key);
    const c = center(el);
    const p = rotate(this.at(ev), c, -(el.rot || 0));
    const spots = { n: [c.x, el.y], s: [c.x, el.y + el.h], w: [el.x, c.y], e: [el.x + el.w, c.y] };
    return Object.keys(spots).find(s => Math.hypot(spots[s][0] - p.x, spots[s][1] - p.y) * this.app.camera.z < 22);
  }
  reconnect(line, end) {
    this.store.begin();
    return { writes: true, move: ev => this.aim(line.key, end, ev, line[end === 'to' ? 'from' : 'to']), up: () => this.store.end() };
  }

  // Tirer un coude, ou en poser un depuis le milieu d'un tronçon ; ramené dans l'alignement de ses voisins, il s'efface.
  bend(line, which, e) {
    // Deux pressions de suite : les poignées se redessinent entre les deux, le navigateur n'y voit pas de double-clic.
    const twice = this.bent?.at === `${line.key} ${which}` && e.timeStamp - this.bent.time < 400;
    this.bent = twice ? null : { at: `${line.key} ${which}`, time: e.timeStamp };
    this.twice = twice; // Firefox envoie ensuite le double-clic au tableau, qui poserait une note
    if (twice) { if (which.startsWith('+')) this.app.editor.start(line.key); else this.unbend(line, which); return null; }
    const fresh = which.startsWith('+');
    const i = Number(which.replace('+', ''));
    const base = viaOf(line).map(p => [p.x, p.y]);
    let open = false;
    let last = base;
    return { get writes() { return open; }, move: ev => {
      if (!open) { if (Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < SLOP) return; this.store.begin(); open = true; this.bent = null; }
      const via = base.slice();
      const at = this.at(ev);
      // Aligné sur un voisin à quelques points près : le trait reste droit.
      const { start, end } = linePath(line, k => this.store.get(k));
      const near = [i ? base[i - 1] : [start.x, start.y], base[fresh ? i : i + 1] ?? [end.x, end.y]];
      const to = [at.x, at.y].map((v, axis) => (ev.ctrlKey ? v : near.map(p => p[axis]).find(n => Math.abs(n - v) * this.app.camera.z < 6) ?? v));
      via.splice(i, fresh ? 0 : 1, [round(to[0]), round(to[1])]);
      last = via;
      this.store.set(line.key, { style: { via } });
    }, up: () => { if (!open) return; const kept = straighten(line, last, i, k => this.store.get(k), 5 / this.app.camera.z); this.store.set(line.key, { style: { via: kept.length ? kept : undefined } }); this.store.end(); } };
  }
  unbend(line, which) { const via = viaOf(line).map(p => [p.x, p.y]); via.splice(Number(which), 1); this.store.set(line.key, { style: { via: via.length ? via : undefined } }); }

  double(e) {
    if (this.long) return; // la fin d'un appui long n'est pas un double-clic
    const { app } = this;
    if (e.target.dataset?.bend || this.twice || app.editing) { this.twice = false; return; }
    if (e.target.closest('.bp-ui') || app.tool !== 'select' || app.mode !== 'edit' || app.workshop.voting) return;
    const key = this.keyAt(e);
    const el = key && this.store.get(key);
    if (!el || (el.type === 'frame' && !document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-part="title"]'))) { if (app.canEdit()) app.addNote(this.at(e)); return; }
    if (app.workshop.veils(el)) { app.say(app.t('private.going')); return; }
    if (isCalendar(el)) { const day = e.target.closest('[data-act]') ? null : app.calendars.dayAt(e)?.day; if (day) app.calendars.add(el, day); return; }
    if (isTable(el)) { app.tables.double(e, el); return; }
    if (el.type === 'card') { app.openCard(el); return; }
    if (el.type === 'activity') { app.activities.edit(el); return; }
    app.pick(key, true);
    app.editor.start(key);
  }
}
