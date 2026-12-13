export type BoxUnit = 'kg' | 'g' | 'piece' | 'sachet' | 'pot' | 'bouteille' | 'botte';
/** `name` : nom du produit au moment de la publication, pour l'afficher même s'il n'a plus de fiche. */
export type BoxItem = { productId: string; name: string; amount: number; unit: BoxUnit };
export type Box = { items: BoxItem[]; prices: { XOF: number | null; EUR: number | null; USD: number | null }; details: string };
export const BOX_UNITS: Record<BoxUnit, [string, string, number | null]>;
export function boxAmount(item: Pick<BoxItem, 'amount' | 'unit'>): string;
export function boxWeight(items: Pick<BoxItem, 'amount' | 'unit'>[] | undefined): string | null;
export function boxPrice(box: Pick<Box, 'prices'> | null | undefined, currency: string): number | null;
export function boxContents(box: Pick<Box, 'items'> | null | undefined): string[];
