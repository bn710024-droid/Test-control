// Photos de l'application réglées dans la tour (shared/scenes.js).   node scripts/test-scenes.mjs
import assert from 'node:assert/strict';
import { validateScenes, publishedScenes, sceneUrls, NO_PHOTO } from '../shared/scenes.js';

const test = (name, fn) => {
  fn();
  console.log(`ok  ${name}`);
};
const S = 'https://x.supabase.co/storage/v1/object/public/catalogue/';

test('photos envoyées par la tour gardées, cases vides = photo d’origine', () => {
  const { errors, value } = validateScenes({ pages: { marche: { phone: `${S}scenes/a.webp`, desktop: '' } }, steps: { validee: { desktop: `${S}scenes/b.webp` } } }, 'b2c', S);
  assert.deepEqual(errors, {});
  assert.deepEqual(value, { pages: { marche: { phone: `${S}scenes/a.webp` } }, steps: { validee: { desktop: `${S}scenes/b.webp` } } });
});
test('photo venue d’ailleurs refusée', () => {
  assert.ok(validateScenes({ pages: { marche: { phone: 'https://ailleurs.com/a.webp' } } }, 'b2c', S).errors['pages.marche.phone']);
});
test('« aucune photo » permis en haut des pages, pas dans le suivi', () => {
  const { errors, value } = validateScenes({ pages: { favoris: { phone: NO_PHOTO, desktop: NO_PHOTO } }, steps: { validee: { phone: NO_PHOTO } } }, 'b2c', S);
  assert.deepEqual(value.pages.favoris, { phone: NO_PHOTO, desktop: NO_PHOTO });
  assert.ok(errors['steps.validee.phone']);
});
test('pages et écrans inconnus ignorés ; les pros n’ont pas de suivi photo', () => {
  const { value } = validateScenes({ pages: { inconnue: { phone: `${S}a.webp` }, notifications: { desktop: `${S}a.webp` } }, steps: { validee: { phone: `${S}a.webp` } } }, 'b2b', S);
  assert.deepEqual(value, { pages: {}, steps: {} });
});
test('publication : rien de réglé = rien de publié', () => {
  assert.equal(publishedScenes({ pages: {}, steps: {} }), null);
  assert.equal(publishedScenes(null), null);
  assert.deepEqual(publishedScenes({ pages: { marche: { phone: NO_PHOTO } }, steps: {} }), { pages: { marche: { phone: NO_PHOTO } }, steps: {} });
});
test('photos à nettoyer : jamais « aucune »', () => {
  assert.deepEqual(sceneUrls({ pages: { a: { phone: `${S}1.webp`, desktop: NO_PHOTO } }, steps: { b: { desktop: `${S}2.webp` } } }), [`${S}1.webp`, `${S}2.webp`]);
});
