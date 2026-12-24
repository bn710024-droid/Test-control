/**
 * RÉFÉRENCEMENT — source unique des pages publiques (vitrine) de Tropicaura.
 *
 * La tour calcule ici, à partir du catalogue publié et des réglages « seo », QUELLES pages publier,
 * dans QUELLES langues, avec leurs adresses, titres, descriptions et contenus. Le site ne fait
 * qu'afficher ce plan (site/api/vitrine.js). Une page n'est publiée que si elle est utile :
 *  - jamais un produit « Exemple », masqué, sans photo, sans description ou sans origine ;
 *  - particuliers : un prix en F CFA ou en dollars ;
 *  - pros : au moins une offre et des données d'export réelles (conditionnement + variétés ou calibres) ;
 *  - une langue étrangère seulement si le produit y est traduit (nom, origine, description) ;
 *  - un rayon seulement avec au moins 3 produits publiés ;
 *  - une origine, un marché ou une page d'information seulement avec un texte écrit par l'équipe.
 * Rien n'est inventé : sans données réelles, pas de page.
 */
import { localizeUnits, localizePayments } from './units-i18n.js';

export const LANGS = ['fr', 'en', 'es', 'it', 'pt', 'ar', 'nl', 'de'];
export const LANG_NAME = { fr: 'Français', en: 'English', es: 'Español', it: 'Italiano', pt: 'Português', ar: 'العربية', nl: 'Nederlands', de: 'Deutsch' };
export const SPACES = ['b2c', 'b2b'];

/** Seuils de publication. */
export const RULES = {
  descriptionMin: 60,
  categoryMin: 3,
  seasonsMin: 3,
  originMin: 3,
  originTextMin: 200,
  marketTextMin: 300,
  pageTextMin: 120,
  titleMax: 62,
  descriptionMax: 158,
};

/** Pages d'information, écrites dans la tour. `space` : où elles vivent. */
export const INFO_PAGES = [
  { id: 'a-propos', space: 'b2c', label: 'À propos' },
  { id: 'livraison', space: 'b2c', label: 'Livraison' },
  { id: 'paiement', space: 'b2c', label: 'Paiement' },
  { id: 'contact', space: 'b2c', label: 'Contact' },
  { id: 'conditions-export', space: 'b2b', label: 'Conditions d’export' },
  { id: 'qualite', space: 'b2b', label: 'Qualité et certificats' },
];

const PREFIX = { fr: '', en: '/en', es: '/es', it: '/it', pt: '/pt', ar: '/ar', nl: '/nl', de: '/de' };

/** Texte → adresse lisible (« Poudre de Baobab » → « poudre-de-baobab »). */
export function slugify(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '-')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const words = (v) => clean(v).length;
const cut = (text, max) => {
  const t = clean(text);
  if (t.length <= max) return t;
  const head = t.slice(0, max - 1);
  return `${head.slice(0, Math.max(head.lastIndexOf(' '), max - 20))}…`;
};
const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);

/** Adresse d'une page dans une langue. `space` b2b : sous « /pro ». */
export function pathOf(lang, space, kind, slug) {
  const base = `${PREFIX[lang] ?? ''}${space === 'b2b' ? '/pro' : ''}`;
  if (kind === 'home') return base || '/';
  const seg = { product: 'produit', category: 'rayon', origin: 'origine', market: 'marche', campaigns: 'campagnes', seasons: 'saisons', page: '' }[kind];
  return `${base}${seg ? `/${seg}` : ''}${slug ? `/${slug}` : ''}`;
}

