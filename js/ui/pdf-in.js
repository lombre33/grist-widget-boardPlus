// « Poser un PDF » : quelles pages, chacune dans un cadre ou non. Lire un PDF demande l'extension « Lecture de PDF », que la suite porte ; seule, l'app le dit et propose de coller des images.
import { h } from '../../kit/js/dom.js';
import { GfsLink } from '../../kit/js/gfs-link.js';
import { ModalBase } from '../../kit/js/modal-base.js';
import { newKey, normalize } from '../core/model.js';
import { layPages, MOST, pagesOf } from '../core/pages.js';
import { installButton, loadLibrary, reasonOf } from './extensions.js';
import { empty, field, grey, isGrey, say } from './widgets.js';

export const isPdf = file => file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
export class PdfWindow {
  // L'extension vient d'être ajoutée pendant que la fenêtre l'attendait : le même fichier s'ouvre.
  constructor(app) { this.app = app; GfsLink.onExtensions(() => { if (!this.wait || !this.win.isOpen() || reasonOf('pdf', app.t)) return; const { file, at } = this.wait; if (file) this.open(file, at); else { this.leave(); app.files.pick('pdf', at); } }); }
  build() {
    if (this.win) return;
    this.win = ModalBase.create({ id: 'bp-pdf', titleId: 'bp-pdf-title', onEscape: () => this.leave() });
    Object.assign(this, this.win.addButtons());
    this.cancel.addEventListener('click', () => this.leave());
    this.ok.addEventListener('click', () => this.go?.());
  }
  leave() { this.win.hide(); this.word?.(null); this.word = null; this.pdf?.close(); this.pdf = null; this.turn = null; }
  // Le mot de passe d'un PDF protégé, dans la même fenêtre ; null quand la personne renonce.
  ask(again) {
    const { t } = this.app;
    const input = h('input', { class: 'bp-input', type: 'password', autocomplete: 'off', 'aria-label': t('pdfin.word'), on: { keydown: e => { if (e.key === 'Enter') { e.preventDefault(); this.go(); } } } });
    this.win.body.replaceChildren(h('div', { class: 'bp-form' }, h('p', null, t(again ? 'pdfin.wordAgain' : 'pdfin.wordWhy', { name: this.name })), field(t('pdfin.word'), input)));
    grey(this.ok, null);
    input.focus();
    return new Promise(resolve => {
      this.word = resolve;
      this.go = () => { this.word = null; grey(this.ok, t('home.loading')); this.win.body.replaceChildren(h('div', { class: 'bp-wait', role: 'status' }, t('home.loading'))); resolve(input.value); };
    });
  }
  async open(file, at = null) {
    const { app } = this;
    const { t } = app;
    this.build();
    this.at = at;
    this.wait = null;
    this.name = file?.name.replace(/\.pdf$/i, '') ?? '';
    this.win.title.textContent = t('pdfin.title');
    this.cancel.textContent = t('common.cancel');
    this.ok.textContent = t('pdfin.do');
    this.ok.hidden = false;
    grey(this.ok, t('home.loading'));
    this.win.show();
    const why = reasonOf('pdf', t);
    if (why) { this.wait = { file, at }; this.ok.hidden = true; this.win.body.replaceChildren(empty('document', why, t('pdfin.instead'), installButton('pdf', t))); return; }
    this.win.body.replaceChildren(h('div', { class: 'bp-wait', role: 'status' }, t('home.loading')));
    const turn = this.turn = {};
    try {
      const [{ openPdf }, pdfjs] = await Promise.all([import('../../extensions/pdf/index.js'), loadLibrary('pdf')]);
      const pdf = await openPdf(pdfjs, file, again => this.ask(again));
      if (this.turn !== turn) { pdf.close(); return; }
      this.pdf = pdf;
    } catch (error) { if (this.turn !== turn) return; this.leave(); say(t(`pdfin.${error.reason ?? 'engine'}`, { name: file.name }), { bad: true }); return; }
    this.draw();
  }
  draw() {
    const { t } = this.app;
    const { count } = this.pdf;
    const told = h('p', { class: 'bp-muted', role: 'status' });
    this.range = h('input', { class: 'bp-input', type: 'text', value: count > MOST ? `1-${MOST}` : '', placeholder: `1-${count}`, 'aria-label': t('pdfin.pages'), on: { input: () => check(), keydown: e => { if (e.key === 'Enter' && !isGrey(this.ok)) { e.preventDefault(); this.go(); } } } });
    this.go = () => this.place();
    this.frames = h('input', { type: 'checkbox' });
    const check = () => {
      this.pages = pagesOf(this.range.value, count);
      const over = this.pages?.length > MOST;
      told.textContent = !this.pages ? t('pdfin.badPages', { n: count }) : over ? t('pdfin.tooMany', { n: MOST }) : t('pdfin.count', { n: this.pages.length });
      grey(this.ok, !this.pages || over ? told.textContent : null);
    };
    this.win.body.replaceChildren(h('div', { class: 'bp-form' }, h('p', null, t('pdfin.file', { name: this.name, n: count })), field(t('pdfin.pages'), this.range), told, h('label', { class: 'bp-check' }, this.frames, h('span', null, t('pdfin.frames')))));
    check();
    this.range.focus();
  }
  async place() {
    const { app, pdf, pages, name } = this;
    const { t } = app;
    const frames = this.frames.checked;
    grey(this.ok, t('home.loading'));
    const done = [];
    const told = h('div', { class: 'bp-wait', role: 'status' });
    this.win.body.replaceChildren(told);
    try {
      for (const n of pages) {
        told.textContent = t('pdfin.reading', { i: done.length + 1, n: pages.length });
        const { data, w, h: tall } = await pdf.page(n);
        if (this.pdf !== pdf) return; // la fenêtre s'est fermée : rien n'est posé
        done.push({ key: newKey(), frame: newKey(), image: newKey(), n, w, h: tall, data });
      }
      if (!app.board && !(await app.newBoard(null))) { this.leave(); return; }
      if (!(await app.files.store(done.map(p => ({ key: p.image, name: `${name} (${p.n})`, data: p.data }))))) { this.leave(); return; }
      this.leave();
      app.commands.drop(layPages(done, { name, frames, by: app.me.name }).map(normalize), this.at);
      app.fit(app.selected());
    } catch (error) { this.leave(); say(t('pdfin.unreadable', { name }), { bad: true }); }
  }
}
