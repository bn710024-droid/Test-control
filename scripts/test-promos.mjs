// Promotions : remises, cadeaux, livraison offerte ; contrôle d'une saisie et d'une commande.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { bestDiscount, cartPromos, leftText, promoGains, promoInCountry, promoLive, promoPrice, progressText, promoRule, remaining } from '../shared/promotions.js';
import { controlOrder, promoState, publishedPromo, validatePromo } from '../shared/promo-form.js';

let passed = 0;
const test = (name, fn) => { fn(); passed += 1; console.log(`ok  ${name}`); };
const NOW = Date.parse('2026-11-27T12:00:00Z');
const P = (o) => ({ id: 'p1', name: 'Black Friday', body: '', theme: 'blackfriday', kind: 'remise', percent: 20, scope: { mode: 'tout', ids: [] }, threshold: null, gift: null, includePromos: false, countries: { mode: 'monde', list: [] }, startsAt: '2026-11-27T00:00:00Z', endsAt: '2026-11-28T00:00:00Z', imageUrl: null, banner: true, ...o });
const bao = { id: 'baobab', category: 'transformes' };
const L = (o) => ({ ...bao, qty: 1, price: 2500, currency: 'XOF', discounted: false, ...o });
const ctx = { country: 'SN', currency: 'XOF', now: NOW };
const money = (n, c) => `${n} ${c}`;

