// Fabriquer un fichier d'un tableau pour l'explorateur de la suite (« Télécharger », contrats 5.4, point 29) : GFS démarre l'app dans un cadre caché et demande un tableau par son numéro de ligne.
// Rien n'est écrit dans le document et personne n'y apparaît : l'app passe en lecture seule, sans présence, sans toucher au « dernier tableau ouvert ».
const refusal = (code, text) => Object.assign(new Error(text), { code });
const FORMATS = { json: files => files.boardFile(files.scene()), pdf: files => files.pdf(files.seen()) };

export class Maker {
  constructor(app) { this.app = app; this.line = Promise.resolve(); this.started = new Promise(resolve => { this.start = resolve; }); }
  // La demande de GFS -> { fichier }. L'une après l'autre : elles partagent le même tableau ouvert.
  make({ de, modele, format }) {
    const { app } = this;
    if (de.app !== 'gfs' || !Object.hasOwn(FORMATS, format)) throw refusal('GFS_REFUSE', app.t('export.other'));
    app.quiet = true;
    const run = this.line.then(() => this.#make(modele, format));
    this.line = run.catch(() => {});
    return run;
  }
  async #make(id, format) {
    const { app } = this;
    const { t, files } = app;
    await this.started;
    if (app.failure) throw refusal('GFS_ACCES', t(app.failure.denied ? 'state.denied' : 'save.failed'));
    await app.leave();
    app.setReadOnly(true);
    await app.readModel();
    const board = app.hasTables && (await app.listing.list()).find(b => String(b.id) === String(id));
    if (!board) throw refusal('GFS_INTROUVABLE', t('board.gone'));
    await app.sync.open(board, app.model, { mend: false });
    app.board = board;
    app.emit('extras');
    if (format === 'pdf' && !files.seen().length) throw refusal('GFS_ECHEC', t('export.empty'));
    await Promise.all([app.cards.refresh(true), app.apps.refresh(true)]);
    await app.faces.learn();
    await app.faces.ready(files.seen());
    return { fichier: await FORMATS[format](files) };
  }
}
