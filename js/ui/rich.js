// Quelques mots mis en forme, à l'écran : leurs morceaux, et le volet qui leur donne un lien.
import { h } from '../../kit/js/dom.js';
import { safeUrl } from '../core/clipboard.js';
import { piecesOf, wears } from '../core/rich.js';
import { button, say } from './widgets.js';
import { closeFloating, openPanel } from './menu.js';

// Les nœuds d'un passage : du texte simple là où rien n'est mis en forme.
export function richNodes(text, spans, from = 0, to = text.length) {
  if (!spans) return text.slice(from, to) ? [text.slice(from, to)] : [];
  return piecesOf(text, spans, from, to).map(p => (p.b || p.i || p.s || p.c || p.u ? h('span', { class: ['bp-word', p.b && 'bp-word-b', p.i && 'bp-word-i', p.s && 'bp-word-s', p.c && 'bp-word-c', p.u && 'bp-word-u'].filter(Boolean).join(' '), ...(p.c || p.u ? { dataset: { color: p.c ?? 'blue', ...(p.u ? { url: p.u } : {}) } } : {}), ...(p.u ? { title: p.u } : {}) }, p.text) : p.text));
}
// Ce que montre un champ, morceau par morceau : pour ne le refaire que s'il s'écarte de ce que le tableau garde (le refaire oublie l'annulation du navigateur).
export function shownAs(nodes) {
  const out = [];
  for (const n of nodes) {
    const text = typeof n === 'string' ? n : n.nodeName === 'BR' ? '\n' : n.textContent;
    const look = n.nodeType === 1 && n.nodeName !== 'BR' ? `${n.className}|${n.dataset.color ?? ''}|${n.dataset.url ?? ''}` : '';
    if (out.length && out.at(-1)[0] === look) out.at(-1)[1] += text; else if (text) out.push([look, text]);
  }
  return JSON.stringify(out);
}
// Un lien sur les mots choisis : le volet prend le clavier, la plage est donc gardée avant.
export function wordLink(app, anchor, { key, from, to }) {
  const { t, store } = app;
  const el = store.get(key);
  const now = wears(el.text, el.style.spans, from, to, 'u') ?? '';
  const words = el.text.slice(from, to);
  const set = url => { closeFloating(); const at = store.get(key)?.text.indexOf(words, Math.max(0, from - 200)) ?? -1; if (at >= 0) app.editor.dress(key, at, at + words.length, 'u', url); app.emit('selection'); };
  const go = () => { const text = input.value.trim(); const url = text && (safeUrl(text) ?? safeUrl(`https://${text}`)); if (text && !url) { say(t('card.badUrl'), { bad: true }); return; } set(url || undefined); };
  const input = h('input', { class: 'bp-input', type: 'text', value: now, placeholder: 'https://', 'aria-label': t('word.address'), on: { keydown: e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } } } });
  openPanel(anchor, t('word.link'), [h('div', { class: 'bp-menu-title' }, t('word.linkOn', { words: words.trim().slice(0, 40) })), input, h('div', { class: 'bp-row' }, button({ text: t('word.set'), run: go }), now && button({ text: t('link.remove'), icon: 'close', run: () => set(undefined) }))], { focus: false });
  input.focus();
  input.select();
}
