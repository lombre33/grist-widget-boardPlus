// Lire, poser, changer et retirer les droits par tableau dans le document. Ce qui se calcule est dans js/core/rights.js. Les tables des règles ne se nomment qu'ici, et jamais dans la suite.
import { plan, readRights, rightsState, unplan, writeRights } from '../core/rights.js';
import { TABLES } from '../core/rows.js';
import { missingTables } from './port.js';

export class Rights {
  constructor(port) { this.port = port; }
  async read() {
    const [model, resources, rules, boards] = await Promise.all([this.port.model(), this.port.rows('_grist_ACLResources'), this.port.rows('_grist_ACLRules'), this.port.rows(TABLES.boards)]);
    this.now = { model, resources, rules, boards };
    return { ...rightsState(this.now), missing: missingTables(model).map(a => a[1]), boards };
  }
  // Relu juste avant d'écrire : les identifiants choisis doivent être libres, et une autre personne a pu changer les règles. Les tables facultatives d'abord : créées plus tard, elles naîtraient sans règle.
  async pose(structure) {
    if ((await this.read()).missing.length) { await this.port.createTables(this.now.model); await this.read(); }
    await this.port.apply(plan(this.now, { structure }).actions);
  }
  async remove() { await this.read(); const { actions } = unplan(this.now); if (actions.length) await this.port.apply(actions); }
  // { mode, people, author } d'un tableau ; null s'il n'est plus là.
  of(id) { const row = this.now.boards.find(b => b.id === id); return row ? readRights(row) : null; }
  save(id, rights) { return this.port.apply([['UpdateRecord', TABLES.boards, id, writeRights(rights)]]); }
}
