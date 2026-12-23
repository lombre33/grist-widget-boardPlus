// Les vidéos et les liens : reconnaître une adresse, ne monter que celles des deux lecteurs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { canPicture, canPreview, isImageUrl, linkCard, pageOf, parseVideo, pictured, playerUrl, videoOf, watchUrl, withPage } from '../js/core/video.js';
import { fromText } from '../js/core/clipboard.js';
import { normalize } from '../js/core/model.js';
import { toSvg } from '../js/core/svg.js';
import { estimate } from '../js/core/textfit.js';

const ID = 'aB3-_xyz012';
test('adresses de YouTube et de Vimeo, avec leur départ et leur clé', () => {
  for (const [url, start = 0] of [[`https://www.youtube.com/watch?v=${ID}`], [`https://youtu.be/${ID}?t=90`, 90], [`https://m.youtube.com/watch?list=x&v=${ID}&t=1m30s`, 90], [`https://www.youtube.com/shorts/${ID}`], [`https://www.youtube.com/live/${ID}?feature=share`], [`https://www.youtube-nocookie.com/embed/${ID}?start=5`, 5], [`<iframe width="560" src="https://www.youtube.com/embed/${ID}?si=a&amp;start=5" allowfullscreen></iframe>`, 5]]) assert.deepEqual(parseVideo(url), { site: 'youtube', id: ID, start }, url);
  for (const [url, id, start = 0] of [['https://vimeo.com/76979871', '76979871'], ['https://vimeo.com/76979871/0a1b2c3d4e#t=12s', '76979871/0a1b2c3d4e', 12], ['https://player.vimeo.com/video/76979871?h=0a1b2c3d4e', '76979871/0a1b2c3d4e'], ['https://vimeo.com/channels/staffpicks/76979871', '76979871'], ['https://vimeo.com/showcase/123/video/456', '456']]) assert.deepEqual(parseVideo(url), { site: 'vimeo', id, start }, url);
});
test('tout le reste n\'est pas une vidéo', () => {
  for (const url of ['', 'bonjour', 'https://example.org/watch?v=aB3-_xyz012', 'https://youtube.com.example.org/watch?v=aB3-_xyz012', 'https://www.youtube.com/watch?v=court', 'https://www.youtube.com/@chaine', 'https://www.youtube.com/playlist?list=PL1', 'javascript:alert(1)', `https://a:b@www.youtube.com/watch?v=${ID}`, `https://www.youtube.com:8443/watch?v=${ID}`, `https://www.youtube.com/watch?v=${ID}"><script>`, 'https://vimeo.com/categories', '<iframe src="https://example.org/x"></iframe>']) assert.equal(parseVideo(url), null, url);
});
test('l\'adresse du lecteur commence toujours par l\'un des deux hôtes ouverts, et se relit', () => {
  for (const url of [`https://youtu.be/${ID}?t=90`, 'https://vimeo.com/76979871/0a1b2c3d4e#t=12s']) {
    const v = parseVideo(url);
    assert.match(playerUrl(v), /^https:\/\/(www\.youtube-nocookie\.com\/embed|player\.vimeo\.com\/video)\//);
    assert.deepEqual(parseVideo(watchUrl(v)), v); assert.deepEqual(parseVideo(playerUrl(v)), v);
  }
  assert.equal(playerUrl({ site: 'youtube', id: '../../x', start: 0 }), ''); assert.equal(playerUrl({ site: 'autre', id: ID }), '');
});
test('coller un lien : une carte vidéo, une carte de lien, le code « intégrer » compris', () => {
  const [v] = fromText(`<iframe src="https://www.youtube.com/embed/${ID}"></iframe>`); assert.equal(v.type, 'card'); assert.equal(videoOf(v).id, ID); assert.ok(v.h > 200);
  const [l] = fromText('https://example.org/page'); assert.equal(videoOf(l), null); assert.equal(l.h, 84);
  assert.equal(videoOf(normalize({ type: 'note', link: { kind: 'url', url: `https://youtu.be/${ID}` } })), null, 'une note avec un lien reste une note');
  assert.ok(isImageUrl('https://example.org/a/b.PNG?x=1')); assert.ok(!isImageUrl('https://example.org/png'));
});
test('le dessin exporté montre une vignette, jamais une adresse chargée ailleurs', () => {
  const el = normalize(linkCard(`https://youtu.be/${ID}`, { text: 'La visite' }));
  const { svg } = toSvg([el], { get: () => null, measure: estimate, cardOf: () => ({ kind: 'Vidéo YouTube', title: 'La visite', lines: [el.link.url], poster: true }) });
  assert.match(svg, /<circle/); assert.doesNotMatch(svg, /href=|<image|youtube\.com/);
});
test('l\'aperçu d\'une page : https seulement, jamais une vidéo, se pose et se retire', () => {
  const [el] = fromText('https://example.org/page');
  assert.ok(canPreview(el)); assert.equal(pageOf(el), null, 'rien sans qu\'on le demande');
  const on = normalize({ ...el, ...withPage(el, true) }); assert.equal(pageOf(on), 'https://example.org/page'); assert.ok(on.w >= 480);
  const off = normalize({ ...on, ...withPage(on, false) }); assert.equal(pageOf(off), null); assert.deepEqual(off.link, el.link);
  for (const url of ['http://example.org', `https://youtu.be/${ID}`, 'mailto:a@example.org']) assert.ok(!canPreview({ type: 'card', link: { kind: 'url', url } }), url);
});
test('une capture collée illustre la carte d\'un lien ou d\'une vidéo, jusque dans l\'export', () => {
  const [el] = fromText('https://example.org/page');
  assert.ok(canPicture(el)); assert.ok(!canPicture({ type: 'card', link: { kind: 'row' } })); assert.ok(!canPicture({ type: 'image' }));
  const on = normalize({ ...el, ...pictured({ ...el, link: { ...el.link, page: true } }, 'k1') });
  assert.equal(on.style.image, 'k1'); assert.equal(pageOf(on), null, 'l\'image prend la place de l\'aperçu');
  const data = 'data:image/png;base64,AAAA';
  const { svg } = toSvg([on], { get: () => null, measure: estimate, cardOf: () => ({ kind: 'Lien', title: 'x', lines: [], picture: data }) });
  assert.ok(svg.includes(data)); assert.doesNotMatch(svg, /<circle/);
});
