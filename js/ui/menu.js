// Ce qui flotte près d'un bouton ou du pointeur : un menu (liste d'actions au clavier) ou un volet (pastilles, tailles). Un seul à la fois ; Échap ou un clic ailleurs le ferme.
import { h } from '../../kit/js/dom.js';
import { Layers } from '../../kit/js/layers.js';
import { icon } from './icons.js';
import { grey, say } from './widgets.js';

let open = null;
export function closeFloating(focusBack = true) {
  if (!open) return false;
  const inSub = open.sub?.node.contains(document.activeElement);
  closeSub();
  const { node, back, away } = open;
  open = null;
  document.removeEventListener('pointerdown', away, true);
  const had = inSub || node.contains(document.activeElement);
  node.remove();
  if (focusBack && had && back?.isConnected) back.focus({ preventScroll: true });
  return true;
}
const rectOf = anchor => (anchor instanceof Element ? anchor.getBoundingClientRect() : { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y, width: 0, height: 0 });
function place(node, r, side) {
  const [w, tall, gap] = [node.offsetWidth, node.offsetHeight, 6];
  let left = side === 'right' ? r.right + gap : r.left;
  let top = side === 'right' ? r.top : r.bottom + gap;
  if (side === 'right' && left + w > innerWidth - 4) left = r.left - w - gap;
  if (side !== 'right' && top + tall > innerHeight - 4 && r.top - tall - gap > 0) top = r.top - tall - gap;
  node.style.left = `${Math.max(4, Math.min(left, innerWidth - w - 4))}px`;
  node.style.top = `${Math.max(4, Math.min(top, innerHeight - tall - 4))}px`;
}
// anchor : un élément, ou { x, y }. Rend vrai si le volet est ouvert (un second clic sur le même bouton le referme).
export function openFloating(anchor, node, { side = 'below', focus = true, edge = null } = {}) {
  const id = anchor.dataset?.id ?? null;
  const again = open && (open.anchor === anchor || (id && open.id === id));
  closeFloating(false);
  if (again) return false;
  document.body.append(node);
  const near = rectOf(anchor);
  const rect = edge ? { left: near.left, right: edge.getBoundingClientRect().right, top: near.top, bottom: near.bottom } : near; // `edge` : la barre à ne pas recouvrir
  place(node, rect, side);
  Layers.raise(node);
  const away = e => { if (!node.contains(e.target) && !open?.sub?.node.contains(e.target) && !(anchor instanceof Element && anchor.contains(e.target))) closeFloating(false); };
  document.addEventListener('pointerdown', away, true);
  node.addEventListener('keydown', e => keys(e, node));
  if (!focus) node.addEventListener('pointerdown', e => { if (!e.target.closest('input, textarea, select')) e.preventDefault(); }); // le texte en cours d'écriture garde le clavier et ses mots choisis
  open = { node, anchor, id, away, back: document.activeElement, rect, side };
  if (focus) (node.querySelector('[aria-checked="true"], [aria-pressed="true"]') ?? node.querySelector('button, input, select, textarea'))?.focus({ preventScroll: true });
  return true;
}
export const refit = () => { if (open) place(open.node, open.rect, open.side); };
function keys(e, node) {
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeFloating(); return; }
  if (e.key === 'ArrowRight' && e.target.openSub) { e.preventDefault(); e.target.openSub(true); return; }
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || !/^Arrow/.test(e.key)) return;
  const list = [...node.querySelectorAll('button')];
  const i = list.indexOf(document.activeElement);
  const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1;
  e.preventDefault();
  list[(i + step + list.length) % list.length]?.focus();
}
// Les lignes d'un menu. items : [{ label, icon?, key?, checked?, danger?, reason?, explain? (le clic sur l'entrée grisée), hint?, run } | { title } | { label, sub: () => items } | { node, pick } (des pastilles) | null (séparateur)]
function rowsOf(items) {
  return items.filter((it, i) => it !== undefined && !(it === null && (i === 0 || i === items.length - 1))).map(it => {
    if (it === null) return h('div', { class: 'bp-menu-sep', role: 'separator' });
    if (it.title) return h('div', { class: 'bp-menu-title gf-section-title' }, it.title);
    if (it.node) { const node = it.node(); if (it.reason) node.querySelectorAll('button').forEach(b => grey(b, it.reason)); node.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; closeFloating(); it.pick(b); }); return node; }
    const row = h('button', { type: 'button', class: `bp-menu-item${it.danger ? ' bp-danger' : ''}`, role: it.checked === undefined ? 'menuitem' : 'menuitemcheckbox', 'aria-checked': it.checked === undefined ? null : String(Boolean(it.checked)), 'aria-haspopup': it.sub ? 'menu' : null, 'aria-expanded': it.sub ? 'false' : null,
      on: { click: () => { if (it.sub) { openSub(row, it, true); return; } closeFloating(); it.run?.(); } } },
    icon(it.checked ? 'check' : it.icon ?? 'blank', 16), h('span', { class: 'bp-menu-label' }, it.label, it.hint && h('small', null, it.hint)), it.key && h('kbd', null, it.key), it.sub && icon('right', 14));
    if (it.sub) row.openSub = focus => openSub(row, it, focus);
    // Au survol, le deuxième volet s'ouvre ; il attend un peu avant de se fermer, le temps d'y aller en biais.
    row.addEventListener('pointerenter', e => { if (e.pointerType === 'touch' || open?.sub?.node.contains(row)) return; clearTimeout(hover); hover = setTimeout(() => { if (it.sub) openSub(row, it, false); else closeSub(); }, it.sub ? 90 : 260); });
    return grey(row, it.reason, it.explain ? () => { closeFloating(); it.explain(); } : say);
  });
}
let hover = 0;
function closeSub(focusBack = false) {
  clearTimeout(hover);
  if (!open?.sub) return;
  const { node, row } = open.sub;
  open.sub = null;
  node.remove();
  row.setAttribute('aria-expanded', 'false');
  if (focusBack) row.focus({ preventScroll: true });
}
function openSub(row, it, focus) {
  if (!open || !row.isConnected) return;
  if (open.sub?.row !== row) {
    closeSub();
    const node = h('div', { class: 'bp-float bp-menu bp-menu-sub', role: 'menu', 'aria-label': it.label }, rowsOf(it.sub()));
    document.body.append(node);
    place(node, row.getBoundingClientRect(), 'right');
    Layers.raise(node);
    node.addEventListener('pointerenter', () => clearTimeout(hover));
    node.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' && !e.target.closest('.bp-menu-tiles') || e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSub(true); } else keys(e, node); });
    row.setAttribute('aria-expanded', 'true');
    open.sub = { node, row };
  }
  if (focus) open.sub.node.querySelector('button')?.focus({ preventScroll: true });
}
export function openMenu(anchor, items, { label = '', side } = {}) { return openFloating(anchor, h('div', { class: 'bp-float bp-menu', role: 'menu', 'aria-label': label }, rowsOf(items)), { side }); }
export const openPanel = (anchor, label, children, options) => openFloating(anchor, h('div', { class: 'bp-float bp-panel', role: 'dialog', 'aria-label': label }, children), options);
