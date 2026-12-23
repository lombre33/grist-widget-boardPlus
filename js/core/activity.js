// Les éléments qui animent une réunion : sondage, quiz, nuage de mots, échelle, question ouverte, classement. Pur : ni DOM ni Grist.
//   La question est le texte de l'élément ; sa définition est dans `style` (act, options, right, multi, max, low, high, secs, names, later).
//   Son état (lancé, terminé) est un réglage du tableau, sous `act:<clé>` : { round, at, open }. Il reste ainsi hors de l'annulation, et une copie repart de zéro.
//   Une réponse est une ligne de `Board_Answers` : une par personne, par élément et par manche ; la dernière compte.
import { LINE, wrap } from './textfit.js';

export const KINDS = Object.freeze(['poll', 'quiz', 'words', 'scale', 'open', 'ranking']);
export const SECONDS = Object.freeze([0, 10, 20, 30, 60, 120]);
export const OPTION_MAX = 8;
export const WIDTH = 360;
export const LIMITS = Object.freeze({ words: { each: 3, length: 40 }, open: { each: 5, length: 280 }, option: 120, question: 300 });
export const isChoice = kind => kind === 'poll' || kind === 'quiz';
export const isWritten = kind => kind === 'words' || kind === 'open';
export const runKey = key => `act:${key}`;

// ---------- définition ----------
const strings = value => (Array.isArray(value) ? value.filter(v => typeof v === 'string') : []);
// La définition sûre d'une activité, ou null si sa sorte vient d'une version plus récente.
export function defOf(el) {
  const s = el?.style ?? {};
  if (el?.type !== 'activity' || !KINDS.includes(s.act)) return null;
  const seen = new Set();
  const options = (Array.isArray(s.options) ? s.options : []).filter(o => o && typeof o.id === 'string' && !seen.has(o.id) && seen.add(o.id)).slice(0, OPTION_MAX).map(o => ({ id: o.id, text: String(o.text ?? '') }));
  const secs = Number.isFinite(s.secs) && s.secs > 0 ? Math.min(3600, Math.round(s.secs)) : 0;
  return { kind: s.act, question: el.text, options, right: strings(s.right).filter(id => seen.has(id)), multi: s.act === 'poll' && Boolean(s.multi), max: s.max === 10 ? 10 : 5, low: String(s.low ?? ''), high: String(s.high ?? ''), secs, names: Boolean(s.names), later: Boolean(s.later) };
}
// Ce qui manque pour poser l'activité : 'question', 'options', 'right', ou null.
export function missingIn({ kind, question, options, right }) {
  if (!String(question).trim()) return 'question';
  if (!isChoice(kind)) return null;
  const filled = options.filter(o => o.text.trim());
  if (filled.length < 2) return 'options';
  return kind === 'quiz' && !filled.some(o => right.includes(o.id)) ? 'right' : null;
}
// Les attributs de `style` d'une activité, ceux des autres sortes retirés (undefined) : changer un quiz en sondage n'y laisse pas de bonne réponse.
export function styleOf(d) {
  const options = d.options.filter(o => o.text.trim()).slice(0, OPTION_MAX).map(o => ({ id: o.id, text: o.text.trim().slice(0, LIMITS.option) }));
  const choice = isChoice(d.kind);
  const asks = d.kind !== 'ranking';
  return { act: d.kind, options: choice ? options : undefined, right: d.kind === 'quiz' ? d.right.filter(id => options.some(o => o.id === id)) : undefined, multi: (d.kind === 'poll' && d.multi) || undefined,
    max: d.kind === 'scale' ? d.max : undefined, low: (d.kind === 'scale' && d.low.trim()) || undefined, high: (d.kind === 'scale' && d.high.trim()) || undefined,
    secs: (asks && d.secs) || undefined, names: (asks && d.kind !== 'quiz' && d.names) || undefined, later: (asks && d.kind !== 'quiz' && d.later) || undefined };
}

// ---------- état ----------
export function runOf(settings, key) {
  const r = settings?.[runKey(key)];
  return r && Number.isFinite(r.round) && r.round > 0 ? { round: r.round, at: Number(r.at) || 0, open: Boolean(r.open) } : null;
}
export const nextRun = (run, at) => ({ round: (run?.round ?? 0) + 1, at, open: true });
// 'draft' (jamais lancée), 'open' (on répond), 'closed' (terminée, ou temps écoulé). `elapsed` : secondes depuis le lancement, à l'horloge de ce poste.
export function phaseOf(def, run, elapsed = 0) { return !run ? 'draft' : run.open && !(def.secs && elapsed >= def.secs) ? 'open' : 'closed'; }

