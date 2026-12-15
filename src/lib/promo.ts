import { promoPrice, type Promo, type PromoKind, type PromoThemeId } from '../../shared/promotions.js';
import { countryName } from '../../shared/catalog.js';
import { currencyOf } from '../../shared/zones.js';
import type { Product } from '../contexts/DataContext';
import { numStr, parseNum } from './format';

/** Devises proposées à la saisie : F CFA (Sénégal) et dollar (tous les autres pays). */
export type CurrencyCode = 'XOF' | 'EUR' | 'USD';
export const CURRENCIES: readonly CurrencyCode[] = ['XOF', 'USD'];
export type Amounts = Record<CurrencyCode, number | null>;

/** Une promotion telle que la tour la range (shared/promo-form.js). */
export type PromoRow = {
  id: string;
  name: string;
  body: string;
  theme: PromoThemeId;
  kind: PromoKind;
  percent: number;
  scope: { mode: 'tout' | 'rayons' | 'produits'; ids: string[] };
  threshold: { mode: 'quantite' | 'montant'; qty: number; amounts: Amounts } | null;
  gift: { product_id: string; format_id: string | null; qty: number } | null;
  include_promos: boolean;
  countries: { mode: 'monde' | 'pays' | 'sauf'; list: string[] };
  starts_at: string | null;
  /** `null` : remise d'un produit, jusqu'à ce que l'équipe l'enlève. */
  ends_at: string | null;
  max_orders: number | null;
  image_url: string;
  image_wide_url?: string;
  button_label?: string;
  /** Remise réglée dans la fiche de ce produit. */
  own?: string | null;
  notify?: boolean;
  banner: boolean;
  published: boolean;
  used: number;
  _seal?: 'ok' | 'missing' | 'invalid';
};
export type PromoData = Omit<PromoRow, 'id' | 'used' | '_seal'>;

/** Emballages proposés aux particuliers (aucun pour un produit vendu au poids ou à la pièce). */
export const packsOf = (p: Product | undefined) => (p?.retail?.kind === 'emballe' ? (p.packagings ?? []).filter((k) => k.available !== false && k.audience !== 'pros') : []);

/** Promotion de la tour → promotion vue par le client, pour l'aperçu. */
export function toPromo(r: PromoData & { id?: string }, products: Product[]): Promo {
  const g = r.gift ? products.find((p) => p.id === r.gift?.product_id) : undefined;
  return {
    id: r.id ?? 'nouvelle',
    name: r.name,
    body: r.body,
    theme: r.theme,
    kind: r.kind,
    percent: r.percent,
    scope: r.scope,
    threshold: r.threshold,
    gift: r.gift && g ? { productId: g.id, formatId: r.gift.format_id, qty: r.gift.qty, name: g.name, label: g.packagings?.find((k) => k.id === r.gift?.format_id)?.label ?? '' } : null,
    includePromos: r.include_promos,
    countries: r.countries,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    imageUrl: r.image_url || null,
    imageWideUrl: r.image_wide_url || null,
    ...(r.button_label ? { cta: r.button_label } : null),
    own: r.own ?? null,
    banner: r.banner,
  };
}

/** Prix d'un produit dans chaque devise où il en a un. */
export function pricesOf(p: Product): { label: string; currency: CurrencyCode; price: number }[] {
  if (p.retail?.kind === 'emballe') {
    return packsOf(p).flatMap((k) => [
      ...CURRENCIES.flatMap((currency) => {
        const price = k.prices?.[currency];
        return typeof price === 'number' && price > 0 ? [{ label: k.label, currency, price }] : [];
      }),
      ...(k.countryPrices ?? []).flatMap((g) => (g.price ? [{ label: `${k.label} (${g.countries.map(countryName).join(', ')})`, currency: currencyOf(g.countries[0]), price: g.price }] : [])),
    ]);
  }
  return p.retail?.price ? [{ label: p.retail.unitLabel, currency: 'EUR', price: p.retail.price }] : [];
}

export const covers = (r: Pick<PromoRow, 'scope'>, p: Product) => (r.scope.mode === 'produits' ? r.scope.ids.includes(p.id) : r.scope.mode === 'rayons' ? r.scope.ids.includes(p.category) : true);
export { promoPrice };

