// Les couleurs des éléments d'un tableau : une palette à part de la charte (des données, pas de l'interface). `soft` : le fond d'une note ; `strong` : un trait ou un fond plein ;
// `dark` : le même trait sur le canevas sombre. css/palette.css porte les mêmes valeurs en variables (un essai vérifie l'accord).
export const PALETTE = Object.freeze({
  yellow: { soft: '#fff1a8', strong: '#8a6100', dark: '#f2cc4d' },
  orange: { soft: '#ffdcb8', strong: '#b25e09', dark: '#f0a24a' },
  red: { soft: '#ffd0cc', strong: '#b42318', dark: '#ff8a80' },
  pink: { soft: '#ffd3e4', strong: '#b0306a', dark: '#ff8fbc' },
  purple: { soft: '#e3d6ff', strong: '#6d3fc4', dark: '#b79bff' },
  blue: { soft: '#cfe3ff', strong: '#2563c9', dark: '#6ea2ff' },
  green: { soft: '#c9f0cf', strong: '#1e7b3c', dark: '#5fd08a' },
  gray: { soft: '#e6e9ed', strong: '#4c5561', dark: '#c3cad6' },
});
export const COLORS = Object.freeze(Object.keys(PALETTE));
export const INK = '#1d2228';
export const colorOr = (name, fallback = 'gray') => (Object.hasOwn(PALETTE, name) ? name : fallback);
// La couleur d'une personne présente : toujours la même pour un même nom.
export function colorFor(text) {
  let h = 7;
  for (const c of String(text)) h = (h * 31 + c.codePointAt(0)) >>> 0;
  const names = COLORS.filter(c => c !== 'gray' && c !== 'yellow');
  return names[h % names.length];
}
export const initials = name => String(name || '?').trim().split(/[\s@._-]+/).slice(0, 2).map(w => [...w][0] ?? '').join('').toUpperCase() || '?';
// Les jetons clairs de la charte (kit/css/tokens.css) pour les éléments d'interface des maquettes : une maquette garde la même allure à l'écran, en sombre et dans un export. Un essai vérifie l'accord avec le kit.
export const UI = Object.freeze({
  surface: '#ffffff', sunken: '#eef1f6', border: '#dde2ea', borderStrong: '#c3cad6', text: '#1b2430', muted: '#5f6b7e', accent: '#2f6fed', accentInk: '#2558c4', accentSoft: '#e8f0fe', onAccent: '#ffffff',
});
