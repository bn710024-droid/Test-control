/**
 * MOTEUR DES PROMOTIONS — le même fichier, à l'identique, dans la tour (shared/), l'application
 * (lib/) et le site (src/lib/). La tour est la référence : `node scripts/test-promos.mjs` vérifie
 * que les trois copies sont les mêmes.
 *
 * Trois sortes de promotions (particuliers) :
 *  - `remise`    : − X % sur tout l'étal, des rayons ou des produits ;
 *  - `cadeau`    : à partir d'une quantité ou d'un montant, un produit offert (une fois par commande) ;
 *  - `livraison` : à partir d'une quantité ou d'un montant, la livraison offerte.
 *
 * Règles :
 *  - deux remises ne s'additionnent jamais sur un même produit : la plus forte gagne ;
 *  - un produit déjà remisé ne compte pas pour un cadeau ou une livraison offerte, sauf si
 *    l'équipe l'a permis (`includePromos`) ;
 *  - un montant à atteindre se règle par devise et n'est jamais converti : sans montant dans la
 *    devise du client, la promotion ne s'applique pas chez lui ;
 *  - la livraison n'est offerte que si le pays de DESTINATION est lui aussi concerné.
 */
export const PROMO_KINDS = ['remise', 'cadeau', 'livraison'];
export const PROMO_THEMES = {
  blackfriday: { label: 'Black Friday', accent: '#F5C344', deep: '#2A2108' },
  fetes: { label: 'Fêtes de fin d’année', accent: '#FF8A6B', deep: '#33150F' },
  ramadan: { label: 'Ramadan et Tabaski', accent: '#7FD8C4', deep: '#0D2A28' },
  promo: { label: 'Promotion', accent: '#A8D54F', deep: '#1D2810' },
};
export const themeOf = (id) => PROMO_THEMES[id] ?? PROMO_THEMES.promo;

const round2 = (n) => Math.round(n * 100) / 100;
const timeOf = (iso) => {
  const t = Date.parse(iso ?? '');
  return Number.isFinite(t) ? t : null;
};

/** En cours à cet instant. `grace` : tolérance après la fin (commande partie juste avant). */
export function promoLive(p, now = Date.now(), grace = 0) {
  const start = timeOf(p?.startsAt);
  const end = timeOf(p?.endsAt);
  // Sans fin : seulement la remise d'un produit réglée « jusqu'à ce que je l'enlève ». Une fin illisible n'est pas « sans fin ».
  const open = p?.endsAt === null;
  return !!p && (open || end !== null) && (start === null || now >= start) && (open || now < end + grace);
}

export function promoInCountry(p, country) {
  const list = Array.isArray(p?.countries?.list) ? p.countries.list : [];
  if (p?.countries?.mode === 'pays') return !!country && list.includes(country);
  if (p?.countries?.mode === 'sauf') return !!country && !list.includes(country);
  return true;
}

/** `product` : `{ id, category }`. */
export function promoCovers(p, product) {
  const ids = Array.isArray(p?.scope?.ids) ? p.scope.ids : [];
  if (p?.scope?.mode === 'produits') return ids.includes(product.id);
  if (p?.scope?.mode === 'rayons') return ids.includes(product.category);
  return true;
}

/** Prix remisé : au franc près en F CFA, au centime près sinon. Jamais 0. */
export function promoPrice(price, currency, percent) {
  if (typeof price !== 'number' || !(price > 0)) return price;
  const raw = (price * (100 - percent)) / 100;
  return currency === 'XOF' || currency === 'XAF' ? Math.max(1, Math.round(raw)) : Math.max(0.01, round2(raw));
}

/** La plus forte remise en cours sur ce produit, ou `null`. */
export function bestDiscount(promos, product, country, now = Date.now(), grace = 0) {
  let best = null;
  for (const p of promos ?? []) {
    if (p.kind !== 'remise' || !promoLive(p, now, grace) || !promoInCountry(p, country) || !promoCovers(p, product)) continue;
    if (!best || p.percent > best.percent) best = p;
  }
  return best;
}

/** Seuil d'une promotion pour cette devise : `{ unit: 'quantite' | 'montant', target }`, ou `null`. */
export function thresholdOf(p, currency) {
  const t = p?.threshold;
  if (t?.mode === 'quantite') return t.qty > 0 ? { unit: 'quantite', target: t.qty } : null;
  const amount = t?.amounts?.[currency];
  return typeof amount === 'number' && amount > 0 ? { unit: 'montant', target: amount } : null;
}