// ───────────── Textes des titres et descriptions générés (modifiables fiche par fiche dans la tour)
const T = {
  fr: {
    brand: 'Tropicaura',
    product: (p) => `${p.name}${p.origin ? ` — origine ${p.origin}` : ''} | Tropicaura`,
    productPro: (p) => `${p.name} en gros — export${p.origin ? ` ${p.origin}` : ''}, EXW / FOB | Tropicaura`,
    productDesc: (p) => `${p.description} Livraison au Sénégal et à l’international.`,
    productProDesc: (p) => `${p.name} pour grossistes et importateurs${p.origin ? `, origine ${p.origin}` : ''}. ${p.description}`,
    category: (c) => `${c.label} — acheter en ligne | Tropicaura`,
    categoryPro: (c) => `${c.label} en gros pour importateurs | Tropicaura`,
    categoryDesc: (c, n) => `${c.label} : ${n} produits disponibles chez Tropicaura, avec livraison au Sénégal et à l’international.`,
    categoryProDesc: (c, n) => `${c.label} en gros : ${n} produits à l’export, prix EXW et FOB, avion ou bateau.`,
    origin: (o) => `Produits d’origine ${o.name} | Tropicaura`,
    market: (m) => `Exporter vers ${m.name} : fruits et légumes en gros | Tropicaura`,
    seasons: 'Calendrier des saisons au Sénégal | Tropicaura',
    seasonsDesc: 'Mois par mois, la saison de chaque produit du Sénégal et d’Afrique vendu chez Tropicaura.',
    campaigns: 'Calendrier des campagnes de récolte — export | Tropicaura',
    campaignsDesc: 'Dates des campagnes de récolte, variétés et disponibilités pour les grossistes et importateurs.',
    home: 'Tropicaura — fruits, légumes, produits séchés et transformés du Sénégal',
    homeDesc: 'Produits frais, séchés et transformés du Sénégal : commande en ligne, livraison à Dakar et dans le monde.',
    homePro: 'Tropicaura Pro — export de fruits et légumes du Sénégal, en gros',
    homeProDesc: 'Fruits et légumes frais du Sénégal pour grossistes et importateurs : prix EXW et FOB, avion ou bateau, dès 500 kg.',
  },
  en: {
    brand: 'Tropicaura',
    product: (p) => `${p.name}${p.origin ? ` from ${p.origin}` : ''} — buy online | Tropicaura`,
    productPro: (p) => `${p.name} supplier — wholesale export${p.origin ? ` from ${p.origin}` : ''} | Tropicaura`,
    productDesc: (p) => `${p.description} Delivery in Senegal and worldwide.`,
    productProDesc: (p) => `Wholesale ${p.name}${p.origin ? ` from ${p.origin}` : ''} for importers and wholesalers. ${p.description}`,
    category: (c) => `${c.label} — buy online | Tropicaura`,
    categoryPro: (c) => `Wholesale ${c.label} for importers | Tropicaura`,
    categoryDesc: (c, n) => `${c.label}: ${n} products available at Tropicaura, delivered in Senegal and worldwide.`,
    categoryProDesc: (c, n) => `Wholesale ${c.label}: ${n} export products, EXW and FOB prices, air or sea freight.`,
    origin: (o) => `Products from ${o.name} | Tropicaura`,
    market: (m) => `Exporting to ${m.name}: wholesale fruit and vegetables | Tropicaura`,
    seasons: 'What is in season in Senegal, month by month | Tropicaura',
    seasonsDesc: 'Month by month, the season of every product from Senegal and Africa sold at Tropicaura.',
    campaigns: 'Harvest season calendar — export | Tropicaura',
    campaignsDesc: 'Harvest season dates, varieties and availability for wholesalers and importers.',
    home: 'Tropicaura — fresh, dried and processed products from Senegal',
    homeDesc: 'Fresh, dried and processed products from Senegal: order online, delivery in Dakar and worldwide.',
    homePro: 'Tropicaura Pro — wholesale fruit and vegetable export from Senegal',
    homeProDesc: 'Fresh fruit and vegetables from Senegal for wholesalers and importers: EXW and FOB prices, air or sea, from 500 kg.',
  },
  nl: {
    brand: 'Tropicaura',
    product: (p) => `${p.name}${p.origin ? ` uit ${p.origin}` : ''} — online kopen | Tropicaura`,
    productPro: (p) => `${p.name} leverancier — groothandel export${p.origin ? ` uit ${p.origin}` : ''} | Tropicaura`,
    productDesc: (p) => `${p.description} Levering in Senegal en wereldwijd.`,
    productProDesc: (p) => `${p.name} in het groot${p.origin ? ` uit ${p.origin}` : ''} voor importeurs en groothandels. ${p.description}`,
    category: (c) => `${c.label} — online kopen | Tropicaura`,
    categoryPro: (c) => `${c.label} in het groot voor importeurs | Tropicaura`,
    categoryDesc: (c, n) => `${c.label}: ${n} producten bij Tropicaura, levering in Senegal en wereldwijd.`,
    categoryProDesc: (c, n) => `${c.label} in het groot: ${n} exportproducten, EXW- en FOB-prijzen, per vliegtuig of schip.`,
    origin: (o) => `Producten uit ${o.name} | Tropicaura`,
    market: (m) => `Export naar ${m.name}: groente en fruit in het groot | Tropicaura`,
    seasons: 'Seizoenskalender van Senegal | Tropicaura',
    seasonsDesc: 'Maand voor maand het seizoen van elk product uit Senegal en Afrika bij Tropicaura.',
    campaigns: 'Oogstkalender — export | Tropicaura',
    campaignsDesc: 'Oogstdata, rassen en beschikbaarheid voor groothandels en importeurs.',
    home: 'Tropicaura — verse, gedroogde en bewerkte producten uit Senegal',
    homeDesc: 'Verse, gedroogde en bewerkte producten uit Senegal: online bestellen, levering in Dakar en wereldwijd.',
    homePro: 'Tropicaura Pro — export van groente en fruit uit Senegal, in het groot',
    homeProDesc: 'Verse groente en fruit uit Senegal voor groothandels en importeurs: EXW- en FOB-prijzen, per vliegtuig of schip, vanaf 500 kg.',
  },
  ar: {
    brand: 'Tropicaura',
    product: (p) => `${p.name}${p.origin ? ` من ${p.origin}` : ''} — اشترِ عبر الإنترنت | Tropicaura`,
    productPro: (p) => `مورد ${p.name} — تصدير بالجملة${p.origin ? ` من ${p.origin}` : ''} | Tropicaura`,
    productDesc: (p) => `${p.description} التوصيل في السنغال وإلى جميع أنحاء العالم.`,
    productProDesc: (p) => `${p.name} بالجملة${p.origin ? ` من ${p.origin}` : ''} للمستوردين وتجار الجملة. ${p.description}`,
    category: (c) => `${c.label} — اشترِ عبر الإنترنت | Tropicaura`,
    categoryPro: (c) => `${c.label} بالجملة للمستوردين | Tropicaura`,
    categoryDesc: (c, n) => `${c.label}: ${n} منتجات متوفرة لدى Tropicaura مع التوصيل في السنغال وإلى العالم.`,
    categoryProDesc: (c, n) => `${c.label} بالجملة: ${n} منتجات للتصدير، أسعار EXW وFOB، شحن جوي أو بحري.`,
    origin: (o) => `منتجات من ${o.name} | Tropicaura`,
    market: (m) => `التصدير إلى ${m.name}: فواكه وخضروات بالجملة | Tropicaura`,
    seasons: 'تقويم المواسم في السنغال | Tropicaura',
    seasonsDesc: 'موسم كل منتج من السنغال وإفريقيا متوفر لدى تروبيكورا، شهرًا بشهر.',
    campaigns: 'تقويم مواسم الحصاد — التصدير | Tropicaura',
    campaignsDesc: 'مواعيد مواسم الحصاد والأصناف والتوفر لتجار الجملة والمستوردين.',
    home: 'Tropicaura — منتجات طازجة ومجففة ومصنعة من السنغال',
    homeDesc: 'منتجات طازجة ومجففة ومصنعة من السنغال: اطلب عبر الإنترنت، التوصيل في داكار وإلى العالم.',
    homePro: 'Tropicaura Pro — تصدير الفواكه والخضروات من السنغال بالجملة',
    homeProDesc: 'فواكه وخضروات طازجة من السنغال لتجار الجملة والمستوردين: أسعار EXW وFOB، شحن جوي أو بحري، ابتداءً من 500 كغ.',
  },
  es: {
    brand: 'Tropicaura',
    product: (p) => `${p.name}${p.origin ? ` de ${p.origin}` : ''} — comprar en línea | Tropicaura`,
    productPro: (p) => `Proveedor de ${p.name} — exportación al por mayor${p.origin ? ` desde ${p.origin}` : ''} | Tropicaura`,
    productDesc: (p) => `${p.description} Entrega en Senegal y en todo el mundo.`,
    productProDesc: (p) => `${p.name} al por mayor${p.origin ? ` de ${p.origin}` : ''} para importadores y mayoristas. ${p.description}`,
    category: (c) => `${c.label} — comprar en línea | Tropicaura`,
    categoryPro: (c) => `${c.label} al por mayor para importadores | Tropicaura`,
    categoryDesc: (c, n) => `${c.label}: ${n} productos disponibles en Tropicaura, con entrega en Senegal y en todo el mundo.`,
    categoryProDesc: (c, n) => `${c.label} al por mayor: ${n} productos de exportación, precios EXW y FOB, avión o barco.`,
    origin: (o) => `Productos de ${o.name} | Tropicaura`,
    market: (m) => `Exportar a ${m.name}: frutas y verduras al por mayor | Tropicaura`,
    seasons: 'Calendario de temporadas en Senegal | Tropicaura',
    seasonsDesc: 'Mes a mes, la temporada de cada producto de Senegal y de África que vende Tropicaura.',
    campaigns: 'Calendario de campañas de cosecha — exportación | Tropicaura',
    campaignsDesc: 'Fechas de las campañas de cosecha, variedades y disponibilidad para mayoristas e importadores.',
    home: 'Tropicaura — productos frescos, secos y transformados de Senegal',
    homeDesc: 'Productos frescos, secos y transformados de Senegal: pida en línea, entrega en Dakar y en todo el mundo.',
    homePro: 'Tropicaura Pro — exportación de frutas y verduras de Senegal al por mayor',
    homeProDesc: 'Frutas y verduras frescas de Senegal para mayoristas e importadores: precios EXW y FOB, avión o barco, desde 500 kg.',
  },
  it: {
    brand: 'Tropicaura',
    product: (p) => `${p.name}${p.origin ? ` dal ${p.origin}` : ''} — acquista online | Tropicaura`,
    productPro: (p) => `Fornitore di ${p.name} — esportazione all’ingrosso${p.origin ? ` dal ${p.origin}` : ''} | Tropicaura`,
    productDesc: (p) => `${p.description} Consegna in Senegal e in tutto il mondo.`,
    productProDesc: (p) => `${p.name} all’ingrosso${p.origin ? ` dal ${p.origin}` : ''} per importatori e grossisti. ${p.description}`,
    category: (c) => `${c.label} — acquista online | Tropicaura`,
    categoryPro: (c) => `${c.label} all’ingrosso per importatori | Tropicaura`,
    categoryDesc: (c, n) => `${c.label}: ${n} prodotti disponibili da Tropicaura, con consegna in Senegal e nel mondo.`,
    categoryProDesc: (c, n) => `${c.label} all’ingrosso: ${n} prodotti da esportazione, prezzi EXW e FOB, aereo o nave.`,
    origin: (o) => `Prodotti da ${o.name} | Tropicaura`,
    market: (m) => `Esportare verso ${m.name}: frutta e verdura all’ingrosso | Tropicaura`,
    seasons: 'Calendario delle stagioni in Senegal | Tropicaura',
    seasonsDesc: 'Mese per mese, la stagione di ogni prodotto del Senegal e dell’Africa venduto da Tropicaura.',
    campaigns: 'Calendario delle campagne di raccolta — esportazione | Tropicaura',
    campaignsDesc: 'Date delle campagne di raccolta, varietà e disponibilità per grossisti e importatori.',
    home: 'Tropicaura — prodotti freschi, essiccati e trasformati dal Senegal',
    homeDesc: 'Prodotti freschi, essiccati e trasformati dal Senegal: ordina online, consegna a Dakar e in tutto il mondo.',
    homePro: 'Tropicaura Pro — esportazione di frutta e verdura dal Senegal all’ingrosso',
    homeProDesc: 'Frutta e verdura fresche dal Senegal per grossisti e importatori: prezzi EXW e FOB, aereo o nave, da 500 kg.',
  },
  pt: {
    brand: 'Tropicaura',
    product: (p) => `${p.name}${p.origin ? ` do ${p.origin}` : ''} — comprar online | Tropicaura`,
    productPro: (p) => `Fornecedor de ${p.name} — exportação por grosso${p.origin ? ` do ${p.origin}` : ''} | Tropicaura`,
    productDesc: (p) => `${p.description} Entrega no Senegal e em todo o mundo.`,
    productProDesc: (p) => `${p.name} por grosso${p.origin ? ` do ${p.origin}` : ''} para importadores e grossistas. ${p.description}`,
    category: (c) => `${c.label} — comprar online | Tropicaura`,
    categoryPro: (c) => `${c.label} por grosso para importadores | Tropicaura`,
    categoryDesc: (c, n) => `${c.label}: ${n} produtos disponíveis na Tropicaura, com entrega no Senegal e no mundo.`,
    categoryProDesc: (c, n) => `${c.label} por grosso: ${n} produtos de exportação, preços EXW e FOB, avião ou navio.`,
    origin: (o) => `Produtos de ${o.name} | Tropicaura`,
    market: (m) => `Exportar para ${m.name}: frutas e legumes por grosso | Tropicaura`,
    seasons: 'Calendário das épocas no Senegal | Tropicaura',
    seasonsDesc: 'Mês a mês, a época de cada produto do Senegal e de África vendido na Tropicaura.',
    campaigns: 'Calendário das campanhas de colheita — exportação | Tropicaura',
    campaignsDesc: 'Datas das campanhas de colheita, variedades e disponibilidade para grossistas e importadores.',
    home: 'Tropicaura — produtos frescos, secos e transformados do Senegal',
    homeDesc: 'Produtos frescos, secos e transformados do Senegal: encomende online, entrega em Dacar e em todo o mundo.',
    homePro: 'Tropicaura Pro — exportação de frutas e legumes do Senegal por grosso',
    homeProDesc: 'Frutas e legumes frescos do Senegal para grossistas e importadores: preços EXW e FOB, avião ou navio, a partir de 500 kg.',
  },
  de: {
    brand: 'Tropicaura',
    product: (p) => `${p.name}${p.origin ? ` aus ${p.origin}` : ''} — online kaufen | Tropicaura`,
    productPro: (p) => `${p.name} Lieferant — Großhandelsexport${p.origin ? ` aus ${p.origin}` : ''} | Tropicaura`,
    productDesc: (p) => `${p.description} Lieferung in den Senegal und weltweit.`,
    productProDesc: (p) => `${p.name} im Großhandel${p.origin ? ` aus ${p.origin}` : ''} für Importeure und Großhändler. ${p.description}`,
    category: (c) => `${c.label} — online kaufen | Tropicaura`,
    categoryPro: (c) => `${c.label} im Großhandel für Importeure | Tropicaura`,
    categoryDesc: (c, n) => `${c.label}: ${n} Produkte bei Tropicaura, Lieferung in den Senegal und weltweit.`,
    categoryProDesc: (c, n) => `${c.label} im Großhandel: ${n} Exportprodukte, EXW- und FOB-Preise, Luft- oder Seefracht.`,
    origin: (o) => `Produkte aus ${o.name} | Tropicaura`,
    market: (m) => `Export nach ${m.name}: Obst und Gemüse im Großhandel | Tropicaura`,
    seasons: 'Saisonkalender für Senegal | Tropicaura',
    seasonsDesc: 'Monat für Monat die Saison jedes Produkts aus Senegal und Afrika bei Tropicaura.',
    campaigns: 'Erntekalender — Export | Tropicaura',
    campaignsDesc: 'Erntezeiten, Sorten und Verfügbarkeit für Großhändler und Importeure.',
    home: 'Tropicaura — frische, getrocknete und verarbeitete Produkte aus dem Senegal',
    homeDesc: 'Frische, getrocknete und verarbeitete Produkte aus dem Senegal: online bestellen, Lieferung in Dakar und weltweit.',
    homePro: 'Tropicaura Pro — Export von Obst und Gemüse aus dem Senegal im Großhandel',
    homeProDesc: 'Frisches Obst und Gemüse aus dem Senegal für Großhändler und Importeure: EXW- und FOB-Preise, Luft- oder Seefracht, ab 500 kg.',
  },
};
export const SEO_TEXTS = T;

