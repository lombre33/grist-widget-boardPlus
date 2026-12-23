// La marque de l'organisation (une palette, deux polices) : une ligne de `Board_Brand`. La table n'est créée qu'au premier enregistrement, avec l'accord de la personne ; sans elle, tout le reste marche.
import { BRAND } from '../core/rows.js';
import { FONTS, hexOr } from '../core/design.js';

export const EMPTY = Object.freeze({ colors: [], heading: 'system', body: 'system' });
const font = v => (Object.hasOwn(FONTS, v) ? v : 'system');
export function brandOf(row) {
  let colors = [];
  try { colors = JSON.parse(row?.Colors || '[]'); } catch (error) { /* une cellule changée à la main : sans palette plutôt que sans marque */ }
  return { colors: (Array.isArray(colors) ? colors : []).map(c => hexOr(c)).filter(Boolean).slice(0, 12), heading: font(row?.HeadingFont), body: font(row?.BodyFont) };
}
export class BrandStore {
  constructor(port) { this.port = port; this.value = { ...EMPTY }; this.row = null; }
  exists(model) { return Boolean(model?.some(t => t.id === BRAND.id)); }
  async load(model) {
    if (!this.exists(model)) { this.row = null; return this.value; }
    const [row] = await this.port.rows(BRAND.id);
    this.row = row?.id ?? null;
    this.value = brandOf(row);
    return this.value;
  }
  create() { return this.port.apply([['AddTable', BRAND.id, BRAND.columns.map(c => ({ ...c, label: c.id, isFormula: false }))]]); }
  async save(value) {
    const cells = { Colors: JSON.stringify(value.colors), HeadingFont: value.heading, BodyFont: value.body };
    if (this.row) await this.port.apply([['UpdateRecord', BRAND.id, this.row, cells]]);
    else [this.row] = await this.port.apply([['AddRecord', BRAND.id, null, cells]]);
    this.value = { ...value };
  }
}
