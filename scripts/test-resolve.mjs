// Catalogue calculé pour un pays (site web) : devise, emballages, offres pro.
//   node scripts/test-resolve.mjs
import assert from 'node:assert/strict';
import { resolveDocument, proOffersIn } from '../shared/resolve.js';

let n = 0;
const t = (name, fn) => { fn(); n += 1; console.log('ok', name); };
const fmt = (id, prices, extra = {}) => ({ id, label: id, available: true, prices, countries: { mode: 'zone', list: [] }, isDefault: false, ...extra });
const doc = {
  products: [
    { id: 'baobab', available: true, category: 'transformes', b2c: 'emballe', visibility: { mode: 'monde', countries: [] }, retail: null,
      formats: [fmt('sachet', { XOF: null, EUR: null, USD: 3.9 }), fmt('sachet-sn', { XOF: 2500, EUR: null, USD: null }, { countries: { mode: 'pays', list: ['SN'] }, isDefault: true })] },
    { id: 'ananas-seche', available: true, category: 'seches', b2c: 'emballe', visibility: { mode: 'monde', countries: [] }, retail: null, formats: [fmt('sachet', { XOF: null, EUR: null, USD: 2.9 })] },
    { id: 'pomme', available: true, category: 'fruits', b2c: 'frais', visibility: { mode: 'monde', countries: [] }, retail: null, formats: [] },
    { id: 'masque', available: false, category: 'fruits', b2c: 'emballe', visibility: { mode: 'monde', countries: [] }, formats: [fmt('x', { XOF: 1, EUR: 1, USD: 1 })] },
  ],
  categories: [{ id: 'transformes' }, { id: 'seches' }, { id: 'fruits' }],
  campaigns: [{ id: 'pomme' }, { id: null }],
  transport: { currency: 'ZONES', zones: [{ id: 'sn', label: 'Sénégal', fees: { XOF: 1000, EUR: 2, USD: null } }] },
};

t('Sénégal : F CFA, seul le baobab (Sachet Sénégal), rayons et annonces filtrés', () => {
  const r = resolveDocument(doc, { space: 'b2c', country: 'sn', lang: 'fr', all: false });
  assert.deepEqual(r.resolved, { space: 'b2c', country: 'SN', currency: 'XOF', lang: 'fr', transport: { zone: 'sn', label: 'Sénégal', fee: 1000, currency: 'XOF', home: true } });
  assert.deepEqual(r.products.map((p) => [p.id, p.price, p.currency, p.formats.map((f) => f.id)]), [['baobab', 2500, 'XOF', ['sachet-sn']]]);
  assert.deepEqual(r.categories.map((c) => c.id), ['transformes']);
  assert.deepEqual(r.campaigns, [{ id: null }]);
});
t('France : €, baobab et ananas séché ; produit frais éteint et produit masqué absents', () => {
  const r = resolveDocument(doc, { space: 'b2c', country: 'FR', lang: 'xx', all: false });
  assert.equal(r.resolved.lang, 'fr');
  assert.deepEqual(r.products.map((p) => [p.id, p.price]), [['baobab', 3.9], ['ananas-seche', 2.9]]);
});
t('Emballage : prix propre à la Côte d’Ivoire, la liste des prix des autres pays n’est pas envoyée', () => {
  const one = { ...doc, products: [{ ...doc.products[0], formats: [fmt('pot', { XOF: 4000, EUR: null, USD: 7 }, { countryPrices: [{ countries: ['CI'], price: 6.5 }] })] }] };
  const at = (country) => resolveDocument(one, { space: 'b2c', country, all: false }).products[0];
  assert.deepEqual(['SN', 'CI', 'FR'].map((c) => [at(c).price, at(c).formats[0].price, at(c).currency]), [[4000, 4000, 'XOF'], [6.5, 6.5, 'USD'], [7, 7, 'USD']]);
  assert.equal(at('CI').formats[0].countryPrices, undefined);
});
t('Sénégal : seulement les emballages en F CFA', () => {
  assert.deepEqual(resolveDocument(doc, { space: 'b2c', country: 'SN', all: false }).products.map((p) => [p.id, p.price, p.currency]), [['baobab', 2500, 'XOF']]);
});
const pro = { countries: { mode: 'all', list: [] }, offers: [
  { mode: 'avion', unit: 'kg', min: 500, step: 500, max: null, groups: { eu: { currency: 'EUR', EXW: 2, FOB: 2.5 }, af: { currency: 'XOF', EXW: 1500, FOB: null } }, exceptions: [{ countries: ['DE'], offered: false, currency: 'EUR', EXW: null, FOB: null }] },
  { mode: 'bateau', unit: 'conteneur', min: 1, step: 1, max: 10, groups: { eu: { currency: 'EUR', EXW: 1.2, FOB: null } }, exceptions: [] },
] };
t('Pros : FR € (avion ≠ bateau), MA F CFA, DE sans avion, US rien', () => {
  assert.deepEqual(proOffersIn(pro, 'FR').map((o) => [o.mode, o.currency, o.EXW]), [['avion', 'EUR', 2], ['bateau', 'EUR', 1.2]]);
  assert.deepEqual(proOffersIn(pro, 'MA').map((o) => [o.mode, o.currency, o.EXW, o.FOB]), [['avion', 'XOF', 1500, null]]);
  assert.deepEqual(proOffersIn(pro, 'DE').map((o) => o.mode), ['bateau']);
  const r = resolveDocument({ products: [{ id: 'm', available: true, category: 'x', pro }], categories: [{ id: 'x' }], campaigns: [] }, { space: 'b2b', country: 'US', all: false });
  assert.equal(r.products.length, 0);
});
// Phase de test (SHOW_ALL_PRODUCTS) : tout est publié, aucun prix inventé.
t('Tout le catalogue, Sénégal : produits sans prix présents à prix null, masqué toujours absent', () => {
  const r = resolveDocument(doc, { space: 'b2c', country: 'SN', all: true });
  assert.deepEqual(r.products.map((p) => [p.id, p.price, p.currency]), [['baobab', 2500, 'XOF'], ['ananas-seche', null, 'XOF'], ['pomme', null, 'XOF']]);
});
t('Tout le catalogue, produit réservé à un autre pays : visible', () => {
  const only = { ...doc, products: [{ ...doc.products[0], visibility: { mode: 'pays', countries: ['FR'] } }] };
  assert.equal(resolveDocument(only, { space: 'b2c', country: 'SN', all: true }).products.length, 1);
});
t('Tout le catalogue, pros US : mêmes offres, prix null, en $ (rien de converti)', () => {
  const r = resolveDocument({ products: [{ id: 'm', available: true, category: 'x', pro }], categories: [{ id: 'x' }], campaigns: [] }, { space: 'b2b', country: 'US', all: true });
  assert.deepEqual(r.products[0].offers.map((o) => [o.mode, o.currency, o.EXW, o.FOB]), [['avion', 'USD', null, null], ['bateau', 'USD', null, null]]);
});
t('Tout le catalogue, pros FR : les vrais prix restent', () => {
  const r = resolveDocument({ products: [{ id: 'm', available: true, category: 'x', pro }], categories: [{ id: 'x' }], campaigns: [] }, { space: 'b2b', country: 'FR', all: true });
  assert.deepEqual(r.products[0].offers.map((o) => [o.mode, o.EXW]), [['avion', 2], ['bateau', 1.2]]);
});
console.log(`\n${n} vérifications réussies`);
