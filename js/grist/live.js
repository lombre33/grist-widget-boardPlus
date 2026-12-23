// Travailler à plusieurs sans serveur : une ligne par personne présente dans `Board_Live` (curseur, sélection, vue, numéro de version). On relit cette petite table souvent, et les
// éléments seulement quand quelqu'un annonce avoir écrit. Seule, une personne ne lit que de loin en loin et n'écrit qu'un battement : l'historique du document reste léger.
import { TABLES } from '../core/rows.js';
import { colorFor } from '../core/palette.js';
import { newKey } from '../core/model.js';

export const PACE = Object.freeze({ busy: 220, crowd: 15, say: 400, alone: 3000, beat: 15000, gone: 40000, sweep: 120000, background: 10000 });
const parse = text => { try { return JSON.parse(text) || {}; } catch (error) { return {}; } };

// Les personnes présentes d'après les lignes : une ligne vit tant que son numéro `Seq` bouge. `memory` : Map client -> { seq, at } (à notre horloge : celles des autres postes ne comptent pas).
export function peersOf(rows, boardId, me, memory, now) {
  const peers = [];
  for (const r of rows) {
    if (!r.Client || r.Client === me) continue;
    const known = memory.get(r.Client);
    if (!known) memory.set(r.Client, { seq: r.Seq, at: Math.abs(now / 1000 - (r.SeenAt || 0)) < PACE.gone / 1000 ? now : -Infinity });
    else if (known.seq !== r.Seq) memory.set(r.Client, { seq: r.Seq, at: now });
    if (r.Board !== boardId || now - memory.get(r.Client).at > PACE.gone) continue;
    const state = parse(r.State);
    peers.push({ client: r.Client, name: r.Name || '?', email: r.Email || '', color: colorFor(r.Client), cursor: state.c ?? null, sel: Array.isArray(state.s) ? state.s : [], view: state.v ?? null, rev: state.r ?? 0, react: state.e ?? null, call: state.k ?? null });
  }
  return peers;
}

export class Live {
  constructor({ port, sync, me, state, onPeers, onIdentity, onDenied }) {
    Object.assign(this, { port, sync, me, state, onPeers, onIdentity, onDenied });
    this.client = newKey();
    this.peers = [];
    this.rev = 0;
    this.seq = 0;
    this.row = null;
    this.timer = null;
    this.run = 0;
  }
  async start(boardId) {
    await this.stop();
    const run = ++this.run;
    this.board = boardId;
    this.memory = new Map();
    this.seen = new Map();
    this.sent = '';
    this.wroteAt = 0;
    this.pulledAt = Date.now();
    try {
      const [id] = await this.port.apply([['AddRecord', TABLES.live, null, { Board: boardId, Client: this.client, Seq: 0, SeenAt: Math.floor(Date.now() / 1000), State: '{}', ...(this.me.name && (this.port.hosted || this.port.demo) ? { Name: this.me.name, Email: this.me.email ?? '' } : {}) }]]);
      if (run !== this.run) { this.port.apply([['RemoveRecord', TABLES.live, id]]).catch(() => {}); return; }
      this.row = id;
      await this.#hello(id);
    } catch (error) { this.row = null; this.onDenied(error); }
    this.#next(run, 200);
  }
  // Notre ligne relue une fois : hors de GFS, Grist y a écrit le nom de la personne. Les lignes abandonnées (un onglet fermé sans prévenir) se retirent au passage.
  async #hello(id) {
    const rows = await this.port.rows(TABLES.live);
    const mine = rows.find(r => r.id === id);
    if (mine?.Name || mine?.Email) this.onIdentity({ name: mine.Name || mine.Email, email: mine.Email || '', access: mine.Access || null });
    else await this.port.apply([['UpdateRecord', TABLES.live, id, { Name: this.me.name }]]);
    const limit = Date.now() / 1000 - PACE.sweep / 1000;
    const stale = rows.filter(r => r.id !== id && (r.SeenAt || 0) < limit).map(r => r.id);
    if (stale.length) await this.port.apply([['BulkRemoveRecord', TABLES.live, stale]]).catch(() => {});
  }
  #next(run, ms) { if (run === this.run) this.timer = setTimeout(() => this.#tick(run), ms); }
  async #tick(run) {
    if (run !== this.run) return;
    try { if (!document.hidden) await this.#beat(); } catch (error) { /* une relecture manquée : la suivante arrive */ }
    this.#next(run, this.peers.length ? PACE.busy + PACE.crowd * this.peers.length : PACE.alone);
  }
  async #beat() {
    const now = Date.now();
    const peers = peersOf(await this.port.rows(TABLES.live), this.board, this.client, this.memory, now);
    const news = peers.some(p => this.seen.has(p.client) ? this.seen.get(p.client) !== p.rev : p.rev > 0);
    this.seen = new Map(peers.map(p => [p.client, p.rev]));
    this.peers = peers;
    this.onPeers(peers);
    const pause = Math.max(PACE.background, this.sync.cost * 20);
    if (news || now - this.pulledAt > pause) { this.pulledAt = now; await this.sync.pull(); }
    await this.#say(now);
  }
  async #say(now) {
    if (this.row === null) return;
    const text = JSON.stringify({ ...this.state(), r: this.rev });
    const due = now - this.wroteAt > PACE.beat;
    if (!due && (!this.peers.length || text === this.sent)) return;
    if (!due && now - this.wroteAt < PACE.say) return; // un curseur qui bouge ne remplit pas l'historique du document
    await this.port.apply([this.#line(now)]);
  }
  // Nous venons d'écrire des éléments : les autres le sauront à leur prochaine lecture.
  announce() { this.rev++; }
  // La même annonce, à joindre à l'écriture elle-même ; null quand il n'y a personne à prévenir.
  stamp() {
    if (this.row === null || !this.peers.length) { this.rev++; return null; }
    this.rev++;
    return this.#line(Date.now());
  }
  #line(now) {
    this.sent = JSON.stringify({ ...this.state(), r: this.rev });
    this.wroteAt = now;
    return ['UpdateRecord', TABLES.live, this.row, { State: this.sent, Seq: ++this.seq, SeenAt: Math.floor(now / 1000) }];
  }
  async stop() {
    this.run++;
    clearTimeout(this.timer);
    const id = this.row;
    this.row = null;
    if (this.peers.length) { this.peers = []; this.onPeers([]); }
    if (id !== null) await this.port.apply([['RemoveRecord', TABLES.live, id]]).catch(() => {});
  }
}
