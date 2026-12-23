// Les modèles de design (affiche, invitation, publication…) et de maquette (écrans reliés) : des cadres à format prêts à changer. Même forme que js/core/templates.js, qui les range avec les siens.
import { normalize } from './model.js';
import { FORMATS, SCREENS } from './design.js';
import { UI_KINDS } from './uikit.js';
import { layoutStacks } from './stack.js';

const INKS = { night: '#14213d', sky: '#2f6fed', mint: '#146c48', paper: '#f5f7fb', white: '#ffffff', cream: '#f7f0e3', coral: '#e4572e', sun: '#f2b84b', rose: '#f6c9c0', teal: '#1b7f79', pine: '#12372a', gold: '#d9b36c', lemon: '#ffd84d', ink: '#15171c', sea: '#0b4f6c', foam: '#9fe3e0', plum: '#3b1c5a' };
const el = (type, x, y, w, h, more = {}) => normalize({ type, x, y, w, h, ...more });
const sheet = (format, text, style = {}, x = 0) => el('frame', x, 0, FORMATS[format].w, FORMATS[format].h, { text, style: { kind: 'design', margin: Math.round(Math.min(FORMATS[format].w, FORMATS[format].h) * 0.07), ...style } });
const screen = (format, text, x, paint = INKS.paper) => el('frame', x, 0, SCREENS[format].w, SCREENS[format].h, { text, style: { kind: 'screen', paint } });
// `lines` : le nombre de lignes attendu, pour que la boîte entoure le texte.
const words = (x, y, w, text, size, { lines = text.split('\n').length, ...style } = {}) => el('text', x, y, w, Math.round(size * (style.leading ?? 1.3) * lines + 8), { text, style: { size, ...style } });
const shape = (kind, x, y, w, h, paint, style = {}, more = {}) => el('shape', x, y, w, h, { style: { shape: kind, fill: 'solid', width: 0, paint, ...style }, ...more });
const icon = (name, x, y, size, paint) => el('icon', x, y, size, size, { style: { icon: name, paint } });
const ui = (kind, x, y, text, more = {}, size = {}) => el('ui', x, y, size.w ?? UI_KINDS[kind].w, size.h ?? UI_KINDS[kind].h, { text, style: { ui: kind, ...more } });
const lay = list => { const els = new Map(list.map((e, i) => [e.key, { ...e, z: i + 1 }])); layoutStacks(els, e => els.set(e.key, e)); return [...els.values()]; };
// Des enfants rangés dans une pile.
const pile = (x, y, style, kids) => { const box = el('stack', x, y, 100, 100, { style }); let at = 0; return [box, ...kids.map(k => { const put = { ...k, x: x + at, y: y + at, style: { ...k.style, pile: box.key } }; at += k.w + k.h; return put; })]; };

