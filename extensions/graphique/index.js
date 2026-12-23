// L'extension « Graphique » : dessine un graphique de Grist BI en image, avec le module commun du kit (le même que dans Grist BI et Publipostage+) et le moteur que la suite porte (ECharts).
// Chargée au premier graphique, jamais à l'ouverture. Toujours sur fond clair : l'image part telle quelle à l'export.
import { h } from '../../kit/js/dom.js';
import * as kit from '../../kit/js/graphique/index.js';
import { preparer } from '../../kit/js/graphique/plan.js';

// Un dessinateur dans une langue : draw(définition, source, { w, h }) rend { src } ou { reason } (le refus du module).
export function drawer(echarts, langue) {
  const charts = kit.creerGraphique({ echarts, langue, theme: kit.THEME_CLAIR });
  return (definition, source, box) => {
    const made = charts.image(definition, source, { largeur: box.w, hauteur: box.h, ratio: 2, element: h('div') });
    return made.ok ? { src: made.url } : { reason: made.raison };
  };
}

// ---------- un graphique vivant, dans une page de rapport ----------
const REST = 0.28; // ce qui n'est pas la valeur choisie s'efface sans disparaître
const flat = html => String(html).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
// La politique de la page refuse les styles écrits dans du HTML : l'infobulle se dessine donc avec le graphique, en texte.
const calm = tip => (tip ? { ...tip, renderMode: 'richText', ...(typeof tip.formatter === 'function' ? { formatter: (...a) => flat(tip.formatter(...a)) } : {}) } : tip);
const faded = (data, picked) => data.map((d, i) => (picked[i] !== false ? d : d && typeof d === 'object' && !Array.isArray(d) ? { ...d, itemStyle: { ...d.itemStyle, opacity: REST } } : { value: d, itemStyle: { opacity: REST } }));
function dress(option, { picked, still, id, label }) {
  // La mesure se dit par le nom de sa colonne, pas par son identifiant.
  const series = (option.series ?? []).map(s => ({ ...s, ...(id && s.name === id && !option.legend?.data ? { name: label } : {}), ...(s.tooltip ? { tooltip: calm(s.tooltip) } : {}), ...(picked && ['bar', 'pie', 'funnel'].includes(s.type) && Array.isArray(s.data) ? { data: faded(s.data, picked) } : {}) }));
  return { ...option, ...(option.tooltip ? { tooltip: calm(option.tooltip) } : {}), ...(option.series ? { series } : {}), ...(still ? { animation: false } : { animationDuration: 350, animationDurationUpdate: 350 }) };
}
// mount(élément, définition, source, { theme, ratio, test, still, onMark }) rend { why, put(source, test), resize(), stop() }. `ratio` : la finesse du dessin, qui suit le zoom ; `test(catégorie)` : la valeur
// est-elle choisie (sans test, aucune ne s'efface) ; `onMark(marque)` : un clic. `why` : le refus du module, ou null.
export function mounter(echarts, langue) {
  return (element, definition, first, { theme, ratio, test: tested, still, onMark }) => {
    const look = { still, picked: null, id: definition.measure, label: first.colonnes.find(c => c.id === definition.measure)?.libelle ?? definition.measure };
    const engine = Object.create(echarts, { init: { value: (node, th, options) => {
      const chart = echarts.init(node, th, { ...options, devicePixelRatio: ratio });
      const set = chart.setOption.bind(chart);
      chart.setOption = (option, ...rest) => set(dress(option, look), ...rest);
      return chart;
    } } });
    const pick = (source, test) => {
      look.picked = null;
      const plan = test && preparer(definition, source, langue);
      if (plan?.ok) look.picked = (plan.calcul.categories ?? plan.calcul.classes ?? plan.calcul.points?.map(p => p.dimension) ?? []).map(c => test(c));
    };
    const charts = kit.creerGraphique({ echarts: engine, langue, theme });
    let vue = null;
    const made = { why: null, put(source, test) {
      pick(source, test);
      const done = vue ? vue.mettre({ source: { ...source } }) : charts.monter(element, { definition, source });
      if (!vue && done.ok) { ({ vue } = done); vue.surMarque(onMark); }
      made.why = done.ok ? null : done.raison;
      return made;
    }, resize() { vue?.redimensionner(); }, stop() { vue?.detruire(); vue = null; } };
    return made.put(first, tested);
  };
}