// ───────────── Données de la vitrine
/** Contenu d'un produit dans une langue : le français de la fiche, ou la traduction saisie dans la tour. */
function localized(p, lang, entry) {
  if (lang === 'fr') return { name: clean(p.name), variety: clean(p.variety), origin: clean(p.origin), description: clean(p.description) };
  const t = entry?.i18n?.[lang] ?? {};
  return { name: clean(t.name), variety: clean(t.variety), origin: clean(t.origin), description: clean(t.description) };
}

/** Prix d'un emballage pour le Sénégal (F CFA) et pour le reste du monde (dollar). */
function packPrices(f) {
  const own = (Array.isArray(f.countryPrices) ? f.countryPrices : []).find((g) => g?.countries?.includes('SN'));
  return { XOF: num(own?.price) ?? num(f.prices?.XOF), USD: num(f.prices?.USD) };
}

function photoOf(p, assetBase) {
  if (p.photo?.url) return p.photo.url;
  if (p.photo?.asset && !String(p.photo.asset).includes(':')) return `${assetBase}/produce/${p.photo.asset}.webp`;
  return null;
}

/** Pourquoi un produit n'est pas publié (vide : publié). Une raison par manque, en clair. */
export function productBlockers(p, space, lang, entry) {
  const out = [];
  if (entry?.index === 'non') out.push('Référencement désactivé pour ce produit');
  if (p.demo) out.push('Produit d’exemple');
  if (p.available === false) out.push('Produit masqué');
  if (!p.photo?.url && !(p.photo?.asset && !String(p.photo.asset).includes(':'))) out.push('Pas de photo');
  const l = localized(p, lang, entry);
  if (!l.name) out.push(lang === 'fr' ? 'Pas de nom' : 'Nom non traduit');
  if (!l.origin) out.push(lang === 'fr' ? 'Pas d’origine' : 'Origine non traduite');
  if (words(l.description) < RULES.descriptionMin) out.push(lang === 'fr' ? `Description trop courte (${RULES.descriptionMin} caractères au moins)` : 'Description non traduite ou trop courte');
  if (space === 'b2c') {
    const priced = (p.formats ?? []).some((f) => f.available !== false && (packPrices(f).XOF || packPrices(f).USD));
    if (!priced) out.push('Aucun prix en F CFA ni en dollars');
  } else {
    const pro = p.pro ?? {};
    if (!(pro.offers ?? []).length) out.push('Aucune offre pro (avion, bateau ou standard)');
    if (!clean(pro.packaging)) out.push('Conditionnement export non renseigné');
    if (!(pro.varieties ?? []).length && !(pro.calibres ?? []).length) out.push('Ni variétés ni calibres renseignés');
  }
  return out;
}