// Une ligne « a | b | c » ; ce qui manque est vide.
const cells = line => { const list = line.split('|').map(x => x.trim()); return [0, 1, 2].map(i => list[i] ?? ''); };
const TITLE = { bold: true, leading: 1.02, role: 'title' };
const SUB = { leading: 1.35, role: 'subtitle' };
const rect = (x, y, w, h, paint, style) => shape('rect', x, y, w, h, paint, { radius: 0, ...style });
// Affiche : une mosaïque de formes, un titre qui se lit de loin, le quand et le où en deux colonnes.
function poster(t) {
  const a = 794 / 4;
  const tile = (col, row, back, front, kind, style = {}, inset = 0) => [rect(col * a, row * a, a + 0.5, a + 0.5, back), kind && shape(kind, col * a + inset, row * a + inset, a - 2 * inset, a - 2 * inset, front, style)];
  const { night, coral, sun, teal, cream, rose, white } = INKS;
  return lay([sheet('a4', t('tpl.poster'), { paint: cream, margin: 48 }), ...[
    tile(0, 0, coral, cream, 'arch'), tile(1, 0, night, sun, 'ellipse', {}, 26), tile(2, 0, sun, night, 'triangle'), tile(3, 0, teal, cream, 'ring', {}, 20),
    tile(0, 1, rose, teal, 'ellipse'), tile(1, 1, cream, coral, 'diamond', {}, 8), tile(2, 1, teal, rose, 'arch'), tile(3, 1, night, coral, 'ellipse', {}, 60),
    tile(0, 2, sun, coral, 'triangle'), tile(1, 2, teal, sun, 'arch', { fill: 'solid' }), tile(2, 2, coral, white, 'star', {}, 34), tile(3, 2, rose, night, 'arch'),
  ].flat().filter(Boolean),
  words(44, 636, 706, t('dz.poster.title'), 104, { ...TITLE, leading: 0.96, font: 'condensed', ink: night, lines: 2 }), words(48, 850, 640, t('dz.poster.sub'), 23, { ...SUB, ink: night, lines: 2 }),
  rect(48, 958, 698, 3, night), words(48, 980, 330, t('dz.poster.when'), 15, { bold: true, ink: coral }), words(48, 1004, 346, t('dz.when'), 22, { bold: true, ink: night }), words(408, 980, 340, t('dz.poster.where'), 15, { bold: true, ink: coral }), words(408, 1004, 346, t('dz.where'), 22, { bold: true, ink: night, lines: 2 })]);
}
function invitation(t) {
  const { pine, gold, cream } = INKS;
  const small = { align: 'center', ink: gold, bold: true };
  const [day, date = '', month = ''] = t('dz.invite.date').split('\n');
  return lay([sheet('a5', t('tpl.invitation'), { paint: pine, margin: 26 }), shape('arch', 26, 26, 507, 742, gold, { fill: 'none', width: 1.5 }), shape('arch', 36, 36, 487, 722, gold, { fill: 'none', width: 0.75 }), icon('star', 260, 92, 40, gold),
    words(80, 152, 399, t('dz.invite.kicker'), 14, small), words(60, 194, 439, t('dz.invite.title'), 66, { role: 'title', leading: 1.05, align: 'center', font: 'elegant', ink: cream, lines: 2 }), words(100, 362, 359, t('dz.invite.text'), 17, { align: 'center', leading: 1.5, ink: cream, font: 'humanist', lines: 3 }),
    rect(100, 494, 110, 1.5, gold), rect(100, 554, 110, 1.5, gold), rect(349, 494, 110, 1.5, gold), rect(349, 554, 110, 1.5, gold), words(100, 511, 110, day, 19, small), words(210, 474, 139, date, 78, { align: 'center', leading: 1, font: 'elegant', ink: cream }), words(349, 511, 110, month, 19, small),
    words(80, 598, 399, t('dz.invite.time'), 20, { align: 'center', ink: cream, bold: true }), words(80, 632, 399, t('dz.where'), 17, { align: 'center', ink: cream }), words(80, 704, 399, t('dz.invite.reply'), 14, { ...small, bold: false })]);
}
function post(t) {
  const { lemon, ink, white, coral } = INKS;
  const jobs = t('dz.post.jobs').split('\n');
  return lay([sheet('square', t('tpl.post'), { paint: lemon, margin: 72 }), shape('ellipse', 690, -190, 620, 620, white, { opacity: 0.55 }), shape('burst', 800, 78, 210, 210, coral, { rot: 12, bold: true, size: 48, ink: white }, { text: t('dz.post.badge') }),
    words(72, 84, 600, t('dz.post.org'), 32, { bold: true, ink }), words(66, 196, 900, t('dz.post.title'), 196, { ...TITLE, leading: 0.92, font: 'condensed', ink, lines: 2 }), words(74, 586, 760, t('dz.post.text'), 40, { ...SUB, ink }),
    ...jobs.map((job, i) => shape('round', 72, 690 + i * 104, 610, 84, white, { bold: true, size: 34, radius: 42, ink }, { text: job })), shape('ellipse', 806, 796, 202, 202, ink), icon('arrow', 857, 847, 100, lemon)]);
}
function story(t) {
  const { plum, coral, sun, white } = INKS;
  return lay([sheet('story', t('tpl.story'), { fill: 'gradient', paint: plum, paint2: '#8a2f6b', angle: 180, margin: 90 }), shape('arch', 150, 250, 780, 900, coral, { fill: 'gradient', paint2: sun, angle: 180 }), shape('ellipse', 290, 480, 500, 500, white, { opacity: 0.22 }), shape('ellipse', 360, 550, 360, 360, white), icon('book', 440, 630, 200, plum),
    shape('burst', 720, 170, 290, 290, white, { bold: true, size: 38, rot: 12, ink: plum }, { text: t('dz.story.badge') }), words(90, 1220, 900, t('dz.story.title'), 142, { ...TITLE, leading: 0.98, align: 'center', font: 'condensed', ink: white, lines: 2 }), words(150, 1530, 780, t('dz.story.text'), 48, { ...SUB, align: 'center', ink: white, lines: 2 }),
    shape('round', 300, 1700, 480, 104, sun, { bold: true, size: 40, radius: 52, ink: plum }, { text: t('dz.story.action') })]);
}
function cover(t) {
  const { sea, foam, white, coral, teal } = INKS;
  return lay([sheet('a4', t('tpl.cover'), { paint: white, margin: 56 }), rect(0, 0, 794, 690, sea), shape('ellipse', 330, 60, 640, 640, teal, { opacity: 0.8 }), shape('ellipse', 530, 300, 420, 420, foam, { opacity: 0.5 }), shape('ellipse', 120, 430, 300, 300, coral), rect(0, 690, 794, 433, white),
    words(56, 60, 400, t('dz.cover.by'), 18, { bold: true, ink: white }), words(44, 120, 700, t('dz.cover.year'), 250, { bold: true, leading: 1, font: 'condensed', ink: white }), words(53, 752, 700, t('dz.cover.title'), 66, { ...TITLE, font: 'condensed', ink: sea }), words(56, 846, 560, t('dz.cover.sub'), 25, { ...SUB, ink: sea }),
    rect(56, 1010, 682, 2, sea), words(56, 1026, 400, t('dz.badge.org'), 17, { bold: true, ink: sea }), words(438, 1026, 300, t('dz.cover.date'), 17, { align: 'right', ink: sea })]);
}
// Le badge et l'attestation : leurs variables se remplissent avec une ligne de Grist (« Une page par ligne »).
const variable = (t, column) => `#${t('dz.badge.table')}.${t(`dz.badge.${column}`)}`;
function badge(t) {
  const { night, sun, white, coral } = INKS;
  return lay([sheet('badge', t('tpl.badge'), { margin: 14, paint: night }), shape('ellipse', 222, 92, 190, 190, coral), shape('ellipse', 262, 32, 104, 104, sun), words(18, 16, 220, t('dz.badge.org'), 13, { bold: true, ink: white }), rect(20, 96, 34, 4, sun), words(18, 106, 230, variable(t, 'name'), 25, { bold: true, ink: white, leading: 1.1 }), words(18, 142, 220, variable(t, 'role'), 14, { ink: white })]);
}
function certificate(t) {
  const { cream, pine, gold } = INKS;
  const mid = { align: 'center', ink: pine };
  return lay([sheet('a4l', t('tpl.certificate'), { paint: cream, margin: 40 }), rect(28, 28, 1067, 738, pine, { fill: 'none', width: 10 }), rect(46, 46, 1031, 702, gold, { fill: 'none', width: 1.5 }), words(160, 100, 803, t('dz.badge.org'), 18, { ...mid, bold: true }), words(110, 142, 903, t('dz.cert.title'), 92, { ...mid, role: 'title', font: 'elegant', leading: 1.1 }), words(160, 278, 803, t('dz.cert.to'), 20, mid),
    words(110, 318, 903, variable(t, 'name'), 56, { ...mid, font: 'elegant', italic: true, leading: 1.15 }), rect(361, 396, 401, 1.5, gold), words(211, 420, 701, t('dz.cert.text'), 21, { ...mid, leading: 1.5, lines: 2 }), shape('burst', 491, 540, 140, 140, gold), icon('star', 531, 580, 60, cream),
    rect(130, 640, 250, 1.5, pine), words(130, 650, 250, t('dz.cert.date'), 16, mid), rect(743, 640, 250, 1.5, pine), words(743, 650, 250, t('dz.cert.sign'), 16, mid)]);
}
// Trois diapositives : l'ouverture, les chiffres, la suite.
function deck(t) {
  const { night, sky, sun, coral, white, paper, foam } = INKS;
  const at = i => i * 1360;
  const figures = t('dz.deck.figures').split('\n').map(cells);
  const steps = t('dz.deck.steps').split('\n');
  const page = (i, key, style) => sheet('slide', t(key), { margin: 64, ...style }, at(i));
  return lay([page(0, 'tpl.deck', { paint: night }), shape('ellipse', 760, -120, 700, 700, sky), shape('arch', 900, 300, 380, 420, coral), shape('ellipse', 740, 420, 240, 240, sun), words(72, 72, 560, t('dz.badge.org'), 22, { bold: true, ink: white }), words(66, 250, 700, t('dz.deck.title'), 96, { ...TITLE, ink: white, lines: 2 }), words(72, 474, 560, t('dz.deck.sub'), 28, { ...SUB, ink: foam }), words(72, 620, 500, t('dz.cover.date'), 20, { ink: white }),
    page(1, 'dz.deck.two', { paint: paper }), words(at(1) + 72, 72, 900, t('dz.deck.two'), 60, { ...TITLE, ink: night }), ...figures.flatMap(([value, label], i) => { const x = at(1) + 72 + i * 390; const paint = [sky, coral, night][i % 3]; return [shape('round', x, 220, 356, 380, paint, { radius: 28 }), words(x + 32, 300, 300, value, 104, { bold: true, leading: 1, ink: white }), words(x + 34, 440, 290, label, 25, { leading: 1.35, ink: white, lines: 2 })]; }),
    page(2, 'dz.deck.three', { paint: sun }), shape('ellipse', at(2) + 880, 360, 560, 560, white, { opacity: 0.45 }), words(at(2) + 72, 72, 900, t('dz.deck.three'), 60, { ...TITLE, ink: night }), ...steps.flatMap((line, i) => [shape('ellipse', at(2) + 72, 220 + i * 140, 84, 84, night, { bold: true, size: 38, ink: white }, { text: String(i + 1) }), words(at(2) + 188, 238 + i * 140, 800, line, 34, { bold: true, ink: night })])]);
}
function banner(t) {
  const { sea, teal, foam, sun, white } = INKS;
  return lay([sheet('banner', t('tpl.banner'), { paint: sea, margin: 48 }), shape('ellipse', 980, -140, 620, 620, teal), shape('arch', 1080, 170, 300, 330, foam), shape('ellipse', 1290, 60, 170, 170, sun), icon('users', 1160, 290, 140, sea), words(72, 74, 700, t('dz.badge.org'), 24, { bold: true, ink: foam }), words(68, 140, 900, t('dz.banner.title'), 100, { ...TITLE, ink: white, lines: 2 }), words(72, 374, 800, t('dz.banner.text'), 30, { ...SUB, ink: white })]);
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
// Une page d'accueil de site et sa page de contact, au format d'un ordinateur.
function site(t) {
  const { white, night, sky, coral, sun, paper } = INKS;
  const [a, b] = [screen('desktop', t('dz.site.home'), 0, white), screen('desktop', t('dz.site.contact'), 1540, white)];
  const nav = { w: 1440, h: 72 };
  const cards = t('dz.site.cards').split('\n').map(cells);
  return lay([a, b, ui('nav', 0, 0, t('dz.site.nav'), {}, nav), words(96, 190, 640, t('dz.site.title'), 76, { ...TITLE, leading: 1.05, ink: night, lines: 3 }), words(100, 446, 540, t('dz.site.text'), 22, { leading: 1.5, ink: night, lines: 2 }), ui('button', 100, 540, t('dz.site.action'), { go: { to: b.key, fx: 'slide' } }, { w: 220, h: 54 }), ui('button', 336, 540, t('dz.site.more'), { look: 'plain' }, { w: 180, h: 54 }),
    shape('round', 800, 130, 544, 484, sky, { radius: 36 }), shape('arch', 1010, 290, 280, 324, coral), shape('ellipse', 850, 190, 220, 220, sun), shape('ellipse', 900, 420, 160, 160, white),
    ...cards.flatMap(([name, title, text], i) => { const x = 96 + i * 424; return [shape('round', x, 672, 400, 180, paper, { radius: 20 }), icon(name, x + 28, 700, 36, [sky, coral, night][i % 3]), words(x + 28, 748, 340, title, 21, { bold: true, ink: night }), words(x + 28, 782, 344, text, 16, { ink: night, leading: 1.4, lines: 2 })]; }),
    ui('nav', 1540, 0, t('dz.site.nav'), {}, nav), words(1960, 150, 600, t('dz.site.contact'), 56, { ...TITLE, ink: night, align: 'center' }), ...pile(2010, 270, { dir: 'col', gap: 20, pad: 0, align: 'stretch' }, [ui('field', 0, 0, t('dz.site.f1'), {}, { w: 500 }), ui('field', 0, 0, t('dz.site.f2'), {}, { w: 500 }), ui('area', 0, 0, t('dz.site.f3'), {}, { w: 500, h: 180 }), ui('button', 0, 0, t('dz.app.save'), { go: { to: a.key, fx: 'fade' } }, { w: 500, h: 52 })])]);
}
export const DESIGNS = Object.freeze([
  { id: 'poster', kind: 'design', make: poster }, { id: 'invitation', kind: 'design', make: invitation }, { id: 'post', kind: 'design', make: post }, { id: 'story', kind: 'design', make: story }, { id: 'cover', kind: 'design', make: cover }, { id: 'badge', kind: 'design', make: badge },
  { id: 'deck', kind: 'design', make: deck }, { id: 'banner', kind: 'design', make: banner }, { id: 'certificate', kind: 'design', make: certificate },
  { id: 'app', kind: 'screen', make: app }, { id: 'site', kind: 'screen', make: site }, { id: 'widget', kind: 'screen', make: widget },
]);
