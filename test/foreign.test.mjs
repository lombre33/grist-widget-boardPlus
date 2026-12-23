// Les fichiers des autres outils : ce que Board+ y lit, ce qu'il y écrit, relu. Les contenus sont inventés ; la structure suit celle de vrais exports (docs/decisions.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { closedOf, fromJson, isDrawioPicture, readForeign, readSvg, WRITERS } from '../js/core/foreign/index.js';
import { fromExcalidraw } from '../js/core/excalidraw.js';
import { matrixOf, readPath, shapeOf } from '../js/core/foreign/svg-shapes.js';
import { normalize } from '../js/core/model.js';
import { zip } from '../js/core/zip.js';

const bytes = text => new TextEncoder().encode(text);
const read = (text, name) => readForeign(bytes(text), name);
const only = (own, type) => own.elements.filter(el => el.type === type);
// « A > B » : les liens, par le texte des formes qu'ils relient.
const links = own => { const by = new Map(own.elements.map(el => [el.key, el])); return only(own, 'line').map(l => `${by.get(l.from)?.text ?? '?'} > ${by.get(l.to)?.text ?? '?'}`).sort(); };
const svg = (body, more = '') => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="800" height="600"${more}>${body}</svg>`;
const sound = own => { for (const el of own.elements) for (const v of [el.x, el.y, el.w, el.h, el.rot, ...(el.style.p1 ?? []), ...(el.style.p2 ?? [])]) assert.ok(Number.isFinite(v), `${el.type} : ${v}`); };

test('SVG : la grammaire des tracés et des matrices', () => {
  assert.deepEqual(matrixOf('translate(10 20) scale(2)').map(Math.round), [2, 0, 0, 2, 10, 20]);
  assert.deepEqual(matrixOf('rotate(90 5 5)').map(Math.round), [0, 1, -1, 0, 10, 0]);
  const kinds = { rect: 'M0 0h80v40h-80z', diamond: 'M50 0L100 50 50 100 0 50Z', triangle: 'M50,0 100,80 0,80z', ellipse: 'M0 20A40 20 0 1 1 80 20A40 20 0 1 1 0 20Z', hexagon: 'M20 0H80L100 30 80 60H20L0 30Z', parallelogram: 'M20 0H100L80 50H0Z', round: 'M20 0h60a20 20 0 0120 20v10a20 20 0 01-20 20h-60a20 20 0 01-20-20v-10a20 20 0 0120-20z' };
  for (const [shape, d] of Object.entries(kinds)) assert.equal(shapeOf(readPath(d)[0])?.shape, shape, shape);
  // Un cercle fait de quatre courbes, comme l'écrivent la plupart des outils.
  assert.equal(shapeOf(readPath('M100 50C100 77.6 77.6 100 50 100S0 77.6 0 50 22.4 0 50 0s50 22.4 50 50z')[0]).shape, 'ellipse');
  const turned = shapeOf(readPath('M0 0h80v40h-80z', matrixOf('rotate(30)'))[0]);
  assert.equal(turned.shape, 'rect'); assert.ok(Math.abs(turned.w - 80) < 0.5 && Math.abs(turned.rot - 30) < 0.5);
  assert.equal(shapeOf(readPath('M0 0C40 90 60 -40 90 30L20 80Z')[0]), null);
});
test('SVG : formes, textes dans leur forme, flèches rattachées, étiquette', () => {
  const own = readSvg(svg(`<defs><marker id="m"><path d="M0 0L10 5 0 10z"/></marker><style>.boite{fill:#cfe3ff;stroke:#2563c9}</style></defs><rect width="800" height="600" fill="#fff"/>
    <g transform="translate(50 50)"><rect class="boite" width="160" height="80" rx="4"/><text x="80" y="38" text-anchor="middle" font-size="14">Recevoir</text><text x="80" y="56" text-anchor="middle" font-size="14">la demande</text></g>
    <path d="M400 50L460 90 400 130 340 90z" fill="#fff1a8" stroke="#000"/><text x="400" y="95" text-anchor="middle" font-size="14">Complet ?</text>
    <line x1="210" y1="90" x2="338" y2="90" stroke="#333" marker-end="url(#m)"/><text x="274" y="84" text-anchor="middle" font-size="11">tri</text>
    <ellipse cx="400" cy="300" rx="70" ry="40" fill="none" stroke="#b42318" stroke-dasharray="4 3"/><text x="400" y="305" text-anchor="middle" font-size="14" font-weight="bold">Fin</text>
    <path d="M400 130V250" stroke="#333" fill="none"/><path d="M394 250h12l-6 10z" fill="#333"/><text x="600" y="500" font-size="20">À côté</text>`));
  sound(own);
  assert.deepEqual(only(own, 'shape').map(el => [el.style.shape, el.text]), [['rect', 'Recevoir\nla demande'], ['diamond', 'Complet ?'], ['ellipse', 'Fin']]);
  assert.deepEqual(links(own), ['Complet ? > Fin', 'Recevoir\nla demande > Complet ?']);
  assert.deepEqual(only(own, 'line').map(l => [l.text, l.style.end]), [['tri', 'triangle'], ['', 'triangle']]);
  assert.deepEqual(only(own, 'text').map(el => el.text), ['À côté']);
  const [box, , end] = only(own, 'shape'); assert.ok(Math.abs(box.x - 50) < 0.1 && Math.abs(box.w - 160) < 0.1); assert.ok(end.style.dash && end.style.bold);
});
test('SVG : un cadre en pointillés dessiné côté par côté redevient une forme', () => {
  const own = readSvg(svg('<g fill="none" stroke="#888" stroke-dasharray="6 4"><path d="M10 0H190"/><path d="M190 0A10 10 0 0 1 200 10"/><path d="M200 10V90"/><path d="M200 90A10 10 0 0 1 190 100"/><path d="M190 100H10"/><path d="M10 100A10 10 0 0 1 0 90"/><path d="M0 90V10"/><path d="M0 10A10 10 0 0 1 10 0"/></g><text x="20" y="150">Texte</text>'));
  assert.equal(own.elements.length, 2); assert.equal(only(own, 'shape')[0].style.dash, true);
});
test('SVG : rien d\'actif ni d\'extérieur ne passe', () => {
  const own = readSvg(svg('<script>alert(1)</script><rect width="100" height="60" fill="#cfe3ff" onclick="alert(1)"/><text x="10" y="30">Mot</text><image href="https://example.org/suivi.png" width="50" height="50"/><image href="javascript:alert(1)" width="50" height="50"/><path d="M300 300C340 390 360 260 390 330L320 380Z" fill="red" onload="alert(1)" style="background:url(https://example.org/x)"/><use href="https://example.org/a.svg#x"/>'));
  assert.equal(own.ignored.images, 2);
  const inside = own.images.map(i => Buffer.from(i.data.split(',')[1], 'base64').toString()).join('');
  assert.ok(inside.includes('<path')); assert.ok(!/script|on\w+=|https:\/\/example|javascript|url\(/.test(inside + JSON.stringify(own.elements)));
  // Un `use` qui se contient lui-même s'arrête.
  assert.ok(readSvg(svg('<g id="a"><rect width="50" height="50"/><use href="#a" x="60"/></g><text x="5" y="90">fin</text>')).elements.length < 200);
});
test('SVG : une icône, un logo ou un fichier abîmé ne donne pas cent morceaux', () => {
  assert.equal(readSvg(svg('<path d="M10 10C40 90 60 -40 90 30L20 80Z" fill="#c00"/><path d="M50 10C80 90 90 -40 130 30L60 80Z" fill="#0c0"/>')), null);
  assert.equal(readSvg('<html><body/></html>'), null);
  assert.throws(() => readSvg('<svg><g></svg>'));
});
// Un texte dessiné comme le fait Lucid : une lettre, un <use>.
function letters() {
  const ids = new Map();
  const sign = c => { if (!ids.has(c)) ids.set(c, ids.size); return `g${ids.get(c)}`; };
  const write = (text, x, y) => { let at = x; return [...text].map(c => { at += 7; return c === ' ' ? '' : `<use xlink:href="#${sign(c)}" transform="translate(${at} ${y})"/>`; }).join(''); };
  const defs = () => `<defs>${[...ids].map(([, i]) => `<path id="g${i}" d="M0 0C${i % 7} -9 5 -8 5 0L${2 + i / 20} -3Z"/>`).join('')}</defs>`;
  return { write, defs };
}
test('SVG aux lettres dessinées : en images seul, en vrais textes avec le CSV du même tableau', () => {
  const pen = letters();
  const [a, b] = ['Accueillir les partenaires', 'Mesurer les effets produits'];
  const body = `<path d="M0 0h300v80h-300z" fill="#cfe3ff"/><g fill="#111">${pen.write(a, 40, 45)}</g><path d="M400 0h300v80h-300z" fill="#cfe3ff"/><g fill="#111">${pen.write(b, 440, 45)}</g><path d="M300 40H390" stroke="#111" fill="none"/><path d="M388 34l12 6-12 6z" fill="#111"/>`;
  const file = svg(pen.defs() + body);
  const alone = readSvg(file);
  assert.equal(alone.letters, 2); assert.equal(only(alone, 'image').length, 2); assert.ok(only(alone, 'image').every(i => i.group && only(alone, 'shape').some(s => s.group === i.group)), 'le mot suit sa forme');
  const both = readSvg(file, { words: [a, b, 'Un texte de trop'] });
  assert.equal(both.letters, 0); assert.deepEqual(links(both), [`${a} > ${b}`]); assert.equal(both.images.length, 0);
});

const LUCID = { pages: [{ title: 'Page 1', items: { shapes: [{ id: 'a', class: 'ProcessBlock', textAreas: [{ label: 'Text', text: 'Préparer' }] }, { id: 'b', class: 'DecisionBlock', textAreas: [{ label: 'Text', text: 'Valide ?' }], linkUrl: 'https://example.org/' }, { id: 'c', class: 'RectangleBlock', textAreas: [{ text: 'Zone' }], contains: ['a', 'b'] }, { id: 'v', class: 'RectangleBlock', textAreas: [] }], lines: [{ id: 'l', endpoint1: { style: 'None', connectedTo: 'a' }, endpoint2: { style: 'Arrow', connectedTo: 'b' }, textAreas: [{ text: 'puis' }] }, { id: 'm', endpoint1: { connectedTo: 'a' }, endpoint2: {}, textAreas: [] }], groups: [], layers: [] } }] };
test('Lucid : JSON et CSV rangés d\'après leurs liens, pertes comptées', async () => {
  const own = fromJson(LUCID);
  sound(own);
  assert.deepEqual(links(own), ['Préparer > Valide ?']); assert.equal(only(own, 'line')[0].text, 'puis'); assert.ok(own.placeless); assert.deepEqual(own.ignored, { empty: 1, links: 1 });
  const [a, b, zone] = ['Préparer', 'Valide ?', 'Zone'].map(t => own.elements.find(el => el.text === t));
  assert.equal(b.style.shape, 'diamond'); assert.equal(b.link.url, 'https://example.org/'); assert.ok(zone.x <= Math.min(a.x, b.x) && zone.x + zone.w >= Math.max(a.x + a.w, b.x + b.w), 'le conteneur entoure');
  const csv = 'Id,Name,Shape Library,Page ID,Contained By,Group,Line Source,Line Destination,Source Arrow,Destination Arrow,Status,Text Area 1\n1,Document,,,,,,,,,Draft,Essai\n2,Page,,,,,,,,,,Page 1\n3,Process,Flowchart Shapes,2,,,,,,,,"Lire, trier"\n4,Terminator,Flowchart Shapes,2,,,,,,,,Fin\n5,Line,,2,,,3,4,None,Arrow,,\n';
  const rows = await read(csv, 'x.csv');
  assert.deepEqual(links(rows), ['Lire, trier > Fin']); assert.ok(rows.placeless);
});
test('Klaxoon, Miro, Mural : une idée, une note ; un CSV sans titres aussi', async () => {
  const own = await read('\ufeffFirstname;Lastname;Email;Type;Text;Categories;Dimensions;Color Hexa;Color Label;Likes;Created;File\nAda;L;a@example.org;idea;Du vert;Lieu;;#8BC34A;;3;;\nBo;M;b@example.org;idea;"Du\ncalme";Temps;;#F44336;;0;;\n', 'idees.csv');
  const notes = only(own, 'note'); assert.deepEqual(notes.map(n => n.text).sort(), ['Du\ncalme', 'Du vert']); assert.ok(new Set(notes.map(n => n.color)).size === 2);
  assert.ok(!JSON.stringify(own.elements).includes('@example.org'), 'aucune adresse de personne sur le tableau');
  assert.equal(only(await read('un\ndeux\ntrois\n', 'x.csv'), 'note').length, 3);
});
test('draw.io : couleurs, texte riche, conteneur, connecteurs, étiquette', async () => {
  const own = await read('<mxfile><diagram name="Page"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="a" value="&lt;b&gt;Un&lt;/b&gt;&lt;br&gt;deux" style="rounded=1;fillColor=#dae8fc;strokeColor=#6c8ebf;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="120" height="60" as="geometry"/></mxCell><mxCell id="b" value="Choix" style="rhombus;" vertex="1" parent="1"><mxGeometry x="240" y="30" width="100" height="80" as="geometry"/></mxCell><mxCell id="e" value="oui" style="edgeStyle=orthogonalEdgeStyle;" edge="1" parent="1" source="a" target="b"><mxGeometry relative="1" as="geometry"/></mxCell></root></mxGraphModel></diagram></mxfile>', 'x.drawio');
  assert.deepEqual(links(own), ['Un\ndeux > Choix']); assert.equal(only(own, 'line')[0].text, 'oui'); assert.equal(only(own, 'shape')[1].style.shape, 'diamond');
});
test('BPMN, canevas, Mermaid : formes et liens', async () => {
  const di = (id, x) => `<bpmndi:BPMNShape bpmnElement="${id}"><dc:Bounds x="${x}" y="80" width="100" height="80"/></bpmndi:BPMNShape>`;
  const bpmn = await read(`<?xml version="1.0"?><bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"><bpmn:process id="p"><bpmn:task id="a" name="Lire"/><bpmn:task id="b" name="Classer"/><bpmn:sequenceFlow id="f" sourceRef="a" targetRef="b"/></bpmn:process><bpmndi:BPMNDiagram><bpmndi:BPMNPlane bpmnElement="p">${di('a', 100)}${di('b', 300)}<bpmndi:BPMNEdge bpmnElement="f"><di:waypoint x="200" y="120"/><di:waypoint x="300" y="120"/></bpmndi:BPMNEdge></bpmndi:BPMNPlane></bpmndi:BPMNDiagram></bpmn:definitions>`, 'x.bpmn');
  assert.deepEqual(links(bpmn), ['Lire > Classer']);
  const canvas = fromJson({ nodes: [{ id: '1', type: 'text', text: 'Un', x: 0, y: 0, width: 200, height: 80 }, { id: '2', type: 'text', text: 'Deux', x: 300, y: 0, width: 200, height: 80 }], edges: [{ id: 'e', fromNode: '1', toNode: '2' }] });
  assert.deepEqual(links(canvas), ['Un > Deux']);
  assert.deepEqual(links(await read('flowchart LR\n  a[Un] -->|vite| b{Deux}\n  b --> c((Trois))\n', 'x.mmd')), ['Deux > Trois', 'Un > Deux']);
});
test('Excalidraw : note, lien, tracé fermé ; ce qui manque est compté', () => {
  const base = { x: 0, y: 0, width: 100, height: 80, strokeColor: '#1e1e1e', backgroundColor: 'transparent' };
  const own = fromExcalidraw({ type: 'excalidraw', elements: [{ ...base, id: '1', type: 'stickynote' }, { ...base, id: '2', type: 'text', containerId: '1', text: 'Mot' }, { ...base, id: '3', type: 'embeddable', link: 'https://example.org/' }, { ...base, id: '4', type: 'line', points: [[0, 0], [50, 0], [50, 50], [0, 0]] }, { ...base, id: '5', type: 'image', fileId: 'x' }], files: {} });
  assert.deepEqual(own.elements.map(el => el.type), ['note', 'card', 'pen']); assert.equal(own.elements[0].text, 'Mot'); assert.deepEqual(own.ignored, { images: 1 });
});
test('écrire puis relire : draw.io, Visio, canevas, CSV', async () => {
  const list = [normalize({ key: 'a', type: 'shape', x: 0, y: 0, w: 160, h: 80, text: 'Départ & <fin>', color: 'blue', style: { shape: 'rect', fill: 'soft' } }), normalize({ key: 'b', type: 'note', x: 300, y: 0, w: 180, h: 180, text: 'Une note\nà lire', color: 'yellow', style: {} }), normalize({ key: 'l', type: 'line', from: 'a', to: 'b', text: 'suite', style: { route: 'elbow', end: 'triangle' } }), normalize({ key: 't', type: 'text', x: 0, y: 200, w: 200, h: 40, text: '=1+1', style: { size: 18 } })];
  const ctx = { get: k => list.find(el => el.key === k), name: 'Essai' };
  for (const [format, w] of Object.entries(WRITERS)) {
    const data = w.write(list, ctx);
    const raw = data instanceof Uint8Array ? data : bytes(typeof data === 'string' ? data : JSON.stringify(data));
    const own = format === 'canvas' ? fromJson(JSON.parse(new TextDecoder().decode(raw))) : await readForeign(raw, `x.${w.ext}`);
    sound(own);
    const texts = own.elements.map(el => el.text);
    for (const t of ['Départ & <fin>', 'Une note\nà lire']) assert.ok(texts.includes(t), `${format} : ${t}`);
    if (format === 'csv') assert.ok(new TextDecoder().decode(raw).includes("'=1+1"), 'aucune formule ne part dans un tableur'); else { assert.deepEqual(links(own), ['Départ & <fin> > Une note\nà lire'], format); assert.ok(texts.includes('=1+1')); }
  }
});
test('formats fermés, images de draw.io, fichiers inconnus ou abîmés', async () => {
  assert.equal(closedOf('sauvegarde.RTB'), 'miro'); assert.equal(closedOf('plan.vsd'), 'visio'); assert.equal(closedOf('plan.vsdx'), null);
  assert.ok(isDrawioPicture('a.drawio.png')); assert.ok(!isDrawioPicture('a.png'));
  assert.equal(await read('bonjour', 'x.xml'), null);
  assert.equal(await readForeign(zip([['a.txt', bytes('x')]]), 'x.zip'), null);
  await assert.rejects(async () => read('<mxfile><diagram>', 'x.drawio'));
});
