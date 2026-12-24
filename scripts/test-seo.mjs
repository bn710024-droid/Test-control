// Référencement : quelles pages publier, dans quelles langues (shared/seo.js).   node scripts/test-seo.mjs
import assert from 'node:assert/strict';
import { buildSpacePlan, productBlockers, pathOf, slugify, validateSeo, validateSeoSite, publicSite, enabledLangs } from '../shared/seo.js';

const test = (name, fn) => {
  fn();
  console.log(`ok  ${name}`);
};
const DESC = 'Pulpe du fruit de baobab, séchée puis tamisée : une poudre crème, acidulée, au goût de poire et de citron.';
const pack = (prices) => ({ id: 'sachet', label: 'Sachet', grams: 200, unit: 'kg', available: true, prices });
const prod = (id, extra = {}) => ({ id, name: `Produit ${id}`, variety: '', origin: 'Sénégal', description: DESC, category: 'transformes', photo: { asset: id }, months: [1, 2], available: true, demo: false, formats: [pack({ XOF: 2500, USD: 4.5 })], ...extra });
const doc = (products) => ({ products, categories: [{ id: 'transformes', label: 'Transformés', image: null }, { id: 'seches', label: 'Séchés', image: null }] });
const plan = (products, seo = {}, site = {}, space = 'b2c') => buildSpacePlan(doc(products), seo, site, 'https://tour.test', space);
const paths = (r) => r.pages.map((p) => p.path).sort();

