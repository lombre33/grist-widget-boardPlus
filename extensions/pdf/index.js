// L'extension « Lecture de PDF » : ouvre un PDF choisi par la personne et rend ses pages en images, avec pdf.js, que la suite porte (la même copie que Publipostage+). Le fichier ne quitte pas la page.
// Réglages mesurés par la suite : pas de code évalué (`isEvalSupported`), le moteur tourne dans la page (`verbosity: 0` tait son avertissement), les pages se lisent une à une.
import { h } from '../../kit/js/dom.js';

const SIDE = 1500; // pixels du plus grand côté d'une page : lisible en zoomant, léger dans une cellule de Grist
const HEAVY = 1_400_000; // signes de la donnée écrite
const fail = reason => Object.assign(new Error(reason), { reason });
const isPdf = bytes => { for (let i = 0; i < Math.min(1024, bytes.length - 4); i++) if (bytes[i] === 0x25 && bytes[i + 1] === 0x50 && bytes[i + 2] === 0x44 && bytes[i + 3] === 0x46 && bytes[i + 4] === 0x2d) return true; return false; };

// `ask(encore)` rend le mot de passe, ou null pour renoncer. Rejette avec `reason` : 'notPdf', 'password', 'oldBrowser', 'unreadable'.
export async function openPdf(pdfjs, file, ask) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!isPdf(bytes)) throw fail('notPdf');
  if (typeof Map.prototype.getOrInsertComputed !== 'function' || typeof WeakMap.prototype.getOrInsertComputed !== 'function') throw fail('oldBrowser');
  const task = pdfjs.getDocument({ data: bytes, isEvalSupported: false, verbosity: 0 });
  let refused = false;
  const stop = () => { refused = true; task.destroy().catch(() => {}); };
  task.onPassword = (update, why) => { ask(why === pdfjs.PasswordResponses?.INCORRECT_PASSWORD).then(word => { if (typeof word === 'string') update(word); else stop(); }, stop); };
  let pdf;
  try { pdf = await task.promise; await pdf.getPage(1); } catch (error) { if (!refused) task.destroy().catch(() => {}); throw fail(refused || error?.name === 'PasswordException' ? 'password' : 'unreadable'); }
  return {
    count: pdf.numPages,
    close: () => task.destroy().catch(() => {}),
    // Une page en image sur fond blanc ; `w` et `h` sont ses points, comme sur le papier.
    async page(n) {
      const page = await pdf.getPage(n);
      const paper = page.getViewport({ scale: 1 });
      const canvas = h('canvas');
      for (let side = SIDE; ; side = Math.round(side * 0.75)) {
        const viewport = page.getViewport({ scale: side / Math.max(paper.width, paper.height) });
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport, background: 'rgb(255,255,255)' }).promise;
        const webp = canvas.toDataURL('image/webp', 0.9);
        const data = webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/png');
        if (data.length <= HEAVY || side < 400) { page.cleanup(); return { data, w: paper.width, h: paper.height }; }
      }
    },
  };
}
