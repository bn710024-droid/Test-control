// Zones et devises des particuliers ; emballages visibles par pays ; emballage par défaut.
import assert from 'node:assert/strict';
import { currencyOf, packPriceIn, packVisibleIn, packsFor, priceAlerts } from '../shared/zones.js';
import { validatePackagings } from '../shared/catalog.js';

let passed = 0;
const test = (name, fn) => {
  fn();
  passed += 1;
  console.log(`ok  ${name}`);
};

test('devise par pays : Sénégal en F CFA, tous les autres pays en dollars', () => {
  assert.deepEqual(['SN', 'sn', 'CI', 'GW', 'FR', 'GB', 'US', 'MA', 'NG', '', null].map(currencyOf), ['XOF', 'XOF', 'USD', 'USD', 'USD', 'USD', 'USD', 'USD', 'USD', 'USD', 'USD']);
});
const sachet = { label: 'Sachet', available: true, prices: { XOF: 2500, EUR: 3.9, USD: 4.5 }, countries: { mode: 'zone', list: [] } };
const senegal = { label: 'Sachet Sénégal', available: true, prices: { XOF: 2000, EUR: null, USD: null }, countries: { mode: 'pays', list: ['SN'] }, is_default: true };
const sansEuro = { label: 'Pot', available: true, prices: { XOF: 4000, EUR: 6, USD: null }, countries: { mode: 'sauf', list: ['ML'] } };
test('emballage sans prix en dollars : invisible hors Sénégal, même avec un prix en euros', () => {
  assert.equal(packVisibleIn(sansEuro, 'FR'), false);
  assert.equal(packVisibleIn(sansEuro, 'US'), false);
});
test('« seulement ces pays » : vu au Sénégal, pas en Côte d’Ivoire', () => {
  assert.equal(packVisibleIn(senegal, 'SN'), true);
  assert.equal(packVisibleIn(senegal, 'CI'), false);
});
test('« sauf ces pays »', () => {
  const pot = { ...sansEuro, prices: { XOF: 4000, USD: 6 } };
  assert.equal(packVisibleIn(pot, 'ML'), false);
  assert.equal(packVisibleIn(pot, 'CI'), true);
  assert.equal(packVisibleIn(pot, 'SN'), true);
});
test('emballage par défaut en tête, sinon le premier visible', () => {
  assert.deepEqual(packsFor([sachet, senegal, sansEuro], 'SN').map((k) => k.label), ['Sachet Sénégal', 'Sachet', 'Pot']);
  assert.deepEqual(packsFor([sachet, senegal, sansEuro], 'FR').map((k) => k.label), ['Sachet']);
});
test('alerte devise probablement inversée', () => {
  assert.equal(priceAlerts({ XOF: 3.9 }).length, 1);
  assert.equal(priceAlerts({ EUR: 2500 }).length, 1);
  assert.equal(priceAlerts({ XOF: 2500, EUR: 3.9, USD: 4.5 }).length, 0);
});
test('validation : contenu et au moins un prix ; un seul « par défaut »', () => {
  const r = validatePackagings([
    { label: 'A', qty: 200, unit: 'g', prices: { XOF: null, EUR: null, USD: null } },
    { label: 'B', unit: 'g', prices: { EUR: 3 }, is_default: true },
    { label: 'C', qty: 1, unit: 'kg', prices: { USD: 5 }, is_default: true },
  ]);
  assert.ok(r.errors['packagings.0.prices']);
  assert.ok(r.errors['packagings.1.qty']);
  assert.deepEqual(r.value.map((k) => k.is_default), [false, true, false]);
});

test('prix propre à un pays : Côte d’Ivoire et Belgique, les autres gardent leur zone ; jamais converti', () => {
  const pot = { ...sachet, countryPrices: [{ countries: ['CI'], price: 6 }, { countries: ['BE'], price: 4.2 }] };
  assert.deepEqual(['SN', 'CI', 'FR', 'BE', 'US'].map((c) => packPriceIn(pot, c)), [2500, 6, 4.5, 4.2, 4.5]);
  const seulCI = { ...pot, prices: { XOF: null, EUR: null, USD: null }, countryPrices: [{ countries: ['CI'], price: 6 }] };
  assert.deepEqual(['CI', 'SN', 'FR'].map((c) => packVisibleIn(seulCI, c)), [true, false, false]);
});
test('validation du prix par pays : une seule monnaie, pas de doublon, pays où l’emballage est vendu', () => {
  const check = (countryPrices, extra = {}) => validatePackagings([{ label: 'Pot', qty: 200, unit: 'g', prices: { XOF: 4000 }, countryPrices, ...extra }]);
  const good = check([{ countries: ['CI', 'ML'], price: 7 }, { countries: ['FR'], price: 7.5 }]);
  assert.deepEqual(good.errors, {});
  assert.deepEqual(good.value[0].countryPrices, [{ countries: ['CI', 'ML'], price: 7 }, { countries: ['FR'], price: 7.5 }]);
  assert.ok(check([{ countries: ['SN', 'FR'], price: 5 }]).errors['packagings.0.countryPrices.0.countries']);
  assert.ok(check([{ countries: ['CI'], price: 5 }, { countries: ['CI'], price: 6 }]).errors['packagings.0.countryPrices.1.countries']);
  assert.ok(check([{ countries: ['SN'], price: 4500.5 }]).errors['packagings.0.countryPrices.0.price']);
  assert.ok(check([{ countries: ['CI'], price: null }]).errors['packagings.0.countryPrices.0.price']);
  assert.ok(check([{ countries: ['CI'], price: 4500 }], { countries: { mode: 'pays', list: ['SN'] } }).errors['packagings.0.countryPrices.0.countries']);
  assert.deepEqual(check([{ countries: ['FR'], price: 7.5 }], { prices: {} }).errors, {});
  assert.equal('countryPrices' in check([]).value[0], false);
});

console.log(`\n${passed}/${passed} tests réussis`);
