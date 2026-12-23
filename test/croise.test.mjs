// Les essais croisés : chaque sorte d'élément passe par chaque opération et chaque format. Une fonction neuve s'ajoute à l'une des deux listes ; le reste se croise tout seul.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TYPES, canHoldLink, cloneAll, merge, normalize } from '../js/core/model.js';
import { below, foldFrame, hiddenOf, kinship } from '../js/core/branch.js';
import { hiddenHeads, hideMoves, showMoves } from '../js/core/hide.js';
import { pack, unpack } from '../js/core/clipboard.js';
import { fromExcalidraw, toExcalidraw } from '../js/core/excalidraw.js';
import { fromJson, readForeign, readSvg, WRITERS } from '../js/core/foreign/index.js';
import { isCalendar, monthView } from '../js/core/calendar.js';
import { freeTable, isFree, isLive, liveView } from '../js/core/table.js';
import { isKanban, kanbanView } from '../js/core/kanban.js';
import { align, boxOf, resizeBox, scaleAt, tidy } from '../js/core/geometry.js';
import { readMap } from '../js/core/mindread.js';
import { FORMATS } from '../js/core/mindwrite.js';
import { fromRow, toRow } from '../js/core/rows.js';
import { pack as writeVersion, restore, unpack as readVersion } from '../js/core/versions.js';
import { born, HIDDEN, veil, veils } from '../js/core/session.js';
import { isReport } from '../js/core/report.js';
import { Store } from '../js/core/store.js';
import { dress, lookOf } from '../js/core/look.js';
import { dressed } from '../js/core/rich.js';
import { canTag, dims, marked, tagged } from '../js/core/tags.js';
import { Pdf } from '../js/core/pdf.js';
import { closeFonts } from '../js/core/pdf-fonts.js';
import { drawPage } from '../js/core/svg-pdf.js';
import { extentOf, toSvg } from '../js/core/svg.js';
import { estimate } from '../js/core/textfit.js';
import { toElements, toMap } from '../js/core/tree.js';

