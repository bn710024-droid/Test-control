/**
 * Catalogue DÉJÀ CALCULÉ pour un visiteur d'un pays (site web : aucune règle métier côté site).
 *
 *   GET /api/catalog?v=2&espace=b2c|b2b&pays=XX&lang=fr|en|nl|ar  (avec `pays` : `resolved` présent)
 *
 * Particuliers : devise du pays (F CFA, €, $) ; produits emballés avec leurs seuls emballages
 * proposés dans ce pays, au prix de cette devise, l'emballage par défaut en premier ; un produit
 * sans emballage proposé n'apparaît pas. Produits frais : seulement s'ils sont allumés pour les
 * particuliers. Visibilité par pays appliquée.
 * Pros : offres du groupe de pays du visiteur (Europe €, Amérique du Nord $, Afrique F CFA, reste
 * du monde $), exceptions par pays appliquées ; « Prix sur demande » = prix `null`. Un produit
 * sans offre proposée dans ce pays n'apparaît pas.
 *
 * Fonction pure : elle part du document v2 (catalog-v2.js), sans relire la base.
 */
import { currencyOf, packsFor } from './zones.js';
import { PRO_GROUPS, proGroupOf } from './pro.js';
import { transportZoneIdOf } from './transport.js';

export const LANGS = ['fr', 'en', 'nl', 'ar'];
export const langOf = (v) => (LANGS.includes(String(v ?? '').toLowerCase()) ? String(v).toLowerCase() : 'fr');

function visibleIn(visibility, country) {
  const list = Array.isArray(visibility?.countries) ? visibility.countries : [];
  if (visibility?.mode === 'pays') return list.includes(country);
  if (visibility?.mode === 'monde_sauf') return !list.includes(country);
  return true;
}

function soldIn(pro, country) {
  const list = pro?.countries?.list ?? [];
  if (pro?.countries?.mode === 'pays') return list.includes(country);
  if (pro?.countries?.mode === 'sauf') return !list.includes(country);
  return true;
}

/** Offres pro vues depuis ce pays, dans la devise de son groupe. */
export function proOffersIn(pro, country) {
  if (!pro || !soldIn(pro, country)) return [];
  const group = proGroupOf(country);
  const currency = PRO_GROUPS.find((g) => g.id === group).currency;
  return (pro.offers ?? [])
    .map((o) => {
      const own = (o.exceptions ?? []).find((x) => (x.countries ?? []).includes(country));
      if (own && own.offered === false) return null;
      const line = own ?? o.groups?.[group];
      if (!line) return null;
      return { mode: o.mode, unit: o.unit, min: o.min, step: o.step, max: o.max, currency, EXW: line.EXW ?? null, FOB: line.FOB ?? null };
    })
    .filter(Boolean);
}

function resolveRetail(p, country, currency) {
  if (!visibleIn(p.visibility, country)) return null;
  if (p.b2c === 'emballe') {
    const formats = packsFor(p.formats, country).map((f) => ({ ...f, price: f.prices[currency], currency, prices: undefined, countries: undefined, settings: undefined }));
    if (formats.length === 0) return null;
    // Carte du produit : prix de l'emballage par défaut, dans la devise du visiteur.
    return { ...p, formats, price: formats[0].price, currency, packed: true };
  }
  // Produit frais : seulement s'il est proposé aux particuliers (prix au kilo ou à la pièce).
  if (!p.retail) return null;
  return { ...p, formats: [], price: p.retail.price, currency: 'EUR', packed: false };
}

function resolvePro(p, country) {
  const offers = proOffersIn(p.pro, country);
  if (offers.length === 0) return null;
  const { formats: _f, retail: _r, wholesale: _w, ...rest } = p;
  return { ...rest, offers, currency: offers[0].currency };
}

/**
 * Document v2 → document calculé pour ce pays. Les produits non disponibles (masqués) sont retirés ;
 * `resolved` dit pour qui il a été calculé.
 */
export function resolveDocument(doc, { space, country, lang }) {
  const code = String(country ?? '').toUpperCase();
  const pro = space === 'b2b';
  const currency = pro ? PRO_GROUPS.find((g) => g.id === proGroupOf(code)).currency : currencyOf(code);
  const products = (doc.products ?? [])
    .filter((p) => p.available !== false)
    .map((p) => (pro ? resolvePro(p, code) : resolveRetail(p, code, currency)))
    .filter(Boolean);
  const visible = new Set(products.map((p) => p.id));
  // Rayons : seulement ceux qui ont au moins un produit proposé dans ce pays.
  const used = new Set(products.map((p) => p.category));
  // Transport des particuliers vers ce pays, dans la devise du visiteur (`fee: null` = à confirmer).
  const zoneId = transportZoneIdOf(code);
  const zone = doc.transport && typeof doc.transport === 'object' && Array.isArray(doc.transport.zones) ? doc.transport.zones.find((z) => z.id === zoneId) : null;
  const transport = pro ? null : { zone: zoneId, label: zone?.label ?? '', fee: zone?.fees?.[currency] ?? null, currency, home: code === 'SN' };
  return {
    ...doc,
    resolved: { space: pro ? 'b2b' : 'b2c', country: code, currency, lang: langOf(lang), transport },
    products,
    categories: (doc.categories ?? []).filter((c) => used.has(c.id)),
    campaigns: (doc.campaigns ?? []).filter((c) => c.id === null || visible.has(c.id)),
  };
}