const MODE = { fr: { avion: 'Avion', bateau: 'Bateau', standard: 'Standard' }, en: { avion: 'Air', bateau: 'Sea', standard: 'Standard' }, es: { avion: 'Avión', bateau: 'Barco', standard: 'Estándar' }, it: { avion: 'Aereo', bateau: 'Nave', standard: 'Standard' }, pt: { avion: 'Avião', bateau: 'Navio', standard: 'Normal' }, nl: { avion: 'Vliegtuig', bateau: 'Schip', standard: 'Standaard' }, de: { avion: 'Luftfracht', bateau: 'Seefracht', standard: 'Standard' }, ar: { avion: 'جوي', bateau: 'بحري', standard: 'عادي' } };
const GROUP = {
  fr: { eu: 'Europe', na: 'Amérique du Nord', af: 'Afrique', monde: 'Golfe et reste du monde' },
  en: { eu: 'Europe', na: 'North America', af: 'Africa', monde: 'Gulf and rest of the world' },
  nl: { eu: 'Europa', na: 'Noord-Amerika', af: 'Afrika', monde: 'Golf en rest van de wereld' },
  ar: { eu: 'أوروبا', na: 'أمريكا الشمالية', af: 'أفريقيا', monde: 'الخليج وبقية العالم' },
  es: { eu: 'Europa', na: 'Norteamérica', af: 'África', monde: 'Golfo y resto del mundo' },
  it: { eu: 'Europa', na: 'Nord America', af: 'Africa', monde: 'Golfo e resto del mondo' },
  pt: { eu: 'Europa', na: 'América do Norte', af: 'África', monde: 'Golfo e resto do mundo' },
  de: { eu: 'Europa', na: 'Nordamerika', af: 'Afrika', monde: 'Golf und übrige Welt' },
};

/** Fiche publique d'un produit (rien d'interne : ni scellés, ni réglages par pays, ni notes). */
function productCard(p, space, lang, entry, ctx) {
  const l = localized(p, lang, entry);
  const card = {
    id: p.id,
    slug: ctx.slugs.get(p.id),
    name: l.name,
    variety: l.variety,
    origin: l.origin,
    description: l.description,
    photo: photoOf(p, ctx.assetBase),
    tint: p.tint || null,
    months: Array.isArray(p.months) ? p.months.filter((m) => m >= 1 && m <= 12) : [],
    bio: p.bio === true,
    category: p.category,
  };
  if (space === 'b2c') {
    card.formats = (p.formats ?? [])
      .filter((f) => f.available !== false)
      .map((f) => ({ label: clean(f.label), grams: num(f.grams), unit: f.unit === 'unit' ? 'unit' : 'kg', prices: packPrices(f) }))
      .filter((f) => f.prices.XOF || f.prices.USD);
  } else {
    const pro = p.pro ?? {};
    card.pro = {
      status: pro.status ?? 'disponible',
      campaign: { start: pro.campaign?.start ?? null, end: pro.campaign?.end ?? null },
      volume: pro.volume ?? null,
      varieties: (pro.varieties ?? []).map(clean).filter(Boolean),
      calibres: (pro.calibres ?? []).map(clean).filter(Boolean),
      packaging: clean(pro.packaging),
      quality: clean(pro.quality),
      logistics: { port: clean(pro.logistics?.port), airport: clean(pro.logistics?.airport) },
      globalgap: pro.globalgap === true,
      certificates: (pro.certificates ?? []).map((c) => ({ name: clean(c.name), holder: clean(c.holder), until: c.until ?? null })).filter((c) => c.name),
      programmes: pro.programmes !== false,
      offers: (pro.offers ?? []).map((o) => ({
        mode: o.mode,
        modeLabel: MODE[lang]?.[o.mode] ?? o.mode,
        unit: o.unit,
        min: o.min ?? null,
        // Les prix pros ne sont jamais publiés sur le site public (« prix sur demande ») : seulement les zones servies.
        groups: Object.keys(o.groups ?? {}).map((g) => ({ id: g, label: GROUP[lang]?.[g] ?? g })),
      })),
    };
  }
  return card;
}

function override(entry, kind, lang) {
  const v = clean(entry?.[kind]?.[lang]);
  return v || null;
}

