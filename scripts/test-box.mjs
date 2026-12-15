// Box d'une annonce : saisie, forme publiée, prix d'un panier et d'une commande, copies identiques.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { boxAmount, boxContents, boxPrice, boxWeight } from '../shared/box.js';
import { boxSoldOut, publishedBox, validateBox } from '../shared/box-form.js';
import { priceLine } from '../shared/carts.js';
import { campaignsOf } from '../shared/catalog-v2.js';
import { controlOrder } from '../shared/promo-form.js';

let passed = 0;
const test = (name, fn) => { fn(); passed += 1; console.log(`ok  ${name}`); };
const RAW = { items: [{ product_id: 'mangue', amount: 2, unit: 'kg' }, { product_id: 'banane', amount: 500, unit: 'g' }], prices: { XOF: 15000, EUR: 25 }, details: ' Cadeau ', stock: 10 };
const check = (src) => { const e = {}; return { e, v: validateBox(src, ['mangue', 'banane', 'citronvert'], e) }; };

test('saisie juste', () => {
  const { e, v } = check(RAW);
  assert.deepEqual(e, {});
  // Plus d'euro chez les particuliers : le prix en euros saisi n'est pas gardé.
  assert.deepEqual(v.prices, { XOF: 15000, USD: null });
  assert.equal(v.details, 'Cadeau');
});
test('saisie refusée : vide, quantité, prix, francs à virgule, stock', () => {
  assert.ok(check({ ...RAW, items: [] }).e.box_items);
  assert.ok(check({ ...RAW, items: [{ product_id: 'inconnu', amount: 1, unit: 'kg' }] }).e.box_items);
  assert.ok(check({ ...RAW, items: [{ product_id: 'mangue', amount: 0, unit: 'kg' }] }).e.box_items);
  assert.ok(check({ ...RAW, prices: {} }).e.box_prices);
  assert.ok(check({ ...RAW, prices: { XOF: 150.5 } }).e.box_prices);
  assert.ok(check({ ...RAW, prices: { EUR: -1 } }).e.box_prices);
  assert.ok(check({ ...RAW, stock: 1.5 }).e.box_stock);
});
const BOX = publishedBox(check(RAW).v, (id) => ({ mangue: 'Mangue', banane: 'Banane' })[id]);
test('textes : quantités, poids total, contenu pour l’équipe', () => {
  assert.equal(boxAmount({ amount: 3, unit: 'sachet' }), '3 sachets');
  assert.equal(boxWeight(BOX.items), '2,5 kg');
  assert.equal(boxWeight([...BOX.items, { amount: 1, unit: 'piece' }]), null, 'un poids inconnu : aucun total inventé');
  assert.deepEqual(boxContents(BOX), ['Mangue · 2 kg', 'Banane · 500 g']);
});
test('prix : jamais converti', () => {
  assert.equal(boxPrice(BOX, 'XOF'), 15000);
  assert.equal(boxPrice(BOX, 'USD'), null);
});
test('stock épuisé', () => {
  assert.equal(boxSoldOut({ stock: 10 }, 9), false);
  assert.equal(boxSoldOut({ stock: 10 }, 10), true);
  assert.equal(boxSoldOut({ stock: null }, 999), false);
});
const doc = { products: [], boxes: [{ id: 'a-1', name: 'Box surprise', box: BOX }] };
test('panier : la box est chiffrée dans la devise du client, ou pas du tout', () => {
  const line = { line_id: 'a-1', name: 'x' };
  assert.deepEqual([priceLine(doc, line, { country: 'SN', zoneCountry: 'SN' }).unit_price, priceLine(doc, line, { country: 'FR', zoneCountry: 'FR' }).known], [15000, false]);
  // Hors Sénégal, la box se paie en dollars : sans prix en $, elle n'est pas chiffrée (son prix en € ne sert plus).
  assert.equal(priceLine(doc, line, { country: 'US', zoneCountry: 'US' }).known, false);
  assert.equal(priceLine(doc, line, { country: 'SN', pro: true }).known, false);
});
const order = (price) => ({ type: 'particulier', currency: 'XOF', country: 'SN', transport_cost: 0, lines: [{ product_id: 'a-1', name: 'Box surprise', qty: 1, unit_price: price }] });
const all = { id: 'bf', name: 'BF', kind: 'remise', percent: 20, scope: { mode: 'tout', ids: [] }, countries: { mode: 'monde', list: [] }, startsAt: null, endsAt: '2099-01-01T00:00:00Z' };
test('commande : prix juste accepté même pendant un Black Friday, prix truqué signalé', () => {
  assert.equal(controlOrder(order(15000), { accountCountry: 'SN' }, { doc, promos: [all] }).check.state, 'ok');
  assert.equal(controlOrder(order(100), { accountCountry: 'SN' }, { doc, promos: [] }).check.state, 'ecart');
});
test('une box compte pour la livraison offerte', () => {
  const ship = { ...all, id: 's', kind: 'livraison', threshold: { mode: 'montant', amounts: { XOF: 10000 } }, includePromos: false };
  assert.deepEqual(controlOrder(order(15000), { accountCountry: 'SN', transportOffered: 2000 }, { doc, promos: [ship] }).promos.map((p) => p.id), ['s']);
});
test('annonce publiée : la box suit, sans produit ; une box sans image n’existe pas', () => {
  const [c] = campaignsOf([{ key: 'a-1', id: null, link: 'box', imageUrl: 'u', title: 'Box', box: BOX, buttonLabel: 'Découvrir' }]);
  assert.deepEqual([c.id, c.link, c.cta, c.box.items.length], [null, 'box', 'Découvrir', 2]);
  assert.equal(campaignsOf([{ key: 'a', id: null, link: 'box', box: BOX }]).length, 0);
});
test('les copies de l’application et du site sont identiques à la tour', () => {
  const read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r/g, '');
  for (const dir of ['../../app/lib/', '../../site/src/lib/']) if (fs.existsSync(new URL(dir, import.meta.url))) for (const ext of ['js', 'd.ts']) assert.equal(read(`${dir}box.${ext}`), read(`../shared/box.${ext}`));
});
console.log(`\n${passed} tests réussis`);
