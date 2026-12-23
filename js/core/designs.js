// Les modèles de design (affiche, invitation, publication…) et de maquette (écrans reliés) : des cadres à format prêts à changer. Même forme que js/core/templates.js, qui les range avec les siens.
import { normalize } from './model.js';
import { FORMATS, SCREENS } from './design.js';
import { UI_KINDS } from './uikit.js';
import { layoutStacks } from './stack.js';

const INKS = { night: '#14213d', sky: '#2f6fed', mint: '#146c48', sand: '#fff7e8', sun: '#f2b84b', coral: '#e4572e', paper: '#f5f7fb', white: '#ffffff' };
const el = (type, x, y, w, h, more = {}) => normalize({ type, x, y, w, h, ...more });
const sheet = (format, text, style = {}, x = 0) => el('frame', x, 0, FORMATS[format].w, FORMATS[format].h, { text, style: { kind: 'design', margin: Math.round(Math.min(FORMATS[format].w, FORMATS[format].h) * 0.07), ...style } });
const screen = (format, text, x, paint = INKS.paper) => el('frame', x, 0, SCREENS[format].w, SCREENS[format].h, { text, style: { kind: 'screen', paint } });
const words = (x, y, w, text, size, style = {}) => el('text', x, y, w, Math.round(size * (style.leading ?? 1.3) * text.split('\n').length + 8), { text, style: { size, ...style } });
const shape = (kind, x, y, w, h, paint, style = {}, more = {}) => el('shape', x, y, w, h, { style: { shape: kind, fill: 'solid', width: 0, paint, ...style }, ...more });
const icon = (name, x, y, size, paint) => el('icon', x, y, size, size, { style: { icon: name, paint } });
const ui = (kind, x, y, text, more = {}, size = {}) => el('ui', x, y, size.w ?? UI_KINDS[kind].w, size.h ?? UI_KINDS[kind].h, { text, style: { ui: kind, ...more } });
const lay = list => { const els = new Map(list.map((e, i) => [e.key, { ...e, z: i + 1 }])); layoutStacks(els, e => els.set(e.key, e)); return [...els.values()]; };
// Des enfants rangés dans une pile.
const pile = (x, y, style, kids) => { const box = el('stack', x, y, 100, 100, { style }); let at = 0; return [box, ...kids.map(k => { const put = { ...k, x: x + at, y: y + at, style: { ...k.style, in: box.key } }; at += k.w + k.h; return put; })]; };