test('prix remisé : franc entier en F CFA, centime sinon, jamais 0', () => {
  assert.equal(promoPrice(2500, 'XOF', 15), 2125);
  assert.equal(promoPrice(999, 'XOF', 33), 669);
  assert.equal(promoPrice(3.9, 'EUR', 20), 3.12);
  assert.equal(promoPrice(0.01, 'EUR', 90), 0.01);
});
test('période : ni avant le début, ni après la fin ; tolérance seulement si demandée', () => {
  assert.equal(promoLive(P({}), NOW), true);
  assert.equal(promoLive(P({ startsAt: '2026-11-27T13:00:00Z' }), NOW), false);
  assert.equal(promoLive(P({ endsAt: '2026-11-27T11:59:00Z' }), NOW), false);
  assert.equal(promoLive(P({ endsAt: '2026-11-27T11:59:00Z' }), NOW, 60 * 60000), true);
  assert.equal(promoLive(P({ endsAt: '' }), NOW), false);
});
test('deux remises ne s’additionnent jamais : la plus forte gagne', () => {
  const best = bestDiscount([P({}), P({ id: 'p2', percent: 35 }), P({ id: 'p3', percent: 10 })], bao, 'SN', NOW);
  assert.equal(best.id, 'p2');
});
test('pays : seulement, sauf, inconnu', () => {
  assert.equal(promoInCountry(P({ countries: { mode: 'pays', list: ['SN'] } }), 'FR'), false);
  assert.equal(promoInCountry(P({ countries: { mode: 'sauf', list: ['SN'] } }), 'FR'), true);
  assert.equal(promoInCountry(P({ countries: { mode: 'pays', list: ['SN'] } }), null), false);
});
test('rayon et produit', () => {
  assert.equal(bestDiscount([P({ scope: { mode: 'rayons', ids: ['seches'] } })], bao, 'SN', NOW), null);
  assert.ok(bestDiscount([P({ scope: { mode: 'produits', ids: ['baobab'] } })], bao, 'SN', NOW));
});
const ship = P({ id: 's', name: 'Livraison offerte', kind: 'livraison', threshold: { mode: 'montant', qty: 0, amounts: { XOF: 10000, EUR: null, USD: null } } });
const gift = P({ id: 'g', name: 'Cadeau', kind: 'cadeau', threshold: { mode: 'quantite', qty: 3, amounts: {} }, gift: { productId: 'bissap', formatId: null, qty: 1, name: 'Bissap', label: '' } });
test('livraison offerte : atteinte au montant exact, pas avant', () => {
  assert.equal(cartPromos([ship], [L({ qty: 3 })], ctx)[0].left, 2500);
  assert.equal(cartPromos([ship], [L({ qty: 4 })], ctx)[0].reached, true);
});
test('aucun montant dans la devise du client : la promotion ne s’applique pas, rien n’est converti', () => {
  assert.deepEqual(cartPromos([ship], [L({ currency: 'EUR', price: 5000, qty: 9 })], { ...ctx, currency: 'EUR' }), []);
});
test('lignes d’une autre devise jamais additionnées', () => {
  assert.equal(cartPromos([ship], [L({ qty: 3 }), L({ currency: 'EUR', price: 9000 })], ctx)[0].value, 7500);
});
test('livraison réservée au Sénégal : pas offerte pour une livraison en France', () => {
  const sn = { ...ship, countries: { mode: 'pays', list: ['SN'] } };
  assert.equal(cartPromos([sn], [L({ qty: 4 })], { ...ctx, destination: 'FR' }).length, 0);
  assert.equal(cartPromos([sn], [L({ qty: 4 })], { ...ctx, destination: 'SN' }).length, 1);
});
test('un produit remisé ne compte pas, sauf si l’équipe le permet', () => {
  const lines = [L({ qty: 4, discounted: true })];
  assert.equal(cartPromos([gift], lines, ctx)[0].reached, false);
  assert.equal(cartPromos([{ ...gift, includePromos: true }], lines, ctx)[0].reached, true);
});
test('gains et textes', () => {
  const x = cartPromos([gift, ship], [L({ qty: 2 })], ctx);
  assert.deepEqual(promoGains(x), { gifts: [], shipping: null });
  assert.equal(progressText(x[0], 'XOF', money), 'Plus que 1 article : Bissap offert');
  assert.equal(progressText(x[1], 'XOF', money), 'Plus que 5000 XOF : la livraison est offerte');
  assert.equal(promoRule(ship, 'EUR', money), null);
  assert.equal(leftText('2026-11-29T16:00:00Z', NOW), '2 j 04 h');
});
const catalog = { products: [{ id: 'baobab', name: 'Baobab' }, { id: 'mangue', name: 'Mangue' }], categories: ['transformes'], formatsOf: (id) => (id === 'baobab' ? [{ id: 'sachet', label: 'Sachet' }] : []) };
const form = { name: 'Black Friday', kind: 'remise', percent: 20, scope: { mode: 'tout' }, ends_at: '2026-11-28T00:00:00Z' };
test('saisie : nom, pourcentage, fin obligatoires', () => {
  assert.deepEqual(validatePromo(form, catalog).errors, {});
  assert.ok(validatePromo({ ...form, name: '' }, catalog).errors.name);
  for (const percent of [0, 91, 12.5, 'x']) assert.ok(validatePromo({ ...form, percent }, catalog).errors.percent);
  assert.ok(validatePromo({ ...form, ends_at: '' }, catalog).errors.ends_at);
  assert.ok(validatePromo({ ...form, starts_at: '2026-11-29T00:00:00Z' }, catalog).errors.ends_at);
});
test('saisie : cadeau avec emballage, seuil, produit inconnu', () => {
  const g = { ...form, kind: 'cadeau', threshold: { mode: 'quantite', qty: 3 }, gift: { product_id: 'baobab', format_id: 'sachet', qty: 1 } };
  assert.deepEqual(validatePromo(g, catalog).errors, {});
  assert.ok(validatePromo({ ...g, gift: { product_id: 'baobab', qty: 1 } }, catalog).errors.gift);
  assert.ok(validatePromo({ ...g, gift: { product_id: 'inconnu', qty: 1 } }, catalog).errors.gift);
  assert.ok(validatePromo({ ...g, threshold: { mode: 'montant', amounts: {} } }, catalog).errors.threshold);
  assert.ok(validatePromo({ ...g, threshold: { mode: 'montant', amounts: { XOF: 10.5 } } }, catalog).errors.threshold);
});
test('états', () => {
  const v = { published: true, starts_at: null, ends_at: '2026-11-28T00:00:00Z', max_orders: 2 };
  assert.equal(promoState(v, 0, NOW), 'live');
  assert.equal(promoState(v, 2, NOW), 'full');
  assert.equal(promoState({ ...v, published: false }, 0, NOW), 'off');
  assert.equal(promoState({ ...v, ends_at: '2026-11-27T00:00:00Z' }, 0, NOW), 'ended');
});
const doc = { products: [{ id: 'baobab', name: 'Baobab', category: 'transformes', available: true, visibility: { mode: 'monde' }, b2c: 'emballe', formats: [{ id: 'sachet', label: 'Sachet', prices: { XOF: 2500, EUR: null, USD: null }, countries: { mode: 'zone', list: [] } }] }] };
test('cadeau retiré de la vente : promotion non publiée', () => {
  const v = { kind: 'cadeau', gift: { product_id: 'baobab', format_id: 'sachet', qty: 1 } };
  assert.ok(publishedPromo('x', v, doc));
  assert.equal(publishedPromo('x', { ...v, gift: { product_id: 'bissap', qty: 1 } }, doc), null);
});
const order = (price, o = {}) => ({ currency: 'XOF', country: 'SN', transport_cost: 0, lines: [{ product_id: 'baobab:sachet', name: 'Baobab', qty: 5, unit_price: price }], ...o });
test('commande : prix remisé juste, prix truqué signalé, jamais corrigé en silence', () => {
  const ok = controlOrder(order(2000), { accountCountry: 'SN' }, { doc, promos: [P({})], now: NOW });
  assert.equal(ok.check.state, 'ok');
  assert.equal(ok.saved, 2500);
  const bad = order(1);
  const out = controlOrder(bad, { accountCountry: 'SN' }, { doc, promos: [P({})], now: NOW });
  assert.equal(out.check.state, 'ecart');
  assert.equal(bad.lines[0].unit_price, 1);
});
test('commande : juste après la fin, l’ancien et le nouveau prix passent ; plus tard, l’ancien est signalé', () => {
  const late = P({ endsAt: '2026-11-27T11:55:00Z' });
  for (const price of [2000, 2500]) assert.equal(controlOrder(order(price), { accountCountry: 'SN' }, { doc, promos: [late], now: NOW }).check.state, 'ok');
  assert.equal(controlOrder(order(2000), { accountCountry: 'SN' }, { doc, promos: [], now: NOW }).check.state, 'ecart');
});
test('commande : livraison et cadeau accordés par la tour, pas par le client', () => {
  const won = controlOrder(order(2500), { accountCountry: 'SN', transportOffered: 2000, gifts: ['g'] }, { doc, promos: [ship, gift], now: NOW });
  assert.equal(won.transport_offered, 2000);
  assert.equal(won.gifts[0].name, 'Bissap');
  assert.equal(won.check.state, 'ok');
  const fake = controlOrder(order(2500), { accountCountry: 'SN', transportOffered: 2000, gifts: ['g'] }, { doc, promos: [], now: NOW });
  assert.equal(fake.transport_offered, 0);
  assert.equal(fake.check.notes.length, 2);
});
test('ancienne application, sans pays du compte : pas de contrôle, la commande passe', () => {
  assert.equal(controlOrder(order(2500), {}, { doc, promos: [], now: NOW }), null);
});
test('remise d’un produit sans date de fin : toujours en cours, jamais de fausse urgence', () => {
  assert.equal(promoLive(P({ endsAt: null }), NOW + 400 * 86400000), true);
  assert.equal(promoLive(P({ endsAt: null, startsAt: '2027-01-01T00:00:00Z' }), NOW), false);
  assert.equal(promoLive(P({ endsAt: undefined }), NOW), false);
  assert.equal(remaining({ endsAt: null }, NOW), null);
  assert.equal(remaining({ endsAt: '2026-11-27T13:00:00Z' }, NOW), 'Encore 1 h 00 min');
});
test('remise de la fiche : réservée à ce produit, sans affiche ; la fin reste obligatoire ailleurs', () => {
  const cat = { products: [{ id: 'baobab', name: 'Poudre de baobab' }], categories: ['transformes'], formatsOf: () => [] };
  const own = validatePromo({ own: 'baobab', percent: 70, scope: { mode: 'tout' }, banner: true, ends_at: '', published: true, image_url: 'x' }, cat, () => false);
  assert.deepEqual(own.errors, {});
  assert.deepEqual(own.value.scope, { mode: 'produits', ids: ['baobab'] });
  assert.equal(own.value.banner, false);
  assert.equal(own.value.ends_at, null);
  assert.equal(own.value.name, 'Poudre de baobab');
  assert.equal(promoState(own.value, 0, NOW), 'live');
  assert.ok(validatePromo({ own: 'inconnu', percent: 70 }, cat).errors.own);
  assert.ok(validatePromo({ own: 'baobab', percent: 70, ends_at: 'demain' }, cat).errors.ends_at);
  assert.ok(validatePromo({ name: 'X', kind: 'remise', percent: 10, ends_at: '' }, cat).errors.ends_at);
  const pub = publishedPromo('r1', own.value, { products: [] });
  assert.equal(pub.endsAt, null);
  assert.equal(bestDiscount([pub, P({ percent: 20 })], bao, 'SN', NOW).id, 'r1');
});
test('affiche : deux photos et texte du bouton publiés, image étrangère refusée', () => {
  const cat = { products: [], categories: [], formatsOf: () => [] };
  const base = { name: 'BF', kind: 'remise', percent: 10, ends_at: '2027-01-01T00:00:00Z', image_url: 'ok1', image_wide_url: 'ok2', button_label: 'J’en profite' };
  const v = validatePromo(base, cat, (u) => u.startsWith('ok'));
  assert.deepEqual(v.errors, {});
  const pub = publishedPromo('p', v.value, { products: [] });
  assert.equal(pub.imageWideUrl, 'ok2');
  assert.equal(pub.cta, 'J’en profite');
  assert.ok(validatePromo({ ...base, image_wide_url: 'http://ailleurs' }, cat, (u) => u.startsWith('ok')).errors.image_wide_url);
  assert.ok(validatePromo({ ...base, button_label: 'x'.repeat(25) }, cat, () => true).errors.button_label);
});
test('les copies de l’application et du site sont identiques à la tour', () => {
  const read = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\r/g, '');
  for (const ext of ['js', 'd.ts'])
    for (const dir of ['../../app/lib/', '../../site/src/lib/']) {
      const url = new URL(`${dir}promotions.${ext}`, import.meta.url);
      if (fs.existsSync(new URL(dir, import.meta.url))) assert.equal(read(url), read(`../shared/promotions.${ext}`), `${dir}promotions.${ext}`);
    }
});
console.log(`\n${passed} tests réussis`);
