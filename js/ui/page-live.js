// L'image d'une page de Publipostage+ sait d'où elle vient ({ app, id, type, name, table, row, sig } dans `style.page`) : quand sa ligne change, elle le dit, et un clic la refait, à la même place.
// Refaire demande la suite, où Publipostage+ fabrique la page ; app seule, le bouton reste, grisé, avec sa raison.
import { h } from '../../kit/js/dom.js';
import { GfsLink } from '../../kit/js/gfs-link.js';
import { rowSign } from '../core/cards.js';
import { newKey } from '../core/model.js';
import { shrink } from './files.js';
import { icon } from './icons.js';
import { button, say } from './widgets.js';

export const fillPage = ({ app, id, table, row }) => GfsLink.fabriquer({ app, modele: String(id), format: 'png', table, lignes: [Number(row)] });
const signOf = (app, table, row) => { const r = app.cards.rows.get(table)?.get(Number(row)); return r ? rowSign(r) : null; };
export const originOf = (app, el, table, row) => ({ app: el.link.app, id: String(el.link.id), type: el.link.type, name: app.titleOf(el), table, row: Number(row), sig: signOf(app, table, row) });
// La ligne n'est plus celle de l'image. Une ligne pas encore lue, ou fermée à cette personne, ne dit rien.
export function isStale(app, el) { const from = el.style.page; const now = from && signOf(app, from.table, from.row); return Boolean(now && from.sig && now !== from.sig); }

const making = new Set();
export async function remake(app, el) {
  const { t } = app;
  const from = el.style.page;
  if (making.has(el.key)) return;
  making.add(el.key);
  const close = say(t('apps.pageMaking'), { sticky: true });
  try {
    await app.cards.read(from.table);
    const sig = signOf(app, from.table, from.row);
    if (!sig) { say(t('fresh.gone'), { bad: true }); return; }
    const { fichier } = await fillPage(from);
    const { data, w, h: tall } = await shrink(fichier);
    const image = newKey();
    if (!(await app.files.store([{ key: image, name: `${from.name}.png`, data }]))) return;
    const now = app.store.get(el.key);
    if (!now) return;
    app.store.update([{ key: el.key, h: Math.max(24, now.w * tall / w), style: { ...now.style, image, page: { ...from, sig } } }]);
    say(t('fresh.done'));
  } catch (error) { if (error.code !== 'GFS_ANNULE') say(t('apps.pageFailed', { why: error.message }), { bad: true, sticky: true }); } finally { close(); making.delete(el.key); }
}
const why = app => (!GfsLink.hosted ? app.t('apps.pageAlone') : app.canEdit() ? null : app.t('state.readOnlyWhy'));
export function pageButtons(app, el) {
  const { t } = app;
  const from = el.style.page;
  if (!from) return [];
  return [button({ id: 'fresh', icon: 'refresh', text: t('fresh.do'), reason: why(app), run: () => remake(app, app.store.get(el.key)) }), button({ id: 'source', icon: 'open', label: t('fresh.open'), run: () => app.openCard({ key: el.key, link: { kind: 'file', app: from.app, id: from.id, type: from.type } }) })];
}
export function staleBadge(app, el) {
  if (!isStale(app, el)) return null;
  const off = why(app);
  return h('button', { type: 'button', tabindex: -1, class: 'bp-ui bp-stale', title: off ?? app.t('fresh.why'), on: { click: () => (off ? say(off) : remake(app, app.store.get(el.key))) } }, icon('refresh', 12), app.t('fresh.old'));
}
