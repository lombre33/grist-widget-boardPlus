// L'extension « Graphique » : dessine un graphique de Grist BI en image, avec le module commun du kit (le même que dans Grist BI et Publipostage+) et le moteur que la suite porte (ECharts).
// Chargée au premier graphique, jamais à l'ouverture. Toujours sur fond clair : l'image part telle quelle à l'export.
import { h } from '../../kit/js/dom.js';
import * as kit from '../../kit/js/graphique/index.js';

// Un dessinateur dans une langue : draw(définition, source, { w, h }) rend { src } ou { reason } (le refus du module).
export function drawer(echarts, langue) {
  const charts = kit.creerGraphique({ echarts, langue, theme: kit.THEME_CLAIR });
  return (definition, source, box) => {
    const made = charts.image(definition, source, { largeur: box.w, hauteur: box.h, ratio: 2, element: h('div') });
    return made.ok ? { src: made.url } : { reason: made.raison };
  };
}
