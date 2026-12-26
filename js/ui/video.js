// Lire une vidéo ou une playlist sur le tableau, à la place de sa vignette. Le lecteur de YouTube ou de Vimeo ne se charge qu'au clic (la miniature, elle : js/ui/thumbs.js). Dans la suite, c'est GFS qui pose le lecteur par-dessus l'app (contrats 5.2, point 11 : le
// cadre isolé d'une app ne peut pas le faire) ; seule, l'app pose elle-même le cadre du site. Une seule vidéo à la fois : fermée par Échap, par un clic ailleurs, ou quand sa carte disparaît.
import { h } from '../../kit/js/dom.js';
import { GfsLink } from '../../kit/js/gfs-link.js';
import { playerUrl, SITES, videoOf, watchUrl } from '../core/video.js';
import { icon } from './icons.js';

const SMALL = 280; // sous cette largeur à l'écran, on s'approche d'abord
const ID = 'video';
export class VideoPlayer {
  constructor(app, layer) {
    this.app = app;
    this.layer = layer;
    this.key = null;
    for (const type of ['camera', 'elements']) app.on(type, () => this.follow());
    app.on('state', () => { if (this.key && app.mode !== this.mode) this.stop(); });
  }
  // Le kit commun (0.51.0) ne rend pas encore `lecteurs`, la liste du contexte : sans elle, on se fie à la déclaration de gfs.json, qui nomme les deux sites.
  can(video) { return !GfsLink.hosted || (GfsLink.context()?.lecteurs ?? Object.keys(SITES)).includes(video.site); }
  play(el) {
    const { app } = this;
    const video = videoOf(el);
    if (!video) return;
    this.stop();
    const told = GfsLink.hosted ? app.thumbs.single(video) : video; // GFS ne lit qu'une vidéo : d'une playlist, la première
    // Un lecteur ne tourne pas, et une petite carte n'a pas de vignette où le poser : la vidéo s'ouvre alors sur son site.
    if (!this.can(video) || !(told.id || told.list) || el.rot || !app.renderer.node(el.key)?.querySelector('.bp-poster')) { window.open(watchUrl(video), '_blank', 'noopener,noreferrer'); return; }
    app.select([]); // la barre de l'élément passerait sous le lecteur de GFS
    if (el.w * app.camera.z < SMALL && !['present', 'play'].includes(app.mode)) app.fit([el], false);
    this.key = el.key;
    this.mode = app.mode;
    const { rect, zone } = this.place();
    if (GfsLink.hosted) GfsLink.tell('lecteur.afficher', { id: ID, fournisseur: video.site, video: told.id, ...(told.start ? { debut: told.start } : {}), rect, zone });
    else {
      const frame = h('iframe', { title: app.t('video.title', { site: SITES[video.site] }), allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', referrerpolicy: 'strict-origin-when-cross-origin', sandbox: 'allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox' });
      frame.src = playerUrl(video);
      this.box = h('div', { class: 'bp-player' }, frame);
      (this.reader?.node ?? this.layer).append(this.box);
    }
    this.closer = h('button', { type: 'button', class: 'bp-player-close bp-ui', on: { pointerdown: e => { e.stopPropagation(); }, click: () => this.stop() } }, icon('close', 12), app.t('video.stop'));
    (this.reader?.node ?? this.layer).append(this.closer);
    this.watch = setInterval(() => this.cover(), 250);
    this.follow();
  }
  // Pendant la lecture d'une maquette, la vignette est celle de l'écran lu et le lecteur se pose par-dessus lui.
  get reader() { return this.app.mode === 'play' ? this.app.player : null; }
  get poster() { return (this.reader ? this.reader.nodeOf(this.key) : this.app.renderer.node(this.key))?.querySelector('.bp-poster') ?? null; }
  // Où est la vignette, en pixels de la page, et où elle peut se voir.
  place() {
    const { poster } = this;
    if (!poster) return null;
    const box = n => { const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, largeur: r.width, hauteur: r.height }; };
    return { rect: box(poster), zone: box(this.reader?.node ?? this.app.stage) };
  }
  follow() {
    if (!this.key) return;
    const at = videoOf(this.app.store.get(this.key)) && this.place();
    if (!at) { this.stop(); return; }
    const { rect, zone } = at;
    const [x, y] = [rect.x - zone.x, rect.y - zone.y];
    if (this.box) Object.assign(this.box.style, { width: `${rect.largeur}px`, height: `${rect.hauteur}px`, transform: `translate(${x}px, ${y}px)` });
    else GfsLink.tell('lecteur.deplacer', { id: ID, rect, zone });
    this.closer.style.transform = `translate(${x + rect.largeur}px, ${y}px) translate(-100%, -100%)`;
  }
  // Un menu ou une fenêtre passe devant : le lecteur de GFS, qui est au-dessus de nous, s'efface ; il ne s'arrête pas.
  cover() {
    const at = this.place();
    if (!at) { this.stop(); return; }
    if (this.box) return;
    const { rect: r } = at;
    const over = [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]].some(([a, b]) => { const top = document.elementFromPoint(r.x + r.largeur * a, r.y + r.hauteur * b); return Boolean(top?.closest('.bp-float, .pp-modal, .bp-float-bar, .bp-studio, .bp-props')); });
    if (over !== this.hidden) { this.hidden = over; GfsLink.tell('lecteur.masquer', { id: ID, masque: over }); }
  }
  stop() {
    if (!this.key) return false;
    this.key = null;
    this.hidden = false;
    clearInterval(this.watch);
    if (this.box) this.box.remove(); else GfsLink.tell('lecteur.fermer', { id: ID });
    this.box = null;
    this.closer.remove();
    return true;
  }
}
