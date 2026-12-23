// Animer une réunion : lancer un sondage ou un quiz posé sur le tableau, y répondre, le terminer, en reprendre les réponses. Une réponse part tout de suite dans `Board_Answers`.
import { h } from '../../kit/js/dom.js';
import { Dialogs } from '../../kit/js/dialogs.js';
import { ModalBase } from '../../kit/js/modal-base.js';
import { ownedBy, TABLES } from '../core/rows.js';
import { normalize } from '../core/model.js';
import { boxOf, intersects } from '../core/geometry.js';
import { answerText, cleanValue, defOf, isChoice, isWritten, latest, nextRun, phaseOf, rankingOf, runKey, runOf, viewOf } from '../core/activity.js';
import { missingTables } from '../grist/port.js';
import { ActivityForm } from './activity-form.js';
import { ActivityView } from './activity-view.js';
import { say } from './widgets.js';

const FRESH = 10; // secondes : un lancement plus récent que cela vient d'avoir lieu
export class Activities {
  constructor(app) {
    Object.assign(this, { app, board: null, seen: new Map(), pending: new Map(), sending: null, phases: '' });
    this.painter = new ActivityView(app, this);
    app.on('extras', () => this.observe());
    setInterval(() => this.tick(), 500);
  }
  get settings() { return this.app.board?.settings ?? {}; }
  get me() { return this.app.workshop.voter; }
  list() { return this.app.store.list().filter(el => el.type === 'activity'); }

  // ---------- état ----------
  // Les réponses connues, et la mienne tant qu'elle voyage vers Grist.
  rows() { return [...(this.app.sync.answers ?? []), ...this.pending.values()]; }
  elapsed(key, run) { const start = this.seen.get(`${key}:${run.round}`); return start === undefined ? 0 : (Date.now() - start) / 1000; }
  state(el) {
    const def = defOf(el);
    const run = runOf(this.settings, el.key);
    const elapsed = run ? this.elapsed(el.key, run) : 0;
    return { key: el.key, def, run, elapsed, phase: def ? phaseOf(def, run, elapsed) : 'draft' };
  }
  view(el) {
    const s = this.state(el);
    if (!s.def) return null;
    const ranking = s.def.kind === 'ranking' ? rankingOf(this.list().map(o => this.state(o)), this.rows()) : undefined;
    return viewOf(el, { run: s.run, phase: s.phase, rows: this.rows(), me: this.me, ranking });
  }
  // Ce que l'export dessine.
  sketch(el) { const view = this.view(el); return view && { view, labels: { kind: this.app.t(`activity.${view.kind}`), status: this.painter.status(view) } }; }
  asText(el) { const def = defOf(el); return [el.text, ...(def?.options ?? []).map(o => `– ${o.text}`)].filter(Boolean).join('\n'); }

  // Après chaque relecture : l'heure à laquelle ce poste a vu chaque lancement (son horloge peut différer de celle des autres), et l'annonce de ce qui vient de commencer.
  observe() {
    const { app } = this;
    const fresh = this.board !== app.board;
    if (fresh) { this.board = app.board; this.seen.clear(); this.pending.clear(); this.drawn = this.settings.draw?.id; }
    const now = Date.now();
    for (const el of this.list()) {
      const run = runOf(this.settings, el.key);
      const id = run && `${el.key}:${run.round}`;
      if (!run || this.seen.has(id)) continue;
      const age = now / 1000 - run.at;
      this.seen.set(id, fresh && age > FRESH ? run.at * 1000 : now);
      if (!fresh && run.open && this.mine !== id && !intersects(app.camera.view(), boxOf(el))) say(app.t('activity.launched', { title: app.titleOf(el) }), { action: { label: app.t('call.go'), run: () => app.fit([el]) } });
    }
    const { draw } = this.settings;
    if (draw?.id && draw.id !== this.drawn) { this.drawn = draw.id; app.overlay.burst('🎉', app.camera.center); say(app.t('draw.done', { name: String(draw.name ?? '?') }), { sticky: true }); }
  }
  tick() {
    const { app } = this;
    if (app.mode === 'home' || !app.board) return;
    const states = this.list().map(el => this.state(el));
    const phases = states.map(s => `${s.key}${s.phase}`).join();
    if (phases !== this.phases) { this.phases = phases; this.redraw(); }
    for (const s of states) if (s.phase === 'open' && s.def.secs) for (const node of [app.renderer.node(s.key), app.player?.live.get(s.key)]) this.painter.clock(node, s);
  }
  redraw() { for (const el of this.list()) this.app.renderer.draw(el.key); }