const TITLE = { bold: true, leading: 1.1, role: 'title' };
const SUB = { leading: 1.35, role: 'subtitle' };
function poster(t) {
  return lay([sheet('a4', t('tpl.poster'), { fill: 'gradient', paint: INKS.night, paint2: INKS.sky, angle: 160 }), shape('ellipse', 430, -120, 520, 520, INKS.sun, { opacity: 0.95 }), shape('blob', -140, 760, 460, 420, INKS.coral, { opacity: 0.9 }),
    words(56, 420, 660, t('dz.poster.title'), 78, { ...TITLE, ink: INKS.white }), words(56, 630, 560, t('dz.poster.sub'), 26, { ...SUB, ink: INKS.white }),
    icon('calendar', 380, 890, 34, INKS.white), words(426, 884, 320, t('dz.when'), 22, { bold: true, ink: INKS.white }), icon('pin', 380, 946, 34, INKS.white), words(426, 940, 320, t('dz.where'), 22, { ink: INKS.white })]);
}
function invitation(t) {
  return lay([sheet('a5', t('tpl.invitation'), { paint: INKS.sand }), shape('rect', 28, 28, 503, 738, INKS.night, { fill: 'none', width: 2, radius: 14 }), icon('gift', 247, 96, 64, INKS.coral),
    words(60, 206, 439, t('dz.invite.kicker'), 18, { align: 'center', ink: INKS.coral, bold: true }), words(60, 246, 439, t('dz.invite.title'), 50, { ...TITLE, align: 'center', font: 'elegant', ink: INKS.night }),
    words(80, 420, 399, t('dz.invite.text'), 18, { align: 'center', leading: 1.5, ink: INKS.night }), shape('round', 140, 590, 280, 64, INKS.night, { bold: true, size: 18, radius: 32 }, { text: t('dz.when') }), words(60, 676, 439, t('dz.where'), 16, { align: 'center', ink: INKS.night })]);
}
function post(t) {
  return lay([sheet('square', t('tpl.post'), { paint: INKS.mint }), shape('ring', 640, -180, 640, 640, INKS.white, { opacity: 0.14 }), shape('ring', -200, 700, 560, 560, INKS.white, { opacity: 0.14 }), icon('chat', 90, 96, 110, INKS.sun),
    words(90, 330, 900, t('dz.post.title'), 104, { ...TITLE, ink: INKS.white }), words(90, 720, 860, t('dz.post.text'), 38, { ...SUB, ink: INKS.white }), shape('round', 90, 900, 380, 92, INKS.sun, { bold: true, size: 32, radius: 46 }, { text: t('dz.post.action') })]);
}
function story(t) {
  return lay([sheet('story', t('tpl.story'), { fill: 'gradient', paint: INKS.coral, paint2: INKS.sun, angle: 200 }), shape('arch', 140, 260, 800, 860, INKS.white, { opacity: 0.92 }), icon('bell', 390, 480, 300, INKS.coral), shape('burst', 660, 200, 300, 300, INKS.night, { bold: true, size: 40, rot: 12 }, { text: t('dz.story.badge') }),
    words(90, 1220, 900, t('dz.story.title'), 112, { ...TITLE, align: 'center', ink: INKS.white }), words(140, 1520, 800, t('dz.story.text'), 46, { ...SUB, align: 'center', ink: INKS.white })]);
}
function cover(t) {
  return lay([sheet('a4', t('tpl.cover'), { paint: INKS.white }), shape('rect', 0, 0, 794, 470, INKS.sky, { fill: 'gradient', paint2: INKS.night, angle: 140, radius: 0 }), shape('hexagon', 470, 90, 420, 380, INKS.white, { opacity: 0.1 }), shape('hexagon', 300, 250, 260, 236, INKS.white, { opacity: 0.1 }),
    words(56, 540, 680, t('dz.cover.title'), 60, { ...TITLE, ink: INKS.night }), words(56, 700, 620, t('dz.cover.sub'), 24, { ...SUB, ink: INKS.night }), shape('rect', 56, 920, 80, 6, INKS.sun, { radius: 3 }), words(56, 950, 600, t('dz.cover.by'), 18, { bold: true, ink: INKS.night }), words(56, 984, 600, t('dz.cover.date'), 16, { ink: INKS.night })]);
}
// Le badge : ses variables se remplissent avec une ligne de Grist (« Une page par ligne »).
function badge(t) {
  const { w, h } = FORMATS.badge;
  return lay([sheet('badge', t('tpl.badge'), { margin: 14, paint: INKS.white }), shape('rect', 0, 0, w, 58, INKS.sky, { radius: 0 }), words(18, 17, w - 36, t('dz.badge.org'), 15, { bold: true, ink: INKS.white }), words(18, 78, w - 36, `#${t('dz.badge.table')}.${t('dz.badge.name')}`, 24, { bold: true, ink: INKS.night }), words(18, 120, w - 36, `#${t('dz.badge.table')}.${t('dz.badge.role')}`, 15, { ink: INKS.night }), icon('shield', w - 50, h - 52, 34, INKS.sky)]);
}
// Trois écrans de téléphone reliés : liste, fiche, confirmation.
function app(t) {
  const [a, b, c] = [screen('phone', t('dz.app.list'), 0), screen('phone', t('dz.app.sheet'), 470), screen('phone', t('dz.app.done'), 940)];
  const go = (to, fx = 'slide') => ({ go: { to: to.key, fx } });
  const wide = { w: 358 };
  return lay([a, b, c, ui('nav', 0, 0, t('dz.app.list')), ui('search', 16, 76, t('dz.app.search'), {}, wide), ui('list', 16, 136, t('dz.app.rows'), go(b), { w: 358, h: 348 }), ui('button', 16, 712, t('dz.app.new'), go(b), { w: 358, h: 48 }), ui('tabbar', 0, 780, t('dz.app.tabs')),
    ui('nav', 470, 0, t('dz.app.sheet'), { go: { to: 'back', fx: 'slide' } }), ...pile(486, 76, { dir: 'col', gap: 18, pad: 0, align: 'stretch' }, [ui('field', 0, 0, t('dz.app.f1'), {}, wide), ui('select', 0, 0, t('dz.app.f2'), {}, wide), ui('area', 0, 0, t('dz.app.f3'), {}, wide), ui('toggle', 0, 0, t('dz.app.f4'), {}, wide), ui('button', 0, 0, t('dz.app.save'), go(c, 'fade'), { w: 358, h: 48 })]),
    icon('check', 1087, 260, 96, INKS.mint), words(970, 390, 330, t('dz.app.ok'), 28, { bold: true, align: 'center' }), words(980, 440, 310, t('dz.app.okText'), 16, { align: 'center', leading: 1.45 }), ui('button', 956, 712, t('dz.app.home'), go(a, 'fade'), { w: 358, h: 48 })]);
}
// Un widget Grist au format du panneau de référence, et sa fenêtre.
function widget(t) {
  const [a, b] = [screen('widget', t('dz.widget.list'), 0, INKS.white), screen('widget', t('dz.widget.form'), 780, INKS.white)];
  return lay([a, b, ui('nav', 0, 0, t('dz.widget.nav'), {}, { w: 700, h: 52 }), ui('search', 16, 68, t('dz.app.search'), {}, { w: 300, h: 36 }), ui('button', 520, 68, t('dz.app.new'), { go: { to: b.key, fx: 'fade' } }, { w: 164, h: 36 }), ui('table', 16, 120, t('dz.widget.rows'), {}, { w: 668, h: 264 }),
    ui('nav', 780, 0, t('dz.widget.nav'), {}, { w: 700, h: 52 }), ui('field', 860, 80, t('dz.app.f1'), {}, { w: 540, h: 62 }), ui('select', 860, 158, t('dz.app.f2'), {}, { w: 540, h: 62 }), ui('check', 860, 240, t('dz.app.f4')), ui('button', 1260, 330, t('dz.app.save'), { go: { to: a.key, fx: 'fade' } }), ui('button', 1108, 330, t('common.cancel'), { look: 'plain', go: { to: 'back', fx: 'fade' } })]);
}
export const DESIGNS = Object.freeze([
  { id: 'poster', kind: 'design', make: poster }, { id: 'invitation', kind: 'design', make: invitation }, { id: 'post', kind: 'design', make: post }, { id: 'story', kind: 'design', make: story }, { id: 'cover', kind: 'design', make: cover }, { id: 'badge', kind: 'design', make: badge },
  { id: 'app', kind: 'screen', make: app }, { id: 'widget', kind: 'screen', make: widget },
]);
