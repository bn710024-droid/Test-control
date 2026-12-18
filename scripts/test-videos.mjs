// Vidéos : catégorie, produits liés, prénom seul sur un commentaire public.
import assert from 'node:assert/strict';
import { firstName, topicOf, videoProducts } from '../shared/videos.js';
assert.equal(topicOf('recette'), 'recette');
assert.equal(topicOf('<b>'), '');
assert.equal(topicOf(undefined), '', 'une ancienne vidéo, sans catégorie, reste valable');
assert.deepEqual(videoProducts(['mangue', 'mangue', 'retiré', 3], ['mangue', 'banane']), ['mangue']);
assert.deepEqual(videoProducts(undefined, ['mangue']), []);
assert.equal(videoProducts(Array.from({ length: 20 }, (_, i) => `p${i}`), Array.from({ length: 20 }, (_, i) => `p${i}`)).length, 6);
assert.equal(firstName('  Aminata Diop '), 'Aminata');
assert.equal(firstName(''), 'Client');
console.log('vidéos : tout est bon');