const url = { kind: 'url', url: 'https://example.org/a?b=1&c=2' };
const KINDS = {
  note: { text: 'Une « note » & <suite>\nsur deux lignes' }, 'note liée': { type: 'note', text: 'Avec lien', link: url }, 'note minuscule': { type: 'note', w: 11.25, h: 11.25, text: 'Vue à 1600 %' }, 'note géante': { type: 'note', w: 23040, h: 23040, text: 'Vue à 1 %' },
  text: { text: 'Titre', style: { size: 32, bold: true } }, shape: { text: 'Forme', style: { shape: 'diamond', fill: 'soft' }, link: url }, 'forme sans texte': { type: 'shape', style: { shape: 'star' } }, frame: { text: 'Cadre', w: 900, h: 700, x: -50, y: -50 },
  pen: { style: { pts: [[0, 0], [30, 20], [60, 5]], pw: 60, ph: 20, width: 4 }, w: 60, h: 20 }, image: { text: 'Un plan', style: { image: 'img1' }, link: url }, card: { text: 'Un lien', link: url }, 'carte de ligne': { type: 'card', link: { kind: 'row', table: 'Tasks', row: 3, as: 'task', name: 'Une tâche' } },
  sondage: { type: 'activity', w: 360, h: 220, text: 'On y va ?', style: { act: 'poll', options: [{ id: 'a', text: 'Oui' }, { id: 'b', text: 'Non' }] } }, 'nuage de mots': { type: 'activity', w: 360, h: 260, text: 'Un mot ?', style: { act: 'words' } },
  icône: { type: 'icon', style: { icon: 'star' } }, 'composant d’interface': { type: 'ui', text: 'Valider', w: 160, h: 40, style: { ui: 'button', go: { to: 'k2', fx: 'fade' } } }, 'pile en colonne': { type: 'stack', w: 240, h: 200, style: { dir: 'col', gap: 12, pad: 16 } },
  'feuille de design': { type: 'frame', text: 'Affiche', w: 900, h: 700, x: -50, y: -50, style: { kind: 'design', paint: '#112233' } }, 'texte stylé': { type: 'text', text: 'Grand titre', style: { size: 48, font: 'serif', leading: 1.1, shadow: 'soft', opacity: 0.6 } },
  'vidéo': { type: 'card', w: 400, h: 288, text: 'La visite', link: { kind: 'url', url: 'https://www.youtube.com/watch?v=abcdefghijk&t=90s' } },
  'lien illustré': { type: 'card', w: 320, h: 268, text: 'Une page', style: { image: 'img1' }, link: { kind: 'url', url: 'https://example.org/page' } },
  'lien avec aperçu': { type: 'card', w: 480, h: 400, text: 'Une page', link: { kind: 'url', url: 'https://example.org/page', page: true } },
  'sujet replié': { type: 'shape', text: 'Sujet', style: { shape: 'round', mind: true, fold: true } }, 'sujet replié d\'un côté': { type: 'shape', text: 'Sujet', style: { shape: 'round', mind: true, fold: 'w' } }, 'liste à cocher': { type: 'note', text: '[ ] pain\n- [x] lait' },
  'note cachée': { type: 'note', text: 'Cachée', style: { hidden: true } }, 'cadre replié': { type: 'frame', text: 'Plié', w: 900, h: 44, x: -50, y: -50, style: { fold: true, tall: 700 } },
  'projet de Tuesday': { type: 'card', w: 280, h: 140, link: { kind: 'file', app: 'tuesday', id: '1', type: 'projet', name: 'Accueil' } }, 'document de Publipostage+': { type: 'card', w: 260, h: 100, link: { kind: 'file', app: 'publipostage', id: '7', type: 'document', name: 'Lettre' } },
  'événement répété': { type: 'card', link: { kind: 'row', table: 'Calendrier_Events', row: 2, as: 'event', name: 'Point', cols: { title: 'Title', start: 'Start' } } }, 'réponse en note': { type: 'note', w: 170, h: 170, text: 'Le binôme' },
  'graphique de Grist BI': { type: 'card', w: 420, h: 320, link: { kind: 'chart', app: 'bi', id: '1', tile: 'c1', name: 'Tâches par statut' } },
  'rapport entier': { type: 'card', w: 960, h: 640, link: { kind: 'report', app: 'bi', id: '1', type: 'rapport', name: 'Suivi', page: 'p2' } },
  'page de Publipostage+': { type: 'image', w: 300, h: 420, text: 'Lettre', style: { image: 'img1', page: { app: 'publipostage', id: '1', type: 'document', name: 'Lettre', table: 'Tasks', row: 2, sig: 'abc' } } },
  'cadre calendrier': { type: 'card', w: 700, h: 560, link: { kind: 'calendar', table: 'Calendrier_Events', month: '2026-12', cols: { title: 'Title', start: 'Start' } } },
  'table de Grist': { type: 'card', w: 700, h: 376, link: { kind: 'table', table: 'Tasks', cols: ['Title', 'Status'], sort: { id: 'Title', down: true }, filter: { id: 'Status', value: 'À faire' } } }, 'table libre': { ...freeTable([['Nom', 'Rôle & <suite>'], ['Zoé', ''], ['Léo\net Ana', 'Accueil']]), key: 'k1', x: 40, y: 60 },
  'kanban': { type: 'card', w: 928, h: 520, link: { kind: 'kanban', table: 'Tasks', by: 'Status', cols: { title: 'Title', status: 'Status' } } },
  'note confiée, triée': { type: 'note', text: '• un\n• deux', style: { who: { name: 'Zoé Durand', email: 'z@exemple.fr' }, align: 'left' } }, 'titre de tri': { type: 'text', text: 'Rouge', style: { sorted: true, bold: true } },
  'page de PDF': { type: 'image', w: 480, h: 679, text: 'Plan (3)', style: { image: 'img1' } },   'élément à venir': { type: 'hologram', text: 'futur', style: { beam: 3 } }, 'tourné, verrouillé, groupé': { type: 'shape', text: 'x', rot: 30, group: 'g1', style: { shape: 'rect', locked: true } },
};
const TASKS = { id: 'Tasks', columns: [{ id: 'Title', label: 'Titre', base: 'Text', type: 'Text', choices: [], choiceOptions: {} }, { id: 'Status', label: 'Statut', base: 'Choice', type: 'Choice', choices: ['À faire', 'Terminé'], choiceOptions: { 'À faire': { fillColor: '#FECBCC', textColor: '#000000' } } }] };
const TASK_ROWS = [{ id: 1, Title: 'Livret & <plan>', Status: 'À faire' }, { id: 2, Title: 'Badges', Status: 'À faire' }, { id: 3, Title: 'Fin', Status: '' }];
const REPORT_VIEW = { title: 'Suivi & <suite>', note: 'Sorte : Badge', tiles: [{ x: 12, y: 12, w: 300, h: 104, title: 'Total', model: { kind: 'figure', value: '96', goal: null, scale: null }, sub: '' }, { x: 12, y: 130, w: 400, h: 200, title: 'Table', model: { kind: 'grid', cols: [{ name: 'A' }, { name: 'B', number: true }], rows: [['<x>', '1']] } }, { x: 430, y: 130, w: 400, h: 200, title: 'Barres', src: 'data:image/png;base64,AAAA' }, { x: 12, y: 340, w: 400, h: 200, title: 'Refus', why: 'Pas ici' }] };
const make = name => normalize({ key: 'k1', type: name, x: 40, y: 60, by: 'Camille', ...KINDS[name] });
const other = () => normalize({ key: 'k2', type: 'shape', x: 700, y: 60, w: 160, h: 60, text: 'Voisin' });
const line = () => normalize({ key: 'l1', type: 'line', from: 'k2', to: 'k1', text: 'vers' });
const scene = name => [make(name), other(), ...(make(name).type === 'frame' ? [] : [line()])];
const getter = list => k => list.find(el => el.key === k);
const finite = el => { for (const v of [el.x, el.y, el.w, el.h]) assert.ok(Number.isFinite(v)); };
const sinks = { imageOf: () => 'data:image/png;base64,AAAA', cardOf: el => ({ ...(isFree(el) ? { free: true } : isLive(el) ? { grid: { ...liveView(el, TASKS, TASK_ROWS, new Map()), count: '1 à 2 sur 2' } } : isKanban(el) ? { kanban: { ...kanbanView(el.link, TASKS, TASK_ROWS, new Map()), title: 'Tasks', none: 'Sans valeur', untitled: 'Sans titre' } } : isCalendar(el) ? { month: monthView(el.link, null, [], new Map(), 'fr') } : isReport(el.link) ? { report: REPORT_VIEW } : {}), kind: 'Carte', title: el.text || el.link?.name || '', face: el.link?.as === 'person' ? { photo: null } : undefined, lines: [], picture: el.link?.kind === 'chart' ? 'data:image/png;base64,AAAA' : null }) };

