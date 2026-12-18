/**
 * LA BOX D'UNE ANNONCE — le même fichier, à l'identique, dans la tour (shared/), l'application (lib/)
 * et le site (src/lib/). La tour est la référence : `node scripts/test-box.mjs` vérifie les copies.
 *
 * Une box = des produits avec leur quantité, et UN prix par devise, fixé par l'équipe (jamais
 * converti). Elle vit dans son annonce : sa page, son prix et sa vente s'arrêtent avec elle.
 * Dans le panier et la commande, c'est une seule ligne, identifiée par la clé de l'annonce.
 */
/** Unités d'un produit de la box : `[un, plusieurs, grammes par unité (poids connu)]`. */
export const BOX_UNITS = {
  kg: ['kg', 'kg', 1000],
  g: ['g', 'g', 1],
  piece: ['pièce', 'pièces', null],
  sachet: ['sachet', 'sachets', null],
  pot: ['pot', 'pots', null],
  bouteille: ['bouteille', 'bouteilles', null],
  botte: ['botte', 'bottes', null],
};

const num = (n) => String(Math.round(n * 100) / 100).replace('.', ',');

/** « 2 kg », « 500 g », « 3 sachets ». */
export function boxAmount(item) {
  const unit = BOX_UNITS[item.unit] ?? BOX_UNITS.piece;
  return `${num(item.amount)} ${item.amount > 1 ? unit[1] : unit[0]}`;
}

/** Poids total, seulement si TOUS les produits ont un poids ; sinon `null` (on n'invente rien). */
export function boxWeight(items) {
  let grams = 0;
  for (const i of items ?? []) {
    const per = BOX_UNITS[i.unit]?.[2];
    if (!per) return null;
    grams += i.amount * per;
  }
  return grams > 0 ? (grams >= 1000 ? `${num(grams / 1000)} kg` : `${num(grams)} g`) : null;
}

/** Prix de la box dans cette devise ; `null` : elle n'est pas vendue dans cette devise. */
export function boxPrice(box, currency) {
  const price = box?.prices?.[currency];
  return typeof price === 'number' && price > 0 ? price : null;
}

/** Contenu en une ligne par produit, pour l'équipe qui prépare : « Mangue · 2 kg ». */
export const boxContents = (box) => (box?.items ?? []).map((i) => `${i.name} · ${boxAmount(i)}`);