  // ---------- animer ----------
  // La table des réponses : absente des documents d'avant, créée une fois, avec l'accord de la personne.
  async ensureTable() {
    const { app } = this;
    if (app.sync.answering) return true;
    try {
      await app.readModel();
      const missing = missingTables(app.model).map(a => a[1]);
      if (missing.length) {
        if (!(await Dialogs.confirm({ title: app.t('tables.title'), message: app.t('activity.tableWhy', { names: missing.join(', ') }), confirmLabel: app.t('tables.ok') }))) return false;
        await app.port.createTables(app.model);
        await app.readModel();
      }
      app.sync.answering = true;
      return true;
    } catch (error) { app.failed(error, false); return false; }
  }
  async launch(key) {
    const { app } = this;
    const { t } = app;
    const el = app.store.get(key);
    if (app.readOnly) { say(t('state.readOnlyWhy')); return; }
    if (!el || this.launching) return;
    this.launching = true;
    try {
      const view = this.view(el);
      if (view.phase === 'closed' && view.total && !(await Dialogs.confirm({ title: t('activity.again'), message: t('activity.againWhy'), confirmLabel: t('activity.again') }))) return;
      if (!(await this.ensureTable())) return;
      const run = nextRun(runOf(this.settings, key), Math.floor(Date.now() / 1000));
      this.mine = `${key}:${run.round}`;
      await app.workshop.save({ [runKey(key)]: run });
    } finally { this.launching = false; }
  }
  async end(key) { const run = runOf(this.settings, key); if (run) await this.app.workshop.save({ [runKey(key)]: { ...run, open: false } }); }
  // Oublie toutes les réponses d'une activité, qui redevient neuve.
  async clear(key) {
    const ids = this.app.sync.answers.filter(r => r.Element === key).map(r => r.id);
    await this.app.workshop.save({ [runKey(key)]: null }, ids.length ? [['BulkRemoveRecord', TABLES.answers, ids]] : []);
    for (const id of [...this.seen.keys()]) if (id.startsWith(`${key}:`)) this.seen.delete(id);
  }
  drawPerson() {
    const { app } = this;
    const names = [app.me.name, ...app.live.peers.map(p => p.name)].filter(Boolean);
    const name = names[Math.floor(Math.random() * names.length)];
    return app.workshop.save({ draw: { id: `${Date.now()}`, name } });
  }