const OPERATIONS = {
  'copier la mise en forme sur chaque autre sorte'(list) {
    const s = new Store(); s.load(list); const look = lookOf(s.get('k1'));
    for (const name of Object.keys(KINDS)) {
      const el = make(name); const after = normalize({ ...el, ...dress(el, look), style: { ...el.style, ...dress(el, look).style } });
      for (const f of ['type', 'text', 'x', 'y', 'w', 'h', 'link', 'from', 'to']) assert.deepEqual(after[f], el[f], `${name} garde ${f}`);
      for (const k of ['tags', 'who', 'hidden', 'locked', 'mind', 'shape', 'act', 'in', 'pile', 'image', 'pts', 'rows', 'cols']) assert.deepEqual(after.style[k], el.style[k], `${name} garde style.${k}`);
    }
    const again = dress(s.get('k1'), look); s.update([{ key: 'k1', ...again }]); assert.deepEqual(s.get('k1'), list.find(el => el.key === 'k1') && normalize(s.get('k1')), 'sur lui-même : rien ne change');
  },
  'relié à un élément du tableau, copié seul et avec lui'(list) {
    const s = new Store(); s.load(list); s.update([{ key: 'k1', link: { kind: 'board', key: 'k1' } }]);
    const copy = cloneAll(s.list()).find(el => el.type === s.get('k1').type && el.link?.kind === 'board'); assert.equal(copy.link.key, copy.key, 'la copie vise la copie');
    s.update([{ key: 'k1', link: { kind: 'board', key: 'ailleurs' } }]); assert.equal(cloneAll([s.get('k1')])[0].link.key, 'ailleurs');
    assert.deepEqual(fromRow({ id: 1, ...toRow(s.get('k1')) }), s.get('k1'));
    toSvg(s.list(), { get: getter(s.list()), measure: estimate, ...sinks });
  },
  'quelques mots en gras, puis écrire avant et exporter'(list) {
    const s = new Store(); s.load(list); const el = s.get('k1');
    if (!['note', 'text', 'shape'].includes(el.type)) return;
    s.set('k1', { text: 'Relire <budget> demain' }); s.set('k1', { style: { spans: dressed(undefined, 22, 7, 15, 'b', true) } }); s.set('k1', { text: 'Bien Relire <budget> demain' });
    assert.deepEqual(s.get('k1').style.spans, [{ a: 12, z: 20, b: true }]);
    assert.deepEqual(fromRow({ id: 1, ...toRow(s.get('k1')) }), s.get('k1'));
    const { svg } = toSvg(s.list(), { get: getter(s.list()), measure: estimate, ...sinks });
    assert.ok(!svg.includes('<budget>'));
    s.undo(); s.undo(); s.undo(); assert.deepEqual(s.get('k1'), el);
  },
  'étiqueter, marquer, filtrer, exporter'(list) {
    const s = new Store(); s.load(list); const el = s.get('k1');
    s.update([{ key: 'k1', ...tagged(el, 'Urgent <RH>', true) }]); s.update([{ key: 'k1', ...marked(s.get('k1'), 'p1', true) }]);
    assert.deepEqual(fromRow({ id: 1, ...toRow(s.get('k1')) }), s.get('k1'));
    const { svg } = toSvg(s.list(), { get: getter(s.list()), measure: estimate, ...sinks });
    assert.equal(svg.includes('Urgent &lt;RH&gt;'), canTag(el) && !el.style.hidden, 'exporté seulement là où l\'étiquette se voit'); assert.ok(!svg.includes('<RH>'));
    assert.equal(dims(s.get('k1'), new Set(['tag:urgent <rh>', 'mark:p1']), k => s.get(k)), false);
    s.undo(); s.undo(); assert.deepEqual(s.get('k1'), el);
  },
  'cacher et remontrer'(list) {
    const s = new Store(); s.load(list); s.update(showMoves(null, list)); s.load(s.list()); const start = s.list(); const all = () => hiddenHeads(s.list()).map(el => el.key);
    s.update(hideMoves(['k1'], s.list(), s.kin));
    assert.deepEqual(all(), ['k1']); assert.ok(!s.seen().some(el => ['k1', 'l1'].includes(el.key)), 'ni lui ni son trait');
    s.see(true); assert.ok(s.seen().some(el => el.key === 'k1') && s.unseen.has('k1'), 'en transparence : vu ici, jamais exporté'); s.see(false);
    assert.equal(toSvg(s.list().filter(el => !s.unseen.has(el.key)), { get: getter(s.list()), measure: estimate, ...sinks }).svg.includes('vers'), false);
    // Ce qui part avec lui revient avec lui, y compris dans une copie et après une version.
    for (const el of s.list()) assert.deepEqual(fromRow({ id: 1, ...toRow(el) }), el);
    assert.equal(hiddenHeads(cloneAll(s.list())).length, 1);
    assert.deepEqual(readVersion(writeVersion(s.list())).map(el => el.style.hidden), s.list().map(el => el.style.hidden));
    s.update(showMoves(null, s.list())); assert.deepEqual(s.list(), start); s.undo(); assert.deepEqual(all(), ['k1']); s.undo(); assert.deepEqual(s.list(), start);
    // Dans un cadre caché : il part et revient avec lui ; ce qu'on pose ensuite à la même place se voit.
    const [el] = list; s.add(normalize({ key: 'box', type: 'frame', x: el.x - 200, y: el.y - 200, w: el.w + 400, h: el.h + 400 }));
    s.update(hideMoves(['box'], s.list(), s.kin)); assert.ok(s.away.has('k1') && s.away.has('box')); assert.deepEqual(all(), ['box']);
    s.add(normalize({ key: 'new', type: 'note', x: el.x, y: el.y, w: 20, h: 20 })); assert.ok(!s.hidden.has('new'));
    s.remove(['box']); assert.ok(all().includes('k1'), 'sans son cadre, il reste dans la liste'); s.update(showMoves(all(), s.list())); assert.equal(s.away.size, 0);
  },
  // draw.io, Visio, CSV, canevas, et notre propre SVG relu en éléments : rien d'impossible, les textes des notes et des formes au complet, le lien entre les deux éléments gardé.
  async 'les autres outils, relus'(list) {
    const ctx = { get: getter(list), imageOf: sinks.imageOf, name: 'Essai' };
    const texts = list.filter(el => ['note', 'shape', 'text'].includes(el.type) && el.text).map(el => el.text);
    for (const [format, w] of Object.entries(WRITERS)) {
      const data = w.write(list, ctx);
      const raw = data instanceof Uint8Array ? data : new TextEncoder().encode(typeof data === 'string' ? data : JSON.stringify(data));
      const own = format === 'canvas' ? fromJson(JSON.parse(new TextDecoder().decode(raw))) : await readForeign(raw, `x.${w.ext}`);
      own.elements.forEach(finite);
      for (const t of texts) assert.ok(own.elements.some(el => el.text.includes(t.trim())), `${format} : ${t}`);
      if (format !== 'csv' && list.some(el => el.type === 'line') && !(w.skips ?? ['hologram']).includes(list[0].type)) assert.ok(own.elements.some(el => el.type === 'line'), format);
    }
    const own = readSvg(toSvg(list, { get: getter(list), measure: estimate, ...sinks }).svg);
    if (own) { own.elements.forEach(finite); assert.ok(own.elements.some(el => el.text.includes('Voisin'))); for (const el of own.elements) assert.deepEqual(normalize(el), el); }
  },
  'la ligne de Grist'(list) { for (const el of list) assert.deepEqual(fromRow({ id: 1, ...toRow(el) }), el); },
  'le presse-papiers et la copie'(list) {
    const copy = cloneAll(unpack(pack(list)), { dx: 24 });
    assert.equal(copy.length, list.length);
    copy.forEach((el, i) => { assert.notEqual(el.key, list[i].key); assert.equal(el.type, list[i].type); assert.deepEqual(el.link, list[i].link); assert.equal(el.text, list[i].text); });
    const l = copy.find(el => el.type === 'line'); if (l) assert.deepEqual([l.from, l.to], [copy[1].key, copy[0].key]);
  },
  'annuler et rétablir'(list) {
    const s = new Store(); s.load(list);
    s.set('k1', { x: 999, text: 'autre', link: null }); s.remove(['k1']);
    s.undo(); s.undo(); assert.deepEqual(s.get('k1'), list[0]); assert.equal(s.size, list.length);
    s.redo(); assert.equal(s.get('k1').x, 999);
  },
  'deux personnes à la fois'(list) { const [el] = list; const out = merge(el, { ...el, x: 5 }, { ...el, color: 'red', link: url }); assert.equal(out.x, 5); assert.equal(out.color, 'red'); assert.deepEqual(out.link, url); },
  'ranger et redimensionner'(list) { const boxes = list.filter(el => el.type !== 'line'); for (const m of [...align(boxes, 'left'), ...tidy(boxes)]) assert.ok(boxes.some(b => b.key === m.key)); finite({ ...list[0], ...resizeBox(list[0], 'se', { x: 300, y: 300 }) }); },
  'une version'(list) { const s = new Store(); s.load(list); const kept = readVersion(writeVersion(s.list())); s.remove(['k1']); s.add(normalize({ key: 'z' })); restore(s, kept); assert.deepEqual(s.list().map(el => el.key).sort(), list.map(el => el.key).sort()); assert.deepEqual(s.get('k1'), list[0]); s.undo(); assert.ok(s.has('z') && !s.has('k1')); },
  'une séance privée, sans nom'(list) {
    const settings = { private: { id: 's1' }, anonymous: true };
    const s = new Store(); s.born = el => born(el, settings); s.addAll(list);
    const el = s.get('k1'); const hidden = veils(el, settings, new Set());
    assert.equal(el.by, ''); assert.equal(hidden, ['note', 'text', 'shape'].includes(el.type)); assert.ok(!veils(el, settings, new Set(['k1'])) && !veils(el, {}, new Set()));
    if (hidden) { const seen = veil(el); assert.equal(seen.text, HIDDEN); assert.equal(seen.link, null); assert.deepEqual([seen.x, seen.w, seen.color], [el.x, el.w, el.color]); }
    s.remove(['k1']); s.undo(); assert.deepEqual(s.get('k1'), el); s.addAll([list[0]], { back: true }); assert.deepEqual(s.get('k1'), list[0], 'ce qui revient garde son auteur');
  },
  async 'le PDF'(list) {
    const pdf = new Pdf();
    const { svg } = toSvg(list, { get: getter(list), measure: estimate, ...sinks });
    await drawPage(pdf, svg, { scale: 0.75, tools: { measure: (text, size, bold) => estimate(text, size, bold), face: (f, b, i, base) => base(b, i), raster: async () => ({ w: 1, h: 1, rgb: new Uint8Array(3), alpha: null }), picture: async () => ({ w: 2, h: 2, rgb: new Uint8Array(12), alpha: null }) } });
    await closeFonts(pdf);
    assert.equal(pdf.pages.length, 1);
    assert.ok(pdf.finish().length > 400);
  },
  'le dessin SVG'(list) {
    const { svg, width, height } = toSvg(list, { get: getter(list), measure: estimate, ...sinks });
    assert.ok(width > 0 && height > 0); assert.doesNotMatch(svg, /NaN|undefined|<suite>|Infinity/); assert.ok(svg.includes('Voisin'));
  },
  'le fichier Excalidraw'(list) {
    const back = fromExcalidraw(JSON.parse(JSON.stringify(toExcalidraw(list, { get: getter(list), imageOf: sinks.imageOf, textOf: el => el.text }))));
    assert.ok(back.elements.length >= list.length); back.elements.forEach(finite);
    if (list[0].link?.kind === 'url') assert.ok(back.elements.some(el => el.link?.url === list[0].link.url), 'le lien suit');
  },
  'replier et déplier'(list) {
    const s = new Store(); s.load(list); const [el] = list; const seen = () => list.length - hiddenOf(s.list(), o => Boolean(o.style.fold)).size;
    // Dans un cadre : tout ce qu'il contient se cache, une copie garde ses liens, déplier rend chaque élément tel quel.
    s.add(normalize({ key: 'box', type: 'frame', x: el.x - 200, y: el.y - 200, w: el.w + 400, h: el.h + 400 }));
    const before = s.list().map(o => ({ ...o })); s.update(foldFrame(s.get('box'), s.list(), true));
    assert.ok(hiddenOf(s.list()).has('k1'), 'caché avec son cadre'); assert.ok(!hiddenOf(s.list()).has('box'));
    const copy = cloneAll(s.list(), { dx: 5000 }); const both = [...s.list(), ...copy]; assert.equal(hiddenOf(both).size, 2 * hiddenOf(s.list()).size);
    s.update(foldFrame(s.get('box'), s.list(), false)); assert.deepEqual(s.list(), before); assert.ok(seen() >= 1);
    // En tête d'une branche : ce qui en descend se cache, la tête reste.
    if (el.type === 'frame' || el.type === 'pen') return;
    s.set('l1', { from: 'k1', to: 'k2' }); s.set('k1', { style: { fold: true } });
    const gone = hiddenOf(s.list()); assert.deepEqual([...below(kinship(s.list()), 'k1')], ['k2']); assert.ok(gone.has('k2') && gone.has('l1') && !gone.has('k1'));
  },
  async 'la carte mentale, dans chaque format'(list) {
    const map = toMap(list, { textOf: el => el.text || el.link?.name || el.type, loose: 'Hors carte', title: 'Tableau' });
    const drawn = ['frame', 'pen', 'stack'].includes(list[0].type);
    assert.equal(map.count, drawn ? 1 : 2);
    for (const [name, f] of Object.entries(FORMATS)) {
      const out = f.write(map);
      const back = await readMap(typeof out === 'string' ? new TextEncoder().encode(out) : out, `x.${f.ext}`);
      assert.equal(back.count, map.count, name);
      if (!drawn && list[0].text) assert.equal(back.roots[0].children[0].text, name === 'markdown' ? list[0].text.replace(/\n/g, ' ') : list[0].text, name);
      if (!drawn && list[0].link?.kind === 'url' && name !== 'mermaid') assert.equal(back.roots[0].children[0].link, list[0].link.url, name);
      const again = toElements(back, { measure: estimate }); again.forEach(finite);
      const s = new Store(); s.load(list); s.addAll(again); s.undo(); assert.equal(s.size, list.length);
    }
  },
};
test('chaque sorte d\'élément du modèle est croisée', () => { for (const type of TYPES) if (type !== 'line') assert.ok(Object.keys(KINDS).some(k => make(k).type === type), type); });
for (const kind of Object.keys(KINDS)) for (const [name, run] of Object.entries(OPERATIONS)) test(`${kind} × ${name}`, () => run(scene(kind)));

test('créer à tout zoom : la taille à l\'écran reste voisine', () => {
  for (let z = 0.01; z <= 16; z *= 1.07) {
    const px = 180 * scaleAt(z) * z;
    assert.ok(px > 60 && px < 510, `${z} : ${px} px`);
    if (z < 0.35 || z > 2.8) assert.ok(px > 120 && px < 260, `${z} : ${px} px`);
  }
  assert.equal(scaleAt(1), 1);
});
test('un lien ne se pose que là où sa pastille se voit', () => { assert.deepEqual(TYPES.filter(type => canHoldLink({ type })), ['note', 'text', 'shape', 'image']); });
test('étendue d\'une scène mêlée : finie, quelles que soient les échelles', () => { const list = Object.keys(KINDS).map((k, i) => ({ ...make(k), key: `k${i}` })); const u = extentOf(list, getter(list)); assert.ok(u.w > 20000 && Number.isFinite(u.h)); for (const el of list) assert.ok(boxOf(el).w > 0); });
