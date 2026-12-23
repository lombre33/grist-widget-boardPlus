// « Qui peut ouvrir ce tableau » : hors de la suite, un propriétaire pose de vraies règles d'accès de Grist, après avoir vu ce qui change ; puis chaque tableau s'ouvre selon le rôle ou à des personnes choisies.
import { h } from '../../kit/js/dom.js';
import { ModalBase } from '../../kit/js/modal-base.js';
import { Dialogs } from '../../kit/js/dialogs.js';
import { canManage, emailOf, MODES } from '../core/rights.js';
import { Rights } from '../grist/rights.js';
import { peopleOf } from './who.js';
import { button, field, grey, say, select } from './widgets.js';

export class RightsWindow {
  constructor(app) { this.app = app; this.rights = new Rights(app.port); }
  // Pourquoi l'entrée du menu est grisée : dans la suite, le partage du fichier s'en charge ; dans la démonstration, il n'y a personne d'autre.
  static reason(app) {
    if (app.port.hosted) return app.t(app.model?.some(x => x.id === 'Board_Elements' && x.columns.some(c => c.id === 'BoardWriters')) ? 'rights.hostedPosed' : 'rights.hosted');
    return app.port.demo ? app.t('rights.demo') : undefined;
  }
  async open() {
    const { app } = this;
    const { t } = app;
    if (!this.win) { this.win = ModalBase.create({ id: 'bp-rights', titleId: 'bp-rights-title', size: 'md' }); Object.assign(this, this.win.addButtons()); this.cancel.addEventListener('click', () => this.win.hide()); this.ok.addEventListener('click', () => this.go()); }
    this.win.title.textContent = t('rights.title');
    this.cancel.textContent = t('common.close');
    try {
      if (!app.board.id && !app.readOnly) await app.ensureBoard(); // un tableau neuf n'est dans le document qu'au premier geste
      await this.load();
    } catch (error) { app.failed(error, false); return; }
    this.win.show();
  }
  async load() {
    this.state = await this.rights.read();
    this.structure = true;
    const mine = this.rights.of(this.app.board.id);
    this.set = { mode: mine?.mode ?? null, people: mine?.people ?? [], author: mine?.author ?? '' };
    this.draw();
  }
  get mine() { return canManage(this.app.me, { CreatedBy: this.set.author }); }
  draw() {
    const { t } = this.app;
    const { state } = this.state;
    const [text, reason, parts] = { off: () => this.before(), foreign: () => [t('rights.pose'), t('rights.foreign'), [h('p', null, t('rights.foreign')), h('p', { class: 'bp-muted' }, t('rights.foreignWhere', { names: this.state.foreign.join(', ') }))]], on: () => this.choices() }[state]();
    this.ok.textContent = text;
    grey(this.ok, reason);
    this.win.body.replaceChildren(h('div', { class: 'bp-form' }, parts));
  }
  // Avant de poser quoi que ce soit : ce qui va changer dans le document, en clair.
  before() {
    const { t } = this.app;
    const { closed, missing, prepared } = this.state;
    const box = h('input', { type: 'checkbox', checked: this.structure, on: { change: () => { this.structure = box.checked; } } });
    return [t('rights.pose'), null, [
      h('p', null, t('rights.why')),
      h('ul', { class: 'bp-task-list' }, [t('rights.adds'), missing.length && t('rights.tables', { names: missing.join(', ') }), t(prepared ? 'rights.sameAgain' : 'rights.same'), t('rights.keeps'), t('rights.reload')].filter(Boolean).map(x => h('li', null, x))),
      !closed && h('label', { class: 'bp-check' }, box, h('span', null, t('rights.structure'), h('small', null, t('rights.structureWhy')))),
      h('p', { class: 'bp-muted' }, t('rights.owner'))]];
  }
  choices() {
    const { t, me } = this.app;
    const { set } = this;
    const reason = this.mine ? null : t('rights.notYours');
    const modes = h('div', { class: 'bp-rights-modes', role: 'radiogroup', 'aria-label': t('rights.title') }, Object.keys(MODES).map(m => {
      const box = h('input', { type: 'radio', name: 'bp-rights-mode', value: m, checked: set.mode === m, disabled: Boolean(reason), on: { change: () => { set.mode = m; this.draw(); this.win.body.querySelector(`[value="${m}"]`)?.focus(); } } });
      return h('label', { class: 'bp-check' }, box, h('span', null, t(`rights.${m}`), h('small', null, t(`rights.${m}.why`))));
    }));
    const people = set.people.map(p => h('div', { class: 'bp-row bp-rights-person' }, h('span', { class: 'bp-rights-mail', title: p.email }, p.email),
      select(['read', 'write'].map(r => ({ value: r, label: t(`rights.can.${r}`) })), p.right, v => { p.right = v; }, { disabled: Boolean(reason), 'aria-label': t('rights.of', { name: p.email }) }),
      button({ icon: 'close', label: t('rights.drop', { name: p.email }), reason, run: () => { set.people = set.people.filter(x => x !== p); this.draw(); } })));
    const known = h('datalist', { id: 'bp-rights-known' });
    this.input = h('input', { class: 'bp-input', type: 'email', list: 'bp-rights-known', placeholder: t('rights.mail'), 'aria-label': t('rights.mail'), disabled: Boolean(reason), on: { keydown: e => { if (e.key === 'Enter') { e.preventDefault(); this.add(); } } } });
    if (!reason) this.suggest(known);
    const owner = me.access === 'owners';
    return [t('rights.save'), reason ?? (set.mode ? null : t('rights.byHand')), [
      reason && h('p', null, reason), !set.mode && h('p', null, t('rights.byHand')), modes,
      field(t('rights.people'), h('div', { class: 'bp-row' }, this.input, known, button({ id: 'rights-add', icon: 'plus', text: t('rights.add'), reason, run: () => this.add() }))),
      ...people, h('p', { class: 'bp-muted' }, set.author ? t('rights.author', { name: set.author }) : t('rights.noAuthor'), ' ', t('rights.limits')),
      owner && !this.state.closed && h('p', { class: 'bp-muted' }, t('rights.open')),
      owner && h('div', { class: 'bp-row' }, button({ id: 'rights-remove', icon: 'trash', text: t('rights.remove'), kind: 'quiet', run: () => this.remove() }))]];
  }
  async suggest(list) {
    const { app } = this;
    const mails = new Set([...app.live.peers.map(p => p.email), ...(await peopleOf(app)).map(p => p.email), ...this.state.boards.flatMap(b => this.rights.of(b.id).people.map(p => p.email))].map(emailOf).filter(Boolean));
    for (const p of this.set.people) mails.delete(p.email);
    list.replaceChildren(...[...mails].sort().map(value => h('option', { value })));
  }
  // Faux si le champ porte autre chose qu'une adresse : on ne l'oublie pas sans le dire.
  add() {
    const typed = this.input.value.trim();
    if (!typed) { this.input.focus(); return true; }
    const email = emailOf(typed);
    if (!email) { say(this.app.t('rights.badMail'), { bad: true }); this.input.focus(); return false; }
    if (!this.set.people.some(p => p.email === email)) this.set.people.push({ email, right: 'write' });
    this.draw();
    this.input.focus();
    return true;
  }
  async go() {
    const { app } = this;
    if (this.busy) return;
    this.busy = true;
    try { await (this.state.state === 'on' ? this.save() : this.pose()); } catch (error) { app.failed(error, false); } finally { this.busy = false; }
  }
  async save() {
    if (!this.add()) return;
    await this.rights.save(this.app.board.id, this.set);
    this.win.hide();
    say(this.app.t('rights.saved'));
  }
  async pose() {
    const { app } = this;
    if (app.autosave.dirty && !(await app.autosave.flush())) return; // Grist recharge la page : rien ne doit rester à écrire
    await this.rights.pose(this.structure);
    await this.again('rights.posed');
  }
  async remove() {
    const { app } = this;
    const { t } = app;
    if (!(await Dialogs.confirm({ title: t('rights.remove'), message: t('rights.removeWhy'), confirmLabel: t('rights.removeOk'), danger: true }))) return;
    try { if (app.autosave.dirty && !(await app.autosave.flush())) return; await this.rights.remove(); await this.again('rights.removed'); } catch (error) { app.failed(error, false); }
  }
  // Grist recharge la page quand les règles changent ; en attendant, l'app se remet d'accord avec le document.
  async again(key) { this.win.hide(); say(this.app.t(key)); await this.app.readModel(); await this.app.live.start(this.app.board.id); }
}
