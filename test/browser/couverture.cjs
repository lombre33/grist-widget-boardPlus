// Quelles fonctions de l'app aucun essai du navigateur n'a jouées ? `COVER=1 npm run test:browser` les écrit dans test/browser/captures/couverture.txt. Le navigateur compte lui-même : rien n'est ajouté au code.
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const on = Boolean(process.env.COVER && (process.env.BROWSER ?? 'chromium') === 'chromium');
const files = new Map(); // fichier -> Map(« début-fin » -> { name, count })
async function start(page) { if (on) await page.coverage.startJSCoverage({ resetOnNavigation: false }); }
async function stop(page) {
  if (!on) return;
  for (const { url, functions } of await page.coverage.stopJSCoverage().catch(() => [])) {
    const file = new URL(url).pathname.slice(1);
    if (!/^(js|extensions)\//.test(file)) continue;
    if (!files.has(file)) files.set(file, new Map());
    const seen = files.get(file);
    for (const f of functions) {
      const { startOffset, endOffset, count } = f.ranges[0];
      const key = `${startOffset}-${endOffset}`;
      const old = seen.get(key) ?? { name: f.functionName, at: startOffset, count: 0 };
      old.count += count;
      seen.set(key, old);
    }
  }
}
function report() {
  if (!on) return;
  const lines = [];
  let [all, played] = [0, 0];
  for (const [file, seen] of [...files].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    const list = [...seen.values()];
    const never = list.filter(f => !f.count);
    all += list.length; played += list.length - never.length;
    lines.push(`${file} : ${list.length - never.length} sur ${list.length}`);
    for (const f of never.sort((a, b) => a.at - b.at)) lines.push(`  ligne ${text.slice(0, f.at).split('\n').length} ${f.name || '(sans nom)'} : ${text.slice(f.at, f.at + 110).split('\n')[0]}`);
  }
  const out = path.join(__dirname, 'captures', 'couverture.txt');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `${lines.join('\n')}\n`);
  process.stdout.write(`${played} fonctions jouées sur ${all} ; le détail : ${path.relative(root, out)}\n`);
}
module.exports = { start, stop, report };
