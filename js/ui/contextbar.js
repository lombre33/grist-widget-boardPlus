// La barre de la sélection : ce qu'on peut faire de ce qui est choisi, au-dessus de lui. Elle ne montre que ce qui a un sens pour ces éléments.
import { isCalendar } from '../core/calendar.js';
import { isTable } from '../core/table.js';
import { isKanban } from '../core/kanban.js';
import { h } from '../../kit/js/dom.js';
import { below, rootOf } from '../core/branch.js';
import { extentOf } from '../core/svg.js';
import { canHoldLink, canHoldText, isLocked } from '../core/model.js';
import { defOf, isWritten } from '../core/activity.js';
import { hexOr, isScreen, isSheet } from '../core/design.js';
import { canPreview, SITES, videoOf, watchUrl } from '../core/video.js';
import { KINDS, listOf } from '../core/listing.js';
import { slidePanel } from './slides.js';
import { wordLink } from './rich.js';
import { isLinked, linkTitle } from './links.js';
import { canTag, tagsOf } from '../core/tags.js';
import { canSort, SORTS } from '../core/sorting.js';
import { recordButton } from './record.js';
import { isReport } from '../core/report.js';
import { fileButtons } from './apps.js';
import { pageButtons } from './page-live.js';
import { bar, button, divider } from './widgets.js';
import { closeFloating, openPanel, openMenu } from './menu.js';
import { caps, dashes, fills, group, routes, shapeIcon, shapes, sizes, swatches, tipFields, widths } from './styles.js';

