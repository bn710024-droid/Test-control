/**
 * Promotions, côté tour : contrôle d'une saisie, état affiché à l'équipe, forme publiée, et contrôle
 * d'une commande reçue. Fonctions pures (aucune lecture en base) : voir api/_promotions.js.
 */
import { PROMO_KINDS, PROMO_THEMES, bestDiscount, cartPromos, promoGains, promoLive, promoPrice } from './promotions.js';
import { CURRENCIES } from './zones.js';
import { priceLine } from './carts.js';

export const PROMO_LIMITS = { name: 40, button: 24, body: 120, percent: 90, qty: 1000, giftQty: 20, orders: 100000, products: 200 };
/** Une commande partie juste avant la fin d'une promotion garde son prix. */
export const PROMO_GRACE_MS = 15 * 60 * 1000;
const AMOUNT_MAX = { XOF: 100000000, EUR: 100000, USD: 100000 };

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const isCode = (c) => typeof c === 'string' && /^[A-Z]{2}$/.test(c);
const date = (v) => {
  const t = typeof v === 'string' && v ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
};
const ids = (v) => [...new Set((Array.isArray(v) ? v : []).filter((x) => typeof x === 'string' && x && x.length <= 60))];

/** `catalog` : `{ products: [{ id, name }], categories: [id], formatsOf: (productId) => [{ id, label }] }`. */
export function validatePromo(input, catalog, isImage = () => true) {
  const errors = {};
  // Remise réglée dans la fiche d'un produit : elle ne concerne que lui et n'a pas d'affiche.
  const ownProduct = str(input?.own) ? catalog.products.find((p) => p.id === str(input.own)) : null;
  if (str(input?.own) && !ownProduct) errors.own = 'Ce produit n’existe plus au catalogue.';
  const own = ownProduct?.id ?? null;
  const src = own ? { ...input, name: ownProduct.name.slice(0, PROMO_LIMITS.name), body: '', kind: 'remise', theme: 'promo', scope: { mode: 'produits', ids: [own] }, banner: false, image_url: '', image_wide_url: '', button_label: '', max_orders: null } : input;
  const name = str(src?.name);
  if (!name) errors.name = 'Donnez un nom à la promotion : c’est le grand titre vu par le client.';
  else if (name.length > PROMO_LIMITS.name) errors.name = `Nom : ${PROMO_LIMITS.name} caractères au plus.`;
  const body = str(src?.body);
  if (body.length > PROMO_LIMITS.body) errors.body = `Texte : ${PROMO_LIMITS.body} caractères au plus.`;
  const kind = PROMO_KINDS.includes(src?.kind) ? src.kind : null;
  if (!kind) errors.kind = 'Choisissez ce que le client gagne.';
  const theme = src?.theme in PROMO_THEMES ? src.theme : 'promo';

  let percent = 0;
  if (kind === 'remise') {
    percent = Number(src.percent);
    if (!Number.isInteger(percent) || percent < 1 || percent > PROMO_LIMITS.percent) errors.percent = `Remise : un nombre entier de 1 à ${PROMO_LIMITS.percent} %.`;
  }

  const mode = ['rayons', 'produits'].includes(src?.scope?.mode) ? src.scope.mode : 'tout';
  const known = mode === 'rayons' ? catalog.categories : catalog.products.map((p) => p.id);
  const scope = { mode, ids: mode === 'tout' ? [] : ids(src.scope.ids).filter((x) => known.includes(x)).slice(0, PROMO_LIMITS.products) };
  if (mode !== 'tout' && scope.ids.length === 0) errors.scope = mode === 'rayons' ? 'Choisissez au moins un rayon.' : 'Choisissez au moins un produit.';

  let threshold = null;
  if (kind === 'cadeau' || kind === 'livraison') {
    const t = src.threshold ?? {};
    if (t.mode === 'quantite') {
      const qty = Number(t.qty);
      if (!Number.isFinite(qty) || qty <= 0 || qty > PROMO_LIMITS.qty) errors.threshold = `Quantité à acheter : de 1 à ${PROMO_LIMITS.qty}.`;
      threshold = { mode: 'quantite', qty, amounts: { XOF: null, EUR: null, USD: null } };
    } else {
      const amounts = {};
      for (const c of CURRENCIES) {
        const v = t.amounts?.[c];
        amounts[c] = null;
        if (v === null || v === undefined || v === '') continue;
        if (typeof v !== 'number' || !Number.isFinite(v) || v <= 0 || v > AMOUNT_MAX[c] || (c === 'XOF' && !Number.isInteger(v))) errors.threshold = `Montant à atteindre illisible (${c === 'XOF' ? 'F CFA, nombre entier' : c}).`;
        else amounts[c] = Math.round(v * 100) / 100;
      }
      if (!errors.threshold && CURRENCIES.every((c) => amounts[c] === null)) errors.threshold = 'Indiquez le montant à atteindre dans au moins une devise.';
      threshold = { mode: 'montant', qty: 0, amounts };
    }
  }

  let gift = null;
  if (kind === 'cadeau') {
    const product = catalog.products.find((p) => p.id === str(src.gift?.product_id));
    const formats = product ? catalog.formatsOf(product.id) : [];
    const formatId = str(src.gift?.format_id) || null;
    const qty = Number(src.gift?.qty ?? 1);
    if (!product) errors.gift = 'Choisissez le produit offert.';
    else if (formats.length > 0 && !formats.some((f) => f.id === formatId)) errors.gift = 'Choisissez l’emballage offert.';
    else if (!Number.isInteger(qty) || qty < 1 || qty > PROMO_LIMITS.giftQty) errors.gift = `Quantité offerte : de 1 à ${PROMO_LIMITS.giftQty}.`;
    else gift = { product_id: product.id, format_id: formats.length > 0 ? formatId : null, qty };
  }

  const cmode = ['pays', 'sauf'].includes(src?.countries?.mode) ? src.countries.mode : 'monde';
  const countries = { mode: cmode, list: cmode === 'monde' ? [] : ids(src.countries.list).filter(isCode) };
  if (cmode !== 'monde' && countries.list.length === 0) errors.countries = 'Choisissez au moins un pays.';

  const starts_at = date(src?.starts_at);
  const ends_at = date(src?.ends_at);
  // Sans date de fin : permis seulement à la remise d'un produit (jusqu'à ce que l'équipe l'enlève).
  const openEnded = !!own && !str(src?.ends_at);
  if (!ends_at && !openEnded) errors.ends_at = 'Une promotion a toujours une fin : choisissez sa date.';
  else if (ends_at && starts_at && Date.parse(ends_at) <= Date.parse(starts_at)) errors.ends_at = 'La fin doit venir après le début.';

  let max_orders = null;
  if (src?.max_orders !== null && src?.max_orders !== undefined && src?.max_orders !== '') {
    max_orders = Number(src.max_orders);
    if (!Number.isInteger(max_orders) || max_orders < 1 || max_orders > PROMO_LIMITS.orders) errors.max_orders = 'Nombre de commandes : un entier à partir de 1, ou vide.';
  }
  const image_url = str(src?.image_url);
  const image_wide_url = str(src?.image_wide_url);
  for (const [key, url] of Object.entries({ image_url, image_wide_url })) if (url && !isImage(url)) errors[key] = 'Image invalide : elle doit être envoyée depuis cette page.';
  const button_label = str(src?.button_label);
  if (button_label.length > PROMO_LIMITS.button) errors.button_label = `Texte du bouton : ${PROMO_LIMITS.button} caractères au plus.`;
  return {
    errors,
    value: { name, body, theme, kind, percent, scope, threshold, gift, include_promos: src?.include_promos === true, countries, starts_at, ends_at, max_orders, image_url, image_wide_url, button_label, own, notify: src?.notify === true, banner: src?.banner !== false, published: src?.published === true },
  };
}

