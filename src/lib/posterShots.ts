import { promoRule, promoTag, remaining, themeOf, type Promo } from '../../shared/promotions.js';
import type { Poster } from '../components/HeroPoster';
import { sendPhoto, type Shot } from '../components/PhotoPost';
import { amount } from './format';

export type PosterShots = { phone: Shot | null; wide: Shot | null };
export const NO_SHOTS: PosterShots = { phone: null, wide: null };
const online = (url?: string | null): Shot | null => (url ? { key: url, url, width: 0, height: 0 } : null);
export const shotsOf = (d: { image_url?: string; image_wide_url?: string } | null | undefined): PosterShots => ({ phone: online(d?.image_url), wide: online(d?.image_wide_url) });

/** Adresses à enregistrer. Une seule photo suffit : elle sert aux deux écrans. */
export const urlsOf = (s: PosterShots) => ({ image_url: s.phone?.url ?? s.wide?.url ?? '', image_wide_url: s.phone && s.wide ? s.wide.url : '' });

/** Envoie les photos tout juste choisies. `keep` garde ce qui est parti : un nouvel essai ne renvoie rien. */
export async function sendShots(shots: PosterShots, keep: (s: PosterShots) => void) {
  let now = shots;
  for (const slot of ['phone', 'wide'] as const) {
    const shot = now[slot];
    if (!shot?.blob) continue;
    const url = await sendPhoto(shot.blob);
    now = { ...now, [slot]: { ...shot, url, blob: undefined } };
    keep(now);
  }
  return urlsOf(now);
}

/** Photo de secours d'une promotion sans image (les mêmes dans l'application et sur le site). */
const defaultPhoto = (p: Pick<Promo, 'theme' | 'kind'>) => `/decor/affiches/${p.kind === 'cadeau' || p.theme === 'fetes' ? 'lumiere' : p.theme === 'blackfriday' || p.kind === 'livraison' ? 'ruban' : 'mix'}.webp`;

/** L'affiche d'une promotion, telle que le client la voit en haut du Marché. */
export function posterOf(promo: Promo, now: number): Poster {
  const rule = promo.kind === 'cadeau' && !promo.gift ? 'Choisissez le cadeau' : (promoRule(promo, 'XOF', amount) ?? promoRule(promo, 'EUR', amount) ?? promoRule(promo, 'USD', amount) ?? promoTag(promo));
  return {
    photo: promo.imageUrl,
    photoWide: promo.imageWideUrl,
    fallback: defaultPhoto(promo),
    title: promo.name || 'Nom de la promotion',
    body: promo.body || rule,
    cta: promo.cta || 'Voir l’offre',
    accent: themeOf(promo.theme).accent,
    tag: promo.kind === 'remise' ? promoTag(promo) : null,
    time: remaining(promo, now),
  };
}