const all = (list, value) => { const first = value(list[0]); return list.every(el => value(el) === first) ? first : null; };
export class ContextBar {
  constructor(app) {
    this.app = app;
    this.node = h('div', { class: 'bp-context bp-float-bar', role: 'toolbar', hidden: true });
    this.node.addEventListener('pointerdown', e => { if (app.editing) e.preventDefault(); });
    app.on('selection', () => this.render());
    app.on('state', () => this.render());
    app.on('language', () => this.render());
    app.on('camera', () => this.place());
    app.on('drawers', () => this.render());
  }
  render() {
    const { app } = this;
    const list = app.selected();
    const show = list.length > 0 && app.mode === 'edit' && !app.readOnly && !app.gesture && !app.workshop.voting;
    this.node.hidden = !show;
    if (!show) return;
    this.node.setAttribute('aria-label', app.t('bar.selection'));
    bar(this.node, list.every(isLocked) ? this.locked() : this.buttons(list.filter(el => !isLocked(el))));
    this.place();
  }
  place() {
    if (this.node.hidden) return;
    const { app } = this;
    const list = app.selected();
    const u = list.length && extentOf(list, k => app.store.get(k));
    if (!u) { this.node.hidden = true; return; }
    const r = app.camera.rect;
    const p = app.camera.toScreen(u);
    const [w, tall] = [this.node.offsetWidth, this.node.offsetHeight];
    const safeTop = this.top;
    const safeLeft = r.width <= 520 ? 8 : 60;
    let y = p.y - tall - 22;
    if (list.length === 1 && app.map.grows(list[0])) y = Math.min(y, p.y + u.h * app.camera.z / 2 - 46 - tall); // au-dessus des « + » de ses bords
    if (y < safeTop) y = p.y + u.h * app.camera.z + 30;
    y = this.beside(list, w, tall, y, p, u) ?? y;
    // Sans place dehors, la barre se pose dedans : en haut, sauf sur un rapport, dont l'en-tête porte les filtres.
    if (y > r.height - tall - 8) y = Math.max(safeTop, Math.min(p.y + (list.length === 1 && isReport(list[0].link) ? Infinity : 8), r.height - tall - 8));
    // Entre les volets ouverts quand la barre y tient, sinon n'importe où.
    const room = [app.studio?.open ? app.studio.node.offsetLeft + app.studio.node.offsetWidth + 6 : safeLeft, r.width - 8 - (app.props?.open ? app.props.node.offsetWidth + 6 : 0)];
    const [low, high] = room[1] - room[0] >= w ? [room[0], room[1] - w] : [Math.min(safeLeft, r.width - w - 8), r.width - w - 8];
    const middle = p.x + (u.w * app.camera.z - w) / 2;
    let x = Math.max(low, Math.min(middle, high));
    // Le zoom garde son coin : la barre passe à sa gauche, sinon au-dessus.
    const corner = app.zoombar.node;
    if (y + tall > corner.offsetTop - 4 && x + w > corner.offsetLeft - 6) { if (corner.offsetLeft - 6 - w >= low) x = corner.offsetLeft - 6 - w; else y = Math.max(safeTop, corner.offsetTop - tall - 6); }
    this.node.style.transform = `translate(${Math.round(Math.max(4, x))}px, ${Math.round(y)}px)`;
  }
  // Sous les barres du haut, et sous le bandeau du vote ou de l'écriture privée quand il est là.
  get top() { const { banner, camera } = this.app; const under = banner.offsetHeight ? banner.offsetTop + banner.offsetHeight + 6 : 0; return Math.max(camera.rect.width <= 520 ? 100 : 56, under); }
  // Sur une carte mentale, la barre laisse voir et toucher les sujets voisins : au-dessus de la carte, ou au-dessous, quand ce n'est pas trop loin. Null : sa place ordinaire.
  beside(list, w, tall, y, p, u) {
    const { app } = this;
    const { kin, hidden } = app.store;
    const root = list.length === 1 && app.map.isTopic(list[0]) && rootOf(kin, list[0].key);
    if (!root) return null;
    const { z } = app.camera;
    const x = p.x + (u.w * z - w) / 2;
    const near = [root, ...below(kin, root)].filter(k => !hidden.has(k) && k !== list[0].key).map(k => kin.nodes.get(k)).map(o => ({ ...app.camera.toScreen(o), w: o.w * z, h: o.h * z })).filter(b => b.x < x + w && b.x + b.w > x);
    const free = at => near.every(b => b.y >= at + tall || b.y + b.h <= at);
    if (free(y)) return null;
    const spots = [Math.min(...near.map(b => b.y)) - tall - 14, Math.max(p.y + u.h * z + 16, ...near.map(b => b.y + b.h)) + 14];
    return spots.filter(at => at >= this.top && at + tall <= app.camera.rect.height - 8 && Math.abs(at - p.y) < 280).sort((a, b) => Math.abs(a - p.y) - Math.abs(b - p.y))[0] ?? null;
  }
  eye(list) {
    const { t, commands } = this.app;
    const away = list.every(el => el.style.hidden);
    return button({ id: 'hide', icon: away ? 'eye' : 'eyeOff', ...(away ? { text: t('hide.show') } : {}), label: t(away ? 'hide.show' : 'hide.do'), key: t('key.hide'), run: () => (away ? commands.show(list.map(el => el.key)) : commands.hide()) });
  }
  locked() { const { app } = this; const list = app.selected(); return [list.every(el => el.style.hidden) && this.eye(list), button({ id: 'unlock', icon: 'unlock', text: app.t('do.unlock'), run: () => app.commands.lock(false) }), this.more()].filter(Boolean); }
  more() { const { app } = this; return button({ id: 'more', icon: 'more', label: app.t('do.more'), menu: true, run: n => openMenu(n, app.selectionMenu(), { label: app.t('do.more') }) }); }

