/** Box d'une annonce, côté tour : contrôle de la saisie, forme publiée, box connues d'une commande. */
import { BOX_UNITS } from './box.js';
import { CURRENCIES } from './zones.js';

export const BOX_LIMITS = { items: 30, amount: 1000, details: 400, stock: 100000 };
const PRICE_MAX = { XOF: 100000000, EUR: 100000, USD: 100000 };
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const round2 = (n) => Math.round(n * 100) / 100;

/** `src` : `{ items: [{ product_id, amount, unit }], prices, details, stock }`. Écrit dans `errors`. */
export function validateBox(src, productIds, errors) {
  const items = [];
  const seen = new Set();
  for (const raw of Array.isArray(src?.items) ? src.items : []) {
    const id = str(raw?.product_id);
    if (!productIds.includes(id) || seen.has(id)) continue;
    seen.add(id);
    const amount = Number(raw.amount);
    const unit = raw.unit in BOX_UNITS ? raw.unit : 'kg';
    if (!Number.isFinite(amount) || amount <= 0 || amount > (unit === 'g' ? 100000 : BOX_LIMITS.amount)) errors.box_items = 'Indiquez la quantité de chaque produit de la box.';
    items.push({ product_id: id, amount: round2(amount), unit });
  }
  if (items.length === 0) errors.box_items = 'Choisissez les produits de la box.';
  else if (items.length > BOX_LIMITS.items) errors.box_items = `${BOX_LIMITS.items} produits au plus dans une box.`;
  const prices = {};
  for (const c of CURRENCIES) {
    const v = src?.prices?.[c];
    prices[c] = null;
    if (v === null || v === undefined || v === '') continue;
    if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0 || v > PRICE_MAX[c] || (c === 'XOF' && !Number.isInteger(v))) errors.box_prices = `Prix de la box illisible (${c === 'XOF' ? 'F CFA, nombre entier' : c}).`;
    else prices[c] = round2(v);
  }
  if (!errors.box_prices && CURRENCIES.every((c) => prices[c] === null)) errors.box_prices = 'Fixez le prix de la box dans au moins une devise.';
  const details = str(src?.details);
  if (details.length > BOX_LIMITS.details) errors.box_details = `Présentation : ${BOX_LIMITS.details} caractères au plus.`;
  let stock = null;
  if (src?.stock !== null && src?.stock !== undefined && src?.stock !== '') {
    stock = Number(src.stock);
    if (!Number.isInteger(stock) || stock < 1 || stock > BOX_LIMITS.stock) errors.box_stock = 'Nombre de box : un entier à partir de 1, ou vide.';
  }
  return { items, prices, details, stock };
}

/** Box rangée → box publiée. `nameOf` : nom actuel d'un produit. */
export const publishedBox = (box, nameOf) => ({
  items: box.items.map((i) => ({ productId: i.product_id, name: nameOf(i.product_id) ?? i.product_id, amount: i.amount, unit: i.unit })),
  prices: box.prices,
  details: box.details ?? '',
});

/** Toutes les box vendues : l'annonce se retire comme si sa durée était écoulée. */
export const boxSoldOut = (box, used = 0) => !!box?.stock && used >= box.stock;
