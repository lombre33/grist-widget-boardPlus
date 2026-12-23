// Les propositions du studio : paires de polices, fonds de page et palettes. Des données, toutes faites avec les polices et les réglages du socle : ce qu'elles posent se dessine sans l'extension.
// Une paire : un titre et son sous-titre, posés ensemble. Les textes sont dans js/texts-design.js (`pair.<id>`, deux lignes).
export const PAIRS = Object.freeze([
  { id: 'open', title: { font: 'condensed', size: 84, bold: true, leading: 1 }, sub: { size: 26 } },
  { id: 'evening', title: { font: 'elegant', size: 68, leading: 1.1 }, sub: { font: 'humanist', size: 22 } },
  { id: 'report', title: { font: 'serif', size: 60, bold: true, leading: 1.1 }, sub: { size: 22 } },
  { id: 'project', title: { font: 'geometric', size: 60, bold: true, leading: 1.1 }, sub: { font: 'geometric', size: 22 } },
  { id: 'thanks', title: { font: 'hand', size: 60, leading: 1.15 }, sub: { font: 'humanist', size: 22 } },
  { id: 'market', title: { font: 'slab', size: 58, bold: true, leading: 1.1 }, sub: { font: 'humanist', size: 22 } },
  { id: 'release', title: { font: 'mono', size: 50, bold: true, leading: 1.15 }, sub: { size: 20 } },
  { id: 'quote', title: { font: 'elegant', size: 46, italic: true, leading: 1.25 }, sub: { size: 18, bold: true } },
  // Celles-ci demandent l'extension « Polices libres » ; sans elle, elles se montrent grisées, dans la police du poste qui leur ressemble.
  { id: 'opening', title: { font: 'playfair-display', size: 70, bold: true, leading: 1.05 }, sub: { font: 'lato', size: 22 } },
  { id: 'training', title: { font: 'poppins', size: 60, bold: true, leading: 1.1 }, sub: { font: 'poppins', size: 22 } },
  { id: 'concert', title: { font: 'oswald', size: 84, bold: true, leading: 1.05 }, sub: { font: 'open-sans', size: 24 } },
  { id: 'reading', title: { font: 'cormorant-garamond', size: 72, italic: true, leading: 1.05 }, sub: { font: 'eb-garamond', size: 24 } },
]);
// Un fond de page : une couleur, ou un dégradé vers une seconde.
export const GROUNDS = Object.freeze([
  { paint: '#ffffff' }, { paint: '#faf6ee' }, { paint: '#eaf1ff' }, { paint: '#e6f4ec' }, { paint: '#14213d' }, { paint: '#0f5c46' },
  { paint: '#ffd9c0', paint2: '#ffb3c7', angle: 135 }, { paint: '#d7e8ff', paint2: '#f0dcff', angle: 135 }, { paint: '#fff3c4', paint2: '#ffd9a8', angle: 160 }, { paint: '#c9f2e2', paint2: '#c4e3ff', angle: 135 },
  { paint: '#2f6fed', paint2: '#14213d', angle: 160 }, { paint: '#e4572e', paint2: '#f2b84b', angle: 45 }, { paint: '#5b2a86', paint2: '#e4572e', angle: 135 }, { paint: '#0f5c46', paint2: '#3aa88a', angle: 45 }, { paint: '#1d2228', paint2: '#4c5561', angle: 160 }, { paint: '#b0306a', paint2: '#5b2a86', angle: 160 },
]);
// Les couleurs proposées dans les réglages, après celles de la marque : du neutre au vif, une teinte par colonne.
export const SWATCHES = Object.freeze(['#ffffff', '#f1f3f6', '#a9b1bd', '#4c5561', '#15171c', '#14213d', '#0b4f6c', '#1b7f79', '#146c48', '#12372a', '#2f6fed', '#7c3aed', '#b0306a', '#d92d20', '#e4572e', '#f2b84b', '#cfe3ff', '#e3d6ff', '#ffd3e4', '#ffd9c0', '#fff1a8', '#c9f0cf', '#9fe3e0', '#f7f0e3']);
export const PALETTES = Object.freeze([
  { id: 'ocean', colors: ['#14213d', '#2f6fed', '#7fb2ff', '#eaf1ff', '#f2b84b'] },
  { id: 'forest', colors: ['#12372a', '#1f7a54', '#8cc7a1', '#f3efe0', '#d9793b'] },
  { id: 'sunset', colors: ['#3b1c32', '#b0306a', '#e4572e', '#f2b84b', '#fff3e6'] },
  { id: 'care', colors: ['#0b4f6c', '#01a7c2', '#9fe3e0', '#fbfbff', '#f26a6a'] },
  { id: 'earth', colors: ['#3d2b1f', '#8a5a3b', '#d6a77a', '#f6eee3', '#5c7457'] },
  { id: 'ink', colors: ['#111418', '#4c5561', '#a9b1bd', '#f1f3f6', '#e4572e'] },
]);
