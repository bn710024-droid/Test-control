export type PromoState = 'off' | 'scheduled' | 'live' | 'full' | 'ended';
export const PROMO_LIMITS: { name: number; body: number; percent: number; qty: number; giftQty: number; orders: number; products: number };
export const PROMO_GRACE_MS: number;
export function promoState(v: { published: boolean; starts_at: string | null; ends_at: string | null; max_orders: number | null }, used?: number, now?: number): PromoState;