  buttons(list) {
    const { app } = this;
    const { t } = app;
    const single = list.length === 1 ? list[0] : null;
    const only = type => list.every(el => el.type === type);
    const parts = [];
    if (single?.type === 'card') parts.push(...this.card(single));
    if (isLinked(single) && canHoldLink(single)) parts.push(button({ id: 'open', icon: 'open', label: linkTitle(app, single), run: () => app.openCard(single) }));
    if (single?.type === 'activity') parts.push(...this.activity(single));
    if (single && app.map.isTopic(single)) parts.push(...this.topic(single));
    if (only('shape')) parts.push(this.pop('shape', shapeIcon(all(list, el => el.style.shape) ?? 'rect'), t('style.shape'), () => [shapes(t, all(list, el => el.style.shape), shape => app.commands.style({ shape })), fills(t, all(list, el => el.style.fill), fill => app.commands.style({ fill })), widths(t, all(list, el => el.style.width ?? 2), width => app.commands.style({ width })), dashes(t, all(list, el => el.style.dash), dash => app.commands.style({ dash }))]));
    if (only('line')) parts.push(this.pop('route', all(list, el => el.style.route) ?? 'elbow', t('style.line'), () => [routes(t, all(list, el => el.style.route), route => app.commands.style({ route })), caps(t, 'start', all(list, el => el.style.start), start => app.commands.style({ start })), caps(t, 'end', all(list, el => el.style.end), end => app.commands.style({ end })), widths(t, all(list, el => el.style.width ?? 2), width => app.commands.style({ width })), dashes(t, all(list, el => el.style.dash), dash => app.commands.style({ dash })), tipFields(t, all(list, el => el.style.t1) ?? '', all(list, el => el.style.t2) ?? '', style => app.commands.style(style)), list.some(el => el.style.via) && group(t('bend.title'), button({ id: 'unbend', icon: 'elbow', text: t('bend.clear'), run: () => { app.commands.style({ via: undefined }); closeFloating(); } }))].filter(Boolean)));
    if (only('pen')) parts.push(this.pop('width', 'width', t('style.width'), () => [widths(t, all(list, el => el.style.width), width => app.commands.style({ width }))]));
    // Une couleur de la palette remplace la couleur libre choisie dans les réglages.
    const paints = el => !['card', 'image', 'ui', 'stack'].includes(el.type) && !isSheet(el);
    const painted = list.filter(paints);
    if (painted.length) parts.push(this.pop('color', null, t('style.color'), () => [swatches(t, app.editing && app.editor.picked() ? app.editor.wears('c') : all(painted, el => (hexOr(el.style.paint) ? null : el.color)), color => { if (!app.editor.format('c', color)) app.commands.patch(() => ({ color, style: { paint: undefined } }), paints); }, !painted.every(el => el.type === 'note'))], all(painted, el => el.color) ?? 'gray'));
    const written = list.filter(el => canHoldText(el) && !['frame', 'line', 'ui'].includes(el.type));
    if (written.length) parts.push(...this.text(written));
    if (single && ['frame', 'image'].includes(single.type)) parts.push(...this.special(single));
    const notes = list.filter(el => ['note', 'text', 'shape'].includes(el.type) && el.text.trim());
    if (notes.length) parts.push(button({ id: 'tasks', icon: 'task', label: t('do.tasks', { n: notes.length }), run: () => app.makeTasks(notes) }), button({ id: 'events', icon: 'event', label: t('do.events', { n: notes.length }), run: () => app.makeEvents(notes) }));
    if (list.some(canTag)) parts.push(button({ id: 'tag', icon: 'tag', label: t('tags.do'), key: '#', menu: true, run: n => app.tagging.open(n) }));
    if (list.length > 1) parts.push(divider(), this.arrange(), button({ id: 'group', icon: 'group', ...(list[0].group && list.every(el => el.group === list[0].group) ? { label: t('do.ungroup'), key: t('key.ungroup'), active: true, run: () => app.commands.ungroup() } : { label: t('do.group'), key: t('key.group'), run: () => app.commands.group() }) }));
    if (single && single.type !== 'line') parts.push(button({ id: 'comment', icon: 'comment', label: t('tool.comment'), run: () => app.comments.compose({ x: single.x + single.w, y: single.y }, single.key) }));
    parts.push(divider(), app.design.active && button({ id: 'props', icon: 'settings', label: t('props.open'), active: Boolean(app.props?.open), run: () => app.openProps(!app.props?.open) }), this.eye(list), button({ id: 'delete', icon: 'trash', label: t('do.delete'), key: t('key.delete'), run: () => app.commands.remove() }), this.more());
    return parts;
  }
  pop(id, look, label, content, dot = null) {
    const b = button({ id, icon: typeof look === 'string' ? look : null, dot, label, menu: true, run: n => openPanel(n, label, content().map(g => this.closing(g)), { focus: !this.app.editing }) });
    if (look && typeof look !== 'string') b.prepend(look);
    return b;
  }
  closing(node) { node.addEventListener('click', e => { if (e.target.closest('.bp-tile')) { closeFloating(); this.render(); } }); return node; }
  text(list) {
    const { t, commands } = this.app;
    const kind = el => ['note', 'text', 'shape'].includes(el.type);
    // En écrivant, avec des mots choisis : la mise en forme ne vaut que pour eux.
    const { editor } = this.app;
    const words = this.app.editing && editor.picked();
    const worn = name => (words ? Boolean(editor.wears(name[0])) : all(list, el => Boolean(el.style[name])));
    const flip = name => { const on = all(list, el => Boolean(el.style[name])); return () => { if (editor.format(name[0])) return; commands.style({ [name]: on ? undefined : true }, kind); this.render(); }; };
    const size = all(list, el => el.style.size);
    const alignNow = all(list, el => el.style.align) ?? (list[0].type === 'text' ? 'left' : 'center');
    return [divider(), this.pop('size', 'text', t('style.size'), () => [sizes(t, size ?? undefined, s => commands.style({ size: s }, kind), list.every(el => el.type !== 'text')),
      group(t('style.align'), ['left', 'center', 'right'].map(a => button({ icon: `text${a[0].toUpperCase()}${a.slice(1)}`, label: t(`align.${a}`), active: alignNow === a, run: () => { commands.style({ align: a }, kind); closeFloating(); this.render(); } }))),
      group(t('style.look'), ['italic', 'strike'].map(n => button({ icon: n, label: t(`style.${n}`), active: worn(n), run: () => { flip(n)(); closeFloating(); } }))),
      group(t('style.list'), KINDS.map(k => { const on = all(list, el => listOf(el.text)) === k; return button({ icon: `list${k[0].toUpperCase()}${k.slice(1)}`, label: t(`list.${k}`), active: on, reason: list.some(el => el.text.trim()) ? null : t('list.empty'), run: () => { closeFloating(); commands.makeList(on ? null : k); this.render(); } }); }))]),
    button({ id: 'bold', icon: 'bold', label: t('style.bold'), key: t('key.bold'), active: worn('bold'), run: flip('bold') }),
      words && button({ id: 'word-link', icon: 'link', label: t('word.link'), run: n => wordLink(this.app, n, editor.picked() ?? words) })].filter(Boolean);
  }
  special(el) {
    const { app } = this;
    if (el.type === 'image') return [button({ id: 'alt', icon: 'edit', label: app.t('do.alt'), run: () => app.describeImage(el) }), ...pageButtons(app, el)];
    return [isScreen(el) ? app.design.button({ id: 'play', icon: 'play', label: app.t('proto.play'), run: () => app.play(el.key) }) : button({ id: 'present', icon: 'play', label: app.t('do.presentFrom'), run: () => app.presenter.start(el.key) }), !isScreen(el) && button({ id: 'slides', icon: 'rows', label: app.t('slides.title'), menu: true, run: n => slidePanel(app, n, el.key) })].filter(Boolean);
  }
  card(el) {
    const { app } = this;
    const open = button({ id: 'open', icon: 'open', text: app.t('do.open'), run: () => app.openCard(el) });
    const video = videoOf(el);
    if (video) return [button({ id: 'open', icon: 'play', text: app.t('video.play'), run: () => app.video.play(el) }), button({ id: 'site', icon: 'open', label: app.t('video.site', { site: SITES[video.site] }), run: () => window.open(watchUrl(video), '_blank', 'noopener,noreferrer') }), button({ id: 'edit', icon: 'edit', label: app.t('do.nameLink'), run: () => app.editor.start(el.key) })];
    if (isCalendar(el)) return app.calendars.buttons(el);
    if (isTable(el)) return app.tables.buttons(el);
    if (isKanban(el)) return app.kanbans.buttons(el);
    if (el.link?.kind === 'url') return [open, el.link.page ? button({ id: 'page', icon: 'close', text: app.t('page.hide'), run: () => app.pages.toggle(el, false) }) : button({ id: 'page', icon: 'image', text: app.t('page.show'), reason: canPreview(el) ? null : app.t('page.https'), run: () => app.pages.toggle(el, true) }), el.style.image && button({ id: 'unpicture', icon: 'image', label: app.t('page.noPicture'), run: () => { app.store.update([{ key: el.key, style: { image: undefined }, ...(el.link.page ? {} : { w: 260, h: 84 }) }]); app.emit('selection'); } }), button({ id: 'edit', icon: 'edit', label: app.t('do.nameLink'), run: () => app.editor.start(el.key) })];
    return [el.link?.kind === 'row' ? recordButton(app, el) : open, ...(['file', 'chart', 'report'].includes(el.link?.kind) ? fileButtons(app, el) : []), el.link?.kind === 'row' && el.link.cols?.status && button({ id: 'status', icon: 'task', label: app.t('card.status'), menu: true, run: () => app.statusMenu(el.key) })].filter(Boolean);
  }
  activity(el) {
    const { t, activities } = this.app;
    const def = defOf(el);
    if (!def) return [];
    return [button({ id: 'edit', icon: 'edit', text: t('activity.edit'), run: () => activities.edit(el) }), button({ id: 'answers', icon: 'rapport', label: t('activity.answers'), run: () => activities.results(el.key) }),
      isWritten(def.kind) && button({ id: 'tonotes', icon: 'note', label: t('activity.toNotes'), run: () => activities.toNotes(el.key) })].filter(Boolean);
  }
  topic(el) {
    const { t, map, store } = this.app;
    return [button({ id: 'child', icon: 'child', text: t('map.childShort'), label: t('map.child'), key: 'Tab', run: () => map.child(store.get(el.key)) }),
      store.kin.parents.has(el.key) && button({ id: 'sibling', icon: 'sibling', text: t('map.siblingShort'), label: t('map.sibling'), key: t('key.enter'), run: () => map.sibling(store.get(el.key)) }), divider()].filter(Boolean);
  }
  // Trier par une valeur que personne n'a remplie ne servirait à rien : on dit laquelle manque.
  noSort(by) {
    const { app } = this;
    const list = app.selected().filter(canSort);
    if (by === 'who' && !list.some(el => el.style.who)) return app.t('sort.noWho');
    if (by === 'tag' && !list.some(el => tagsOf(el).length)) return app.t('sort.noTag');
    return by === 'votes' && !list.some(el => app.workshop.countOf(el.key)) ? app.t('sort.noVote') : null;
  }
  arrange() {
    const { t, commands } = this.app;
    const can = this.app.selected().filter(el => el.type !== 'line').length;
    const row = (label, list) => group(label, list.map(([how, name]) => button({ icon: name, label: t(`arrange.${how}`), reason: /^spread/.test(how) && can < 3 ? t('why.spread') : null, run: () => { commands.arrange(how); closeFloating(); } })));
    return button({ id: 'arrange', icon: 'tidy', label: t('do.arrange'), menu: true, run: n => openPanel(n, t('do.arrange'), [row(t('arrange.align'), [['left', 'alignLeft'], ['centerX', 'alignCenter'], ['right', 'alignRight'], ['top', 'alignTop'], ['centerY', 'alignMiddle'], ['bottom', 'alignBottom']]), row(t('arrange.spread'), [['spreadX', 'spreadX'], ['spreadY', 'spreadY'], ['tidy', 'tidy']]),
      group(t('sort.title'), SORTS.map(by => button({ text: t(`sort.${by}`), reason: this.app.selected().filter(canSort).length < 2 ? t('sort.need') : this.noSort(by), run: () => { closeFloating(); commands.sort(by); } })))]) });
  }
}
