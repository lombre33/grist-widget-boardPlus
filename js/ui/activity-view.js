// Une activité à l'écran. Elle se compose à 360 de large puis se met à l'échelle de sa boîte. Quand les autres répondent, seuls les nombres et les barres bougent : un bouton sur lequel on
// appuie et un champ où l'on écrit restent en place.
import { h } from '../../kit/js/dom.js';
import { AREA, cloud, FORM, isChoice, isWritten, layoutOf, LIMITS, PAD, WIDTH } from '../core/activity.js';
import { icon } from './icons.js';
import { measure } from './render.js';
import { button, refill, say } from './widgets.js';

export const ICONS = Object.freeze({ poll: 'rapport', quiz: 'help', words: 'words', scale: 'scale', open: 'comment', ranking: 'trophy' });
const clock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const LINES = 6;

export class ActivityView {
  constructor(app, activities) { this.app = app; this.activities = activities; }
  number(n) { return new Intl.NumberFormat(this.app.lang, { maximumFractionDigits: 1 }).format(n); }
  // Ce que dit le bas de l'activité.
  status(view) {
    const { t } = this.app;
    if (view.kind === 'ranking') return view.ranking.asked ? t('activity.after', { n: view.ranking.asked }) : t('activity.noQuiz');
    if (view.phase === 'draft') return t('activity.draft');
    const count = t('activity.people', { n: view.total });
    if (view.kind === 'quiz' && view.phase === 'closed' && view.points !== null) return `${view.points ? t('activity.good', { n: view.points }) : t('activity.wrong')} · ${count}`;
    if (view.kind === 'scale' && view.shown && view.average !== null) return `${t('activity.average', { n: this.number(view.average) })} · ${count}`;
    if (view.phase === 'open' && view.mine.length && !view.shown) return `${t('activity.sent')} · ${count}`;
    return count;
  }
  clock(node, { def, elapsed }) {
    const at = node?.querySelector('.bp-act-clock');
    if (!at) return;
    const left = Math.max(0, Math.ceil(def.secs - elapsed));
    at.textContent = clock(left);
    at.classList.toggle('bp-act-hurry', left <= 5);
  }
  // Un morceau de l'activité, refait seulement quand `sig` change.
  part(root, name, sig, build) {
    let n = root.querySelector(`:scope > .bp-act-${name}`);
    if (!n) { n = h('div', { class: `bp-act-${name}` }); root.append(n); }
    const text = JSON.stringify([this.app.lang, sig]);
    if (n.sig !== text) { n.sig = text; refill(n, build()); }
    return n;
  }
  paint(n, el) {
    const { app } = this;
    const view = this.activities.view(el);
    if (!view) return false;
    const place = layoutOf(view, measure);
    let root = n.querySelector(':scope > .bp-act');
    if (!root || root.dataset.kind !== view.kind) {
      // Entrée et Espace agissent sur le bouton choisi, sans devenir un raccourci du tableau.
      root = h('div', { class: 'bp-act', on: { keydown: e => { if ([' ', 'Enter'].includes(e.key) && e.target.closest('button')) e.stopPropagation(); } } });
      n.replaceChildren(root);
    }
    Object.assign(root.style, { width: `${WIDTH}px`, height: `${place.h}px`, transform: `scale(${Math.min(el.w / WIDTH, el.h / place.h)})` });
    Object.assign(root.dataset, { phase: view.phase, kind: view.kind });
    const { t } = app;
    const timed = view.phase === 'open' && view.secs > 0;
    this.part(root, 'head', [view.kind, timed, view.round], () => [icon(ICONS[view.kind], 14), h('span', { class: 'bp-act-kind' }, t(`activity.${view.kind}`)), timed && h('span', { class: 'bp-act-clock', role: 'timer' }, clock(view.secs))]);
    const question = this.part(root, 'question', view.question, () => [view.question]);
    question.style.height = `${place.question.h}px`;
    const body = isChoice(view.kind) ? this.choices(root, view, place) : view.kind === 'scale' ? this.scale(root, view) : this.area(root, view);
    body.style.height = `${place.body.h}px`;
    this.foot(root, view);
    if (timed) this.clock(n, this.activities.state(el));
    app.renderer.label(n, t(`activity.${view.kind}`), `${view.question}. ${this.status(view)}`);
    return true;
  }
  // Pourquoi on ne peut pas (ou plus) répondre, ou null.
  barred(view) { return this.app.readOnly ? this.app.t('state.readOnlyWhy') : view.kind === 'quiz' && view.mine.length ? this.app.t('activity.once') : null; }

