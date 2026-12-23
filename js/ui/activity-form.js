// La fenêtre qui prépare une activité : sa sorte à gauche, sa question et ses réglages à droite. Sert à la poser et à la modifier.
import { h } from '../../kit/js/dom.js';
import { ModalBase } from '../../kit/js/modal-base.js';
import { newKey, normalize } from '../core/model.js';
import { defOf, heightFor, isChoice, KINDS, LIMITS, missingIn, OPTION_MAX, SECONDS, styleOf, WIDTH } from '../core/activity.js';
import { ICONS } from './activity-view.js';
import { icon } from './icons.js';
import { measure } from './render.js';
import { button, field, select } from './widgets.js';

const COLORS = { poll: 'blue', quiz: 'purple', words: 'green', scale: 'orange', open: 'pink', ranking: 'yellow' };
const option = (text = '') => ({ id: newKey().slice(0, 6), text });
export class ActivityForm {
  constructor(app) { this.app = app; }
  // el : l'activité à modifier, ou null. draft : { kind, options } pour en préparer une neuve.
  open(el, draft = null) {
    const { t } = this.app;
    if (!this.win) {
      this.win = ModalBase.create({ id: 'bp-activity', titleId: 'bp-activity-title', size: 'lg', boxClass: 'bp-insert-box' });
      Object.assign(this, this.win.addButtons());
      this.why = h('span', { class: 'bp-act-why', role: 'status' });
      this.cancel.before(this.why);
      this.cancel.addEventListener('click', () => this.win.hide());
      this.ok.addEventListener('click', () => this.save());
    }
    this.key = el?.key ?? null;
    const def = el && defOf(el);
    this.def = def ? { ...def, options: def.options.length ? def.options : [option(), option()] } : { kind: draft?.kind ?? 'poll', question: '', options: (draft?.options ?? ['', '', '']).slice(0, OPTION_MAX).map(option), right: [], multi: false, max: 5, low: '', high: '', secs: 0, names: false, later: false };
    this.timed = Boolean(def); // un quiz neuf propose 20 secondes, sans revenir sur un choix déjà fait
    this.win.title.textContent = t(el ? 'activity.edit' : 'activity.new');
    this.cancel.textContent = t('common.cancel');
    this.ok.textContent = t(el ? 'activity.save' : 'insert.place');
    this.side = h('div', { class: 'bp-insert-side', role: 'tablist' });
    this.main = h('div', { class: 'bp-insert-main bp-act-edit' });
    this.win.body.replaceChildren(h('div', { class: 'bp-insert' }, this.side, this.main));
    this.show(this.def.kind);
    this.win.show(this.main.querySelector('textarea'));
  }
  show(kind) {
    const { t } = this.app;
    this.def.kind = kind;
    if (kind === 'quiz' && !this.timed) { this.timed = true; this.def.secs = 20; }
    this.side.replaceChildren(...KINDS.map(k => h('button', { type: 'button', role: 'tab', class: 'bp-tab', dataset: { kind: k }, 'aria-selected': String(k === kind), on: { click: () => { this.show(k); this.side.querySelector('[aria-selected="true"]').focus(); } } }, icon(ICONS[k], 16), t(`activity.${k}`))));
    this.draw();
  }
  check() {
    const missing = missingIn(this.def);
    this.ok.disabled = Boolean(missing);
    this.ok.title = this.why.textContent = missing ? this.app.t(`activity.need.${missing}`) : '';
  }
  text(name, attrs = {}) { return h('input', { class: 'bp-input', type: 'text', value: this.def[name], maxlength: 40, ...attrs, on: { input: e => { this.def[name] = e.target.value; } } }); }
  tick(name, label, hint) { const { def } = this; const box = h('input', { type: 'checkbox', checked: def[name], on: { change: () => { def[name] = box.checked; } } }); return h('label', { class: 'bp-check' }, box, h('span', null, label, hint && h('small', null, hint))); }
  draw() {
    const { t } = this.app;
    const { def } = this;
    const { kind } = def;
    const question = h('textarea', { class: 'bp-input', rows: 2, maxlength: LIMITS.question, placeholder: t(`activity.${kind}.example`), on: { input: () => { def.question = question.value.replace(/\n+/g, ' '); this.check(); }, keydown: e => { if (e.key === 'Enter') { e.preventDefault(); this.main.querySelector('.bp-act-option input')?.focus(); } } } });
    question.value = def.question;
    const asks = kind !== 'ranking';
    const parts = [h('p', { class: 'bp-muted' }, t(`activity.${kind}.why`)), field(t(asks ? 'activity.question' : 'activity.heading'), question)];
    if (isChoice(kind)) parts.push(this.options());
    if (kind === 'scale') parts.push(h('div', { class: 'bp-act-fields' }, field(t('activity.steps'), select([5, 10].map(n => ({ value: String(n), label: t('activity.upTo', { n }) })), String(def.max), v => { def.max = Number(v); })), field(t('activity.low'), this.text('low', { placeholder: t('activity.low.example') })), field(t('activity.high'), this.text('high', { placeholder: t('activity.high.example') }))));
    if (asks) parts.push(field(t('activity.time'), select(SECONDS.concat(SECONDS.includes(def.secs) ? [] : def.secs).map(s => ({ value: String(s), label: s ? t('activity.seconds', { n: s }) : t('activity.noLimit') })), String(def.secs), v => { def.secs = Number(v); this.timed = true; }), kind === 'quiz' ? t('activity.pointsWhy') : null));
    if (kind === 'poll') parts.push(this.tick('multi', t('activity.multi')));
    if (asks && kind !== 'quiz') parts.push(this.tick('later', t('activity.later'), t('activity.laterWhy')), this.tick('names', t('activity.names'), t('activity.namesWhy')));
    this.main.replaceChildren(h('div', { class: 'bp-form' }, parts));
    this.check();
  }
  options() {
    const { t } = this.app;
    const { def } = this;
    const quiz = def.kind === 'quiz';
    const focus = i => this.main.querySelectorAll('.bp-act-option input[type="text"]')[i]?.focus();
    const full = def.options.length >= OPTION_MAX;
    const add = () => { if (def.options.length < OPTION_MAX) { def.options.push(option()); this.draw(); } focus(def.options.length - 1); };
    const rows = def.options.map((o, i) => {
      const input = h('input', { class: 'bp-input', type: 'text', value: o.text, maxlength: LIMITS.option, placeholder: t('activity.option', { n: i + 1 }), 'aria-label': t('activity.option', { n: i + 1 }), on: {
        input: () => { o.text = input.value; this.check(); },
        keydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (i < def.options.length - 1) focus(i + 1); else if (o.text.trim()) add(); } },
        // Une liste collée donne une réponse par ligne.
        paste: e => { const lines = e.clipboardData.getData('text/plain').split(/\r?\n/).map(l => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean); if (lines.length < 2) return; e.preventDefault(); def.options.splice(i, lines.length, ...lines.map(option)); def.options.length = Math.min(def.options.length, OPTION_MAX); this.draw(); focus(Math.min(i + lines.length, def.options.length) - 1); },
      } });
      const right = quiz && h('input', { type: 'checkbox', checked: def.right.includes(o.id), title: t('activity.right'), 'aria-label': `${t('activity.right')} : ${i + 1}`, on: { change: () => { def.right = right.checked ? [...def.right, o.id] : def.right.filter(id => id !== o.id); this.check(); } } });
      return h('div', { class: 'bp-act-option' }, right, input, button({ icon: 'close', label: t('activity.removeOption'), size: 14, reason: def.options.length <= 2 ? t('activity.need.options') : null, run: () => { def.options.splice(i, 1); this.draw(); focus(Math.max(0, i - 1)); } }));
    });
    return h('div', { class: 'bp-field' }, h('span', null, t(quiz ? 'activity.optionsRight' : 'activity.options')), rows, button({ id: 'add-option', icon: 'plus', text: t('activity.addOption'), reason: full ? t('activity.optionMax', { n: OPTION_MAX }) : null, run: add }));
  }
  save() {
    const { app, def } = this;
    if (missingIn(def)) return;
    const text = def.question.trim();
    const el = this.key ? app.store.get(this.key) : null;
    const style = styleOf(def);
    const made = normalize({ type: 'activity', text, style, w: WIDTH, color: COLORS[def.kind], by: app.me.name });
    this.win.hide();
    if (!this.key) { app.commands.drop([{ ...made, h: heightFor(defOf(made), measure) }]); return; }
    if (el) app.store.update([{ key: el.key, text, style, h: heightFor(defOf({ ...el, text, style }), measure, el.w) }]);
  }
}
