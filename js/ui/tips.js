// Les infobulles : le nom d'un bouton et sa touche, au survol, sans la seconde d'attente du navigateur ; d'un bouton à son voisin, la suite vient aussitôt. Au doigt, rien ; au clavier, le nom est lu.
import { h } from '../../kit/js/dom.js';

const [WAIT, WARM] = [320, 500];
export function startTips(root = document) {
  let now = null; // { target, title, node }
  let timer = 0;
  let last = 0;
  const hide = () => {
    clearTimeout(timer);
    if (!now) return;
    if (now.node) { now.node.remove(); last = Date.now(); }
    // Le titre retrouve sa place, sauf si le bouton a changé de raison entre-temps.
    if (!now.target.hasAttribute('title')) now.target.setAttribute('title', now.title);
    now = null;
  };
  const show = () => {
    const { target, title } = now;
    if (!target.isConnected) { hide(); return; }
    const key = target.getAttribute('aria-disabled') === 'true' ? '' : target.dataset.key ?? '';
    const name = key && title.endsWith(` (${key})`) ? title.slice(0, -key.length - 3) : title;
    const node = h('div', { class: 'bp-tip', 'aria-hidden': 'true' }, h('span', null, name), key && h('kbd', null, key));
    document.body.append(node);
    const r = target.getBoundingClientRect();
    const [w, tall] = [node.offsetWidth, node.offsetHeight];
    const bar = target.closest('.bp-toolbar')?.getBoundingClientRect();
    const beside = bar && bar.height > bar.width; // à côté de la barre d'outils, pas sur sa deuxième colonne
    const x = beside ? bar.right + 8 : r.left + (r.width - w) / 2;
    const y = beside ? r.top + (r.height - tall) / 2 : r.bottom + 12 + tall > innerHeight ? r.top - tall - 8 : r.bottom + 8;
    node.style.left = `${Math.round(Math.max(4, Math.min(x, innerWidth - w - 4)))}px`;
    node.style.top = `${Math.round(Math.max(4, y))}px`;
    now.node = node;
  };
  root.addEventListener('pointerover', e => {
    if (e.pointerType === 'touch') return;
    const target = e.target.closest?.('button');
    if (target && target === now?.target) return;
    hide();
    const title = target?.getAttribute('title');
    if (!title || e.buttons) return;
    now = { target, title, node: null };
    target.removeAttribute('title'); // sinon le navigateur montrerait la sienne par-dessus
    timer = setTimeout(show, Date.now() - last < WARM ? 40 : WAIT);
  }, true);
  for (const type of ['pointerdown', 'keydown', 'wheel']) root.addEventListener(type, hide, { capture: true, passive: true });
  root.documentElement.addEventListener('pointerleave', hide);
  window.addEventListener('blur', hide);
}
