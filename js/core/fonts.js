// Les polices libres que l'extension « Polices libres » apporte : leur nom, la police du poste qui leur ressemble (elle les remplace tant qu'elles ne sont pas là) et leurs graisses (n normal, b gras,
// i italique, j gras italique). Toutes en licence OFL ou Apache, paquets npm @fontsource, la même version que Publipostage+. Les fichiers et leurs empreintes sont dans extensions/polices/.
export const FREE = Object.freeze({
  'open-sans': { name: 'Open Sans', like: 'humanist', styles: 'nbij' },
  'lato': { name: 'Lato', like: 'humanist', styles: 'nbij' },
  'nunito': { name: 'Nunito', like: 'humanist', styles: 'nbij' },
  'dm-sans': { name: 'DM Sans', like: 'humanist', styles: 'nbij' },
  'inter': { name: 'Inter', like: 'humanist', styles: 'nbij' },
  'raleway': { name: 'Raleway', like: 'humanist', styles: 'nbij' },
  'atkinson-hyperlegible': { name: 'Atkinson Hyperlegible', like: 'humanist', styles: 'nbij' },
  'lexend': { name: 'Lexend', like: 'humanist', styles: 'nb' },
  'montserrat': { name: 'Montserrat', like: 'geometric', styles: 'nbij' },
  'poppins': { name: 'Poppins', like: 'geometric', styles: 'nbij' },
  'quicksand': { name: 'Quicksand', like: 'geometric', styles: 'nb' },
  'josefin-sans': { name: 'Josefin Sans', like: 'geometric', styles: 'nbij' },
  'oswald': { name: 'Oswald', like: 'condensed', styles: 'nb' },
  'roboto-condensed': { name: 'Roboto Condensed', like: 'condensed', styles: 'nbij' },
  'merriweather': { name: 'Merriweather', like: 'serif', styles: 'nbij' },
  'lora': { name: 'Lora', like: 'serif', styles: 'nbij' },
  'libre-baskerville': { name: 'Libre Baskerville', like: 'serif', styles: 'nbij' },
  'playfair-display': { name: 'Playfair Display', like: 'elegant', styles: 'nbij' },
  'eb-garamond': { name: 'EB Garamond', like: 'elegant', styles: 'nbij' },
  'cormorant-garamond': { name: 'Cormorant Garamond', like: 'elegant', styles: 'nbij' },
  'roboto-slab': { name: 'Roboto Slab', like: 'slab', styles: 'nb' },
  'comic-neue': { name: 'Comic Neue', like: 'hand', styles: 'nbij' },
  'jetbrains-mono': { name: 'JetBrains Mono', like: 'mono', styles: 'nbij' },
});
export const isFree = id => typeof id === 'string' && Object.hasOwn(FREE, id);
// Le nom sous lequel la page connaît la police : à part, pour ne jamais prendre celle d'un poste, dont les largeurs peuvent différer.
export const familyOf = id => `Board ${FREE[id].name}`;
// Les polices libres d'une liste d'éléments, sans doublon.
export const freeIn = elements => [...new Set(elements.map(el => el.style?.font).filter(isFree))];