  choices(root, view, place) {
    const open = view.phase === 'open';
    const pick = id => {
      const now = this.activities.view(this.app.store.get(view.key));
      const why = this.barred(now);
      if (why) { say(why); return; }
      this.activities.answer(view.key, now.multi ? now.mine.includes(id) ? now.mine.filter(x => x !== id) : [...now.mine, id] : now.mine[0] === id ? [] : [id]);
    };
    const n = this.part(root, 'choices', [open, view.rows.map(r => [r.id, r.text])], () => place.rows.map((r, i) => {
      const inside = [h('span', { class: 'bp-act-bar' }), h('b', { class: 'bp-act-letter' }, String.fromCharCode(65 + i)), h('span', { class: 'bp-act-text' }, r.lines.join('\n')), h('span', { class: 'bp-act-num' })];
      const row = open ? h('button', { type: 'button', class: 'bp-act-row bp-ui', dataset: { id: `opt-${r.id}` }, on: { click: () => pick(r.id) } }, inside) : h('div', { class: 'bp-act-row' }, inside);
      row.style.height = `${r.h}px`;
      return row;
    }));
    const solved = view.kind === 'quiz' && view.phase === 'closed';
    view.rows.forEach((r, i) => {
      const row = n.children[i];
      row.style.setProperty('--part', view.shown ? String(r.part) : '0');
      row.lastChild.textContent = view.shown ? `${r.n} · ${Math.round(r.part * 100)} %` : '';
      row.classList.toggle('bp-act-mine', r.mine);
      row.classList.toggle('bp-act-right', solved && r.right);
      row.classList.toggle('bp-act-miss', solved && r.mine && !r.right);
      if (open) { row.setAttribute('aria-pressed', String(r.mine)); row.toggleAttribute('aria-disabled', false); if (this.barred(view)) row.setAttribute('aria-disabled', 'true'); }
    });
    return n;
  }
  scale(root, view) {
    const open = view.phase === 'open';
    const pick = id => { const why = this.barred(view); if (why) say(why); else this.activities.answer(view.key, this.activities.view(this.app.store.get(view.key)).mine[0] === id ? [] : [id]); };
    const n = this.part(root, 'scale', [open, view.max, view.low, view.high, this.app.readOnly], () => [h('div', { class: 'bp-act-steps' }, view.rows.map(r => {
      const inside = [h('span', { class: 'bp-act-column' }), h('b', null, r.text)];
      return open ? h('button', { type: 'button', class: 'bp-act-step bp-ui', dataset: { id: `step-${r.id}` }, 'aria-disabled': this.app.readOnly ? 'true' : null, on: { click: () => pick(r.id) } }, inside) : h('div', { class: 'bp-act-step' }, inside);
    })), h('div', { class: 'bp-act-ends' }, h('span', null, view.low), h('span', null, view.high))]);
    const most = Math.max(1, ...view.rows.map(r => r.n));
    view.rows.forEach((r, i) => {
      const step = n.firstChild.children[i];
      step.style.setProperty('--part', view.shown ? String(r.n / most) : '0');
      step.title = view.shown ? this.app.t('activity.count', { n: r.n }) : '';
      step.classList.toggle('bp-act-mine', r.mine);
      if (open) step.setAttribute('aria-pressed', String(r.mine));
    });
    return n;
  }
  // Nuage, réponses écrites, classement : une zone de hauteur fixe, le champ au bas tant qu'on répond.
  area(root, view) {
    const { t } = this.app;
    const form = view.phase === 'open' && isWritten(view.kind);
    const n = this.part(root, 'area', view.kind, () => [h('div', { class: 'bp-act-show' }), h('div', { class: 'bp-act-form bp-ui' })]);
    const [show, field] = n.children;
    show.style.height = `${AREA[view.kind] - (form ? FORM : 0)}px`;
    const note = text => h('p', { class: 'bp-act-note' }, text);
    let inside;
    if (view.kind === 'ranking') {
      const { list } = view.ranking;
      inside = list.length ? list.slice(0, 5).map(p => h('div', { class: `bp-act-rank${p.voter === this.activities.me ? ' bp-act-mine' : ''}` }, h('b', { class: 'bp-act-place' }, String(p.rank)), h('span', { class: 'bp-act-name' }, p.name || '?'), h('b', null, this.number(p.points)))) : [note(t('activity.rankingWhy'))];
    } else if (!view.shown) inside = [note(t(view.phase === 'draft' ? 'activity.draftWhy' : 'activity.hidden'))];
    else if (!view.total) inside = [note(t('activity.none'))];
    else if (view.kind === 'words') inside = cloud(view.words, { w: WIDTH - 2 * PAD, h: AREA.words - (form ? FORM : 0) }, measure).map(w => { const s = h('span', { class: 'bp-act-word', title: t('activity.count', { n: w.n }) }, w.text); Object.assign(s.style, { fontSize: `${w.size}px`, left: `${w.x}px`, top: `${w.y}px` }); return s; });
    else {
      const room = LINES - (form ? 2 : 0);
      const extra = view.entries.length > room ? view.entries.length - room + 1 : 0;
      inside = [...view.entries.slice(extra ? extra : 0).map(e => h('div', { class: 'bp-act-entry', title: e.text }, e.name && h('b', null, `${e.name} : `), e.text)), extra && h('button', { type: 'button', class: 'bp-act-more bp-ui', dataset: { id: 'more' }, on: { click: () => this.activities.results(view.key) } }, t('activity.more', { n: extra }))];
    }
    refill(show, inside);
    field.hidden = !form;
    if (form) this.form(field, view);
    return n;
  }
  form(field, view) {
    const { t } = this.app;
    const limit = LIMITS[view.kind];
    const left = limit.each - view.mine.length;
    const sig = JSON.stringify([this.app.lang, view.round, left, this.app.readOnly]);
    if (field.sig === sig) return;
    field.sig = sig;
    const why = this.app.readOnly ? t('state.readOnlyWhy') : null;
    const mine = () => this.activities.view(this.app.store.get(view.key)).mine;
    const send = () => { if (why) { say(why); return; } const text = input.value.trim(); if (!text) { input.focus(); return; } input.value = ''; this.activities.answer(view.key, [...mine(), text]); };
    const input = h('input', { class: 'bp-input', type: 'text', maxlength: limit.length, disabled: Boolean(why) || !left, dataset: { id: 'write' }, placeholder: why ? t('state.readOnly') : left ? t(view.kind === 'words' ? 'activity.word' : 'activity.write', { n: left }) : t('activity.full'), 'aria-label': view.question, on: { keydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.app.stage.focus({ preventScroll: true }); } } } });
    refill(field, input, button({ id: 'send', icon: 'check', label: t('comment.send'), kind: 'primary', reason: why ?? (left ? null : t('activity.full')), run: send }),
      view.mine.length > 0 && button({ id: 'takeback', icon: 'undo', label: t('activity.takeBack'), run: () => this.activities.answer(view.key, mine().slice(0, -1)) }));
  }
  foot(root, view) {
    const { t } = this.app;
    const why = this.app.readOnly ? t('state.readOnlyWhy') : null;
    const acts = this.activities;
    const act = { draft: { id: 'launch', icon: 'play', text: t('activity.launch'), kind: 'primary', run: () => acts.launch(view.key) }, open: { id: 'finish', icon: 'check', text: t('activity.end'), kind: 'soft', run: () => acts.end(view.key) }, closed: { id: 'launch', icon: 'refresh', text: t('activity.again'), kind: 'soft', run: () => acts.launch(view.key) } }[view.phase];
    this.part(root, 'foot', [view.kind === 'ranking', view.phase, why], () => [h('span', { class: 'bp-act-status' }), view.kind !== 'ranking' && h('span', { class: 'bp-ui' }, button({ ...act, reason: why }))]).firstChild.textContent = this.status(view);
  }
}