// ---------- réponses ----------
export function readValue(text) { try { return strings(JSON.parse(text)); } catch (error) { return []; } }
// Une valeur prête à écrire, ou null si elle n'a pas de sens pour cette activité.
export function cleanValue(def, value) {
  const list = strings(value).map(v => v.replace(/\s+/g, ' ').trim()).filter(Boolean);
  if (isChoice(def.kind)) { const ids = [...new Set(list)].filter(id => def.options.some(o => o.id === id)); return def.multi ? ids : ids.slice(0, 1); }
  if (def.kind === 'scale') { const n = Number(list[0]); return Number.isInteger(n) && n >= 1 && n <= def.max ? [String(n)] : []; }
  const limit = LIMITS[def.kind];
  return limit ? list.map(v => v.slice(0, limit.length)).slice(0, limit.each) : [];
}
export const answerText = (def, value) => (isChoice(def.kind) ? value.map(id => def.options.find(o => o.id === id)?.text ?? '').filter(Boolean) : value).join(' ; ');
// La réponse de chaque personne à une manche : Map personne -> { row, value, name, secs }. Une réponse vidée ne compte pas.
export function latest(def, rows, key, round) {
  const out = new Map();
  for (const row of rows) {
    if (row.Element !== key || row.Round !== round || !row.Voter) continue;
    const before = out.get(row.Voter);
    if (before && before.row.id && row.id && before.row.id > row.id) continue;
    out.set(row.Voter, { row, value: cleanValue(def, readValue(row.Value)), name: row.Name || '', secs: Number(row.Elapsed) || 0 });
  }
  for (const [voter, a] of out) if (!a.value.length) out.delete(voter);
  return out;
}

export const fold = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[.,;:!?…\s]+$/, '').toLowerCase();
// Les mots d'un nuage, du plus donné au moins donné : « Équipe » et « equipe » n'en font qu'un, écrit de la façon la plus fréquente. Une personne ne compte qu'une fois par mot.
export function wordsOf(answers) {
  const groups = new Map();
  for (const { value } of answers) {
    const mine = new Set();
    for (const word of value) {
      const id = fold(word);
      if (!id || mine.has(id)) continue;
      mine.add(id);
      const g = groups.get(id) ?? { n: 0, forms: new Map() };
      g.n++;
      g.forms.set(word, (g.forms.get(word) ?? 0) + 1);
      groups.set(id, g);
    }
  }
  return [...groups.values()].map(g => ({ text: [...g.forms].sort((a, b) => b[1] - a[1])[0][0], n: g.n })).sort((a, b) => b.n - a.n || (a.text < b.text ? -1 : 1));
}

// ---------- points ----------
// Une bonne réponse vaut 1000 points ; avec un temps limité, de 1000 (tout de suite) à 500 (à la dernière seconde).
export function pointsFor(def, value, secs) {
  if (def.kind !== 'quiz' || !value.length || !def.right.includes(value[0])) return 0;
  return def.secs ? Math.round(1000 - 500 * Math.min(1, Math.max(0, secs) / def.secs)) : 1000;
}
// Le classement de tous les quiz terminés. quizzes : [{ key, def, run, phase }]. À points égaux, la personne la plus rapide passe devant ; à égalité parfaite, même rang.
export function rankingOf(quizzes, rows) {
  const people = new Map();
  let asked = 0;
  for (const { key, def, run, phase } of quizzes) {
    if (def?.kind !== 'quiz' || phase !== 'closed') continue;
    asked++;
    for (const [voter, a] of latest(def, rows, key, run.round)) {
      const p = people.get(voter) ?? { voter, name: '', points: 0, good: 0, secs: 0 };
      const points = pointsFor(def, a.value, a.secs);
      p.points += points;
      p.good += points ? 1 : 0;
      p.secs += a.secs;
      p.name = a.name || p.name;
      people.set(voter, p);
    }
  }
  const list = [...people.values()].sort((a, b) => b.points - a.points || a.secs - b.secs || (a.name < b.name ? -1 : 1));
  list.forEach((p, i) => { const up = list[i - 1]; p.rank = up && up.points === p.points && up.secs === p.secs ? up.rank : i + 1; });
  return { asked, list };
}

