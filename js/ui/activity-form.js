// La fenêtre qui prépare une activité : sa sorte à gauche, la carte elle-même au milieu, à remplir telle qu'elle sera sur le tableau, et ses réglages à côté. Sert à la poser et à la modifier.
import { h } from '../../kit/js/dom.js';
import { ModalBase } from '../../kit/js/modal-base.js';
import { newKey, normalize } from '../core/model.js';
import { defOf, heightFor, isChoice, KINDS, LIMITS, missingIn, OPTION_MAX, SECONDS, styleOf, WIDTH } from '../core/activity.js';
import { canSuggest, IDEAS, readIdea, stamp } from '../core/ideas.js';
import { ICONS } from './activity-view.js';
import { icon } from './icons.js';
import { measure } from './render.js';
import { button, grey, refill } from './widgets.js';

const COLORS = { poll: 'blue', quiz: 'purple', words: 'green', scale: 'orange', open: 'pink', ranking: 'yellow' };
const LETTERS = 'ABCDEFGH';
const option = (text = '') => ({ id: newKey().slice(0, 6), text });
export class ActivityForm {
  constructor(app) { this.app = app; }
  // el : l'activité à modifier, ou null. draft : { kind, options } pour en préparer une neuve.
  open(el, draft = null) {
    const { t } = this.app;
    if (!this.win) {
      this.win = ModalBase.create({ id: 'bp-activity', titleId: 'bp-activity-title', size: 'lg', boxClass: 'bp-insert-box bp-act-box' });
      Object.assign(this, this.win.addButtons());
      this.why = h('span', { class: 'bp-act-why', role: 'status' });
      this.cancel.before(this.why);
      this.cancel.addEventListener('click', () => this.win.hide());
      this.ok.addEventListener('click', () => this.save());
    }
    this.key = el?.key ?? null;
    this.color = el?.color ?? null;
    this.given = null; // l'idée posée, tant que personne n'y a touché
    const def = el && defOf(el);
    this.def = def ? { ...def, options: def.options.length ? def.options : [option(), option()] } : { kind: draft?.kind ?? 'poll', question: '', options: (draft?.options ?? ['', '', '']).slice(0, OPTION_MAX).map(option), right: [], multi: false, max: 5, low: '', high: '', secs: 0, names: false, later: false };
    this.timed = Boolean(def); // un quiz neuf propose 20 secondes, les autres aucune limite, sans revenir sur un choix déjà fait
    this.win.title.textContent = t(el ? 'activity.edit' : 'activity.new');
    this.cancel.textContent = t('common.cancel');
    this.ok.textContent = t(el ? 'activity.save' : 'insert.place');
    this.side = h('div', { class: 'bp-insert-side', role: 'tablist' });
    this.main = h('div', { class: 'bp-insert-main bp-act-edit' });
    this.win.body.replaceChildren(h('div', { class: 'bp-insert' }, this.side, this.main));
    this.show(this.def.kind);
    this.win.show(this.main.querySelector('textarea'));
    this.grow(); // dans une fenêtre encore cachée, un texte n'a pas de hauteur
  }
  show(kind) {
    const { t } = this.app;
    // Une idée restée telle quelle ne suit pas dans une autre sorte ; ce que la personne a écrit, si.
    if (kind !== this.def.kind && this.given === stamp(this.def)) { this.given = null; Object.assign(this.def, { question: '', low: '', high: '', right: [], options: [option(), option(), option()] }); }
    this.def.kind = kind;
    if (!this.timed) this.def.secs = kind === 'quiz' ? 20 : 0;
    this.side.replaceChildren(...KINDS.map(k => h('button', { type: 'button', role: 'tab', class: 'bp-tab', dataset: { kind: k, color: COLORS[k] }, 'aria-selected': String(k === kind), on: { click: () => { this.show(k); this.side.querySelector('[aria-selected="true"]').focus(); } } }, h('span', { class: 'bp-act-badge' }, icon(ICONS[k], 16)), t(`activity.${k}`))));
    this.main.dataset.color = this.color || COLORS[kind]; // la carte garde la couleur choisie sur le tableau
    this.draw();
    this.main.scrollTop = 0;
    this.main.querySelector('.bp-act-sheet').classList.add('bp-act-enter');
  }
  check() {
    const missing = missingIn(this.def);
    this.why.textContent = missing ? this.app.t(`activity.need.${missing}`) : '';
    grey(this.ok, this.why.textContent);
    refill(this.idea, this.ideaButton());
  }
  ideaButton() {
    const { t } = this.app;
    if (this.def.kind === 'ranking') return null;
    return button({ id: 'idea', icon: 'idea', size: 16, text: t(this.given === stamp(this.def) ? 'activity.ideaNext' : 'activity.ideaGive'), reason: canSuggest(this.def, this.given) ? null : t('activity.ideaWhy'), run: () => this.suggest() });
  }
  suggest() {
    const { def } = this;
    this.turn = ((this.turn ?? 0) % IDEAS) + 1;
    const idea = readIdea(def.kind, this.app.t(`activity.idea.${def.kind}.${this.turn}`));
    const options = (idea.options?.length ? idea.options : [{ text: '' }, { text: '' }, { text: '' }]).map(o => ({ ...option(o.text), right: o.right }));
    Object.assign(def, { question: idea.question, low: idea.low ?? '', high: idea.high ?? '', right: options.filter(o => o.right).map(o => o.id), options: options.map(({ id, text }) => ({ id, text })) });
    this.given = stamp(def);
    this.draw();
    this.idea.querySelector('button').focus({ preventScroll: true });
    this.main.scrollTop = 0;
  }
  text(name, attrs = {}) { return h('input', { class: 'bp-input', type: 'text', value: this.def[name], maxlength: 40, ...attrs, on: { input: e => { this.def[name] = e.target.value; this.check(); } } }); }
  tick(name, label, hint) { const { def } = this; const box = h('input', { type: 'checkbox', role: 'switch', class: 'bp-switch', checked: def[name], on: { change: () => { def[name] = box.checked; } } }); return h('label', { class: 'bp-act-tick' }, h('span', null, label, hint && h('small', null, hint)), box); }
  // Un choix parmi quelques-uns, tous visibles : des boutons radio habillés en pastilles.
  pills(name, label, list, value, pick, hint) {
    return h('fieldset', { class: 'bp-act-pills', dataset: { name } }, h('legend', null, label), h('div', null, list.map(o => h('label', null, h('input', { type: 'radio', name: `bp-act-${name}`, value: String(o.value), checked: o.value === value, on: { change: () => pick(o.value) } }), h('span', null, o.label)))), hint && h('small', null, hint));
  }
  draw() {
    const { t } = this.app;
    const { def } = this;
    const { kind } = def;
    const asks = kind !== 'ranking';
    this.idea = h('div', { class: 'bp-act-idea' });
    const question = h('textarea', { class: 'bp-act-ask', rows: 1, maxlength: LIMITS.question, placeholder: t(`activity.${kind}.example`), 'aria-label': t(asks ? 'activity.question' : 'activity.heading'), on: { input: () => { def.question = question.value.replace(/\n+/g, ' '); grow(); this.check(); }, keydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); this.main.querySelector('.bp-act-option input, .bp-act-fields input')?.focus(); } } } });
    const grow = this.grow = () => { question.style.height = 'auto'; question.style.height = `${question.scrollHeight}px`; };
    question.value = def.question;
    const sheet = h('div', { class: 'bp-act-sheet' }, h('div', { class: 'bp-act-top' }, icon(ICONS[kind], 15), h('span', null, t(`activity.${kind}`)), this.idea), question, h('p', { class: 'bp-muted' }, t(`activity.${kind}.why`)), isChoice(kind) ? this.options() : kind === 'scale' ? this.steps() : this.ghost(kind));
    const set = [];
    if (kind === 'scale') set.push(this.pills('max', t('activity.steps'), [5, 10].map(n => ({ value: n, label: t('activity.upTo', { n }) })), def.max, v => { def.max = v; sheet.querySelector('.bp-act-scale').replaceWith(this.steps()); }));
    if (asks) set.push(this.pills('secs', t('activity.time'), SECONDS.concat(SECONDS.includes(def.secs) ? [] : def.secs).map(s => ({ value: s, label: !s ? t('activity.noLimit') : s % 60 ? t('activity.sec', { n: s }) : t('activity.min', { n: s / 60 }) })), def.secs, v => { def.secs = v; this.timed = true; }, kind === 'quiz' ? t('activity.pointsWhy') : null));
    if (kind === 'poll') set.push(this.tick('multi', t('activity.multi')));
    if (asks && kind !== 'quiz') set.push(this.tick('later', t('activity.later'), t('activity.laterWhy')), this.tick('names', t('activity.names'), t('activity.namesWhy')));
    this.main.replaceChildren(sheet, ...(set.length ? [h('div', { class: 'bp-act-set' }, set)] : []));
    grow();
    this.check();
  }
  steps() {
    const { t } = this.app;
    return h('div', { class: 'bp-act-scale' }, h('div', { class: 'bp-act-marks', 'aria-hidden': 'true' }, Array.from({ length: this.def.max }, (_, i) => h('b', null, String(i + 1)))),
      h('div', { class: 'bp-act-fields' }, ['low', 'high'].map(end => this.text(end, { placeholder: t(`activity.${end}.example`), 'aria-label': t(`activity.${end}`), title: t(`activity.${end}`) }))));
  }
  // Ce que les réponses donneront, en pâle : la personne voit à quoi s'attendre.
  ghost(kind) {
    const rows = kind === 'words' ? this.app.t('activity.ghost').split('|').map(w => h('span', null, w)) : [1, 2, 3].map(n => h('i', null, kind === 'ranking' ? String(n) : ''));
    return h('div', { class: 'bp-act-ghost', dataset: { kind }, 'aria-hidden': 'true' }, rows);
  }
  options() {
    const { t } = this.app;
    const { def } = this;
    const quiz = def.kind === 'quiz';
    const focus = i => this.main.querySelectorAll('.bp-act-option input[type="text"]')[i]?.focus();
    const full = def.options.length >= OPTION_MAX;
    const add = () => { if (def.options.length < OPTION_MAX) { def.options.push(option()); this.draw(); this.main.querySelector('.bp-act-option:last-of-type').classList.add('bp-act-enter'); } focus(def.options.length - 1); };
    const rows = def.options.map((o, i) => {
      const input = h('input', { class: 'bp-input', type: 'text', value: o.text, maxlength: LIMITS.option, placeholder: t('activity.option', { n: i + 1 }), 'aria-label': t('activity.option', { n: i + 1 }), on: {
        input: () => { o.text = input.value; this.check(); },
        keydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (i < def.options.length - 1) focus(i + 1); else if (o.text.trim()) add(); } },
        // Une liste collée donne une réponse par ligne.
        paste: e => { const lines = e.clipboardData.getData('text/plain').split(/\r?\n/).map(l => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean); if (lines.length < 2) return; e.preventDefault(); def.options.splice(i, lines.length, ...lines.map(option)); def.options.length = Math.min(def.options.length, OPTION_MAX); this.draw(); focus(Math.min(i + lines.length, def.options.length) - 1); },
      } });
      const right = quiz && h('input', { type: 'checkbox', checked: def.right.includes(o.id), title: t('activity.right'), 'aria-label': `${t('activity.right')} : ${i + 1}`, on: { change: () => { def.right = right.checked ? [...def.right, o.id] : def.right.filter(id => id !== o.id); this.check(); } } });
      return h('div', { class: 'bp-act-option' }, h('span', { class: 'bp-act-key', 'aria-hidden': 'true' }, LETTERS[i]), input, right && h('label', { class: 'bp-act-good', title: t('activity.right') }, right, h('span', { 'aria-hidden': 'true' }, t('activity.right'))), button({ icon: 'close', label: t('activity.removeOption'), size: 14, reason: def.options.length <= 2 ? t('activity.need.options') : null, run: () => { def.options.splice(i, 1); this.draw(); focus(Math.max(0, i - 1)); } }));
    });
    return h('div', { class: 'bp-act-options', role: 'group', 'aria-label': t(quiz ? 'activity.optionsRight' : 'activity.options') }, rows, button({ id: 'add-option', icon: 'plus', text: t('activity.addOption'), reason: full ? t('activity.optionMax', { n: OPTION_MAX }) : null, run: add }));
  }
  save() {
    const { app, def } = this;
    if (missingIn(def)) return;
    const text = def.question.trim();
    const el = this.key ? app.store.get(this.key) : null;
    const style = styleOf(def);
    const w = WIDTH * app.scale; // lisible et cliquable au zoom du moment, comme une note
    const made = normalize({ type: 'activity', text, style, w, color: COLORS[def.kind], by: app.me.name });
    this.win.hide();
    if (!this.key) { app.commands.drop([{ ...made, h: heightFor(defOf(made), measure, w) }]); return; }
    if (el) app.store.update([{ key: el.key, text, style, h: heightFor(defOf({ ...el, text, style }), measure, el.w) }]);
  }
}
