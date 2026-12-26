// Le montage de l'écran : le tableau en plein, les barres par-dessus, l'accueil à la place du tableau.
import { h } from '../../kit/js/dom.js';
import { GfsLink } from '../../kit/js/gfs-link.js';
import { Activities } from './activity.js';
import { Adding } from './adding.js';
import { Mapping } from './mapping.js';
import { Pages } from './pages.js';
import { VideoPlayer } from './video.js';
import { Thumbs } from './thumbs.js';
import { Calendars } from './calendar.js';
import { Tagging } from './tags.js';
import { Tables } from './tables.js';
import { Kanbans } from './kanban.js';
import { Camera } from './camera.js';
import { Commands } from './commands.js';
import { DesignEntry } from './design-entry.js';
import { Fonts } from './fonts.js';
import { Comments } from './comments.js';
import { ContextBar } from './contextbar.js';
import { Editor } from './editor.js';
import { Faces } from './faces.js';
import { Files } from './files.js';
import { Home } from './home.js';
import { Keys } from './keys.js';
import { ZoomBar } from './minimap.js';
import { Overlay } from './overlay.js';
import { Pointer } from './pointer.js';
import { Presenter } from './present.js';
import { measure, Renderer } from './render.js';
import { Toolbar } from './toolbar.js';
import { TopBar } from './topbar.js';
import { Workshop } from './workshop.js';

const GRID = 24;
export function buildLayout(app, root) {
  root.classList.add('bp-app');
  app.world = h('div', { class: 'bp-world' });
  app.stage = h('div', { class: 'bp-stage', tabindex: 0, role: 'application', hidden: true, dataset: { tool: 'select', background: 'dots' } }, app.world);
  app.hint = h('div', { class: 'bp-hint' });
  app.banner = h('div', { class: 'bp-banner', role: 'status' });
  root.append(app.stage);
  let frame = 0;
  // Un mouvement de la vue : la grille suit tout de suite, le reste une fois par image.
  app.camera = new Camera(app.stage, app.world, () => {
    const { x, y, z } = app.camera;
    let step = GRID * z;
    while (step < 14) step *= 4;
    while (step > 120) step /= 4;
    app.stage.style.backgroundPosition = `${x}px ${y}px`;
    app.stage.style.backgroundSize = `${step}px ${step}px`;
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; app.renderer.cull(); app.overlay.refresh(); app.emit('camera'); });
  });
  app.workshop = new Workshop(app);
  app.faces = new Faces(app);
  app.activities = new Activities(app);
  app.comments = new Comments(app);
  app.calendars = new Calendars(app, measure);
  app.tables = new Tables(app, measure);
  app.kanbans = new Kanbans(app);
  app.tagging = new Tagging(app, measure);
  app.lands = [app.calendars, app.tables, app.kanbans]; // où des éléments déplacés peuvent se lâcher
  app.renderer = new Renderer(app, app.world);
  const layer = h('div', { class: 'bp-overlay' });
  app.overlay = new Overlay(app, layer);
  app.video = new VideoPlayer(app, layer);
  app.thumbs = new Thumbs(app);
  app.pages = new Pages(app);
  app.stage.append(layer, app.hint);
  app.commands = new Commands(app);
  app.fonts = new Fonts(app);
  app.design = new DesignEntry(app);
  app.map = new Mapping(app);
  app.adding = new Adding(app);
  app.editor = new Editor(app);
  app.files = new Files(app);
  app.pointer = new Pointer(app, app.stage);
  app.toolbar = new Toolbar(app);
  app.contextbar = new ContextBar(app);
  app.topbar = new TopBar(app);
  app.zoombar = new ZoomBar(app);
  app.presenter = new Presenter(app);
  app.home = new Home(app);
  app.keys = new Keys(app);
  app.on('state', () => app.texts());
  root.append(app.topbar.node, app.banner, app.toolbar.node, app.contextbar.node, app.zoombar.node, app.presenter.node, app.presenter.notes, app.presenter.laser.node, app.home.node, app.files.input);
  app.on('camera', () => { if (app.cursor) app.lastCursor = app.cursor; });
  app.stage.addEventListener('pointermove', () => { app.lastCursor = app.cursor; });
  app.stage.addEventListener('contextmenu', e => e.preventDefault());
  app.stage.addEventListener('focusin', e => { const key = e.target.closest?.('.bp-node')?.dataset.key; if (key && e.target.matches('.bp-node:focus-visible') && !app.gesture && !app.sel.has(key) && app.tool === 'select') app.pick(key); });
  // La barre de GFS recouvre un bord de l'app : on le laisse libre.
  const clear = bar => {
    const side = { gauche: 'left', droite: 'right', haut: 'top', bas: 'bottom', left: 'left', right: 'right', top: 'top', bottom: 'bottom' }[bar?.bord];
    app.clear = side ? { [side]: bar.epaisseur || 0 } : {};
    for (const s of ['left', 'right', 'top', 'bottom']) document.documentElement.style.setProperty(`--clear-${s}`, `${app.clear[s] ?? 0}px`);
  };
  clear(GfsLink.bar());
  GfsLink.onBar(clear);
}