/** `off` brouillon, `scheduled` programmée, `live` en cours, `full` limite atteinte, `ended` terminée. */
export function promoState(v, used = 0, now = Date.now()) {
  if (v.ends_at && Date.parse(v.ends_at) <= now) return 'ended';
  if (!v.published) return 'off';
  if (v.starts_at && Date.parse(v.starts_at) > now) return 'scheduled';
  return v.max_orders && used >= v.max_orders ? 'full' : 'live';
}

/** Promotion rangée → promotion publiée (shared/promotions.js). `doc` : catalogue v2. `null` : rien à publier. */
export function publishedPromo(id, v, doc) {
  let gift = null;
  if (v.kind === 'cadeau') {
    const p = (doc?.products ?? []).find((x) => x.id === v.gift?.product_id && x.available !== false);
    if (!p) return null; // cadeau retiré de la vente : la promotion ne promet rien
    const f = v.gift.format_id ? (p.formats ?? []).find((x) => x.id === v.gift.format_id && x.available !== false) : null;
    if (v.gift.format_id && !f) return null;
    gift = { productId: p.id, formatId: f?.id ?? null, qty: v.gift.qty, name: p.name, label: f?.label ?? '' };
  }
  return {
    id, name: v.name, body: v.body, theme: v.theme, kind: v.kind, percent: v.percent, scope: v.scope, threshold: v.threshold, gift,
    includePromos: v.include_promos, countries: v.countries, startsAt: v.starts_at, endsAt: v.ends_at, imageUrl: v.image_url || null, imageWideUrl: v.image_wide_url || null, banner: v.banner,
    ...(v.button_label ? { cta: v.button_label } : null), ...(v.own ? { own: v.own } : null),
  };
}

