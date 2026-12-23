// Les pièces jointes : ne parler qu'aux serveurs que la page nomme, ne rien perdre de la cellule, et la photo d'une personne sur sa carte, à l'écran comme dans un export.
import test from 'node:test';
import assert from 'node:assert/strict';
import { allowedOrigins, createAttachments, firstOf, withFile } from '../js/grist/attachments.js';
import { createMemoryPort } from '../js/grist/memory.js';
import { guessAll, viewOf } from '../js/core/cards.js';
import { normalize } from '../js/core/model.js';
import { toSvg } from '../js/core/svg.js';
import { estimate } from '../js/core/textfit.js';

const page = policy => ({ querySelector: () => ({ getAttribute: () => policy }) });
const doc = page("default-src 'none'; connect-src 'self' https://grist.example https://*.example.org https://cdn.example/npm/ ; img-src 'self'");
const lab = ({ baseUrl = 'https://grist.example/api/docs/D/', status = 200, type = 'image/png', json = [7] } = {}) => {
  const calls = []; const asked = [];
  const api = { async getAccessToken(o) { asked.push(o); return { baseUrl, token: 'a b' }; } };
  const fetcher = async (url, options) => { calls.push({ url, ...options }); return { status, blob: async () => new Blob(['x'], { type }), json: async () => json }; };
  return { calls, asked, files: createAttachments({ api, doc, fetcher }) };
};
const col = (id, type) => ({ id, label: id, type, base: type.split(':')[0], refTable: null, visible: null, isFormula: false, choices: [], choiceOptions: {} });
const PEOPLE = { id: 'People', ref: 1, columns: [col('Name', 'Text'), col('Email', 'Text'), col('Photo', 'Attachments')] };

test('seules les adresses entières de la politique comptent : ni étoile, ni chemin', () => {
  assert.deepEqual(allowedOrigins(doc), ['https://grist.example']);
  assert.deepEqual(allowedOrigins(page('')), []);
  assert.deepEqual(allowedOrigins(null), []);
});
test('lire une photo : jeton en lecture seule, sans cookie, et seulement une image', async () => {
  const ok = lab();
  assert.equal((await ok.files.read(3)).type, 'image/png');
  assert.deepEqual(ok.asked, [{ readOnly: true }]);
  assert.equal(ok.calls[0].url, 'https://grist.example/api/docs/D/attachments/3/download?auth=a%20b');
  assert.equal(ok.calls[0].credentials, 'omit');
  for (const more of [{ type: 'image/svg+xml' }, { type: 'text/html' }, { status: 403 }]) assert.equal(await lab(more).files.read(3), null);
});
test('un autre serveur n\'est jamais appelé, et un jeton refusé ne casse rien', async () => {
  const away = lab({ baseUrl: 'https://ailleurs.example/api/docs/D' });
  assert.equal(await away.files.reachable(), false);
  assert.equal(await away.files.read(1), null);
  await assert.rejects(away.files.upload(new Blob(['x']), 'a.pdf'));
  assert.deepEqual(away.calls, []);
  assert.equal(await createAttachments({ api: { async getAccessToken() { throw new Error('non'); } }, doc }).reachable(), false);
});
test('déposer un fichier rend son numéro ; un refus se dit', async () => {
  const ok = lab();
  assert.equal(await ok.files.upload(new Blob(['x']), 'plan.pdf'), 7);
  assert.deepEqual(ok.asked, [{ readOnly: false }]);
  assert.equal(ok.calls[0].method, 'POST');
  assert.equal(ok.calls[0].body.get('upload').name, 'plan.pdf');
  await assert.rejects(lab({ status: 413 }).files.upload(new Blob(['x']), 'a.pdf'));
  await assert.rejects(lab({ json: {} }).files.upload(new Blob(['x']), 'a.pdf'));
});
test('joindre garde ce que la cellule tenait déjà', async () => {
  assert.deepEqual(withFile(null, 4), ['L', 4]);
  assert.deepEqual(withFile(['L', 1, 2], 4), ['L', 1, 2, 4]);
  assert.equal(firstOf(['L', 9, 2]), 9);
  for (const cell of [null, ['L'], '', 3, ['E', 'x']]) assert.equal(firstOf(cell), null);
  const port = createMemoryPort([]);
  assert.equal(await (await port.files.read(await port.files.upload(new Blob(['bonjour'])))).text(), 'bonjour');
  assert.equal(await port.files.read(99), null);
});
test('la photo d\'une personne : colonne devinée, même pour une carte posée avant qu\'elle existe', () => {
  assert.equal(guessAll(PEOPLE, 'person').photo, 'Photo');
  const row = { id: 1, Name: 'Zoé Durand', Email: 'z@example.org', Photo: ['L', 5, 6] };
  const old = { kind: 'row', table: 'People', row: 1, as: 'person', cols: { title: 'Name' } };
  assert.equal(viewOf(old, PEOPLE, row, new Map(), 'fr').photo, 5);
  assert.equal(viewOf(old, PEOPLE, { ...row, Photo: null }, new Map(), 'fr').photo, null);
  assert.equal(viewOf(old, { ...PEOPLE, columns: PEOPLE.columns.slice(0, 2) }, row, new Map(), 'fr').photo, undefined);
  assert.equal(guessAll({ ...PEOPLE, columns: [col('Name', 'Text'), col('Photo', 'Text')] }, 'person').photo, undefined, 'une photo en texte n\'est pas une pièce jointe');
});
test('l\'export montre la photo ou les initiales, sans toucher aux autres cartes', () => {
  const el = normalize({ key: 'c', type: 'card', x: 0, y: 0, link: { kind: 'row', table: 'People', row: 1, as: 'person' } });
  const draw = face => toSvg([el], { get: () => null, measure: estimate, imageOf: () => null, cardOf: () => ({ kind: 'Personne', title: 'Zoé Durand', lines: [], face }) }).svg;
  const photo = draw({ photo: 'data:image/png;base64,AAAA' });
  assert.match(photo, /clip-path="url\(#[^"]+\)"><image[^>]+AAAA/);
  assert.match(draw({ photo: null }), />ZD<\/text>/);
  assert.doesNotMatch(draw(undefined), /<image|>ZD</);
});
test('quelques colonnes d\'une table : une seule demande, en lecture ; null quand le serveur refuse, pour que la table se lise entière', async () => {
  const ok = lab({ json: { records: [{ fields: { id: 1, Name: 'Lettre' } }] } });
  assert.deepEqual(await ok.files.columns('Publipostage_Templates', ['Name']), [{ id: 1, Name: 'Lettre' }]);
  assert.deepEqual(ok.asked, [{ readOnly: true }]);
  assert.ok(ok.calls[0].url.endsWith(`&q=${encodeURIComponent('select "id", "Name" from "Publipostage_Templates"')}`) && ok.calls[0].credentials === 'omit');
  assert.equal(await lab({ status: 403 }).files.columns('T', ['Name']), null);
  assert.equal(await lab({ json: {} }).files.columns('T', ['Name']), null);
  assert.equal(await lab({ baseUrl: 'https://ailleurs.example/api' }).files.columns('T', ['Name']), null);
  assert.equal(await ok.files.columns('T"; drop', ['Name']), null);
});
