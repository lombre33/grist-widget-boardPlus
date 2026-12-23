// BPMN 2.0 (.bpmn) : ce que donnent Lucidchart, Camunda, Bizagi et Signavio. On reprend le dessin (formes, places, flux), pas l'exécution du processus.
import { newKey, normalize } from '../model.js';
import { kid, kids, parseXml, rawText } from '../xml.js';
import { groupUp, label, paged, Tally } from './common.js';

const walk = (node, out = []) => { for (const c of node.children ?? []) if (typeof c === 'object') { out.push(c); walk(c, out); } return out; };
const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
const LOOK = [[/^participant$|^lane$/, null], [/Event$/, { shape: 'ellipse' }], [/Gateway$/, { shape: 'diamond' }], [/^dataStoreReference$/, { shape: 'cylinder' }], [/^dataObject|^dataInput|^dataOutput/, { shape: 'rect' }], [/^textAnnotation$/, { note: true }]];
const TINT = [[/^startEvent$/, 'green'], [/^endEvent$/, 'red'], [/Event$/, 'orange'], [/Gateway$/, 'yellow'], [/^data/, 'gray']];
const SIGN = { exclusiveGateway: '×', parallelGateway: '+', inclusiveGateway: '○', eventBasedGateway: '⬠', complexGateway: '✳' };
export const isBpmn = text => /<(?:\w+:)?definitions[\s>]/.test(text.slice(0, 4000)) && /bpmn/i.test(text.slice(0, 4000));
export function readBpmn(text) {
  const doc = parseXml(text);
  if (doc.name !== 'definitions') return null;
  const model = new Map(walk(doc).filter(n => n.attrs.id && !/^BPMN/.test(n.name)).map(n => [n.attrs.id, n]));
  const tally = new Tally();
  const diagrams = kids(doc, 'BPMNDiagram');
  const pages = diagrams.map((diagram, i) => {
    const plane = kid(diagram, 'BPMNPlane');
    const [frames, boxes, lines, keys] = [[], [], [], new Map()];
    for (const s of kids(plane, 'BPMNShape')) {
      const b = kid(s, 'Bounds')?.attrs;
      const node = model.get(s.attrs.bpmnElement);
      if (!b || !node) { tally.skip('shapes'); continue; }
      const [x, y, w, h] = [num(b.x), num(b.y), num(b.width), num(b.height)];
      const text = (node.name === 'textAnnotation' ? rawText(kid(node, 'text')) : node.attrs.name ?? '').trim();
      const look = LOOK.find(([re]) => re.test(node.name));
      const color = TINT.find(([re]) => re.test(node.name))?.[1] ?? 'blue';
      const key = newKey();
      keys.set(s.attrs.bpmnElement, key);
      if (look && !look[1]) { // un pool : un cadre ; une ligne d'eau, ou un pool d'une page déjà en cadre : une forme et son nom
        if (node.name === 'participant' && diagrams.length === 1) frames.push(normalize({ key, type: 'frame', x, y, w, h, text, color: 'gray' }));
        else frames.push(normalize({ key, type: 'shape', x, y, w, h, color: 'gray', style: { shape: 'rect', fill: 'none', width: 1 } }), ...(text ? [label(text, { x: x + 34, y: y + 4, size: 12, style: { bold: true } })] : []));
        continue;
      }
      const small = text && (w < 60 || h < 45);
      const group = small ? newKey() : '';
      boxes.push(normalize({ key, x, y, w, h, color, group, ...(look?.[1].note ? { type: 'note', color: 'yellow', text, style: { size: 12, align: 'left' } } : { type: 'shape', text: small ? SIGN[node.name] ?? '' : text || (SIGN[node.name] ?? ''), style: { shape: look?.[1].shape ?? 'round', fill: 'soft', size: SIGN[node.name] ? 20 : 12, width: node.name === 'endEvent' ? 4 : 2, ...(node.name === 'callActivity' ? { bold: true } : {}) } }) }));
      if (small) { const l = kid(kid(s, 'BPMNLabel'), 'Bounds')?.attrs; boxes.push(label(text, l && num(l.width) ? { x: num(l.x) + num(l.width) / 2, y: num(l.y), size: 12, align: 'center', group } : { x: x + w / 2, y: y + h + 4, size: 12, align: 'center', group })); }
    }
    for (const e of kids(plane, 'BPMNEdge')) {
      const node = model.get(e.attrs.bpmnElement);
      const pts = kids(e, 'waypoint').map(p => [num(p.attrs.x), num(p.attrs.y)]);
      if (!node || pts.length < 2) { tally.skip('links'); continue; }
      const ref = name => keys.get(node.attrs[name] ?? rawText(kid(node, name)).trim());
      const link = node.name === 'association' || /^data/.test(node.name);
      lines.push(normalize({ key: newKey(), type: 'line', from: ref('sourceRef'), to: ref('targetRef'), text: node.attrs.name ?? '', style: { route: pts.length > 2 ? 'elbow' : 'straight', end: link ? 'none' : 'triangle', dash: link || node.name === 'messageFlow', p1: pts[0], p2: pts.at(-1) } }));
    }
    return { name: diagram.attrs.name || model.get(plane?.attrs.bpmnElement)?.attrs.name || `Page ${i + 1}`, elements: groupUp([...frames, ...lines, ...boxes]) };
  });
  return { elements: paged(pages), images: [], ignored: tally.ignored };
}
