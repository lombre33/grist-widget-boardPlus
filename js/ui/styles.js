// Les volets de style partagés par la barre d'outils et la barre de sélection : couleurs, formes, épaisseurs, connecteurs, texte.
import { h } from '../../kit/js/dom.js';
import { COLORS } from '../core/palette.js';
import { SHAPES } from '../core/model.js';
import { CAPS, capPath, TIP_MAX } from '../core/route.js';
import { shapePath } from '../core/geometry.js';
import { icon, svg } from './icons.js';

export const WIDTHS = Object.freeze([1, 2, 4, 8]);
export const SIZES = Object.freeze([12, 14, 18, 24, 32, 48, 64]);
const tile = (label, on, run, child, extra = '') => h('button', { type: 'button', class: `bp-tile ${extra}`, title: label, 'aria-label': label, 'aria-pressed': String(Boolean(on)), on: { click: run } }, child);
export const group = (label, ...children) => h('div', { class: 'bp-tiles-group' }, h('div', { class: 'bp-menu-title' }, label), h('div', { class: 'bp-tiles' }, children));
export const swatches = (t, current, pick, strong = false) => group(t('style.color'), COLORS.map(c => tile(t(`color.${c}`), current === c, () => pick(c), h('span', { class: `bp-swatch${strong ? ' bp-swatch-strong' : ''}`, dataset: { color: c } }))));
export const shapeIcon = (kind, size = 22) => svg('svg', { viewBox: '-2 -2 28 22', width: size, height: size * 0.8, class: 'bp-icon', 'aria-hidden': 'true' }, svg('path', { d: shapePath(kind, 24, 18) }));
export const shapes = (t, current, pick) => group(t('style.shape'), SHAPES.map(s => tile(t(`shape.${s}`), (current ?? 'rect') === s, () => pick(s), shapeIcon(s))));
export const fills = (t, current, pick) => group(t('style.fill'), ['paper', 'soft', 'solid', 'none'].map(f => tile(t(`fill.${f}`), (current ?? 'paper') === f, () => pick(f), h('span', { class: `bp-fill-tile bp-fill-tile-${f}` }))));
export const widths = (t, current, pick) => group(t('style.width'), WIDTHS.map(w => tile(t('style.widthOf', { n: w }), current === w, () => pick(w), svg('svg', { viewBox: '0 0 24 24', width: 22, height: 22, class: 'bp-icon', 'aria-hidden': 'true' }, svg('path', { d: 'M3 12h18', class: `bp-w${w}` })))));
export const dashes = (t, current, pick) => group(t('style.line'), tile(t('style.plain'), !current, () => pick(undefined), icon('minus', 20)), tile(t('style.dashed'), Boolean(current), () => pick(true), icon('dash', 20)));
export const routes = (t, current, pick) => group(t('style.route'), ['elbow', 'curve', 'straight'].map(r => tile(t(`route.${r}`), (current ?? 'elbow') === r, () => pick(r), icon(r, 20))));
export const caps = (t, which, current, pick) => { const g = group(t(`style.${which}`), CAPS.map(c => tile(t(`cap.${c}`), (current ?? (which === 'end' ? 'arrow' : 'none')) === c, () => pick(c), capIcon(c, which === 'start')))); g.classList.add('bp-cap-tiles'); return g; };
const capIcon = (c, flip) => { const cap = capPath(c, { x: 21, y: 12 }, [1, 0], 1.4); return svg('svg', { viewBox: '0 0 24 24', width: 22, height: 22, class: `bp-icon${flip ? ' bp-flip' : ''}`, 'aria-hidden': 'true' }, svg('path', { d: 'M3 12h18' }), cap && svg('path', { d: cap.d, class: cap.fill === 'open' ? 'bp-cap-hole' : cap.fill ? 'bp-cap-full' : null })); };
// Le texte écrit près de chaque bout : une cardinalité, un rôle.
export const tipFields = (t, start, end, set) => h('div', { class: 'bp-tiles-group' }, h('div', { class: 'bp-menu-title' }, t('tip.title')), h('div', { class: 'bp-tip-fields' }, [['t1', start, 'tip.start'], ['t2', end, 'tip.end']].map(([k, value, name]) => h('input', { class: 'bp-input', type: 'text', maxlength: TIP_MAX, value, placeholder: t(name), 'aria-label': t(name), on: { change: e => set({ [k]: e.target.value.trim() || undefined }) } }))));
export const sizes = (t, current, pick, auto) => group(t('style.size'), auto && tile(t('style.autoSize'), current === undefined, () => pick(undefined), 'Auto', 'bp-tile-text'), SIZES.map(s => tile(String(s), current === s, () => pick(s), String(s), 'bp-tile-text')));
