export type PromoKind = 'remise' | 'cadeau' | 'livraison';
export type PromoThemeId = 'blackfriday' | 'fetes' | 'ramadan' | 'promo';
export type PromoTheme = { label: string; accent: string; deep: string };
export type PromoGift = { productId: string; formatId: string | null; qty: number; name: string; label: string };
export type Promo = {
  id: string;
  name: string;
  body: string;
  theme: PromoThemeId;
  kind: PromoKind;
  percent: number;
  scope: { mode: 'tout' | 'rayons' | 'produits'; ids: string[] };
  threshold: { mode: 'quantite' | 'montant'; qty: number; amounts: { XOF: number | null; EUR: number | null; USD: number | null } } | null;
  gift: PromoGift | null;
  includePromos: boolean;
  countries: { mode: 'monde' | 'pays' | 'sauf'; list: string[] };
  startsAt: string | null;
  /** `null` : remise d'un produit, jusqu'à ce que l'équipe l'enlève. */
  endsAt: string | null;
  /** Photo de l'affiche : téléphone, et ordinateur (l'une remplace l'autre si elle manque). */
  imageUrl: string | null;
  imageWideUrl?: string | null;
  /** Texte du bouton ; absent : « Voir l'offre ». */
  cta?: string;
  /** Remise réglée dans la fiche de ce produit. */
  own?: string | null;
  /** Affichée en grand en haut du Marché. */
  banner: boolean;
};
export type PromoLine = { id: string; category: string; qty: number; price: number | null; currency: string; discounted: boolean };
export type PromoProgress = { promo: Promo; unit: 'quantite' | 'montant'; target: number; value: number; left: number; reached: boolean };
type Money = (amount: number, currency: string) => string;
export const PROMO_KINDS: PromoKind[];
export const PROMO_THEMES: Record<PromoThemeId, PromoTheme>;
export function themeOf(id: string): PromoTheme;
export function promoLive(p: Pick<Promo, 'startsAt' | 'endsAt'>, now?: number, grace?: number): boolean;
export function promoInCountry(p: Pick<Promo, 'countries'>, country: string | null): boolean;
export function promoCovers(p: Pick<Promo, 'scope'>, product: { id: string; category: string }): boolean;
export function promoPrice(price: number, currency: string, percent: number): number;
export function bestDiscount(promos: Promo[] | undefined, product: { id: string; category: string }, country: string | null, now?: number, grace?: number): Promo | null;
export function thresholdOf(p: Promo, currency: string): { unit: 'quantite' | 'montant'; target: number } | null;
export function cartPromos(promos: Promo[] | undefined, lines: PromoLine[], ctx: { country: string | null; destination?: string | null; currency: string; now?: number; grace?: number }): PromoProgress[];
export function promoGains(progress: PromoProgress[]): { gifts: (PromoGift & { promoId: string })[]; shipping: Promo | null };
export function leftText(endsAt: string | null, now?: number): string;
export function remaining(p: Pick<Promo, 'endsAt'>, now?: number): string | null;
export function promoTag(p: Promo): string;
export function promoRule(p: Promo, currency: string, money: Money): string | null;
export function giftText(g: PromoGift): string;
export function progressText(x: PromoProgress, currency: string, money: Money): string;
