// L'écran dit-il la même chose que le tableau ? Un contrôle général, joué après chaque essai du navigateur : il attrape ce qu'un essai ne pensait pas à regarder (une taille absente, un trait décroché, un cadre de sélection ailleurs).
// La page est servie telle quelle ; seul `js/main.js` reçoit, pendant l'essai, une ligne qui prête l'app à la page (`window.bpApp`).
const fs = require('node:fs');
const path = require('node:path');

const MAIN = path.resolve(__dirname, '../../js/main.js');
async function lend(context) {
  const text = fs.readFileSync(MAIN, 'utf8');
  const line = 'connect(app);\n';
  if (!text.includes(line)) throw new Error('js/main.js a changé : ecran.cjs ne sait plus où prendre l\'app');
  // Le reste du fichier garde ses lignes : la mesure de couverture aussi.
  await context.route('**/js/main.js*', r => r.fulfill({ contentType: 'text/javascript', body: text.replace(line, 'connect(window.bpApp = app);\n') }));
}

// Rend la liste des défauts, vide quand tout concorde.
const faults = page => page.evaluate(async () => {
  const app = window.bpApp;
  if (!app?.store || !app.board) return [];
  const { normalize } = await import('./js/core/model.js');
  const { boxOf, linePath } = await import('./js/core/geometry.js');
  const out = [];
  const { store } = app;
  const say = (el, text) => out.push(`${el.type} « ${el.text.slice(0, 30)} » : ${text}`);
  const near = (a, b, by = 1) => Math.abs(a - b) <= by;
  const bad = /NaN|undefined|Infinity|\[object/;
  // 1. Le tableau lui-même : rien d'absent, rien que Grist changerait en le relisant.
  for (const el of store.list()) {
    if (!['x', 'y', 'w', 'h', 'rot', 'z'].every(f => Number.isFinite(el[f]))) say(el, `mesure absente (${el.x}, ${el.y}, ${el.w}, ${el.h})`);
    else if (JSON.stringify(normalize(el).style) !== JSON.stringify(el.style) || bad.test(JSON.stringify(el.style))) say(el, 'style qui ne se relit pas');
    if (JSON.stringify(el, (k, v) => (typeof v === 'number' && !Number.isFinite(v) ? 'NaN' : v)).includes('"NaN"')) say(el, 'un nombre absent');
    for (const end of ['from', 'to']) if (el[end] && !store.has(el[end])) say(el, `accroché à un élément disparu (${end})`);
  }
  // 2. Chaque élément a son dessin, à sa place et à sa taille ; rien ne reste d'un élément parti.
  const nodes = new Map([...document.querySelectorAll('.bp-world .bp-node, .bp-node')].map(n => [n.dataset.key, n]));
  for (const [key] of nodes) if (!store.has(key)) out.push(`un dessin reste d'un élément disparu (${key})`);
  const shownOnly = app.mode !== 'edit';
  for (const el of store.list()) {
    const n = nodes.get(el.key);
    if (!n) { say(el, 'pas de dessin'); continue; }
    if (store.hidden.has(el.key) || shownOnly || app.gesture || n.classList.contains('bp-off')) continue;
    if (getComputedStyle(n).display === 'none') { say(el, 'invisible'); continue; }
    for (const x of [n, ...n.querySelectorAll('*')]) for (const a of x.attributes) if (!/^(aria-label|title|alt)$/.test(a.name) && bad.test(a.value)) say(el, `« ${a.value.slice(0, 60)} » dans ${a.name}`);
    if (el.type === 'line') {
      const d = n.querySelector('.bp-line-path')?.getAttribute('d');
      if (d !== linePath(el, k => store.get(k)).d) say(el, 'le trait n\'a pas suivi');
      if (!d || bad.test(d)) { say(el, 'le trait n\'a pas de tracé'); continue; }
      const p = n.querySelector('.bp-line-path');
      const [a, b] = [p.getPointAtLength(0), p.getPointAtLength(p.getTotalLength())];
      for (const [end, at] of [['from', a], ['to', b]]) {
        const o = store.get(el[end]);
        if (!o || o.rot) continue;
        const box = boxOf(o);
        if (at.x < box.x - 14 || at.x > box.x + box.w + 14 || at.y < box.y - 14 || at.y > box.y + box.h + 14) say(el, `le bout « ${end} » ne touche pas son élément`);
      }
      continue;
    }
    // Une hauteur sous un pixel de texte n'a pas de sens à mesurer en pixels entiers : le style écrit fait foi.
    const size = [n.style.width, n.style.height].map(parseFloat);
    if (!near(size[0], el.w, 0.1) || !near(size[1], el.h, 0.1) || (Math.min(el.w, el.h) > 20 && (!near(n.offsetWidth, el.w) || !near(n.offsetHeight, el.h)))) say(el, `dessiné en ${n.offsetWidth} × ${n.offsetHeight} au lieu de ${el.w} × ${el.h}`);
    const at = (n.style.transform.match(/^translate\((-?[\d.e+]+)px(?:, (-?[\d.e+]+)px)?\)/) ?? []).slice(1).map(v => Number(v ?? 0)); // Firefox tait un second zéro ; le navigateur arrondit à six chiffres
    if (!near(at[0], el.x, Math.max(0.1, Math.abs(el.x) / 1e5)) || !near(at[1], el.y, Math.max(0.1, Math.abs(el.y) / 1e5))) say(el, 'dessiné ailleurs');
    // Le texte écrit se voit.
    const text = n.querySelector('.bp-text');
    if (el.text.trim() && ['note', 'text', 'shape'].includes(el.type) && !n.classList.contains('bp-veiled') && !(text?.getBoundingClientRect().width > 0 && parseFloat(getComputedStyle(text).fontSize) > 0)) say(el, 'son texte ne se voit pas');
  }
  if (![app.camera.x, app.camera.y, app.camera.z].every(Number.isFinite)) out.push('la vue est perdue');
  // 3. La sélection montrée est celle du tableau.
  for (const key of app.sel) if (!store.has(key)) out.push('un élément disparu reste choisi');
  for (const x of document.querySelectorAll('.bp-overlay *, .bp-context')) for (const a of ['style', 'd', 'x', 'y', 'width', 'height', 'transform']) if (bad.test(x.getAttribute(a) ?? '')) out.push(`sélection : « ${x.getAttribute(a).slice(0, 60)} »`);
  return [...new Set(out)].slice(0, 12);
});
module.exports = { lend, faults };