test('adresses : français à la racine, langues et pros en préfixe', () => {
  assert.equal(pathOf('fr', 'b2c', 'home'), '/');
  assert.equal(pathOf('en', 'b2c', 'product', 'baobab'), '/en/produit/baobab');
  assert.equal(pathOf('fr', 'b2b', 'home'), '/pro');
  assert.equal(pathOf('ar', 'b2b', 'category', 'fruits'), '/ar/pro/rayon/fruits');
  assert.equal(pathOf('fr', 'b2c', 'page', 'a-propos'), '/a-propos');
  assert.equal(slugify('Poudre de Baobab (200 g)'), 'poudre-de-baobab-200-g');
});
test('produit d’exemple, masqué, sans photo ou sans prix : jamais publié', () => {
  assert.ok(productBlockers(prod('a', { demo: true }), 'b2c', 'fr').includes('Produit d’exemple'));
  assert.ok(productBlockers(prod('a', { available: false }), 'b2c', 'fr').includes('Produit masqué'));
  assert.ok(productBlockers(prod('a', { photo: null }), 'b2c', 'fr').includes('Pas de photo'));
  assert.ok(productBlockers(prod('a', { formats: [pack({ EUR: 3 })] }), 'b2c', 'fr').includes('Aucun prix en F CFA ni en dollars'));
  assert.ok(productBlockers(prod('a', { description: 'Court.' }), 'b2c', 'fr')[0].startsWith('Description trop courte'));
  assert.deepEqual(productBlockers(prod('a'), 'b2c', 'fr'), []);
});
test('rien de publié : seulement l’accueil en français', () => {
  const r = plan([prod('a', { demo: true })]);
  assert.deepEqual(paths(r), ['/']);
});
test('saisons : trois produits avec une vraie saison ; toute l’année ne compte pas', () => {
  const all = Array.from({ length: 12 }, (_, i) => i + 1);
  assert.ok(!paths(plan([prod('a'), prod('b'), prod('c', { months: all })])).includes('/saisons'));
  const r = plan([prod('a'), prod('b'), prod('c')]);
  assert.equal(r.pages.find((p) => p.path === '/saisons').products.length, 3);
});
test('plan du site : date réelle de chaque fiche, la plus récente pour une liste', () => {
  const r = buildSpacePlan(doc([prod('a'), prod('b')]), {}, {}, 'https://tour.test', 'b2c', { a: '2026-01-02T00:00:00.000Z', b: '2026-03-04T00:00:00.000Z' });
  assert.equal(r.pages.find((p) => p.path === '/produit/a').updatedAt, '2026-01-02T00:00:00.000Z');
  assert.equal(r.pages.find((p) => p.path === '/').updatedAt, '2026-03-04T00:00:00.000Z');
  assert.ok(!('updatedAt' in plan([prod('a')]).pages[0]));
});
test('produit complet publié ; rayon publié à partir de 3 produits', () => {
  assert.deepEqual(paths(plan([prod('a'), prod('b')])), ['/', '/produit/a', '/produit/b']);
  const r = plan([prod('a'), prod('b'), prod('c')]);
  assert.deepEqual(paths(r), ['/', '/produit/a', '/produit/b', '/produit/c', '/rayon/transformes', '/saisons']);
  const page = r.pages.find((p) => p.path === '/produit/a');
  assert.equal(page.title, 'Produit a — origine Sénégal | Tropicaura');
  assert.deepEqual(page.product.formats[0].prices, { XOF: 2500, USD: 4.5 });
  assert.equal(page.product.photo, 'https://tour.test/produce/a.webp');
  assert.equal(page.category.path, '/rayon/transformes');
  assert.equal(page.related.length, 2);
});
test('langue : publiée seulement si ouverte et traduite ; versions liées entre elles', () => {
  const tr = { products: { a: { i18n: { en: { name: 'Baobab powder', origin: 'Senegal', description: 'Baobab fruit pulp, dried and sifted: a creamy, tangy powder tasting of pear and lemon.' } } } } };
  assert.deepEqual(paths(plan([prod('a')], tr)), ['/', '/produit/a'], 'anglais fermé');
  const r = plan([prod('a')], tr, { languages: ['en', 'nl'] });
  assert.deepEqual(paths(r), ['/', '/en', '/en/produit/a', '/nl', '/produit/a']);
  const en = r.pages.find((p) => p.path === '/en/produit/a');
  assert.deepEqual(en.alternates, { fr: '/produit/a', en: '/en/produit/a' });
  assert.equal(en.product.name, 'Baobab powder');
  assert.equal(en.title, 'Baobab powder from Senegal — buy online | Tropicaura');
});
test('titre et description de la tour prioritaires ; référencement désactivable', () => {
  const r = plan([prod('a')], { products: { a: { title: { fr: 'Mon titre' }, description: { fr: 'Ma description' } } } });
  const p = r.pages.find((x) => x.path === '/produit/a');
  assert.equal(p.title, 'Mon titre');
  assert.equal(p.description, 'Ma description');
  assert.deepEqual(paths(plan([prod('a')], { products: { a: { index: 'non' } } })), ['/']);
});
test('pros : offre et données d’export réelles exigées ; adresse sans « -pro »', () => {
  const pro = { offers: [{ mode: 'avion', unit: 'kg', min: 500, groups: { eu: { currency: 'EUR', EXW: 1.35, FOB: 1.6 } } }], packaging: 'Cartons de 4 kg', varieties: ['Kent'], calibres: [], campaign: { start: '2027-06-01', end: '2027-08-31' } };
  const ok = prod('mangue-pro', { pro, formats: [] });
  assert.ok(productBlockers(prod('x-pro', { pro: { ...pro, packaging: '' }, formats: [] }), 'b2b', 'fr').includes('Conditionnement export non renseigné'));
  assert.ok(productBlockers(prod('x-pro', { pro: { ...pro, varieties: [] }, formats: [] }), 'b2b', 'fr').includes('Ni variétés ni calibres renseignés'));
  const r = plan([ok, prod('ananas-pro', { pro, formats: [] })], {}, {}, 'b2b');
  assert.deepEqual(paths(r), ['/pro', '/pro/campagnes', '/pro/produit/ananas', '/pro/produit/mangue']);
  const p = r.pages.find((x) => x.path === '/pro/produit/mangue');
  assert.equal(p.product.pro.offers[0].groups[0].label, 'Europe');
  assert.equal(p.boutique.desktop, '/produit/mangue-pro?boutique=1&espace=pro');
});
test('origine, marché et page d’information : seulement avec un texte de l’équipe', () => {
  const long = 'Texte réel écrit par l’équipe. '.repeat(14);
  const seo = { origins: [{ slug: 'senegal', name: { fr: 'Sénégal' }, match: ['Sénégal'], intro: { fr: long } }] };
  assert.deepEqual(paths(plan([prod('a'), prod('b')], seo)), ['/', '/produit/a', '/produit/b'], 'deux produits : pas de page origine');
  assert.ok(paths(plan([prod('a'), prod('b'), prod('c')], seo)).includes('/origine/senegal'));
  const site = { pages: { 'a-propos': { fr: { title: 'Qui sommes-nous', body: long } } } };
  assert.ok(paths(plan([], {}, site)).includes('/a-propos'));
  assert.ok(!paths(plan([], {}, { pages: { 'a-propos': { fr: { title: 'Qui', body: 'court' } } } })).includes('/a-propos'));
});
test('contrôle des réglages : rien d’invalide gardé', () => {
  const { value } = validateSeo({ products: { 'Bad ID': {}, a: { index: 'non', slug: 'Mon Slug!', i18n: { en: { name: '  Baobab  ' } }, title: { xx: 'x' } } } });
  assert.deepEqual(value.products, { a: { index: 'non', slug: 'mon-slug', i18n: { en: { name: 'Baobab', variety: '', origin: '', description: '' } } } });
  const s = validateSeoSite({ url: 'http://pas-https.com', languages: ['en', 'de', 'fr', 'xx'], organization: { email: 'faux' } });
  assert.ok(s.errors.url && s.errors['organization.email']);
  assert.deepEqual(s.value.languages, ['en', 'de']);
  assert.deepEqual(enabledLangs({ languages: ['ar', 'en'] }), ['fr', 'en', 'ar']);
  assert.equal(publicSite(null).url, 'https://tropicaura-site.vercel.app');
});
test('boutique : produits et rayons traduits quand ils le sont, sinon le français', async () => {
  const { boutiqueTranslations, localizeDocument } = await import('../shared/seo.js');
  const tr = boutiqueTranslations({ products: { a: { i18n: { en: { name: 'Baobab powder', variety: '', origin: 'Senegal', description: '' } } } }, categories: { x: { label: { en: 'Processed' } } } });
  assert.deepEqual(tr, { products: { a: { en: { name: 'Baobab powder', origin: 'Senegal' } } }, categories: { x: { en: 'Processed' } } });
  const doc = { products: [{ id: 'a', name: 'Poudre de baobab', origin: 'Sénégal', description: 'Texte' }, { id: 'b', name: 'Bissap' }], categories: [{ id: 'x', label: 'Transformés' }] };
  const en = localizeDocument(doc, tr, 'en');
  assert.deepEqual([en.products[0].name, en.products[0].origin, en.products[0].description, en.products[1].name, en.categories[0].label], ['Baobab powder', 'Senegal', 'Texte', 'Bissap', 'Processed']);
  assert.equal(en.products[0].teamName, 'Poudre de baobab');
  assert.equal(localizeDocument(doc, tr, 'fr'), doc);
});
test('rayons et filtres : nom par défaut traduit, nom choisi par l’équipe gardé', async () => {
  const { withDefaultAisles, localizeDocument } = await import('../shared/seo.js');
  const doc = { products: [], categories: [{ id: 'fruits', label: 'Fruits' }, { id: 'legumes', label: 'Nos légumes' }, { id: 'agrumes', label: 'Agrumes' }], filters: { all: { label: 'Tout' }, season: { label: 'Primeurs' } } };
  const tr = withDefaultAisles({ products: {}, categories: { agrumes: { es: 'Naranjas y limones' } } }, doc);
  const es = localizeDocument(doc, tr, 'es');
  assert.deepEqual(es.categories.map((c) => c.label), ['Frutas', 'Nos légumes', 'Naranjas y limones']);
  assert.deepEqual([es.filters.all.label, es.filters.season.label], ['Todo', 'Primeurs']);
});
test('unités : traduites pour le client, français gardé pour l’équipe ; inconnues inchangées', async () => {
  const { localizeUnits, unitLabel } = await import('../shared/units-i18n.js');
  const p = { retail: { noun: ['sachet', 'sachets'], unitLabel: 'le sachet de 200 g' }, formats: [{ label: 'Pot en verre', noun: ['pot', 'pots'] }, { label: 'Calebasse', noun: ['calebasse', 'calebasses'] }] };
  const en = localizeUnits(p, 'en');
  assert.deepEqual([en.retail.noun, en.retail.unitLabel, en.retail.teamNoun, en.retail.teamUnitLabel], [['bag', 'bags'], 'per bag (200 g)', ['sachet', 'sachets'], 'le sachet de 200 g']);
  assert.deepEqual([en.formats[0].label, en.formats[0].noun, en.formats[0].teamLabel], ['Glass jar', ['jar', 'jars'], 'Pot en verre']);
  assert.equal(en.formats[1], p.formats[1]);
  assert.equal(localizeUnits(p, 'fr'), p);
  assert.equal(unitLabel('la pièce', 'de'), 'pro Stück');
  assert.equal(unitLabel('le kg', 'ar'), 'لكل كغ');
});
test('paiements : textes par défaut traduits, texte de l’équipe gardé', async () => {
  const { localizePayments } = await import('../shared/units-i18n.js');
  const out = localizePayments([{ id: 'carte', title: 'Carte bancaire', detail: 'Partout' }, { id: 'wave', title: 'Wave', detail: 'Notre numéro : 77…' }], 'de');
  assert.deepEqual(out.map((p) => [p.title, p.detail]), [['Bankkarte', 'Überall'], ['Wave', 'Notre numéro : 77…']]);
});
