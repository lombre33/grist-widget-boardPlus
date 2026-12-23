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
import { createGristPort } from './grist/port.js';
import { demoPort, demoStart } from './demo.js';

Marque.start();
Theme.init({ storageKey: 'boardplus_theme' });
I18n.add(TEXTS);
I18n.init({ storageKey: 'boardplus_lang' });
GfsLink.onLanguage(language => I18n.setLanguage(language));
Ambiance.start();
Correcteurs.start();

// Ouverte hors de Grist, la page montre une démonstration en mémoire : rien n'y est gardé, et elle le dit.
const inGrist = typeof window.grist === 'object' && window.parent !== window;

async function openRequest(app, request) {
  if (!request) return false;
  if (request.fichier) return app.openId(request.fichier.id);
  return app.newBoard(request.modele?.id ?? null);
}
function connect(app) {
  const identity = who => { if (who) { app.me.name = who.nom || who.email; app.me.email = who.email; } };
  identity(GfsLink.identity());
  GfsLink.onIdentity(identity);
  GfsLink.onOpen(request => openRequest(app, request));
  GfsLink.onClose(async () => { if (app.editing) app.editor.stop(); const saved = await app.autosave.flush(); if (saved) await app.live.stop(); return saved === true; });
  GfsLink.onStay(() => { if (app.board?.id) app.live.start(app.board.id); return true; });
  GfsLink.onDuplicate(async ({ fichier, nom }) => {
    const board = (await app.listing.list()).find(b => String(b.id) === String(fichier.id));
    if (!board) return { dit: I18n.t('board.gone') };
    const copy = await app.listing.duplicate(board, nom || board.name);
    return { id: copy.id, nom: copy.name };
  });
}
async function start() {
  await GfsLink.ready;
  if (inGrist) window.grist.ready({ requiredAccess: 'full' });
  const port = inGrist ? createGristPort(window.grist, { hosted: GfsLink.hosted }) : demoPort();
  const app = new App(document.getElementById('board'), port);
  connect(app);
  if (!inGrist) { await demoStart(app); return; }
  await app.start();
  if (GfsLink.opening()) { await openRequest(app, GfsLink.opening()); return; }
  const pinned = port.setting('board_open');
  if (pinned && app.boards?.some(b => b.id === pinned)) await app.openId(pinned);
}
start();
