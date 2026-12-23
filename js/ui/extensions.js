// Ce qui demande une bibliothèque est une extension que la suite porte (règle du porteur : l'app elle-même n'en a aucune). Ouverte seule, l'app la montre grisée, avec sa raison ; dans la suite, un bouton
// ouvre la fenêtre qui l'ajoute. Ajouter une extension : une ligne dans LIBRARIES, et sa déclaration dans gfs.json.
import { GfsLink } from '../../kit/js/gfs-link.js';
import { loadScript } from '../../kit/js/script-loader.js';
import { button, say } from './widgets.js';

const LIBRARIES = { graphique: { id: 'echarts', version: '6.1.0', name: 'echarts' } }; // extension -> la bibliothèque qu'elle demande, et le nom qu'elle pose dans la page
const loading = new Map();
export const isActive = extension => GfsLink.hosted && GfsLink.extensions().includes(extension) && Boolean(GfsLink.library(LIBRARIES[extension].id));
// La raison d'être grisé, ou null quand l'extension est là.
export const reasonOf = (extension, t) => (isActive(extension) ? null : t(GfsLink.hosted ? `extension.${extension}.off` : `extension.${extension}.alone`));
export function loadLibrary(extension) {
  const { id, version, name } = LIBRARIES[extension];
  if (window[name]) return Promise.resolve(window[name]);
  if (!loading.has(extension)) loading.set(extension, loadScript(GfsLink.library(id), { secours: GfsLink.secours(id, version) }).then(() => window[name]).finally(() => loading.delete(extension)));
  return loading.get(extension);
}
// « Ajouter l'extension » : la fenêtre des apps de la suite s'ouvre sur sa ligne. Seule, l'app n'a rien à ouvrir : le bouton dit pourquoi.
export const installButton = (extension, t) => button({ id: 'extension', icon: 'plus', text: t('extension.add'), reason: GfsLink.hosted ? null : reasonOf(extension, t), run: async () => {
  try { await GfsLink.install(extension); } catch (error) { if (error.code !== 'GFS_ANNULE') say(error.message, { bad: true }); }
} });