/**
 * Plan complet de la vitrine pour un espace. `doc` : catalogue v2 publié (api/catalog.js) ;
 * `seo` : réglage « seo » de l'espace ; `site` : réglage commun « seosite » ; `assetBase` : adresse
 * de la tour (photos embarquées). Renvoie `{ pages, report }` : les pages publiées, et pour la tour
 * la raison de chaque page non publiée.
 */
export function buildSpacePlan(doc, seo, site, assetBase, space, stamps = {}) {
  const langs = enabledLangs(site);
  const entries = seo?.products ?? {};
  const products = (doc?.products ?? []).filter((p) => p && p.id);
  // Adresses : l'identifiant, sans le suffixe « -pro » des fiches pros quand il n'y a pas de doublon.
  const slugs = new Map();
  const used = new Set();
  for (const p of products) {
    const wanted = slugify(clean(entries[p.id]?.slug) || (space === 'b2b' ? p.id.replace(/-pro$/, '') : p.id)) || slugify(p.id);
    let s = wanted;
    for (let i = 2; used.has(s); i++) s = `${wanted}-${i}`;
    used.add(s);
    slugs.set(p.id, s);
  }
  const ctx = { slugs, assetBase };
  const pages = [];
  const report = { products: {}, categories: {}, origins: {}, markets: {}, pages: {} };
  const t = (lang) => T[lang] ?? T.fr;

  // Produits publiés, par langue.
  const published = {};
  for (const lang of langs) {
    published[lang] = [];
    for (const p of products) {
      const blockers = productBlockers(p, space, lang, entries[p.id]);
      (report.products[p.id] ??= {})[lang] = blockers;
      if (blockers.length === 0) published[lang].push(p);
    }
  }
  const altOf = (kind, slugByLang) => Object.fromEntries(Object.entries(slugByLang).map(([lang, slug]) => [lang, pathOf(lang, space, kind, slug)]));

  // Rayons.
  const cats = (doc?.categories ?? []).filter((c) => c && c.id);
  const catSlug = new Map(cats.map((c) => [c.id, slugify(c.id.replace(/-pro$/, '')) || c.id]));
  const catEntries = seo?.categories ?? {};
  const catLabel = (c, lang) => (lang === 'fr' ? clean(c.label) : clean(catEntries[c.id]?.label?.[lang]));
  const catPublished = {};
  for (const lang of langs) {
    catPublished[lang] = new Set();
    for (const c of cats) {
      const n = published[lang].filter((p) => p.category === c.id).length;
      const why = [];
      if (catEntries[c.id]?.index === 'non') why.push('Référencement désactivé pour ce rayon');
      if (n < RULES.categoryMin) why.push(`${n} produit${n > 1 ? 's' : ''} publié${n > 1 ? 's' : ''} (${RULES.categoryMin} au moins)`);
      if (!catLabel(c, lang)) why.push('Nom du rayon non traduit');
      (report.categories[c.id] ??= {})[lang] = why;
      if (why.length === 0) catPublished[lang].add(c.id);
    }
  }

  // Origines : celles que l'équipe a décrites, avec assez de produits publiés.
  const origins = (seo?.origins ?? []).filter((o) => o && slugify(o.slug || o.name?.fr));
  const originProducts = (o, lang) => published[lang].filter((p) => (o.match ?? [o.name?.fr]).some((m) => m && slugify(p.origin).includes(slugify(m))));
  const originPublished = {};
  for (const lang of langs) {
    originPublished[lang] = new Set();
    for (const o of origins) {
      const slug = slugify(o.slug || o.name?.fr);
      const n = originProducts(o, lang).length;
      const why = [];
      if (n < RULES.originMin) why.push(`${n} produit${n > 1 ? 's' : ''} publié${n > 1 ? 's' : ''} de cette origine (${RULES.originMin} au moins)`);
      if (words(o.intro?.[lang]) < RULES.originTextMin) why.push(`Texte de présentation manquant (${RULES.originTextMin} caractères au moins)`);
      if (!clean(o.name?.[lang])) why.push('Nom non traduit');
      (report.origins[slug] ??= {})[lang] = why;
      if (why.length === 0) originPublished[lang].add(slug);
    }
  }

  // Pages d'information de cet espace, avec leur texte.
  const infos = INFO_PAGES.filter((i) => i.space === space);
  const infoPublished = {};
  for (const lang of langs) {
    infoPublished[lang] = new Set();
    for (const info of infos) {
      const page = site?.pages?.[info.id]?.[lang];
      const why = [];
      if (!clean(page?.title)) why.push('Titre manquant');
      if (words(page?.body) < RULES.pageTextMin) why.push(`Texte manquant (${RULES.pageTextMin} caractères au moins)`);
      (report.pages[info.id] ??= {})[lang] = why;
      if (why.length === 0) infoPublished[lang].add(info.id);
    }
  }

  // Marchés (pros) : seulement avec un texte propre au pays.
  const markets = space === 'b2b' ? (seo?.markets ?? []).filter((m) => m && /^[A-Z]{2}$/.test(m.country ?? '')) : [];
  const marketPublished = {};
  for (const lang of langs) {
    marketPublished[lang] = new Set();
    for (const m of markets) {
      const why = [];
      if (!clean(m.name?.[lang])) why.push('Nom du pays non renseigné');
      if (words(m.intro?.[lang]) < RULES.marketTextMin) why.push(`Texte propre à ce marché manquant (${RULES.marketTextMin} caractères au moins)`);
      if (published[lang].length === 0) why.push('Aucun produit pro publié');
      (report.markets[m.country] ??= {})[lang] = why;
      if (why.length === 0) marketPublished[lang].add(m.country);
    }
  }

  // Accueil dans chaque langue ouverte : le visiteur choisit toujours sa langue (textes de la vitrine traduits).
  const homeLangs = langs;
  const nav = (lang) => ({
    categories: cats.filter((c) => catPublished[lang].has(c.id)).map((c) => ({ id: c.id, label: catLabel(c, lang), path: pathOf(lang, space, 'category', catSlug.get(c.id)), image: c.image?.url ?? (c.image?.asset ? `${assetBase}/produce/${c.image.asset}.webp` : null) })),
    infos: infos.filter((i) => infoPublished[lang].has(i.id)).map((i) => ({ id: i.id, title: clean(site.pages[i.id][lang].title), path: pathOf(lang, space, 'page', i.id) })),
    origins: origins.filter((o) => originPublished[lang].has(slugify(o.slug || o.name?.fr))).map((o) => ({ name: clean(o.name[lang]), path: pathOf(lang, space, 'origin', slugify(o.slug || o.name?.fr)) })),
    markets: markets.filter((m) => marketPublished[lang].has(m.country)).map((m) => ({ country: m.country, name: clean(m.name[lang]), path: pathOf(lang, space, 'market', slugify(m.name.fr || m.country)) })),
  });
  const cards = (list, lang) => list.map((p) => productCard(p, space, lang, entries[p.id], ctx)).map((c) => ({ ...c, path: pathOf(lang, space, 'product', c.slug) }));

  // Accueil.
  for (const lang of homeLangs) {
    pages.push({
      type: 'home', space, lang,
      path: pathOf(lang, space, 'home'),
      alternates: altOf('home', Object.fromEntries(homeLangs.map((l) => [l, null]))),
      title: space === 'b2b' ? t(lang).homePro : t(lang).home,
      description: space === 'b2b' ? t(lang).homeProDesc : t(lang).homeDesc,
      intro: clean(site?.home?.[space]?.[lang]) || null,
      products: cards(published[lang], lang).slice(0, 24),
      nav: nav(lang),
    });
  }

  // Produits.
  for (const p of products) {
    const langsOk = langs.filter((lang) => published[lang].includes(p));
    if (langsOk.length === 0) continue;
    const alts = altOf('product', Object.fromEntries(langsOk.map((l) => [l, slugs.get(p.id)])));
    for (const lang of langsOk) {
      const card = productCard(p, space, lang, entries[p.id], ctx);
      const cat = cats.find((c) => c.id === p.category);
      const related = cards(published[lang].filter((x) => x !== p && x.category === p.category), lang).slice(0, 8);
      const desc = override(entries[p.id], 'description', lang) || cut(space === 'b2b' ? t(lang).productProDesc(card) : t(lang).productDesc(card), RULES.descriptionMax);
      pages.push({
        type: 'product', space, lang,
        path: alts[lang], alternates: alts,
        title: override(entries[p.id], 'title', lang) || (space === 'b2b' ? t(lang).productPro(card) : t(lang).product(card)),
        description: desc,
        image: card.photo,
        product: card,
        category: cat && catPublished[lang].has(cat.id) ? { label: catLabel(cat, lang), path: pathOf(lang, space, 'category', catSlug.get(cat.id)) } : null,
        origin: nav(lang).origins.find((o) => slugify(card.origin).includes(slugify(o.name))) ?? null,
        related,
        boutique: space === 'b2b' ? { desktop: `/produit/${p.id}?boutique=1&espace=pro`, phone: `/?boutique=1&ouvrir=produit:${p.id}` } : { desktop: `/produit/${p.id}?boutique=1&espace=particulier`, phone: `/?boutique=1&ouvrir=produit:${p.id}` },
        nav: nav(lang),
      });
    }
  }

  // Rayons.
  for (const c of cats) {
    const langsOk = langs.filter((lang) => catPublished[lang].has(c.id));
    if (langsOk.length === 0) continue;
    const alts = altOf('category', Object.fromEntries(langsOk.map((l) => [l, catSlug.get(c.id)])));
    for (const lang of langsOk) {
      const list = cards(published[lang].filter((p) => p.category === c.id), lang);
      const label = catLabel(c, lang);
      pages.push({
        type: 'category', space, lang, path: alts[lang], alternates: alts,
        title: override(catEntries[c.id], 'title', lang) || (space === 'b2b' ? t(lang).categoryPro({ label }) : t(lang).category({ label })),
        description: override(catEntries[c.id], 'description', lang) || cut(space === 'b2b' ? t(lang).categoryProDesc({ label }, list.length) : t(lang).categoryDesc({ label }, list.length), RULES.descriptionMax),
        category: { id: c.id, label, intro: clean(catEntries[c.id]?.intro?.[lang]) || null },
        image: list[0]?.photo ?? null,
        products: list,
        nav: nav(lang),
      });
    }
  }

  // Origines.
  for (const o of origins) {
    const slug = slugify(o.slug || o.name?.fr);
    const langsOk = langs.filter((lang) => originPublished[lang].has(slug));
    if (langsOk.length === 0) continue;
    const alts = altOf('origin', Object.fromEntries(langsOk.map((l) => [l, slug])));
    for (const lang of langsOk) {
      const list = cards(originProducts(o, lang), lang);
      pages.push({
        type: 'origin', space, lang, path: alts[lang], alternates: alts,
        title: t(lang).origin({ name: clean(o.name[lang]) }),
        description: cut(o.intro[lang], RULES.descriptionMax),
        origin: { name: clean(o.name[lang]), intro: clean(o.intro[lang]) },
        image: list[0]?.photo ?? null,
        products: list,
        nav: nav(lang),
      });
    }
  }

  // Marchés (pros).
  for (const m of markets) {
    const slug = slugify(m.name?.fr || m.country);
    const langsOk = langs.filter((lang) => marketPublished[lang].has(m.country));
    if (langsOk.length === 0) continue;
    const alts = altOf('market', Object.fromEntries(langsOk.map((l) => [l, slug])));
    for (const lang of langsOk) {
      pages.push({
        type: 'market', space, lang, path: alts[lang], alternates: alts,
        title: t(lang).market({ name: clean(m.name[lang]) }),
        description: cut(m.intro[lang], RULES.descriptionMax),
        market: { country: m.country, name: clean(m.name[lang]), intro: clean(m.intro[lang]), port: clean(m.port), transit: clean(m.transit?.[lang]) },
        products: cards(published[lang], lang),
        nav: nav(lang),
      });
    }
  }

  // Calendrier des saisons (particuliers) : une page, dès que trois produits publiés ont une vraie saison.
  if (space === 'b2c') {
    const seasonal = (lang) => cards(published[lang], lang).filter((c) => c.months.length > 0 && c.months.length < 12);
    const langsOk = langs.filter((lang) => seasonal(lang).length >= RULES.seasonsMin);
    const alts = altOf('seasons', Object.fromEntries(langsOk.map((l) => [l, null])));
    for (const lang of langsOk) {
      pages.push({ type: 'seasons', space, lang, path: alts[lang], alternates: alts, title: t(lang).seasons, description: t(lang).seasonsDesc, products: seasonal(lang), nav: nav(lang) });
    }
  }

  // Calendrier des campagnes (pros) : une page, dès que deux produits publiés ont des dates.
  if (space === 'b2b') {
    const dated = (lang) => cards(published[lang], lang).filter((c) => c.pro.campaign.start && c.pro.campaign.end);
    const langsOk = langs.filter((lang) => dated(lang).length >= 2);
    const alts = altOf('campaigns', Object.fromEntries(langsOk.map((l) => [l, null])));
    for (const lang of langsOk) {
      pages.push({ type: 'campaigns', space, lang, path: alts[lang], alternates: alts, title: t(lang).campaigns, description: t(lang).campaignsDesc, products: dated(lang), nav: nav(lang) });
    }
  }

  // Pages d'information.
  for (const info of infos) {
    const langsOk = langs.filter((lang) => infoPublished[lang].has(info.id));
    if (langsOk.length === 0) continue;
    const alts = altOf('page', Object.fromEntries(langsOk.map((l) => [l, info.id])));
    for (const lang of langsOk) {
      const page = site.pages[info.id][lang];
      pages.push({ type: 'page', space, lang, path: alts[lang], alternates: alts, title: `${clean(page.title)} | Tropicaura`, description: cut(page.body, RULES.descriptionMax), page: { id: info.id, title: clean(page.title), body: String(page.body).trim() }, nav: nav(lang) });
    }
  }

  // Dernière modification réelle (plan du site) : la fiche elle-même, ou la plus récente des fiches montrées.
  const latest = (ids) => ids.map((id) => stamps[id]).filter(Boolean).sort().at(-1) ?? null;
  const dated = pages.map((p) => {
    const updatedAt = latest(p.product ? [p.product.id] : (p.products ?? []).map((c) => c.id));
    return updatedAt ? { ...p, updatedAt } : p;
  });
  return { pages: dated, report };
}