// ---------- ce qu'on montre ----------
// Tout ce que l'écran et l'export dessinent. `me` : la personne ; `ranking` : { asked, list } pour un classement.
export function viewOf(el, { run = null, phase = 'draft', rows = [], me = '', ranking = { asked: 0, list: [] } } = {}) {
  const def = defOf(el);
  if (!def) return null;
  const answers = run ? latest(def, rows, el.key, run.round) : new Map();
  const total = answers.size;
  const mine = answers.get(me)?.value ?? [];
  const shown = phase === 'closed' || (phase === 'open' && !def.later && def.kind !== 'quiz');
  const view = { ...def, key: el.key, phase, total, mine, shown, ranking, round: run?.round ?? 0 };
  const all = [...answers.values()];
  const count = id => all.filter(a => a.value.includes(id)).length;
  if (isChoice(def.kind)) view.rows = def.options.map(o => { const n = count(o.id); return { ...o, n, part: total ? n / total : 0, mine: mine.includes(o.id), right: def.right.includes(o.id) }; });
  if (def.kind === 'scale') {
    view.rows = Array.from({ length: def.max }, (_, i) => { const id = String(i + 1); const n = count(id); return { id, text: id, n, part: total ? n / total : 0, mine: mine.includes(id) }; });
    view.average = total ? all.reduce((sum, a) => sum + Number(a.value[0]), 0) / total : null;
  }
  if (def.kind === 'words') view.words = wordsOf(all);
  if (def.kind === 'open') view.entries = all.flatMap(a => a.value.map(text => ({ text, name: def.names ? a.name : '' })));
  if (def.kind === 'quiz' && phase === 'closed') view.points = mine.length ? pointsFor(def, mine, answers.get(me).secs) : null;
  view.voters = def.names ? all.map(a => ({ name: a.name, text: answerText(def, a.value) })) : null;
  return view;
}

// ---------- mise en page ----------
// Une activité se compose toujours à 360 de large, puis se met à l'échelle de sa boîte : l'agrandir agrandit tout, comme un écran de présentation.
export const PAD = 16;
const HEAD = 34;
const FOOT = 48;
const ROW = { gap: 6, text: 13, pad: 8 };
export const AREA = Object.freeze({ words: 196, open: 196, ranking: 170, scale: 124 });
export const FORM = 42; // la place du champ, au bas d'un nuage ou d'une question ouverte
export function layoutOf(def, measure) {
  const inner = WIDTH - 2 * PAD;
  const lines = wrap(def.question.trim() || '…', inner, 17, measure, true).slice(0, 5);
  const question = { y: HEAD, h: Math.ceil(lines.length * 17 * LINE) + 10, lines };
  const body = { y: question.y + question.h, h: AREA[def.kind] ?? 0 };
  let rows = [];
  if (isChoice(def.kind)) {
    let y = 0;
    rows = def.options.map(o => {
      const text = wrap(o.text, inner - 92, ROW.text, measure).slice(0, 3);
      const row = { id: o.id, y, h: Math.ceil(Math.max(1, text.length) * ROW.text * LINE) + 2 * ROW.pad, lines: text };
      y += row.h + ROW.gap;
      return row;
    });
    body.h = y;
  }
  return { w: WIDTH, h: Math.ceil(body.y + body.h + FOOT), question, body, rows, foot: { y: body.y + body.h, h: FOOT } };
}
// La hauteur que doit prendre un élément de largeur `w`.
export const heightFor = (def, measure, w = WIDTH) => Math.round(layoutOf(def, measure).h * w / WIDTH * 100) / 100;

// Range les mots en lignes centrées, les plus gros au milieu : [{ text, n, size, x, y }] (x, y : le centre du mot). Ce qui ne tient pas rétrécit, puis les mots les plus rares tombent.
export function cloud(words, box, measure) {
  if (!words.length) return [];
  const most = words[0].n;
  const least = words[words.length - 1].n;
  const sizeOf = n => (most === least ? 20 : 14 + 18 * (n - least) / (most - least));
  for (let k = 1.3, kept = words; ; k *= 0.9) {
    if (k < 0.65) { if (kept.length === 1) return []; kept = kept.slice(0, Math.floor(kept.length * 0.85)); k = 1.3; }
    const rows = [];
    for (const { text, n } of kept) {
      const size = Math.max(8, Math.min(Math.round(sizeOf(n) * k), Math.floor((box.w - 12) / measure(text, 1, true))));
      const w = measure(text, size, true) + 12;
      let row = rows[rows.length - 1];
      if (!row || row.w + w > box.w) { row = { w: 0, h: 0, items: [] }; rows.push(row); }
      row.items.push({ text, n, size, w });
      row.w += w;
      row.h = Math.max(row.h, size * 1.25);
    }
    const tall = rows.reduce((h, r) => h + r.h, 0);
    if (tall > box.h) continue;
    const order = [];
    rows.forEach((r, i) => (i % 2 ? order.unshift(r) : order.push(r)));
    let y = (box.h - tall) / 2;
    return order.flatMap(r => { let x = (box.w - r.w) / 2; const mid = y + r.h / 2; y += r.h; return r.items.map(({ w, ...it }) => { const at = { ...it, x: x + w / 2, y: mid }; x += w; return at; }); });
  }
}