/**
 * Où en est un panier face aux cadeaux et aux livraisons offertes en cours.
 * `lines` : `{ id, category, qty, price, currency, discounted }` (`price` = prix payé, `null` : inconnu).
 * `ctx` : `{ country, destination, currency, now, grace }` — `destination` : pays de livraison s'il
 * est connu. Renvoie une entrée par promotion : `{ promo, unit, target, value, left, reached }`.
 */
export function cartPromos(promos, lines, { country, destination = null, currency, now = Date.now(), grace = 0 }) {
  const out = [];
  for (const promo of promos ?? []) {
    if (promo.kind === 'remise' || !promoLive(promo, now, grace) || !promoInCountry(promo, country)) continue;
    if (promo.kind === 'livraison' && destination && !promoInCountry(promo, destination)) continue;
    const goal = thresholdOf(promo, currency);
    if (!goal) continue;
    let value = 0;
    for (const l of lines) {
      if (l.price === null || l.currency !== currency || !promoCovers(promo, l) || (l.discounted && !promo.includePromos)) continue;
      value += goal.unit === 'quantite' ? l.qty : l.price * l.qty;
    }
    value = round2(value);
    out.push({ promo, ...goal, value, left: round2(Math.max(0, goal.target - value)), reached: value >= goal.target });
  }
  return out;
}

/** Ce qu'une commande gagne : cadeaux, et première livraison offerte atteinte. */
export function promoGains(progress) {
  const reached = progress.filter((x) => x.reached);
  return {
    gifts: reached.filter((x) => x.promo.kind === 'cadeau' && x.promo.gift).map((x) => ({ promoId: x.promo.id, ...x.promo.gift })),
    shipping: reached.find((x) => x.promo.kind === 'livraison')?.promo ?? null,
  };
}

/** Temps restant, en clair : « 2 j 04 h », « 5 h 12 min », « 3 min ». */
export function leftText(endsAt, now = Date.now()) {
  if (!endsAt) return 'sans date de fin';
  const ms = (timeOf(endsAt) ?? now) - now;
  if (ms <= 0) return 'terminée';
  const min = Math.ceil(ms / 60000);
  const two = (n) => String(n).padStart(2, '0');
  if (min >= 1440) return `${Math.floor(min / 1440)} j ${two(Math.floor((min % 1440) / 60))} h`;
  if (min >= 60) return `${Math.floor(min / 60)} h ${two(min % 60)} min`;
  return `${min} min`;
}

/** « Encore 2 j 04 h », ou `null` pour une remise sans date de fin : on n'invente pas d'urgence. */
export const remaining = (p, now = Date.now()) => (p.endsAt ? `Encore ${leftText(p.endsAt, now)}` : null);

const qtyText = (n) => String(n).replace('.', ',');
/** Étiquette courte : « −20 % », « 1 offert », « Livraison offerte ». */
export function promoTag(p) {
  if (p.kind === 'remise') return `−${qtyText(p.percent)} %`;
  return p.kind === 'cadeau' ? 'Cadeau' : 'Livraison offerte';
}
/** La règle, en une phrase. `money` : mise en forme d'un montant ; `null` si le client n'est pas concerné. */
export function promoRule(p, currency, money) {
  if (p.kind === 'remise') return `${promoTag(p)} sur ${p.scope?.mode === 'tout' ? 'tout l’étal' : 'une sélection de produits'}`;
  const goal = thresholdOf(p, currency);
  if (!goal) return null;
  const from = goal.unit === 'montant' ? `Dès ${money(goal.target, currency)} d’achats` : `Dès ${qtyText(goal.target)} article${goal.target > 1 ? 's' : ''}`;
  return p.kind === 'livraison' ? `${from}, la livraison est offerte` : `${from} : ${giftText(p.gift)}`;
}
export const giftText = (g) => `${g.qty > 1 ? `${g.qty} × ` : ''}${g.name}${g.label ? ` (${g.label})` : ''} offert${g.qty > 1 ? 's' : ''}`;
/** « Plus que 3 500 F CFA et la livraison est offerte » / « Livraison offerte ». */
export function progressText(x, currency, money) {
  const win = x.promo.kind === 'livraison' ? 'la livraison est offerte' : giftText(x.promo.gift);
  if (x.reached) return x.promo.kind === 'livraison' ? 'Livraison offerte' : `Cadeau gagné : ${giftText(x.promo.gift)}`;
  const left = x.unit === 'montant' ? money(x.left, currency) : `${qtyText(x.left)} article${x.left > 1 ? 's' : ''}`;
  return `Plus que ${left} : ${win}`;
}
