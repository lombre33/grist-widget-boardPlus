// Les miniatures des vidéos de YouTube. Une image du site, montrée telle quelle et jamais enregistrée ni exportée : elle est demandée quand la carte se dessine, sans dire d'où. Pour une playlist, YouTube
// donne d'abord son nom et sa première vidéo, une seule fois par page ouverte. Sans réponse (hors ligne, vidéo privée, site bloqué), la vignette reste neutre et la lecture marche quand même.
import { h } from '../../kit/js/dom.js';
import { listInfoUrl, readListInfo, thumbUrl, videoOf } from '../core/video.js';

export class Thumbs {
  constructor(app) { this.app = app; this.lists = new Map(); this.broken = new Set(); }
  // Le nom et la première vidéo d'une playlist, ou null tant qu'on ne les a pas.
  list(video) {
    if (!video?.list) return null;
    if (!this.lists.has(video.list)) { this.lists.set(video.list, null); this.ask(video); }
    return this.lists.get(video.list);
  }
  async ask(video) {
    try {
      const answer = await fetch(listInfoUrl(video), { credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (!answer.ok) return;
      this.lists.set(video.list, readListInfo(await answer.json()));
    } catch (error) { return; } // la vignette neutre suffit
    const { renderer, store } = this.app;
    for (const key of [...renderer.nodes.keys()]) if (videoOf(store.get(key))?.list === video.list) renderer.draw(key);
  }
  // La vidéo à lire là où une playlist ne se lit pas : sa première.
  single(video) { return video.list ? { site: video.site, id: this.list(video)?.first ?? '', start: 0 } : video; }
  image(video) {
    const src = thumbUrl(this.single(video));
    if (!src || this.broken.has(src)) return null;
    const img = h('img', { class: 'bp-thumb', alt: '', draggable: 'false', referrerpolicy: 'no-referrer' });
    img.addEventListener('error', () => { this.broken.add(src); img.remove(); });
    img.src = src;
    return img;
  }
}
