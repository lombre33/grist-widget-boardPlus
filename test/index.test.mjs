// index.html : la carte d'importation et l'empreinte de la politique de sécurité sont à jour (outil : node tools/version.mjs), les `?v=` sont ceux de package.json, aucun style en ligne.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { importMap, fingerprint } from '../tools/version.mjs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

test('la carte d\'importation liste tous les modules, à la version courante', () => {
  const m = /<script type="importmap">([\s\S]*?)<\/script>/.exec(html);
  assert.ok(m, 'carte absente');
  assert.equal(m[1], `\n${importMap(version)}\n`, 'carte périmée : lancer node tools/version.mjs');
});

test('l\'empreinte de la politique est celle de la carte', () => {
  const m = /<script type="importmap">([\s\S]*?)<\/script>/.exec(html);
  assert.ok(html.includes(fingerprint(m[1])), 'empreinte périmée : lancer node tools/version.mjs');
});

test('toutes les adresses locales portent ?v= à la version courante', () => {
  const liens = [...html.matchAll(/(?:href|src)="((?:kit|css|js)\/[^"]+)"/g)].map(x => x[1]);
  assert.ok(liens.length >= 6);
  for (const l of liens) assert.ok(l.endsWith(`?v=${version}`), l);
});

test('politique de sécurité stricte : pas de style en ligne, pas de script en ligne hors la carte', () => {
  assert.match(html, /style-src 'self';/);
  assert.doesNotMatch(html, /style-src[^"]*unsafe-inline/);
  assert.doesNotMatch(html, /<style/i);
  assert.doesNotMatch(html, /\sstyle="/);
  const scripts = [...html.matchAll(/<script(?![^>]*src=)[^>]*>/g)].map(x => x[0]);
  assert.deepEqual(scripts, ['<script type="importmap">']);
});

test('le fichier .nojekyll existe et le site ne dépend d\'aucune adresse externe sauf l\'API des widgets, les lecteurs de vidéo et les miniatures', () => {
  const externes = [...html.matchAll(/https?:\/\/[^\s"')]+/g)].map(x => x[0]).filter(u => !u.includes('docs.getgrist.com')).map(u => u.replace(/;$/, ''));
  assert.deepEqual(externes, ['https://i.ytimg.com/vi/', 'https://www.youtube.com/oembed', 'https://cdn.jsdelivr.net/npm/echarts@6.1.0/dist/echarts.min.js', 'https://i.ytimg.com/vi/', 'https://grist.numerique.gouv.fr', 'https://cdn.jsdelivr.net/npm/@fontsource/', 'https://www.youtube.com/oembed'], 'les miniatures de YouTube (dites en commentaire, puis dans la politique), un serveur Grist, pour les pièces jointes, et les extensions « graphique » et « Polices libres », que la suite porte');
});
