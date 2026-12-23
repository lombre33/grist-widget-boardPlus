// Les clés de texte que le code demande : écrites en entier, et préfixes composés (`tool.${id}`). Sert à l'essai des textes.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('../', import.meta.url).pathname;
function files(dir, out = []) { for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) files(p, out); else if (n.endsWith('.js') && !n.startsWith('texts')) out.push(p); } return out; }
export function usedKeys() {
  const keys = new Set();
  const prefixes = new Set();
  for (const f of [...files(join(root, 'js')), ...files(join(root, 'extensions'))]) {
    const s = readFileSync(f, 'utf8');
    for (const m of s.matchAll(/'((?:foreign|table|kanban|tags|mark|link|bend|tip|cite|word|slides|laser|notes|report|fresh|attach|hide|pdfin|private|calendar|version|who|list|sort|apps|chart|extension|add|map|ext|look|pair|video|page|record|events|mind|activity|draw|el|shape|card|kind|file|image|sel|vote|comment|common|state|why|bar|tool|key|do|style|color|fill|route|cap|align|arrange|top|save|board|background|theme|display|home|people|timer|call|present|zoom|insert|tasks|search|export|import|person|help|tables|demo|hint|stage|tpl|studio|format|role|ui|uitext|comp|stack|layer|brand|font|props|shadow|mask|proto|play|fuse|dz|icon)\.[A-Za-z][\w.]*)'/g)) keys.add(m[1]);
    for (const m of s.matchAll(/`([a-z]+\.(?:[a-z]+\.)*)\$\{/g)) prefixes.add(m[1]);
  }
  return { keys, prefixes };
}
if (process.argv[1] === new URL(import.meta.url).pathname) { const { keys, prefixes } = usedKeys(); process.stdout.write(`${[...keys].sort().join(' ')}\n${[...prefixes].join(' ')}\n`); }