/**
 * Traductions des produits et des rayons saisies dans la tour, pour la boutique (application et site) :
 * `{ products: { id: { en: { name, variety, origin, description } } }, categories: { id: { en: 'Label' } } }`.
 * Seuls les champs remplis sont donnés ; ailleurs, la boutique garde le français.
 */
export function boutiqueTranslations(seo) {
  const products = {};
  for (const [id, e] of Object.entries(seo?.products ?? {})) {
    const per = {};
    for (const [lang, t] of Object.entries(e?.i18n ?? {})) {
      const v = Object.fromEntries(['name', 'variety', 'origin', 'description'].map((k) => [k, clean(t?.[k])]).filter(([, x]) => x));
      if (Object.keys(v).length) per[lang] = v;
    }
    if (Object.keys(per).length) products[id] = per;
  }
  const categories = {};
  for (const [id, e] of Object.entries(seo?.categories ?? {})) {
    const per = Object.fromEntries(Object.entries(e?.label ?? {}).map(([l, v]) => [l, clean(v)]).filter(([, v]) => v));
    if (Object.keys(per).length) categories[id] = per;
  }
  return { products, categories };
}

/**
 * Noms par défaut des rayons et des filtres, dans chaque langue. Utilisés seulement quand l'équipe a
 * gardé le nom français d'origine et n'a pas saisi de traduction (Référencement).
 */
