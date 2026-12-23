// Le cadre « calendrier » en semaine et en chronologie, et le menu qui choisit la vue, la durée et les rangées. Les gestes (glisser un événement, y lâcher une note) sont ceux du mois : calendar.js.
import { h } from '../../kit/js/dom.js';
import { ajouterJours } from '../../kit/js/calendrier/noyau/dates.js';
import { groupColumns, HOURS, lineBox, modeOf, SPANS, spanOf, VIEWS, weekBox } from '../core/calendar-views.js';
import { openMenu } from './menu.js';
import { button } from './widgets.js';

const px = v => `${Math.round(v * 10) / 10}px`;
const at = (node, box) => { for (const [k, v] of Object.entries(box)) node.style[k] = px(v); return node; };
export const chipOf = (app, e, more = '') => h('div', { class: `bp-cal-event ${more}`, dataset: { act: 'event', row: e.row, color: e.color, ...(e.repeats ? { repeats: '1' } : {}) }, title: [e.time, e.title || app.t('card.untitled')].filter(Boolean).join(' ') }, e.time && !e.more ? h('b', null, e.time) : null, ` ${e.title || app.t('card.untitled')}`);

export function weekNodes(app, el, view) {
  const box = weekBox(el, view);
  const { t } = app;
  const lines = Array.from({ length: view.to - view.from }, (_, i) => at(h('span', { class: 'bp-cal-hour' }, box.hour >= 14 || i % 2 === 0 ? String(view.from + i) : ''), { top: box.top + i * box.hour, height: box.hour }));
  return [h('div', { class: 'bp-cal-hours' }, lines), ...view.days.map((d, i) => {
    const day = at(h('div', { class: `bp-cal-day bp-cal-col${d.today ? ' bp-cal-today' : ''}`, dataset: { day: d.day } }, h('span', { class: 'bp-cal-number' }, `${d.name} ${d.number}`)), { left: HOURS + i * box.day, width: box.day });
    const over = d.all.length - box.room;
    d.all.slice(0, over > 0 ? Math.max(0, box.room - 1) : box.room).forEach(e => day.append(chipOf(app, e)));
    if (over > 0) day.append(h('div', { class: 'bp-cal-rest', dataset: { act: 'rest' }, title: t('calendar.rest', { n: d.all.length }) }, `+${over + 1}`));
    for (const e of d.events) { const w = (box.day - 5) / e.cols; day.append(at(chipOf(app, e, 'bp-cal-timed'), { left: 2 + e.col * w, width: w - 1, top: box.top - 40 + (e.start / 60 - view.from) * box.hour, height: Math.max(10, (Math.min(1440, e.stop) - e.start) / 60 * box.hour - 1) })); }
    return day;
  })];
}
export function lineNodes(app, el, view, measure) {
  const { t } = app;
  const box = lineBox(el, view, measure);
  const area = at(h('div', { class: 'bp-cal-line', dataset: { first: view.first, days: view.days } }, view.off.map(i => at(h('i', { class: 'bp-cal-off' }), { left: i * box.day, width: box.day })), h('i', { class: 'bp-cal-here' })), { left: box.side, width: view.days * box.day, top: box.top });
  if (view.today !== null) area.append(at(h('i', { class: 'bp-cal-now' }), { left: (view.today + 0.5) * box.day }));
  const bars = box.bars.map(e => {
    const bar = at(chipOf(app, { ...e, time: '' }, `bp-cal-bar${e.tail ? ' bp-cal-tail' : ''}`), { left: e.x, top: e.y, width: e.w, height: e.h });
    if (e.tail) bar.replaceChildren(h('span', { class: e.tail === 'left' ? 'bp-cal-left' : '' }, e.title || t('card.untitled')));
    return bar;
  });
  return [...view.ticks.map(k => at(h('span', { class: 'bp-cal-tick' }, k.label), { left: box.side + k.at * box.day })), area,
    ...(view.grouped ? box.rows.map(r => at(h('div', { class: 'bp-cal-lane' }, at(h('b', null, r.name || t('calendar.empty')), { width: box.side - 12 })), { top: r.y, height: r.h })) : []), ...bars,
    box.hidden.length > 0 && h('div', { class: 'bp-cal-rest bp-cal-more', dataset: { act: 'rest' }, title: t('calendar.hidden', { n: box.hidden.length }) }, `+${box.hidden.length}`),
    !view.groups.length && h('p', { class: 'bp-muted bp-cal-nothing' }, t('calendar.nothing'))].filter(Boolean);
}
// Le jour d'une chronologie sous le pointeur, et la colonne qui s'allume.
export function dayOn(line, e) {
  const r = line.getBoundingClientRect();
  const days = Number(line.dataset.days);
  const i = Math.max(0, Math.min(days - 1, Math.floor((e.clientX - r.left) / r.width * days)));
  const here = line.querySelector('.bp-cal-here');
  here.style.left = `${i / days * 100}%`;
  here.style.width = `max(${100 / days}%, 3px)`;
  return { day: ajouterJours(line.dataset.first, i), node: here };
}
export function viewButton(app, el) {
  const { t, store } = app;
  const set = link => { const { day, ...rest } = store.get(el.key).link; store.set(el.key, { link: { ...rest, ...link } }); app.emit('selection'); };
  const reason = app.readOnly ? t('state.readOnlyWhy') : undefined;
  const mode = modeOf(el.link);
  const columns = groupColumns(app.cards.tables.get(el.link.table), el.link.cols);
  return button({ id: 'cal-view', icon: { month: 'month', week: 'kanban', line: 'rows' }[mode], text: t(`calendar.${mode}`), label: t('calendar.view'), menu: true, run: n => openMenu(n, [{ title: t('calendar.view') }, ...VIEWS.map(v => ({ label: t(`calendar.${v}`), checked: v === mode, reason, run: () => set({ view: v === 'month' ? undefined : v }) })),
    ...(mode === 'line' ? [{ title: t('calendar.span') }, ...Object.keys(SPANS).map(s => ({ label: t(`calendar.${s}`), checked: s === spanOf(el.link), reason, run: () => set({ span: s }) })), { title: t('calendar.by') }, { label: t('calendar.byNone'), checked: !el.link.by, reason, run: () => set({ by: undefined }) }, ...columns.slice(0, 10).map(c => ({ label: c.label, checked: c.id === el.link.by, reason, run: () => set({ by: c.id }) }))] : [])], { label: t('calendar.view') }) });
}
