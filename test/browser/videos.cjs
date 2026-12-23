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
  test('vidéo × maquette : elle se lit sur l\'écran lu, Échap la ferme avant de quitter', async t => {
    await fake(t);
    await t.clear();
    if (!(await t.page.locator('.bp-studio:visible').count())) { await t.tool('studio'); await t.page.waitForSelector('.bp-studio'); }
    await t.page.click('[data-id="tab-frames"]');
    await t.page.locator('.bp-studio').getByRole('button', { name: 'Ordinateur' }).click();
    await t.page.waitForTimeout(400);
    await paste(t, 'https://youtu.be/aB3-_xyz012');
    await t.page.waitForSelector('.bp-poster');
    await t.page.keyboard.press('Escape');
    const title = await t.box('.bp-frame-title');
    await t.page.mouse.click(title.x + 8, title.y + 6);
    await t.page.locator('[data-id="play"]').first().click();
    await t.page.waitForSelector('.bp-reader:visible');
    await t.page.waitForTimeout(200);
    await t.page.click('.bp-reader .bp-play');
    await t.page.waitForSelector('.bp-reader .bp-player iframe');
    const [a, b] = [await t.box('.bp-reader .bp-poster'), await t.box('.bp-player')];
    near(a.x, b.x, 1.5, 'x'); near(a.y, b.y, 1.5, 'y'); near(a.width, b.width, 1.5, 'largeur');
    await t.shot('maquette-video');
    await t.page.keyboard.press('Escape');
    assert.equal(await t.page.locator('.bp-player').count(), 0);
    assert.equal(await t.page.locator('.bp-reader:visible').count(), 1);
    await t.page.keyboard.press('Escape');
    assert.equal(await t.page.locator('.bp-reader:visible').count(), 0);
  });
};