export const DEFAULT_AISLES = {
  tout: { fr: 'Tout', en: 'All', es: 'Todo', it: 'Tutto', pt: 'Tudo', ar: 'الكل', nl: 'Alles', de: 'Alle' },
  saison: { fr: 'De saison', en: 'In season', es: 'Temporada', it: 'Di stagione', pt: 'Da época', ar: 'في موسمه', nl: 'Seizoen', de: 'Saisonal' },
  fruits: { fr: 'Fruits', en: 'Fruit', es: 'Frutas', it: 'Frutta', pt: 'Fruta', ar: 'فواكه', nl: 'Fruit', de: 'Obst' },
  legumes: { fr: 'Légumes', en: 'Vegetables', es: 'Verduras', it: 'Verdura', pt: 'Legumes', ar: 'خضروات', nl: 'Groenten', de: 'Gemüse' },
  agrumes: { fr: 'Agrumes', en: 'Citrus', es: 'Cítricos', it: 'Agrumi', pt: 'Citrinos', ar: 'حمضيات', nl: 'Citrusvruchten', de: 'Zitrusfrüchte' },
  rouges: { fr: 'Fruits rouges', en: 'Berries', es: 'Frutos rojos', it: 'Frutti di bosco', pt: 'Frutos vermelhos', ar: 'فواكه حمراء', nl: 'Rood fruit', de: 'Beeren' },
  exotiques: { fr: 'Exotiques', en: 'Exotic', es: 'Exóticas', it: 'Esotici', pt: 'Exóticos', ar: 'فواكه استوائية', nl: 'Exotisch', de: 'Exoten' },
  seches: { fr: 'Séchés', en: 'Dried', es: 'Secos', it: 'Essiccati', pt: 'Secos', ar: 'مجففات', nl: 'Gedroogd', de: 'Getrocknet' },
  transformes: { fr: 'Transformés', en: 'Processed', es: 'Transformados', it: 'Trasformati', pt: 'Transformados', ar: 'منتجات مصنّعة', nl: 'Bewerkt', de: 'Verarbeitet' },
  aromates: { fr: 'Aromates', en: 'Herbs', es: 'Hierbas aromáticas', it: 'Aromi', pt: 'Aromáticas', ar: 'أعشاب عطرية', nl: 'Kruiden', de: 'Kräuter' },
  mer: { fr: 'Produits de la mer', en: 'Seafood', es: 'Productos del mar', it: 'Prodotti del mare', pt: 'Produtos do mar', ar: 'منتجات بحرية', nl: 'Zeeproducten', de: 'Meeresprodukte' },
};

/**
 * Ajoute aux traductions de l'équipe les noms par défaut des rayons et des filtres du catalogue `doc`
 * dont le nom est resté celui d'origine. Une traduction de l'équipe l'emporte toujours.
 */
export function withDefaultAisles(translations, doc) {
  const categories = { ...(translations?.categories ?? {}) };
  const add = (id, label) => {
    const d = DEFAULT_AISLES[id];
    if (!d || label !== d.fr) return;
    const { fr: _fr, ...others } = d;
    categories[id] = { ...others, ...(categories[id] ?? {}) };
  };
  for (const c of doc?.categories ?? []) add(c.id, c.label);
  if (doc?.filters?.all) add('tout', doc.filters.all.label);
  if (doc?.filters?.season) add('saison', doc.filters.season.label);
  return { products: translations?.products ?? {}, categories };
}

/** Catalogue dans une langue : noms, variétés, origines, descriptions et rayons traduits quand ils le sont. */
export function localizeDocument(doc, translations, lang) {
  if (!lang || lang === 'fr' || !translations) return doc;
  const tp = translations.products ?? {};
  const tc = translations.categories ?? {};
  return {
    ...doc,
    // `teamName` : le nom français, que l'équipe reçoit avec les commandes.
    ...(doc.payments ? { payments: localizePayments(doc.payments, lang) } : null),
    products: (doc.products ?? []).map((p) => localizeUnits(tp[p.id]?.[lang] ? { ...p, ...tp[p.id][lang], teamName: p.name } : p, lang)),
    categories: (doc.categories ?? []).map((c) => (tc[c.id]?.[lang] ? { ...c, label: tc[c.id][lang] } : c)),
    ...(doc.filters
      ? { filters: Object.fromEntries(Object.entries(doc.filters).map(([k, f]) => {
          const id = k === 'all' ? 'tout' : k === 'season' ? 'saison' : k;
          return [k, f && tc[id]?.[lang] ? { ...f, label: tc[id][lang] } : f];
        })) }
      : null),
  };
}

/** Langues ouvertes dans la tour (le français toujours). */
export function enabledLangs(site) {
  const on = Array.isArray(site?.languages) ? site.languages.filter((l) => LANGS.includes(l)) : [];
  return ['fr', ...LANGS.filter((l) => l !== 'fr' && on.includes(l))];
}

