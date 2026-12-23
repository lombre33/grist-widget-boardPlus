// Point d'entrée : le relais des appels bloqués d'abord, puis le thème et la langue (sinon la page bascule sous les yeux), le lien avec la suite, et le port de données : Grist, ou la démonstration.
import '../kit/js/violations-start.js';
import { Marque } from '../kit/js/marque.js';
import { Theme } from '../kit/js/theme.js';
import { I18n } from '../kit/js/i18n.js';
import { GfsLink } from '../kit/js/gfs-link.js';
import { Ambiance } from '../kit/js/ambiance.js';
import { Correcteurs } from '../kit/js/correcteurs.js';
import { TEXTS } from './texts.js';
import { App } from './app.js';
import { startTips } from './ui/tips.js';
import { Maker } from './ui/making.js';
import { TEMPLATES } from './core/templates.js';
import { createGristPort } from './grist/port.js';
import { demoPort, demoStart } from './demo.js';

Marque.start();
Theme.init({ storageKey: 'boardplus_theme' });
I18n.add(TEXTS);
I18n.init({ storageKey: 'boardplus_lang' });
GfsLink.onLanguage(language => I18n.setLanguage(language));
Ambiance.start();
Correcteurs.start();
startTips();

// Ouverte hors de Grist, la page montre une démonstration en mémoire : rien n'y est gardé, et elle le dit.
const inGrist = typeof window.grist === 'object' && window.parent !== window;

// Ce que la suite demande d'ouvrir : un fichier, un import, un modèle, le tableau d'avant un rechargement, un tableau neuf ; rien de tout cela : la liste.
async function openRequest(app, request) {
  if (!request) return false;
  if (request.fichier) return app.openId(request.fichier.id);
  if (request.importation) return app.files.importBoard(request.importation.fichier);
  if (request.modele) return TEMPLATES.some(m => m.id === request.modele.id) && app.newBoard(request.modele.id);
  if (request.raison === 'rechargement') { const last = await app.lastBoard(); return last ? app.openId(last) : true; }
  return request.type || request.raison === 'nouveau' ? app.newBoard() : true;
}
function connect(app) {
  const identity = who => { if (who) { app.me.name = who.nom || who.email; app.me.email = who.email; } };
  identity(GfsLink.identity());
  GfsLink.onIdentity(identity);
  GfsLink.onOpen(request => openRequest(app, request));
  GfsLink.onClose(async () => { if (app.editing) app.editor.stop(); const saved = await app.autosave.flush() === true && await app.mayLeave(true); if (saved) await app.live.stop(); return saved; });
  GfsLink.onStay(() => { if (app.board?.id) app.live.start(app.board.id); return true; });
  const maker = new Maker(app);
  GfsLink.onFabriquer(request => maker.make(request));
  GfsLink.onDuplicate(async ({ fichier, nom }) => {
    const board = (await app.listing.list()).find(b => String(b.id) === String(fichier.id));
    if (!board) return { dit: I18n.t('board.gone') };
    const copy = await app.listing.duplicate(board, nom || board.name);
    return { id: copy.id, nom: copy.name };
  });
  return maker;
}
async function start() {
  await GfsLink.ready;
  if (inGrist) window.grist.ready({ requiredAccess: 'full' });
  const port = inGrist ? createGristPort(window.grist, { hosted: GfsLink.hosted }) : demoPort({ hosted: GfsLink.hosted });
  const app = new App(document.getElementById('board'), port);
  const maker = connect(app);
  if (!inGrist) { await demoStart(app); maker.start(); return; }
  await app.start();
  maker.start();
  if (app.quiet) return; // un cadre caché, là pour fabriquer un fichier : il n'ouvre rien de lui-même
  if (GfsLink.opening()) { await openRequest(app, GfsLink.opening()); return; }
  const pinned = port.setting('board_open');
  if (pinned && app.boards?.some(b => b.id === pinned)) await app.openId(pinned);
}
start();
