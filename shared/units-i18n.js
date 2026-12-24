/**
 * Unités de vente dans la langue du client. Les unités sont saisies en français dans la tour
 * (« pièce », « sachet », « la barquette de 125 g ») ; quand l'unité est connue ici, la boutique
 * l'affiche traduite. Inconnue : elle reste telle que l'équipe l'a écrite.
 * Copie identique dans l'application (lib/units-i18n.js) : garder les deux en accord.
 * Ce qui part à l'équipe (commandes) garde le français : `teamNoun`, `teamUnitLabel`, `teamLabel`.
 */

/** Unité française (singulier) → [singulier, pluriel] dans chaque langue. */
export const UNIT_WORDS = {
  kg: { en: ['kg', 'kg'], es: ['kg', 'kg'], it: ['kg', 'kg'], pt: ['kg', 'kg'], ar: ['كغ', 'كغ'], nl: ['kg', 'kg'], de: ['kg', 'kg'] },
  pièce: { en: ['piece', 'pieces'], es: ['unidad', 'unidades'], it: ['pezzo', 'pezzi'], pt: ['unidade', 'unidades'], ar: ['قطعة', 'قطع'], nl: ['stuk', 'stuks'], de: ['Stück', 'Stück'] },
  sachet: { en: ['bag', 'bags'], es: ['bolsa', 'bolsas'], it: ['sacchetto', 'sacchetti'], pt: ['saqueta', 'saquetas'], ar: ['كيس', 'أكياس'], nl: ['zakje', 'zakjes'], de: ['Beutel', 'Beutel'] },
  barquette: { en: ['punnet', 'punnets'], es: ['tarrina', 'tarrinas'], it: ['vaschetta', 'vaschette'], pt: ['cuvete', 'cuvetes'], ar: ['علبة', 'علب'], nl: ['bakje', 'bakjes'], de: ['Schale', 'Schalen'] },
  botte: { en: ['bunch', 'bunches'], es: ['manojo', 'manojos'], it: ['mazzo', 'mazzi'], pt: ['molho', 'molhos'], ar: ['حزمة', 'حزم'], nl: ['bos', 'bossen'], de: ['Bund', 'Bund'] },
  pot: { en: ['jar', 'jars'], es: ['tarro', 'tarros'], it: ['barattolo', 'barattoli'], pt: ['frasco', 'frascos'], ar: ['برطمان', 'برطمانات'], nl: ['pot', 'potten'], de: ['Glas', 'Gläser'] },
  'pot en verre': { en: ['glass jar', 'glass jars'], es: ['tarro de cristal', 'tarros de cristal'], it: ['barattolo di vetro', 'barattoli di vetro'], pt: ['frasco de vidro', 'frascos de vidro'], ar: ['برطمان زجاجي', 'برطمانات زجاجية'], nl: ['glazen pot', 'glazen potten'], de: ['Einmachglas', 'Einmachgläser'] },
  tête: { en: ['head', 'heads'], es: ['cabeza', 'cabezas'], it: ['testa', 'teste'], pt: ['cabeça', 'cabeças'], ar: ['رأس', 'رؤوس'], nl: ['bol', 'bollen'], de: ['Knolle', 'Knollen'] },
  bouquet: { en: ['bouquet', 'bouquets'], es: ['ramo', 'ramos'], it: ['mazzetto', 'mazzetti'], pt: ['ramo', 'ramos'], ar: ['باقة', 'باقات'], nl: ['boeket', 'boeketten'], de: ['Strauß', 'Sträuße'] },
  bouteille: { en: ['bottle', 'bottles'], es: ['botella', 'botellas'], it: ['bottiglia', 'bottiglie'], pt: ['garrafa', 'garrafas'], ar: ['زجاجة', 'زجاجات'], nl: ['fles', 'flessen'], de: ['Flasche', 'Flaschen'] },
  carton: { en: ['box', 'boxes'], es: ['caja', 'cajas'], it: ['cartone', 'cartoni'], pt: ['caixa', 'caixas'], ar: ['كرتونة', 'كراتين'], nl: ['doos', 'dozen'], de: ['Karton', 'Kartons'] },
  paquet: { en: ['pack', 'packs'], es: ['paquete', 'paquetes'], it: ['confezione', 'confezioni'], pt: ['embalagem', 'embalagens'], ar: ['عبوة', 'عبوات'], nl: ['pak', 'pakken'], de: ['Packung', 'Packungen'] },
  'grand paquet': { en: ['large pack', 'large packs'], es: ['paquete grande', 'paquetes grandes'], it: ['confezione grande', 'confezioni grandi'], pt: ['embalagem grande', 'embalagens grandes'], ar: ['عبوة كبيرة', 'عبوات كبيرة'], nl: ['groot pak', 'grote pakken'], de: ['Großpackung', 'Großpackungen'] },
  'box découverte': { en: ['discovery box', 'discovery boxes'], es: ['caja descubrimiento', 'cajas descubrimiento'], it: ['box scoperta', 'box scoperta'], pt: ['caixa descoberta', 'caixas descoberta'], ar: ['صندوق اكتشاف', 'صناديق اكتشاف'], nl: ['ontdekkingsbox', 'ontdekkingsboxen'], de: ['Entdeckerbox', 'Entdeckerboxen'] },
};