// ───────────── Saisie

const DAY = 86_400_000;
/** `<input type="datetime-local">` attend l'heure locale, sans fuseau. */
export const toLocal = (ms: number) => new Date(ms - new Date(ms).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
const isoOf = (local: string) => {
  const t = new Date(local).getTime();
  return Number.isFinite(t) ? new Date(t).toISOString() : '';
};

export type PromoForm = {
  name: string;
  body: string;
  theme: PromoThemeId;
  kind: PromoKind;
  percent: string;
  scope: PromoRow['scope'];
  mode: 'quantite' | 'montant';
  qty: string;
  amounts: Record<CurrencyCode, string>;
  giftProduct: string;
  giftFormat: string;
  giftQty: string;
  include: boolean;
  countries: PromoRow['countries'];
  later: boolean;
  start: string;
  end: string;
  max: string;
  button: string;
  notify: boolean;
  banner: boolean;
  published: boolean;
};

export const blankForm = (): PromoForm => ({
  name: '',
  body: '',
  theme: 'blackfriday',
  kind: 'remise',
  percent: '',
  scope: { mode: 'tout', ids: [] },
  mode: 'montant',
  qty: '3',
  amounts: { XOF: '', EUR: '', USD: '' },
  giftProduct: '',
  giftFormat: '',
  giftQty: '1',
  include: false,
  countries: { mode: 'monde', list: [] },
  later: false,
  start: toLocal(Date.now() + DAY),
  end: toLocal(Date.now() + 3 * DAY),
  max: '',
  button: '',
  notify: false,
  banner: true,
  published: false,
});

export const formOf = (r: PromoRow): PromoForm => ({
  name: r.name,
  body: r.body,
  theme: r.theme,
  kind: r.kind,
  percent: r.percent ? String(r.percent) : '',
  scope: r.scope,
  mode: r.threshold?.mode ?? 'montant',
  qty: numStr(r.threshold?.qty || 3),
  amounts: { XOF: numStr(r.threshold?.amounts.XOF), EUR: numStr(r.threshold?.amounts.EUR), USD: numStr(r.threshold?.amounts.USD) },
  giftProduct: r.gift?.product_id ?? '',
  giftFormat: r.gift?.format_id ?? '',
  giftQty: String(r.gift?.qty ?? 1),
  include: r.include_promos,
  countries: r.countries,
  later: !!r.starts_at,
  start: toLocal(r.starts_at ? Date.parse(r.starts_at) : Date.now()),
  end: toLocal(r.ends_at ? Date.parse(r.ends_at) : Date.now() + 3 * DAY),
  max: numStr(r.max_orders),
  button: r.button_label ?? '',
  notify: false,
  banner: r.banner,
  published: r.published,
});

/** Montant saisi ; illisible : -1, que le serveur refuse en clair (jamais pris pour une case vide). */
const readAmount = (raw: string) => {
  const n = parseNum(raw);
  return Number.isNaN(n) ? -1 : n;
};

export const dataOf = (f: PromoForm, photos: { image_url: string; image_wide_url: string }): PromoData => ({
  name: f.name.trim(),
  body: f.body.trim(),
  theme: f.theme,
  kind: f.kind,
  percent: Number(f.percent) || 0,
  scope: f.scope,
  threshold: f.kind === 'remise' ? null : { mode: f.mode, qty: f.mode === 'quantite' ? (readAmount(f.qty) ?? 0) : 0, amounts: { XOF: readAmount(f.amounts.XOF), EUR: readAmount(f.amounts.EUR), USD: readAmount(f.amounts.USD) } },
  gift: f.kind === 'cadeau' && f.giftProduct ? { product_id: f.giftProduct, format_id: f.giftFormat || null, qty: Number(f.giftQty) || 1 } : null,
  include_promos: f.include,
  countries: f.countries,
  starts_at: f.later ? isoOf(f.start) || null : null,
  ends_at: isoOf(f.end),
  max_orders: parseNum(f.max),
  ...photos,
  button_label: f.button.trim(),
  notify: f.notify,
  banner: f.banner,
  published: f.published,
});