/** Réglage commun du site, tel que publié (rien d'interne). */
export function publicSite(site) {
  const org = site?.organization ?? {};
  const url = /^https:\/\/[a-z0-9.-]+$/i.test(clean(site?.url)) ? clean(site.url) : 'https://tropicaura-site.vercel.app';
  return {
    url,
    languages: enabledLangs(site),
    organization: {
      name: clean(org.name) || 'Tropicaura',
      phone: clean(org.phone),
      whatsapp: clean(org.whatsapp),
      email: clean(org.email),
      address: { street: clean(org.address?.street), city: clean(org.address?.city), country: clean(org.address?.country) || 'SN' },
      sameAs: (Array.isArray(org.sameAs) ? org.sameAs : []).map(clean).filter((u) => /^https:\/\//.test(u)),
    },
    verification: { google: clean(site?.verification?.google), bing: clean(site?.verification?.bing) },
  };
}

// ───────────── Contrôle des réglages saisis dans la tour
const MAXLEN = { title: 70, description: 170, name: 80, variety: 80, origin: 60, text: 4000, slug: 60, label: 40 };
const str = (v, max) => clean(v).slice(0, max);
const perLang = (v, max, langs = LANGS) => Object.fromEntries(langs.map((l) => [l, str(v?.[l], max)]).filter(([, s]) => s));
const body = (v) => String(v ?? '').replace(/\r/g, '').trim().slice(0, MAXLEN.text);

/** Réglage « seo » d'un espace : fiches, rayons, origines, marchés. Tout est facultatif. */
export function validateSeo(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const products = {};
  for (const [id, e] of Object.entries(src.products ?? {})) {
    if (!/^[a-z0-9-]{1,80}$/.test(id) || !e || typeof e !== 'object') continue;
    const i18n = {};
    for (const l of LANGS.filter((x) => x !== 'fr')) {
      const t = e.i18n?.[l] ?? {};
      const v = { name: str(t.name, MAXLEN.name), variety: str(t.variety, MAXLEN.variety), origin: str(t.origin, MAXLEN.origin), description: str(t.description, MAXLEN.text) };
      if (Object.values(v).some(Boolean)) i18n[l] = v;
    }
    const entry = {
      ...(e.index === 'non' ? { index: 'non' } : null),
      ...(slugify(e.slug) ? { slug: slugify(e.slug) } : null),
      ...(Object.keys(perLang(e.title, MAXLEN.title)).length ? { title: perLang(e.title, MAXLEN.title) } : null),
      ...(Object.keys(perLang(e.description, MAXLEN.description)).length ? { description: perLang(e.description, MAXLEN.description) } : null),
      ...(Object.keys(i18n).length ? { i18n } : null),
    };
    if (Object.keys(entry).length) products[id] = entry;
  }
  const categories = {};
  for (const [id, e] of Object.entries(src.categories ?? {})) {
    if (!/^[a-z0-9-]{1,80}$/.test(id) || !e || typeof e !== 'object') continue;
    const entry = {
      ...(e.index === 'non' ? { index: 'non' } : null),
      ...(Object.keys(perLang(e.label, MAXLEN.label, LANGS.filter((x) => x !== 'fr'))).length ? { label: perLang(e.label, MAXLEN.label, LANGS.filter((x) => x !== 'fr')) } : null),
      ...(Object.keys(perLang(e.intro, MAXLEN.text)).length ? { intro: Object.fromEntries(LANGS.map((l) => [l, body(e.intro?.[l])]).filter(([, s]) => s)) } : null),
      ...(Object.keys(perLang(e.title, MAXLEN.title)).length ? { title: perLang(e.title, MAXLEN.title) } : null),
      ...(Object.keys(perLang(e.description, MAXLEN.description)).length ? { description: perLang(e.description, MAXLEN.description) } : null),
    };
    if (Object.keys(entry).length) categories[id] = entry;
  }
  const origins = (Array.isArray(src.origins) ? src.origins : []).slice(0, 40).map((o) => ({
    slug: slugify(o?.slug || o?.name?.fr),
    name: perLang(o?.name, MAXLEN.name),
    match: (Array.isArray(o?.match) ? o.match : []).map((m) => str(m, MAXLEN.origin)).filter(Boolean).slice(0, 10),
    intro: Object.fromEntries(LANGS.map((l) => [l, body(o?.intro?.[l])]).filter(([, s]) => s)),
  })).filter((o) => o.slug && o.name.fr);
  const markets = (Array.isArray(src.markets) ? src.markets : []).slice(0, 60).map((m) => ({
    country: String(m?.country ?? '').toUpperCase().slice(0, 2),
    name: perLang(m?.name, MAXLEN.name),
    port: str(m?.port, 80),
    transit: perLang(m?.transit, 120),
    intro: Object.fromEntries(LANGS.map((l) => [l, body(m?.intro?.[l])]).filter(([, s]) => s)),
  })).filter((m) => /^[A-Z]{2}$/.test(m.country));
  return { errors: {}, value: { products, categories, origins, markets } };
}

/** Réglage commun du site : adresse, langues, entreprise, vérifications, pages, textes d'accueil. */
export function validateSeoSite(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const errors = {};
  const url = clean(src.url).replace(/\/+$/, '');
  if (url && !/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i.test(url)) errors.url = 'Adresse du site : https://www.exemple.com, sans chemin.';
  const org = src.organization ?? {};
  const email = str(org.email, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors['organization.email'] = 'E-mail illisible.';
  const pages = {};
  for (const info of INFO_PAGES) {
    const per = {};
    for (const l of LANGS) {
      const p = src.pages?.[info.id]?.[l];
      const v = { title: str(p?.title, 90), body: body(p?.body) };
      if (v.title || v.body) per[l] = v;
    }
    if (Object.keys(per).length) pages[info.id] = per;
  }
  const home = {};
  for (const s of SPACES) {
    const per = Object.fromEntries(LANGS.map((l) => [l, body(src.home?.[s]?.[l]).slice(0, 1200)]).filter(([, v]) => v));
    if (Object.keys(per).length) home[s] = per;
  }
  return {
    errors,
    value: {
      url: errors.url ? '' : url,
      languages: (Array.isArray(src.languages) ? src.languages : []).filter((l) => LANGS.includes(l) && l !== 'fr'),
      organization: {
        name: str(org.name, 80),
        phone: str(org.phone, 30),
        whatsapp: str(org.whatsapp, 30),
        email: errors['organization.email'] ? '' : email,
        address: { street: str(org.address?.street, 120), city: str(org.address?.city, 60), country: str(org.address?.country, 2).toUpperCase() },
        sameAs: (Array.isArray(org.sameAs) ? org.sameAs : []).map((u) => str(u, 200)).filter((u) => /^https:\/\//.test(u)).slice(0, 10),
      },
      verification: { google: str(src.verification?.google, 120).replace(/[^A-Za-z0-9_-]/g, ''), bing: str(src.verification?.bing, 120).replace(/[^A-Za-z0-9_-]/g, '') },
      pages,
      home,
    },
  };
}
