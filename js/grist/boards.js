// Les tableaux du document : une ligne de `Board_Boards` chacun. Créer, renommer, dupliquer, supprimer.
import { BOARD_TYPE, fromRow, isOf, OPTIONAL, parseSettings, pushPlan, TABLES } from '../core/rows.js';
import { cloneAll, newKey } from '../core/model.js';
import { provisionalName } from '../../kit/js/autosave.js';

const now = () => Math.floor(Date.now() / 1000);
export const boardOf = r => ({ id: r.id, key: r.Key || '', name: r.Name || '', type: r.BoardType || BOARD_TYPE, modifiedAt: r.ModifiedAt, modifiedBy: r.ModifiedBy || '', settings: parseSettings(r.Settings), rights: Array.isArray(r.Writers) || Array.isArray(r.Readers) || r.CreatedBy ? { Readers: r.Readers ?? ['L'], Writers: r.Writers ?? ['L'] } : null });

export class Boards {
  constructor(port, author) { this.port = port; this.author = author; }
  async list() { return (await this.port.rows(TABLES.boards)).map(boardOf).sort((a, b) => (b.modifiedAt || 0) - (a.modifiedAt || 0)); }
  // Les éléments de chaque tableau, pour les vignettes de l'accueil : une seule lecture pour tous.
  async contents(boards) {
    const rows = await this.port.rows(TABLES.elements);
    const byId = new Map(boards.map(b => [b.id, []]));
    const byKey = new Map(boards.filter(b => b.key).map(b => [b.key, b.id]));
    for (const r of rows) (byId.get(r.Board) ?? (r.Board ? null : byId.get(byKey.get(r.BoardKey))))?.push(fromRow(r));
    return byId;
  }
  async #add(name, settings = {}, rights = null) {
    const free = provisionalName((await this.list()).map(b => b.name), name);
    const key = newKey();
    const [id] = await this.port.apply([['AddRecord', TABLES.boards, null, { Name: free, Key: key, BoardType: BOARD_TYPE, ModifiedAt: now(), ModifiedBy: this.author(), Settings: JSON.stringify(settings), ...rights }]]);
    return { id, key, name: free, type: BOARD_TYPE, settings };
  }
  async create(name, elements = []) {
    const board = await this.#add(name);
    if (elements.length) await this.port.apply(pushPlan(new Map(), elements, board).actions);
    return board;
  }
  rename(id, name) { return this.port.apply([['UpdateRecord', TABLES.boards, id, { Name: name, ModifiedAt: now(), ModifiedBy: this.author() }]]); }
  async duplicate(source, name) {
    const rows = (await this.port.rows(TABLES.elements)).filter(r => isOf(r, source));
    const images = (await this.port.rows(TABLES.images)).filter(r => isOf(r, source));
    const { timer, vote, draw, ...rest } = source.settings;
    const settings = Object.fromEntries(Object.entries(rest).filter(([k]) => !k.startsWith('act:'))); // les copies des sondages repartent de zéro
    const board = await this.#add(name, settings, source.rights); // la copie n'est pas plus ouverte que l'original
    const copies = cloneAll(rows.map(fromRow));
    if (copies.length) await this.port.apply(pushPlan(new Map(), copies, board).actions);
    if (images.length) await this.port.apply([['BulkAddRecord', TABLES.images, images.map(() => null), { Board: images.map(() => board.id), BoardKey: images.map(() => board.key), Key: images.map(r => r.Key), Name: images.map(r => r.Name), Data: images.map(r => r.Data) }]]);
    return board;
  }
  // Supprime le tableau et tout ce qui en dépend, en un seul lot (Grist sait l'annuler d'un geste dans l'historique du document).
  async remove(id) {
    const actions = [];
    for (const table of [TABLES.elements, TABLES.images, TABLES.comments, TABLES.votes, TABLES.live, TABLES.answers, TABLES.versions]) {
      const ids = (await this.port.rows(table).catch(error => { if (OPTIONAL.includes(table)) return []; throw error; })).filter(r => r.Board === id).map(r => r.id);
      if (ids.length) actions.push(['BulkRemoveRecord', table, ids]);
    }
    await this.port.apply([...actions, ['RemoveRecord', TABLES.boards, id]]);
  }
}
