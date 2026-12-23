// Le modèle d'un élément du tableau, sans DOM ni Grist. Un élément est un objet plat :
//   { key, type, x, y, w, h, rot, z, group, text, color, style, from, to, link, by }
// `style` et `link` sont des objets dont les attributs inconnus sont gardés tels quels (règle 3 du guide des apps : préserver l'inconnu).
import { colorOr } from './palette.js';
import { mergeText } from './textmerge.js';

export const TYPES = Object.freeze(['note', 'text', 'shape', 'frame', 'pen', 'line', 'image', 'card', 'activity']);
export const SHAPES = Object.freeze(['rect', 'round', 'ellipse', 'diamond', 'triangle', 'parallelogram', 'hexagon', 'cylinder', 'arrow', 'star']);
export const FIELDS = Object.freeze(['type', 'x', 'y', 'w', 'h', 'rot', 'z', 'group', 'text', 'color', 'style', 'from', 'to', 'link', 'by']);
export const TEXT_MAX = 20000;

const DEFAULTS = {
  note: { w: 180, h: 180, color: 'yellow' }, text: { w: 280, h: 40, color: 'gray' }, shape: { w: 180, h: 110, color: 'gray' },
  frame: { w: 760, h: 500, color: 'gray' }, pen: { w: 1, h: 1, color: 'blue' }, line: { w: 0, h: 0, color: 'gray' },
  image: { w: 320, h: 240, color: 'gray' }, card: { w: 260, h: 124, color: 'gray' }, activity: { w: 360, h: 300, color: 'blue' },
};

export const isKnown = el => TYPES.includes(el?.type);
export const isBox = el => Boolean(el) && el.type !== 'line';
export const isLocked = el => Boolean(el?.style?.locked) || !isKnown(el);
export const canHoldText = el => ['note', 'text', 'shape', 'frame', 'line'].includes(el?.type);
// Une carte a déjà son lien, un connecteur et un dessin n'ont pas de place pour une pastille.
export const canHoldLink = el => ['note', 'text', 'shape', 'image'].includes(el?.type);

export function newKey() {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(9));
  return Array.from(bytes, b => (b % 36).toString(36)).join('') + Date.now().toString(36).slice(-4);
}

export const round = n => Math.round(n * 100) / 100;
const num = (value, fallback) => (typeof value === 'number' && Number.isFinite(value) ? round(value) : fallback);
const plain = value => (value && typeof value === 'object' && !Array.isArray(value) ? value : {});
// Les attributs toujours dans le même ordre : deux navigateurs écrivent alors le même texte dans `Style`, et ne se renvoient jamais la même ligne en boucle.
export const canon = value => Object.fromEntries(Object.keys(value).filter(k => value[k] !== undefined).sort().map(k => [k, value[k]]));

// Un élément complet et sûr, quelle que soit la forme reçue (une ligne de Grist, un fichier importé, un collage). Un type inconnu est gardé, jamais corrigé.
export function normalize(raw) {
  const type = String(raw.type || 'note');
  const base = DEFAULTS[type] ?? { w: 160, h: 80, color: 'gray' };
  const min = type === 'line' || type === 'pen' ? 0 : 0.5;
  return {
    key: String(raw.key || newKey()), type, x: num(raw.x, 0), y: num(raw.y, 0), w: Math.max(min, num(raw.w, base.w)), h: Math.max(min, num(raw.h, base.h)),
    rot: num(raw.rot, 0) % 360, z: num(raw.z, 0), group: String(raw.group || ''), text: String(raw.text ?? '').slice(0, TEXT_MAX),
    color: TYPES.includes(type) ? colorOr(raw.color, base.color) : String(raw.color ?? ''), style: canon(plain(raw.style)),
    from: String(raw.from || ''), to: String(raw.to || ''), link: raw.link && typeof raw.link === 'object' ? canon(raw.link) : null, by: String(raw.by || ''),
  };
}

export const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

// Les champs qui diffèrent de `before` à `after`.
export function diff(before, after) {
  const out = {};
  for (const f of FIELDS) if (!same(before[f], after[f])) out[f] = after[f];
  return out;
}

const mergeObject = (base, local, remote) => {
  const out = {};
  for (const k of new Set([...Object.keys(local ?? {}), ...Object.keys(remote ?? {})])) {
    const value = same(local?.[k], base?.[k]) ? remote?.[k] : local?.[k];
    if (value !== undefined) out[k] = value;
  }
  return canon(out);
};

// Fusion à trois : ce que la personne a changé depuis `base` reste, le reste prend la valeur venue de Grist. `style` se fusionne attribut par attribut.
export function merge(base, local, remote) {
  const out = { ...local };
  for (const f of FIELDS) {
    if (same(remote[f], base[f])) continue;
    if (same(local[f], base[f])) out[f] = remote[f];
    else if (f === 'style') out.style = mergeObject(base.style, local.style, remote.style);
    else if (f === 'text') out.text = mergeText(base.text, local.text, remote.text).slice(0, TEXT_MAX);
  }
  return out;
}

// Des copies avec de nouvelles clés, décalées ; les groupes et les connecteurs internes suivent, un connecteur dont un bout n'est pas copié garde ce bout libre.
export function cloneAll(list, { dx = 0, dy = 0, by = '', zFrom = 0, endpoint = null } = {}) {
  const keys = new Map(list.map(el => [el.key, newKey()]));
  const groups = new Map();
  return [...list].sort((a, b) => a.z - b.z).map((el, i) => {
    const copy = normalize({ ...structuredClone(el), key: keys.get(el.key), x: el.x + dx, y: el.y + dy, z: zFrom + i + 1, by: by || el.by });
    if (el.style.in) copy.style = canon({ ...copy.style, in: keys.get(el.style.in) });
    if (el.group) { if (!groups.has(el.group)) groups.set(el.group, newKey()); copy.group = groups.get(el.group); }
    if (el.type === 'line') {
      for (const [end, point] of [['from', 'p1'], ['to', 'p2']]) {
        const free = copy.style[point] ?? endpoint?.(el, end);
        if (keys.has(el[end])) copy[end] = keys.get(el[end]);
        else { copy[end] = ''; copy.style = canon({ ...copy.style, [point]: free ? [round(free[0] + dx), round(free[1] + dy)] : [copy.x, copy.y] }); }
      }
    }
    return copy;
  });
}