  // ---------- répondre ----------
  // Ma réponse complète à une activité ; elle se voit tout de suite et part dans l'ordre des clics.
  answer(key, value) {
    const { app } = this;
    const el = app.store.get(key);
    const s = el && this.state(el);
    if (app.readOnly) { say(app.t('state.readOnlyWhy')); return; }
    if (s?.phase !== 'open') { say(app.t('activity.over')); return; }
    const clean = cleanValue(s.def, value);
    const old = this.pending.get(key) ?? latest(s.def, app.sync.answers, key, s.run.round).get(this.me)?.row;
    this.pending.set(key, { id: 0, Element: key, Round: s.run.round, Voter: this.me, Name: app.me.name, Value: JSON.stringify(clean), Answer: answerText(s.def, clean), Elapsed: old?.Elapsed ?? Math.round(s.elapsed * 10) / 10 });
    app.renderer.draw(key);
    this.sending ??= this.#send().finally(() => { this.sending = null; });
  }
  async #send() {
    const { app } = this;
    const { board } = this;
    while (this.pending.size && app.board === board) {
      const [key, row] = this.pending.entries().next().value;
      const { id, ...values } = row;
      const known = app.sync.answers.filter(r => r.Element === key && r.Round === row.Round && r.Voter === row.Voter).at(-1);
      const cells = { ...values, AnsweredAt: Math.floor(Date.now() / 1000) };
      try { await app.sync.write([known ? ['UpdateRecord', TABLES.answers, known.id, cells] : ['AddRecord', TABLES.answers, null, { ...ownedBy(app.board), ...cells }]]); app.live.announce(); } catch (error) { app.failed(error); if (this.pending.get(key) === row) this.pending.delete(key); }
      if (this.pending.get(key) === row) this.pending.delete(key);
      app.renderer.draw(key);
    }
  }

  // ---------- poser, modifier, reprendre ----------
  create(draft = null) {
    if (this.app.readOnly) { say(this.app.t('state.readOnlyWhy')); return; }
    this.form ??= new ActivityForm(this.app);
    this.form.open(null, draft);
  }
  edit(el) { if (!this.app.canEdit() || el.style.locked) { this.results(el.key); return; } if (!defOf(el)) return; this.form ??= new ActivityForm(this.app); this.form.open(el); }
  // Des notes choisies deviennent les réponses d'un sondage.
  fromNotes(notes) { this.create({ kind: 'poll', options: notes.map(n => n.text.replace(/\s+/g, ' ').trim()) }); }
  // Les réponses écrites deviennent des notes, à droite de l'activité : on peut alors les trier, les grouper, en faire des tâches.
  toNotes(key) {
    const { app } = this;
    const el = app.store.get(key);
    const view = this.view(el);
    const items = view.shown ? view.words?.map(w => ({ text: w.n > 1 ? `${w.text} (${w.n})` : w.text, by: '' })) ?? view.entries?.map(e => ({ text: e.text, by: e.name })) ?? [] : [];
    if (!items.length) { say(app.t(view.shown ? 'activity.none' : 'activity.hidden')); return; }
    const cols = Math.ceil(Math.sqrt(items.length));
    const across = cols * 180 - 20;
    const down = Math.ceil(items.length / cols) * 180 - 20;
    app.commands.drop(items.map((it, i) => normalize({ type: 'note', x: (i % cols) * 180, y: Math.floor(i / cols) * 180, w: 160, h: 160, color: el.color === 'gray' ? 'yellow' : el.color, ...it })), { x: el.x + el.w + 40 + across / 2, y: el.y + down / 2 });
  }
  // Toutes les réponses, dans une fenêtre.
  results(key) {
    const { app } = this;
    const { t } = app;
    const el = app.store.get(key);
    const view = el && this.view(el);
    if (!view) return;
    if (!this.window) { this.window = ModalBase.create({ id: 'bp-answers', titleId: 'bp-answers-title' }); this.window.buttons = this.window.addButtons('pp-modal-danger'); }
    const { window: win } = this;
    const { first, cancel, ok } = win.buttons;
    win.title.textContent = app.titleOf(el);
    const bar = (label, n, part) => h('li', null, h('div', { class: 'bp-results-line' }, h('span', { class: 'bp-results-text' }, label), h('span', { class: 'bp-results-bar', vars: { '--part': part } }), h('b', null, String(n))));
    const bars = view.rows?.map(r => bar(r.text, r.n, r.part)) ?? view.words?.map(w => bar(w.text, w.n, w.n / view.words[0].n));
    const body = view.kind === 'ranking' ? view.ranking.list.map(p => bar(`${p.rank}. ${p.name || '?'}`, p.points, p.points / Math.max(1, view.ranking.list[0].points))) : bars ?? view.entries.map(e => h('li', null, e.name ? `${e.name} : ${e.text}` : e.text));
    const filled = view.kind === 'ranking' ? body.length : view.total;
    win.body.replaceChildren(h('p', { class: 'bp-muted' }, this.painter.status(view)), !view.shown && view.kind !== 'ranking' ? h('p', null, t(view.phase === 'draft' ? 'activity.draftWhy' : 'activity.hidden')) : filled ? h('ol', { class: `bp-results${view.entries ? ' bp-results-plain' : ''}` }, body) : h('p', null, t('activity.none')),
      view.shown && view.voters?.length && (isChoice(view.kind) || view.kind === 'scale') ? h('dl', { class: 'bp-fields' }, view.voters.map(v => h('div', null, h('dt', null, v.name || '?'), h('dd', null, v.text)))) : '');
    first.textContent = t('activity.clear');
    first.hidden = app.readOnly || !this.app.sync.answers.some(r => r.Element === key);
    first.onclick = async () => { win.hide(); if (await Dialogs.confirm({ title: t('activity.clear'), message: t('activity.clearWhy'), confirmLabel: t('activity.clear'), danger: true })) await this.clear(key); };
    cancel.hidden = !(isWritten(view.kind) && view.total && view.shown && app.canEdit());
    cancel.textContent = t('activity.toNotes');
    cancel.onclick = () => { win.hide(); this.toNotes(key); };
    ok.textContent = t('common.close');
    ok.onclick = () => win.hide();
    win.show(ok);
  }
}
