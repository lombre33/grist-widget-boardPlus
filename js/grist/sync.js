// Le tableau ouvert et Grist : lire, écrire ce qui a changé, reprendre ce que les autres ont fait. Une seule opération à la fois : une lecture n'est jamais comparée à un état qu'une
// écriture est en train de changer. La fusion se fait élément par élément et champ par champ (js/core/rows.js) : deux personnes sur deux notes ne se gênent jamais.
import { same } from '../core/model.js';
import { isOf, ownedBy, parseSettings, pullPlan, pushPlan, TABLES } from '../core/rows.js';

export class BoardSync {
  constructor(port, store) {
    this.port = port;
    this.store = store;
    this.base = new Map();
    this.board = null;
    this.columns = null;
    this.images = new Map();
    this.comments = [];
    this.votes = [];
    this.answers = [];
    this.answering = false; // la table des réponses existe-t-elle ? (elle est plus récente que les autres)
    this.onExtras = () => {};
    this.held = () => false; // un élément en plein geste : la relecture le laisse tranquille
    this.kept = () => false; // un élément où l'on écrit : la relecture le met à jour, mais ne le retire pas
    this.stamp = () => null; // l'annonce aux autres, envoyée avec l'écriture : ils la voient un aller-retour plus tôt
    this.onOwed = () => {}; // la fusion a remis à l'écran ce que Grist n'a pas (encore) : à écrire
    this.cost = 0; // la durée de la dernière lecture (ms) : la cadence de fond s'y adapte
    this.last = Promise.resolve();
  }
  #queue(fn) { const run = this.last.then(fn, fn); this.last = run.catch(() => {}); return run; }
  #mine(rows) { return rows.filter(r => isOf(r, this.board)); }
  // Des lignes que Grist a détachées en retirant la ligne du tableau, remise depuis : on les rattache. Sans droit d'écrire, elles se lisent quand même.
  async #reattach() {
    const actions = [];
    for (const table of [TABLES.elements, TABLES.images, TABLES.comments, TABLES.votes, ...(this.answering ? [TABLES.answers] : [])]) {
      const ids = this.#mine(await this.port.rows(table)).filter(r => r.Board !== this.board.id).map(r => r.id);
      if (ids.length) actions.push(['BulkUpdateRecord', table, ids, { Board: ids.map(() => this.board.id) }]);
    }
    await this.port.apply(actions);
  }

  // Ouvre un tableau : { id, name, settings }.
  // `mend` : rattacher au passage les lignes que Grist a détachées (jamais quand on ne fait que lire pour un fichier).
  open(board, model, { mend = true } = {}) {
    return this.#queue(async () => {
      this.board = board;
      this.base = new Map();
      this.images = new Map();
      this.answers = [];
      this.answering = model.some(t => t.id === TABLES.answers);
      this.columns = new Set(model.find(t => t.id === TABLES.elements).columns.map(c => c.id));
      const rows = this.#mine(await this.port.rows(TABLES.elements));
      if (mend && rows.some(r => r.Board !== board.id)) await this.#reattach().catch(() => {});
      const list = pullPlan(this.base, rows, () => null).map(([, el]) => el);
      this.store.load(list);
      await this.#extras();
      await this.#loadImages();
    });
  }
  // Un tableau neuf dont la ligne vient d'être créée : ce qui est déjà à l'écran reste, et partira à la prochaine écriture.
  adopt(board, model) { this.board = board; this.answering = model.some(t => t.id === TABLES.answers); this.base = new Map(); this.columns = new Set(model.find(t => t.id === TABLES.elements).columns.map(c => c.id)); }
  // Un tableau pas encore créé : rien à lire.
  draft() { this.board = null; this.base = new Map(); this.images = new Map(); this.comments = []; this.votes = []; this.answers = []; }
  close() { this.board = null; this.base = new Map(); }

  push() {
    return this.#queue(async () => {
      if (!this.board) return false;
      const plan = pushPlan(this.base, this.store.list(), this.board, this.columns);
      if (!plan.actions.length) return false;
      const stamp = ['UpdateRecord', TABLES.boards, this.board.id, { ModifiedAt: Math.floor(Date.now() / 1000), ModifiedBy: this.author?.() ?? '' }];
      let answers;
      const news = this.stamp();
      try { answers = await this.port.apply([...plan.actions, stamp, ...(news ? [news] : [])]); } catch (error) {
        await this.#pull(true).catch(() => {}); // une ligne qu'une autre personne vient de retirer fait refuser tout le lot : on relit, l'essai suivant part d'un état juste
        throw error;
      }
      plan.commit(plan.actions[0][0] === 'BulkAddRecord' ? answers[0] : []);
      return true;
    });
  }
  pull() { return this.#queue(() => (this.board ? this.#pull() : null)); }
  async #pull(all = false) {
    const started = performance.now();
    const rows = this.#mine(await this.port.rows(TABLES.elements));
    this.cost = performance.now() - started;
    const changes = pullPlan(this.base, rows, key => this.store.get(key), key => !all && this.held(key), key => !all && (this.held(key) || this.kept(key)));
    this.store.applyRemote(changes);
    if (changes.some(([key, el]) => el && !same(el, this.base.get(key).el))) this.onOwed();
    await this.#extras();
    await this.#loadImages();
  }
  async #extras() {
    const [boards, comments, votes] = await Promise.all([this.port.rows(TABLES.boards), this.port.rows(TABLES.comments), this.port.rows(TABLES.votes)]);
    const row = boards.find(b => b.id === this.board.id);
    const answers = await this.#readAnswers(row);
    const before = JSON.stringify([this.board, this.comments, this.votes, this.answers]);
    if (row) { this.board.name = row.Name; this.board.settings = parseSettings(row.Settings); } else this.board.gone = true;
    this.comments = this.#mine(comments).sort((a, b) => a.id - b.id);
    this.votes = this.#mine(votes);
    this.answers = this.#mine(answers).sort((a, b) => a.id - b.id);
    if (JSON.stringify([this.board, this.comments, this.votes, this.answers]) !== before) this.onExtras();
  }
  // Les réponses aux sondages. Une autre personne a pu créer leur table depuis l'ouverture : une activité lancée le dit.
  async #readAnswers(row) {
    if (!this.answering && !Object.keys(parseSettings(row?.Settings)).some(k => k.startsWith('act:'))) return [];
    try { const rows = await this.port.rows(TABLES.answers); this.answering = true; return rows; } catch (error) { if (this.answering) throw error; return []; }
  }
  extras() { return this.#queue(() => (this.board ? this.#extras() : null)); }

  // Un changement hors des éléments (commentaire, vote, réglage du tableau) : écrit tout de suite, puis relu.
  write(actions) { return this.#queue(async () => { const r = await this.port.apply(actions); await this.#extras(); return r; }); }
  // Change des réglages partagés du tableau (fond, minuteur, vote) sans perdre ceux qu'une autre personne vient de poser.
  saveSettings(patch) {
    return this.#queue(async () => {
      await this.#extras();
      const settings = { ...this.board.settings, ...patch };
      for (const k of Object.keys(settings)) if (settings[k] === null) delete settings[k];
      await this.port.apply([['UpdateRecord', TABLES.boards, this.board.id, { Settings: JSON.stringify(settings) }]]);
      await this.#extras();
    });
  }

  // Les images ont leur table : la relecture des éléments ne les transporte pas à chaque fois.
  async #loadImages() {
    const missing = this.store.list().filter(el => el.style.image && !this.images.has(el.style.image));
    if (!missing.length) return;
    for (const r of await this.port.rows(TABLES.images)) if (/^data:image\/(png|jpeg|webp|gif);base64,/.test(r.Data ?? '')) this.images.set(r.Key, r.Data);
    for (const el of missing) if (!this.images.has(el.style.image)) this.images.set(el.style.image, null);
    this.onImages?.(missing.map(el => el.key));
  }
  addImages(list) {
    return this.#queue(async () => {
      for (const { key, name, data } of list) { await this.port.apply([['AddRecord', TABLES.images, null, { ...ownedBy(this.board), Key: key, Name: name ?? '', Data: data }]]); this.images.set(key, data); }
    });
  }
}
