import type { BoxUnit } from '../../shared/box.js';
import { numStr, parseNum } from './format';

/** Devises proposées à la saisie : F CFA (Sénégal) et dollar (tous les autres pays). */
type CurrencyCode = 'XOF' | 'EUR' | 'USD';
export const CURRENCIES: readonly CurrencyCode[] = ['XOF', 'USD'];

/** Une box telle que la tour la range dans son annonce (shared/box-form.js). */
export type BoxData = { items: { product_id: string; amount: number; unit: BoxUnit }[]; prices: Record<CurrencyCode, number | null>; details: string; stock: number | null };
export type BoxForm = { items: { id: string; amount: string; unit: BoxUnit }[]; prices: Record<CurrencyCode, string>; details: string; stock: string };

export const blankBox = (): BoxForm => ({ items: [], prices: { XOF: '', EUR: '', USD: '' }, details: '', stock: '' });

export const boxFormOf = (b: BoxData | null | undefined): BoxForm =>
  b
    ? {
        items: b.items.map((i) => ({ id: i.product_id, amount: numStr(i.amount), unit: i.unit })),
        prices: { XOF: numStr(b.prices.XOF), EUR: numStr(b.prices.EUR), USD: numStr(b.prices.USD) },
        details: b.details,
        stock: numStr(b.stock),
      }
    : blankBox();

/** Saisie illisible : -1, que le serveur refuse en clair (jamais prise pour une case vide). */
const read = (raw: string) => {
  const n = parseNum(raw);
  return Number.isNaN(n) ? -1 : n;
};
export const boxDataOf = (f: BoxForm): BoxData => ({
  items: f.items.map((i) => ({ product_id: i.id, amount: read(i.amount) ?? 0, unit: i.unit })),
  prices: { XOF: read(f.prices.XOF), EUR: read(f.prices.EUR), USD: read(f.prices.USD) },
  details: f.details.trim(),
  stock: parseNum(f.stock),
});