/** « le kg », « la pièce » : prix ramené à l'unité, sans article (aucun genre à accorder). */
const PER = { en: 'per', es: 'por', it: 'per', pt: 'por', ar: 'لكل', nl: 'per', de: 'pro' };

const key = (word) => String(word ?? '').trim().toLowerCase();
const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** [singulier, pluriel] traduits ; inconnus : `null`. */
export function unitNoun(noun, lang) {
  const w = UNIT_WORDS[key(noun?.[0])]?.[lang];
  return w ? [w[0], w[1]] : null;
}

/** « le sachet de 200 g » → « per bag (200 g) » ; inconnu : `null`. */
export function unitLabel(label, lang) {
  const m = /^(?:le|la|les|l['’])\s*(.+?)(?:\s+de\s+(.+))?$/i.exec(String(label ?? '').trim());
  if (!m || !PER[lang]) return null;
  const w = UNIT_WORDS[key(m[1])]?.[lang];
  if (!w) return null;
  return `${PER[lang]} ${w[0]}${m[2] ? ` (${m[2]})` : ''}`;
}

/** Nom d'un emballage (« Sachet », « Pot en verre ») ; inconnu : `null`. */
export function packLabel(label, lang) {
  const w = UNIT_WORDS[key(label)]?.[lang];
  return w ? capital(w[0]) : null;
}

/** Un produit avec ses unités traduites (français : inchangé). Garde le français pour l'équipe. */
export function localizeUnits(p, lang) {
  if (!lang || lang === 'fr' || !p) return p;
  let out = p;
  if (p.retail) {
    const noun = unitNoun(p.retail.noun, lang);
    const label = unitLabel(p.retail.unitLabel, lang);
    if (noun || label) {
      out = { ...out, retail: { ...p.retail, ...(noun ? { noun, teamNoun: p.retail.noun } : null), ...(label ? { unitLabel: label, teamUnitLabel: p.retail.unitLabel } : null) } };
    }
  }
  if (Array.isArray(p.formats) && p.formats.length) {
    out = {
      ...out,
      formats: p.formats.map((f) => {
        const noun = unitNoun(f.noun, lang);
        const label = packLabel(f.label, lang);
        return noun || label ? { ...f, ...(noun ? { noun, teamNoun: f.noun } : null), ...(label ? { label, teamLabel: f.label } : null) } : f;
      }),
    };
  }
  return out;
}

/** Textes français par défaut des moyens de paiement → traduction (remplacés seulement s'ils sont restés tels quels). */
export const PAYMENT_TEXTS = {
  'Virement bancaire': { en: 'Bank transfer', es: 'Transferencia bancaria', it: 'Bonifico bancario', pt: 'Transferência bancária', ar: 'تحويل بنكي', nl: 'Bankoverschrijving', de: 'Banküberweisung' },
  'Carte bancaire': { en: 'Bank card', es: 'Tarjeta bancaria', it: 'Carta bancaria', pt: 'Cartão bancário', ar: 'بطاقة بنكية', nl: 'Bankkaart', de: 'Bankkarte' },
  'Surtout au Sénégal': { en: 'Mainly in Senegal', es: 'Sobre todo en Senegal', it: 'Soprattutto in Senegal', pt: 'Sobretudo no Senegal', ar: 'خاصة في السنغال', nl: 'Vooral in Senegal', de: 'Vor allem im Senegal' },
  'Depuis l’étranger': { en: 'From abroad', es: 'Desde el extranjero', it: 'Dall’estero', pt: 'A partir do estrangeiro', ar: 'من الخارج', nl: 'Vanuit het buitenland', de: 'Aus dem Ausland' },
  Partout: { en: 'Anywhere', es: 'En todas partes', it: 'Ovunque', pt: 'Em qualquer lugar', ar: 'في كل مكان', nl: 'Overal', de: 'Überall' },
};

/** Moyens de paiement dans la langue du client ; un texte réécrit par l'équipe reste tel quel. */
export function localizePayments(payments, lang) {
  if (!Array.isArray(payments) || !lang || lang === 'fr') return payments;
  const tr = (s) => PAYMENT_TEXTS[String(s ?? '').trim()]?.[lang] ?? s;
  return payments.map((p) => ({ ...p, title: tr(p.title), detail: tr(p.detail) }));
}
