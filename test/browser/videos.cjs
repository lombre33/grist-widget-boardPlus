// Vidéos et liens déposés, à la vraie souris. Les pages de YouTube et de Vimeo sont remplacées : l'essai ne sort pas de la machine. Chargé par run.cjs.
const assert = require('node:assert/strict');

const paste = (t, body) => t.page.evaluate(b => { const d = new DataTransfer(); d.setData('text/plain', b); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, body);
async function fake(t) {
  const asked = [];
  for (const host of ['https://www.youtube-nocookie.com/**', 'https://player.vimeo.com/**']) await t.context.route(host, r => { asked.push(r.request().url()); return r.fulfill({ contentType: 'text/html', body: '<title>faux lecteur</title><body>faux lecteur' }); });
  return asked;
}
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m} : ${a} / ${b}`);
module.exports = test => {
  test('vidéo : collée, rien n\'est chargé avant le clic, lue sur place, suit la vue, Échap la ferme', async t => {
    const asked = await fake(t);
    await t.clear();
    await paste(t, 'https://youtu.be/aB3-_xyz012?t=90');
    await t.page.waitForSelector('.bp-poster');
    await t.shot('video-vignette');
    assert.deepEqual(asked, []);
    const play = await t.box('.bp-play');
    await t.page.mouse.click(play.cx, play.cy);
    await t.page.waitForSelector('.bp-player iframe');
    await t.page.waitForTimeout(150);
    assert.deepEqual(asked, ['https://www.youtube-nocookie.com/embed/aB3-_xyz012?autoplay=1&rel=0&playsinline=1&start=90']);
    const fits = async () => { const [a, b] = [await t.box('.bp-poster'), await t.box('.bp-player')]; near(a.x, b.x, 1.5, 'x'); near(a.y, b.y, 1.5, 'y'); near(a.width, b.width, 1.5, 'largeur'); };
    await fits();
    await t.page.mouse.move(300, 600);
    await t.page.mouse.wheel(60, 40);
    await t.page.keyboard.down('Control'); await t.page.mouse.wheel(0, 40); await t.page.keyboard.up('Control');
    await t.page.waitForTimeout(100);
    await fits();
    await t.shot('video-lecture');
    await t.page.keyboard.press('Escape');
    assert.equal(await t.page.locator('.bp-player').count(), 0);
    await t.page.mouse.click(300, 600);
    const again = await t.box('.bp-play');
    await t.page.mouse.click(again.cx, again.cy);
    await t.page.waitForSelector('.bp-player');
    await t.page.getByRole('button', { name: 'Fermer la vidéo' }).click();
    assert.equal(await t.page.locator('.bp-player').count(), 0);
  });
  test('vidéo : annuler, supprimer ou quitter le tableau ferme le lecteur', async t => {
    await fake(t);
    await t.clear();
    await paste(t, 'https://vimeo.com/76979871');
    await t.page.waitForSelector('.bp-poster');
    const start = async () => { const p = await t.box('.bp-play'); await t.page.mouse.click(p.cx, p.cy); await t.page.waitForSelector('.bp-player'); };
    await start();
    await t.page.keyboard.press('Control+z');
    assert.equal(await t.page.locator('.bp-player').count(), 0);
    await t.page.keyboard.press('Control+Shift+z');
    await start();
    await t.page.click('[data-id="home"]');
    await t.page.waitForSelector('.bp-board');
    assert.equal(await t.page.locator('.bp-player').count(), 0);
  });
  test('vidéo : lue pendant une présentation, fermée à l\'écran suivant', async t => {
    await fake(t);
    await t.clear();
    await paste(t, 'https://vimeo.com/76979871');
    await t.page.waitForSelector('.bp-poster');
    await t.page.keyboard.press('Escape');
    for (const [a, b] of [[[250, 120], [1050, 660]]]) { await t.page.keyboard.press('f'); await t.drag(a, b); await t.page.keyboard.press('Escape'); await t.page.keyboard.press('Escape'); }
    await t.page.getByRole('button', { name: 'Présenter' }).first().click();
    await t.page.waitForTimeout(450);
    const p = await t.box('.bp-play');
    await t.page.mouse.click(p.cx, p.cy);
    await t.page.waitForSelector('.bp-player');
    await t.page.keyboard.press('Escape');
    assert.equal(await t.page.locator('.bp-player').count(), 0);
    assert.equal(await t.page.locator('.bp-app').getAttribute('data-mode'), 'present', 'Échap ferme d\'abord la vidéo');
  });
  test('lien d\'une image, texte glissé, fichier vidéo : chacun dit quoi faire', async t => {
    await t.clear();
    await paste(t, 'https://example.org/plan.png');
    await t.page.locator('.bp-toast', { hasText: 'copiez l\'image' }).waitFor();
    assert.equal(await t.count('card'), 1);
    await t.page.evaluate(() => { const d = new DataTransfer(); d.setData('text/uri-list', 'https://example.org/page'); document.querySelector('.bp-stage').dispatchEvent(new DragEvent('drop', { dataTransfer: d, clientX: 700, clientY: 300, bubbles: true, cancelable: true })); });
    assert.equal(await t.count('card'), 2);
    await t.page.setInputFiles('input[type="file"]', { name: 'film.mp4', mimeType: 'video/mp4', buffer: Buffer.from('x') });
    await t.page.locator('.bp-toast', { hasText: 'YouTube ou Vimeo' }).waitFor();
    assert.equal(await t.page.locator('.bp-node').count(), 2);
  });
  test('aperçu d\'une page : au clic, sans script, gardé quand la carte bouge, fermé, et chacun son clic', async t => {
    const asked = [];
    await t.context.route('https://example.org/**', r => { asked.push(r.request().headers().referer ?? ''); return r.fulfill({ contentType: 'text/html', body: '<title>x</title><body style="background:#cde"><h1>Une page</h1><script>document.body.textContent = "script exécuté"</script>' }); });
    await t.clear();
    await t.page.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', 'https://example.org/a'); d.setData('text/html', '<a href="https://example.org/a">Le <b>titre</b> de la page</a><img src="https://example.org/piege.png">'); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
    assert.match(await t.page.locator('.bp-card-title').innerText(), /^Le titre de la page$/);
    assert.deepEqual(asked, [], 'rien ne part au collage');
    await t.page.click('[data-id="page"]');
    const inside = t.page.frameLocator('.bp-page iframe');
    await inside.locator('h1').waitFor();
    assert.equal(await inside.locator('body').innerText(), 'Une page', 'le script n\'a pas tourné');
    assert.deepEqual(asked, [''], 'une seule demande, sans dire d\'où elle vient');
    await t.page.getByRole('button', { name: 'Fermer l\'aperçu' }).waitFor();
    await t.shot('apercu-page');
    const c = await t.box('.bp-page');
    await t.drag([c.cx, c.cy], [c.cx + 90, c.cy + 40]);
    await t.page.waitForTimeout(150);
    assert.equal(asked.length, 1, 'déplacer ne recharge pas');
    assert.ok((await t.box('.bp-page')).x > c.x + 60, 'la page ne retient pas la souris');
    await t.page.click('[data-id="page"]');
    assert.equal(await t.page.locator('.bp-page').count(), 0);
    await t.page.keyboard.press('Control+z');
    await t.page.locator('.bp-page-show').waitFor();
    assert.equal(asked.length, 1, 'revenue, la page attend un clic');
    const b = await t.box('.bp-page-show');
    await t.page.mouse.click(b.cx, b.cy);
    await inside.locator('h1').waitFor();
    assert.equal(asked.length, 2);
  });
  test('capture collée sur la carte d\'un lien : elle l\'illustre, puis se retire', async t => {
    await t.clear();
    await paste(t, 'https://example.org/page');
    const pic = () => t.page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 640; c.height = 400; const x = c.getContext('2d'); x.fillStyle = 'teal'; x.fillRect(0, 0, 640, 400); const blob = await new Promise(r => { c.toBlob(r); }); const d = new DataTransfer(); d.items.add(new File([blob], 'capture.png', { type: 'image/png' })); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
    await pic();
    await t.page.locator('.bp-poster img').waitFor();
    assert.equal(await t.count('image'), 0);
    await t.shot('lien-illustre');
    await t.page.click('[data-id="unpicture"]');
    assert.equal(await t.page.locator('.bp-poster').count(), 0);
    await t.page.keyboard.press('Escape');
    await pic();
    await t.page.locator('.bp-node[data-type="image"]').waitFor();
    assert.equal(await t.count('card'), 1, 'sans carte choisie, une image à part');
  });
};
