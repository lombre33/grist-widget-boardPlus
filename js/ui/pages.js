// L'aperçu d'une page web dans sa carte : le site lui-même, figé et réduit. Rien ne se charge avant qu'une personne clique, et seulement chez elle. Le cadre est fermé à tout (`sandbox` vide) :
// ni script, ni formulaire, ni fenêtre, ni cookie de l'app ; il ne reçoit pas la souris. Un site qui refuse d'être encadré ne se devine pas d'ici : la phrase dit quoi faire.
import { h } from '../../kit/js/dom.js';
import { PAGE, pageOf, withPage } from '../core/video.js';
import { say } from './widgets.js';

const MOST = 8; // au-delà, le plus ancien aperçu se referme
const hostOf = url => { try { return new URL(url).hostname; } catch (error) { return url; } };
export class Pages {
  constructor(app) { this.app = app; this.open = new Map(); }
  toggle(el, on) {
    const { app } = this;
    if (app.readOnly) { say(app.t('state.readOnlyWhy')); return; }
    if (on) this.allow(el); else this.open.delete(el.key);
    app.store.update([{ key: el.key, ...withPage(el, on) }]);
    app.emit('selection');
    if (on) say(app.t('page.why'));
  }
  allow(el) {
    this.open.delete(el.key);
    this.open.set(el.key, el.link.url);
    if (this.open.size > MOST) { const [old] = this.open.keys(); this.open.delete(old); this.redraw(old); }
  }
  // Le bouton de la carte : chacun charge la page pour soi, même en lecture seule.
  show(el) { this.allow(el); this.redraw(el.key); say(this.app.t('page.why')); }
  redraw(key) { const [n, el] = [this.app.renderer.node(key), this.app.store.get(key)]; if (n && el) this.app.renderer.card(n, el); }
  // Le cadre déjà dans la carte s'il montre encore la bonne page, sinon null.
  poster(n, el) {
    const box = n.querySelector('.bp-page');
    const url = pageOf(el);
    if (!box || !url || box.dataset.url !== url || Boolean(box.querySelector('iframe')) !== (this.open.get(el.key) === url)) return null;
    this.fit(box, el);
    return box;
  }
  make(el) {
    const url = pageOf(el);
    const box = h('div', { class: 'bp-poster bp-page', dataset: { url } });
    if (this.open.get(el.key) !== url) { box.append(h('button', { type: 'button', tabindex: -1, class: 'bp-page-show' }, this.app.t('page.load'))); return box; }
    const frame = h('iframe', { title: this.app.t('page.frame', { host: hostOf(url) }), sandbox: '', allow: '', referrerpolicy: 'no-referrer', tabindex: -1 });
    if ('credentialless' in frame) frame.credentialless = true;
    frame.src = url;
    box.append(frame);
    this.fit(box, el);
    return box;
  }
  // La page se dessine comme sur un écran large, puis se réduit à la largeur de la carte.
  fit(box, el) {
    const frame = box.querySelector('iframe');
    if (!frame) return;
    const scale = Math.max(0.05, (el.w - 24) / PAGE.wide);
    Object.assign(frame.style, { width: `${PAGE.wide}px`, height: `${Math.ceil(el.h / scale)}px`, transform: `scale(${scale})` });
  }
}