/**
 * Contrôle d'une commande de particulier : la tour refait le calcul d'après SON catalogue et SES
 * promotions. Les montants du client ne sont jamais corrigés en silence (il a vu un prix) : un écart
 * est signalé à l'équipe. Cadeaux et livraison offerte sont ceux que la TOUR accorde.
 *
 * `promos` : promotions publiables, celles finies depuis moins de 15 min comprises.
 * `fees` : forfaits réglés pour la zone de destination (`{ XOF, EUR, USD }`), ou `null`.
 */
export function controlOrder(order, body, { doc, promos, fees = null, now = Date.now() }) {
  const country = isCode(body?.accountCountry) ? body.accountCountry : null;
  if (!country) return null;
  const currency = order.currency;
  const destination = isCode(order.country) ? order.country : country;
  const notes = [];
  const applied = new Map();
  const offeredBefore = round2(Math.max(0, Number(body.transportOffered) || 0));
  let unknown = 0;
  let saved = 0;

  const cart = order.lines.map((l) => {
    const product = (doc.products ?? []).find((p) => p.id === String(l.product_id).split(':')[0]);
    // Une box a son prix à elle : elle compte pour un cadeau ou une livraison offerte, jamais remisée.
    const box = (doc.boxes ?? []).some((b) => b.id === l.product_id);
    const ref = product ? { id: product.id, category: product.category } : { id: l.product_id, category: box ? 'box' : '' };
    const base = priceLine(doc, { line_id: l.product_id, name: l.name }, { country: isCode(body.priceCountry) ? body.priceCountry : country, zoneCountry: country, pro: false });
    const line = { ...ref, qty: l.qty, price: l.unit_price, currency, discounted: false };
    if (!base.known || base.unit_price === null || base.currency !== currency) {
      unknown += 1;
      return line;
    }
    // Deux prix admis autour de la fin d'une promotion : avec, et sans.
    const tries = box ? [null, null] : [bestDiscount(promos, ref, country, now, PROMO_GRACE_MS), bestDiscount(promos, ref, country, now)];
    const hit = tries.map((d) => ({ d, price: d ? promoPrice(base.unit_price, currency, d.percent) : base.unit_price })).find((t) => Math.abs(t.price - (l.unit_price ?? -1)) < 0.011);
    if (!hit) {
      const due = tries[1] ? promoPrice(base.unit_price, currency, tries[1].percent) : base.unit_price;
      notes.push(`${l.name} : prix envoyé ${l.unit_price ?? 'absent'}, prix de la tour ${due} ${currency}.`);
      return line;
    }
    if (hit.d) {
      applied.set(hit.d.id, hit.d);
      saved = round2(saved + (base.unit_price - hit.price) * l.qty);
      l.base_price = base.unit_price;
      l.promo = hit.d.name;
      line.discounted = true;
    }
    return line;
  });

  const gains = promoGains(cartPromos(promos, cart, { country, destination, currency, now, grace: PROMO_GRACE_MS }));
  for (const g of gains.gifts) applied.set(g.promoId, promos.find((p) => p.id === g.promoId));
  const wanted = Array.isArray(body.gifts) ? body.gifts.filter((x) => typeof x === 'string') : [];
  const lost = wanted.filter((id) => !gains.gifts.some((g) => g.promoId === id));
  if (lost.length > 0) notes.push(`${lost.length} cadeau${lost.length > 1 ? 'x annoncés' : ' annoncé'} au client mais non accordé${lost.length > 1 ? 's' : ''} par la tour.`);
  if (offeredBefore > 0) {
    if (gains.shipping) applied.set(gains.shipping.id, gains.shipping);
    else notes.push(`Livraison annoncée offerte (${offeredBefore} ${currency}), mais aucune promotion ne l’accorde.`);
  }
  const fee = fees?.[currency];
  if (order.transport_cost > 0 && typeof fee === 'number' && Math.abs(fee - order.transport_cost) > 0.011) notes.push(`Livraison : ${order.transport_cost} envoyé, ${fee} ${currency} dans la tour.`);

  return {
    promos: [...applied.values()].map((p) => ({ id: p.id, name: p.name, kind: p.kind, ...(p.kind === 'remise' ? { percent: p.percent } : null) })),
    gifts: gains.gifts.map((g) => ({ promo_id: g.promoId, product_id: g.formatId ? `${g.productId}:${g.formatId}` : g.productId, name: g.label ? `${g.name} · ${g.label}` : g.name, qty: g.qty })),
    saved,
    transport_offered: gains.shipping ? offeredBefore : 0,
    check: { state: notes.length > 0 ? 'ecart' : unknown > 0 ? 'partiel' : 'ok', notes: notes.slice(0, 10), unknown },
  };
}
const round2 = (n) => Math.round(n * 100) / 100;

/** Promotions à garder pour le contrôle : en cours, ou finies depuis moins de 15 minutes. */
export const stillCounts = (p, now = Date.now()) => promoLive(p, now, PROMO_GRACE_MS);
