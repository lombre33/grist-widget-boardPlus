// Le lien d'un élément : une adresse web, ou un autre endroit de ce tableau (`link.kind:'board'`, `key`). Une pastille y mène d'un clic, en lecture et en présentation aussi.
import { h } from '../../kit/js/dom.js';
import { safeUrl } from '../core/clipboard.js';
import { readingOrder } from '../core/geometry.js';
import { isScreen } from '../core/design.js';
import { icon } from './icons.js';
import { say } from './widgets.js';
import { closeFloating, openPanel, refit } from './menu.js';

const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const isLinked = el => el?.link?.kind === 'url' || el?.link?.kind === 'board';
export const targetOf = (app, el) => (el?.link?.kind === 'board' ? app.store.get(el.link.key) : null);
// Ce que dit la pastille au survol.
export function linkTitle(app, el) {
  if (el.link.kind === 'url') return `${app.t('do.openLink')} : ${el.link.url}`;
  const to = targetOf(app, el);
  return to ? app.t('link.goTo', { name: app.titleOf(app.workshop.shown(to)) }) : app.t('link.gone');
}
export function jump(app, el) {
  const to = targetOf(app, el);
  if (!to) { say(app.t('link.gone')); return; }
  if (app.mode === 'present') { if (!app.presenter.goTo(to)) say(app.t('link.offStage')); return; }
  if (app.mode === 'play') { if (isScreen(to)) app.player.follow({ to: to.key, fx: 'none' }); else say(app.t('link.offStage')); return; }
  app.map.reveal(to.key);
  app.select([to.key]);
  app.fit([to]);
}
// Le volet : on écrit une adresse, ou quelques lettres de l'élément visé. Les cadres viennent d'abord, comme un sommaire.
export function linkPanel(app, el, anchor) {
  const { t, store } = app;
  const key = el.key;
  const now = el.link?.kind === 'url' ? el.link.url : '';
  const frames = new Set(store.frames().map(f => f.key));
  const all = [...readingOrder(store.frames()), ...readingOrder(store.list().filter(o => !frames.has(o.key) && o.type !== 'line' && o.type !== 'pen'))].filter(o => o.key !== key).map(o => ({ key: o.key, type: o.type, color: o.color, title: app.titleOf(app.workshop.shown(o)) }));
  const list = h('div', { class: 'bp-search-list', role: 'group', 'aria-label': t('link.here') });
  const set = link => { closeFloating(); if (!store.has(key)) return; store.set(key, { link }); app.emit('selection'); };
  const row = (name, label, note, run) => h('button', { type: 'button', class: 'bp-menu-item', on: { click: run } }, icon(name, 16), h('span', { class: 'bp-menu-label' }, label, note && h('small', null, note)));
  const address = () => { const text = input.value.trim(); if (!text || text === now) return null; return safeUrl(text) ?? (/^[^\s/]+\.[a-z]{2,}(\/\S*)?$/i.test(text) ? safeUrl(`https://${text}`) : null); };
  const found = () => { const q = input.value.trim() === now ? '' : fold(input.value.trim()); return all.filter(o => fold(o.title).includes(q)); };
  const fill = () => {
    const url = address();
    const some = url ? [] : found();
    list.replaceChildren(...(url ? [row('link', t('link.web'), url, () => set({ kind: 'url', url }))] : []),
      ...some.slice(0, 30).map(o => { const b = row(o.type === 'frame' ? 'frame' : 'target', o.title, frames.has(o.key) ? t('el.frame') : null, () => set({ kind: 'board', key: o.key })); if (el.link?.key === o.key) b.setAttribute('aria-current', 'true'); return b; }),
      ...(!url && !some.length ? [h('p', { class: 'bp-muted' }, t(all.length ? 'link.none' : 'link.alone'))] : []));
    refit();
  };
  const input = h('input', { class: 'bp-input', type: 'text', value: now, placeholder: t('link.placeholder'), 'aria-label': t('link.placeholder'), on: { input: fill, keydown: e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); list.querySelector('button')?.focus(); }
    if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (!input.value.trim() && now) set(null); else if (input.value.trim()) list.querySelector('button')?.click(); }
  } } });
  fill();
  openPanel(anchor, t('link.title'), [h('div', { class: 'bp-menu-title' }, t('link.title')), input, list, isLinked(el) && row('close', t('link.remove'), null, () => set(null))].filter(Boolean), { focus: false });
  input.focus();
  input.select();
}
