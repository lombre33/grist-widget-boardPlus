// Un tableau de 2 000 éléments : combien coûte une image quand on déplace, zoome, glisse. `N=2000 node test/perf/grand.cjs`. Sans carte graphique, le dessin est fait par le processeur : le temps de l'app (script, style, mise en page) est donné à part, c'est lui qui se compare.
const path = require('node:path');
const { chromium } = require('playwright');
const serve = require('../browser/serve.cjs');

const N = Number(process.env.N) || 2000;
(async () => {
  const { normalize } = await import('../../js/core/model.js');
  const { pack } = await import('../../js/core/clipboard.js');
  const side = Math.ceil(Math.sqrt(N));
  const kinds = [{ type: 'note', w: 170, h: 170 }, { type: 'shape', w: 180, h: 90 }, { type: 'text', w: 180, h: 40 }, { type: 'line' }];
  const list = Array.from({ length: N }, (_, i) => normalize({ key: `p${i}`, x: (i % side) * 220, y: Math.floor(i / side) * 220, z: i, text: `Idée ${i} à relire`, color: ['yellow', 'blue', 'green'][i % 3], ...kinds[i % 4], ...(i % 4 === 3 ? { from: `p${i - 3}`, to: `p${i - 2}`, text: '' } : {}) }));
  const server = await serve();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
  await page.goto(`http://localhost:${server.address().port}/`);
  await page.waitForSelector('.bp-node');
  await page.waitForTimeout(400);
  await page.keyboard.press('Control+a'); await page.keyboard.press('Delete');
  const took = await page.evaluate(async text => {
    const d = new DataTransfer(); d.setData('application/x-boardplus', text);
    const t = performance.now();
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
    await new Promise(r => { requestAnimationFrame(() => requestAnimationFrame(r)); });
    return Math.round(performance.now() - t);
  }, pack(list));
  await page.waitForTimeout(1500);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const cost = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  const measure = async (name, fn) => {
    await page.evaluate(() => { window.frames_ = []; let last = performance.now(); window.on_ = true; const tick = now => { window.frames_.push(now - last); last = now; if (window.on_) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    const a = await cost();
    await fn();
    const b = await cost();
    const frames = await page.evaluate(() => { window.on_ = false; return window.frames_.slice(2).sort((x, y) => x - y); });
    const ms = k => ((b[k] - a[k]) * 1000 / frames.length).toFixed(1);
    const at = q => Math.round(frames[Math.floor((frames.length - 1) * q)]);
    console.log(`${name.padEnd(34)} images ${String(frames.length).padStart(4)}  médiane ${at(0.5)} ms  95 % ${at(0.95)} ms  pire ${at(1)} ms  | par image : script ${ms('ScriptDuration')}, style ${ms('RecalcStyleDuration')}, mise en page ${ms('LayoutDuration')} ms`);
  };
  console.log(`${N} éléments posés en ${took} ms ; dessinés : ${await page.locator('.bp-node').count()}`);
  await page.mouse.move(640, 380);
  const wheel = async (n, dx, dy) => { for (let i = 0; i < n; i++) await page.mouse.wheel(dx, dy); };
  await page.keyboard.press('Escape');
  await measure('déplacer, tout visible', () => wheel(60, 12, 8));
  await page.keyboard.down('Control');
  await measure('zoomer', async () => { await wheel(40, 0, -60); await wheel(20, 0, 60); });
  await page.keyboard.up('Control');
  await measure('déplacer, de près', () => wheel(90, 25, 18));
  if (process.env.SHOTS) await page.screenshot({ path: path.join(__dirname, 'grand.png') });
  await page.keyboard.press('Shift+1');
  await page.waitForTimeout(500);
  await page.keyboard.press('Control+a');
  await measure('glisser toute la sélection', async () => { await page.mouse.move(640, 380); await page.mouse.down(); for (let i = 0; i < 40; i++) await page.mouse.move(640 + i * 4, 380 + i * 2); await page.mouse.up(); });
  await browser.close(); server.close();
})().catch(error => { console.error(error); process.exit(1); });
