// Les règles du dépôt qui se lisent dans le code (CLAUDE.md, guide des apps de la suite) et la sécurité de la page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { PALETTE } from '../js/core/palette.js';
import { SCHEMA } from '../js/core/rows.js';
import { TEXTS } from '../js/texts.js';
import { usedKeys } from '../tools/keys.mjs';

const root = new URL('../', import.meta.url).pathname;
const read = p => readFileSync(join(root, p), 'utf8');
function walk(dir, filter, out = []) {
  for (const name of readdirSync(join(root, dir))) {
    const p = join(dir, name);
    if (statSync(join(root, p)).isDirectory()) walk(p, filter, out); else if (filter.test(name)) out.push({ file: relative('.', p), text: read(p) });
  }
  return out;
}
const sources = [...walk('js', /\.js$/), ...walk('extensions', /\.js$/)];
const sheets = [...walk('css', /\.css$/), ...walk('extensions', /\.css$/)]; // celles de l'extension se chargent avec elle
const code = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1').replace(/'(?:[^'\\\n]|\\.)*'/g, "''");
const css = s => s.replace(/\/\*[\s\S]*?\*\//g, '');

test('ni HTML par chaîne, ni eval, ni boîte du navigateur, ni attribut style, ni console.log', () => {
  for (const { file, text } of sources) {
    const c = code(text);
    assert.doesNotMatch(c, /\.innerHTML\b|\.outerHTML\b|insertAdjacentHTML|document\.write/, file);
    assert.doesNotMatch(c, /\beval\s*\(|new Function\s*\(/, file);
    assert.doesNotMatch(c, /(^|[^.\w])(prompt|confirm|alert)\s*\(/, file);
    assert.doesNotMatch(c, /\.style\.cssText|console\.(log|debug|info)|\bonmessage\s*=|document\.referrer/, file);
    if (!file.startsWith('js/core/')) assert.doesNotMatch(c, /\.style\s*=\s*['`]|setAttribute\(''\s*,\s*'style/, file);
    assert.doesNotMatch(c, /localStorage|sessionStorage|indexedDB|document\.cookie/, `${file} : le stockage passe par le kit`);
  }
});
test('chaque module se lit sans faute de syntaxe', async () => {
  await Promise.all(sources.map(({ file }) => new Promise((resolve, reject) => {
    execFile(process.execPath, ['--check', join(root, file)], (error, _, stderr) => (error ? reject(new Error(`${file} : ${stderr.slice(0, 300)}`)) : resolve()));
  })));
});
test('couleurs en dur seulement dans palette.css ; jamais de z-index en dur ; arrondis par jetons', () => {
  for (const { file, text } of sheets) {
    const c = css(text);
    if (file !== 'css/palette.css') assert.doesNotMatch(c, /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/, file);
    assert.doesNotMatch(c, /z-index\s*:\s*-?\d/, file);
    assert.doesNotMatch(c, /border-radius:\s*\d+px/, file);
    assert.equal(read('index.html').includes(`href="${file}?v=`), file.startsWith('css/'), `${file} : liée si elle est du socle, jamais si elle est d'une extension`);
  }
});
test('palette.css et palette.js disent les mêmes couleurs', () => {
  const sheet = read('css/palette.css');
  for (const [name, c] of Object.entries(PALETTE)) assert.ok(sheet.includes(`[data-color="${name}"] { --c-soft: ${c.soft}; --c-strong: ${c.strong}; --c-dark: ${c.dark};`), name);
});
test('fichiers de moins de 600 lignes, chacun dit en tête à quoi il sert', () => {
  for (const { file, text } of [...sources, ...sheets]) assert.ok(text.split('\n').length <= 600, file);
  for (const { file, text } of sources) assert.match(text, /^\/\/ \S/, file);
});
test('seul js/grist/ et le point d\'entrée nomment l\'API de Grist', () => {
  for (const { file, text } of sources) if (!file.startsWith('js/grist/') && file !== 'js/main.js') assert.doesNotMatch(code(text), /\bgrist\.(docApi|ready|setOption|onOptions)/, file);
});

test('textes : français et anglais ensemble, toutes les clés demandées existent, aucune en trop', () => {
  const { keys, prefixes } = usedKeys();
  for (const [key, x] of Object.entries(TEXTS)) {
    assert.ok(x.fr && x.en, key);
    assert.deepEqual([...x.fr.matchAll(/\{(\w+)/g)].map(m => m[1]).sort().filter((v, i, a) => a.indexOf(v) === i), [...x.en.matchAll(/\{(\w+)/g)].map(m => m[1]).sort().filter((v, i, a) => a.indexOf(v) === i), `${key} : mêmes variables`);
    assert.doesNotMatch(`${x.fr} ${x.en}`, /\bGFS\b|Grist Factory/, `${key} : le nom de la suite passe par {nom.gfs}`);
    assert.ok(keys.has(key) || [...prefixes].some(p => key.startsWith(p)), `${key} ne sert plus`);
  }
  assert.deepEqual([...keys].filter(k => !TEXTS[k] && !k.endsWith('.')), []);
});

const ECHARTS = 'https://cdn.jsdelivr.net/npm/echarts@6.1.0/dist/echarts.min.js'; // la version de Publipostage+ et de Grist BI
const policy = new Map(read('index.html').match(/Content-Security-Policy" content="([^"]*)"/)[1].split(';').map(d => { const [k, ...v] = d.trim().split(/\s+/); return [k, v]; }));
test('politique de sécurité : tout fermé par défaut, aucune adresse ouverte sauf l\'API de Grist', () => {
  for (const d of ['default-src', 'object-src', 'base-uri', 'form-action']) assert.deepEqual(policy.get(d), ["'none'"], d);
  assert.deepEqual(policy.get('frame-src'), ['https:'], 'l\'aperçu d\'un lien : un cadre seulement, exception à S3 accordée par le porteur');
  assert.match(readFileSync(join(root, 'js/ui/pages.js'), 'utf8'), /sandbox: ''/, 'l\'aperçu d\'une page reste fermé à tout');
  assert.deepEqual(policy.get('connect-src'), ["'self'", 'https://docs.getgrist.com', 'https://grist.numerique.gouv.fr', 'https://cdn.jsdelivr.net/npm/@fontsource/', 'https://www.youtube.com/oembed'], 'deux serveurs Grist, pour les pièces jointes, les polices de l\'extension « Polices libres », et le nom d\'une playlist, rien d\'autre');
  assert.deepEqual(policy.get('style-src'), ["'self'"]);
  assert.deepEqual(policy.get('img-src'), ["'self'", 'data:', 'blob:', 'https://i.ytimg.com/vi/']);
  for (const v of policy.get('script-src')) assert.ok(["'self'", "'unsafe-eval'", 'https://docs.getgrist.com/grist-plugin-api.js', ECHARTS].includes(v) || /^'sha256-/.test(v), v);
});
// La seule bibliothèque est celle d'une extension que la suite porte : même version dans le manifeste, dans le code et dans la politique ; l'adresse ne s'écrit nulle part dans le code.
test('extensions : une bibliothèque ne vient que de la suite, à la version des autres apps', () => {
  const wanted = JSON.parse(read('gfs.json')).extensions.flatMap(e => (e.bibliotheques ?? []).map(b => [e.id, b.id, b.version]));
  assert.deepEqual(wanted, [['graphique', 'echarts', '6.1.0'], ['pdf', 'pdfjs', '1.0.0']]);
  const text = read('js/ui/extensions.js');
  for (const [extension, id, version] of wanted) assert.ok(text.includes(`${extension}: { id: '${id}', version: '${version}'`));
  assert.ok(policy.get('script-src').includes(ECHARTS));
  for (const { file, text: body } of sources) assert.doesNotMatch(code(body), /cdn\.|jsdelivr|unpkg|esm\.sh/, file);
});
test('le relais des violations est le premier import ; SECURITY.md, Dependabot et .nojekyll existent', () => {
  assert.equal(read('js/main.js').match(/^import .*$/m)[0], "import '../kit/js/violations-start.js';");
  assert.match(read('.github/dependabot.yml'), /gitsubmodule/);
  assert.match(read('SECURITY.md'), /Report a vulnerability/);
  assert.ok(existsSync(join(root, '.nojekyll')));
});
test('le manifeste nomme de vraies tables et colonnes, à la version du paquet', () => {
  const m = JSON.parse(read('gfs.json'));
  assert.equal(m.version, JSON.parse(read('package.json')).version);
  const has = (table, col) => col === 'id' || SCHEMA[table].some(c => c.id === col);
  for (const f of m.fichiers) {
    for (const c of Object.values(f.colonnes)) assert.ok(has(f.table, c), c);
    for (const l of f.partage.liees) assert.ok(SCHEMA[l.table].find(c => c.id === l.colonne).type === `Ref:${f.table}`);
    for (const l of f.poids.liees) assert.ok(has(l.table, l.colonne) && has(f.table, l.fichier));
  }
  for (const id of Object.keys(SCHEMA)) assert.ok(id.startsWith(m.tables.prefixe));
});
// Consigne 001 de GFS : une table de contenu oubliée ici laisserait ses lignes dans le document quand le tableau est supprimé pour de bon, ou manquerait à un partage.
test('chaque table de contenu suit son tableau : supprimé pour de bon, et partagé', () => {
  const [file] = JSON.parse(read('gfs.json')).fichiers;
  const content = Object.keys(SCHEMA).filter(id => SCHEMA[id].some(c => c.id === 'BoardKey')).sort();
  assert.deepEqual(file.suppression.liees.map(l => l.table).sort(), content);
  for (const l of file.suppression.liees) assert.deepEqual([l.colonne, l.fichier], ['BoardKey', 'Key']);
  // Une version nommée peut contenir ce qui a été retiré avant le partage : elle reste chez son auteur.
  assert.deepEqual(file.partage.liees.map(l => l.table).sort(), content.filter(id => id !== 'Board_Versions'));
});
test('le poids annoncé de chaque extension est celui de son dossier, en Ko', () => {
  const bytes = dir => readdirSync(dir, { withFileTypes: true }).reduce((n, f) => n + (f.isDirectory() ? bytes(join(dir, f.name)) : statSync(join(dir, f.name)).size), 0);
  for (const e of JSON.parse(read('gfs.json')).extensions) { assert.match(e.dossier, /^extensions\/\w+\/$/); assert.equal(e.poids, Math.round(bytes(join(root, e.dossier)) / 1000), e.id); }
});
test('le catalogue des modèles suit js/core/templates.js, avec une vignette légère chacun', async () => {
  const { TEMPLATES } = await import('../js/core/templates.js');
  const list = JSON.parse(read('modeles/modeles.json'));
  assert.deepEqual(list.map(m => m.id), TEMPLATES.map(m => m.id));
  for (const m of list) assert.ok(statSync(new URL(`../modeles/${m.vignette}`, import.meta.url)).size < 12 * 1024, m.vignette);
});
