// Le catalogue des modèles pour « Nouveau > Depuis un modèle » de la suite (guide des apps, 1.2, point 23) : modeles/modeles.json et une vignette WebP de 240 × 320 par modèle,
// tirés de js/core/templates.js et de js/texts.js. À relancer quand un modèle change : node tools/templates.cjs (Playwright et Chromium installés).
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const serve = require('../test/browser/serve.cjs');

const out = path.resolve(__dirname, '../modeles');
const TAGS = { retro: ['équipe', 'team'], kanban: ['suivi', 'tracking'], mindmap: ['idées', 'ideas'], flow: ['procédure', 'process'], swot: ['stratégie', 'strategy'], timeline: ['planning', 'schedule'], empathy: ['usagers', 'users'], meeting: ['animation', 'facilitation'],
  deck: ['présentation', 'slides'], banner: ['réseaux', 'social'], certificate: ['publipostage', 'mail merge'], site: ['maquette', 'mockup'], poster: ['affiche', 'poster'], invitation: ['invitation', 'invitation'], post: ['réseaux', 'social'], story: ['réseaux', 'social'], cover: ['rapport', 'report'], badge: ['publipostage', 'mail merge'], app: ['maquette', 'mockup'], widget: ['maquette', 'mockup'] };

(async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 700 }, locale: 'fr-FR' });
    await page.route('https://docs.getgrist.com/**', route => route.fulfill({ contentType: 'text/javascript', body: '' }));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.waitForSelector('.bp-node');
    const list = await page.evaluate(async () => {
      const load = p => import(new URL(p, document.baseURI).href);
      const [{ TEMPLATES, fromTemplate }, { TEXTS }, { toSvg }, { measure }, { I18n }] = await Promise.all(['js/core/templates.js', 'js/texts.js', 'js/core/svg.js', 'js/ui/render.js', 'kit/js/i18n.js'].map(load));
      const made = [];
      for (const { id, kind } of TEMPLATES) {
        const elements = fromTemplate(id, key => I18n.t(key)).filter((el, i, all) => all.some(o => o.style.kind) || !(el.type === 'text' && el.style.size === 32));
        const by = new Map(elements.map(el => [el.key, el]));
        // Un design d'une page se montre seul et en entier.
        const pages = elements.filter(el => el.type === 'frame');
        const frame = pages[0]?.style.kind === 'design' ? pages[0] : null;
        const { svg, width: w, height: h } = toSvg(elements, { frame, get: k => by.get(k), measure, imageOf: () => null, cardOf: () => ({ kind: '', title: '', lines: [] }), padding: 12 });
        const img = new Image();
        img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = 240; c.height = 320;
        const g = c.getContext('2d');
        g.fillStyle = frame ? '#dfe4ec' : '#ffffff';
        g.fillRect(0, 0, 240, 320);
        // Un modèle large se lit mal en entier dans une vignette haute : on en montre au plus une fois et demie la largeur, par son début.
        const k = Math.min(312 / h, Math.max(232 / w, frame ? 0 : Math.min(312 / h, 1.7 * 232 / w)));
        g.drawImage(img, w * k > 232 ? 4 : (240 - w * k) / 2, (320 - h * k) / 2, w * k, h * k);
        const text = key => TEXTS[key];
        made.push({ id, kind, nom: text(`tpl.${id}`), description: text(`tpl.${id}.why`), image: c.toDataURL('image/webp', 0.86) });
      }
      return made;
    });
    fs.mkdirSync(out, { recursive: true });
    for (const { id, image } of list) fs.writeFileSync(path.join(out, `${id}.webp`), Buffer.from(image.split(',')[1], 'base64'));
    fs.writeFileSync(path.join(out, 'modeles.json'), `${JSON.stringify(list.map(({ id, kind, nom, description }) => ({ id, type: 'tableau', nom, description, etiquettes: [{ fr: 'tableau blanc', en: 'whiteboard' }, { fr: TAGS[id][0], en: TAGS[id][1] }], vignette: `${id}.webp`, tables: true, ...(kind ? { extensions: ['design'] } : {}) })), null, 2)}\n`);
  } finally { await browser.close(); server.close(); }
})();
