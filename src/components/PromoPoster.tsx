import { useData, type Product } from '../contexts/DataContext';
import { leftText, promoRule, promoTag, themeOf, type Promo } from '../../shared/promotions.js';
import { amount } from '../lib/format';
import { cx } from '../lib/ui';

/** Surtitre : le temps fort, sauf s'il répète le nom de la promotion. */
export const kickerOf = (p: Pick<Promo, 'theme' | 'name'>) => {
  const label = themeOf(p.theme).label;
  return p.name.toLowerCase().includes(label.toLowerCase()) ? 'Offre à durée limitée' : label;
};

/** L'affiche d'une promotion, telle que le client la voit en haut du Marché. */
export function PromoPoster({ promo, products, now, small }: { promo: Promo; products: Product[]; now: number; small?: boolean }) {
  const { photoOf } = useData();
  const t = themeOf(promo.theme);
  const art = promo.kind === 'livraison' ? ['/decor/moto.webp'] : promo.kind === 'cadeau' ? ['/decor/boite-fermee.webp'] : products.map((p) => photoOf(p, 'full')).filter((x): x is string => !!x).slice(0, 1);
  return (
    <div className={cx('clip relative overflow-hidden rounded-[30px] border', small ? 'h-[236px]' : 'h-[264px]')} style={{ background: `linear-gradient(135deg, ${t.deep} 0%, #12160E 62%, #0B0E09 100%)`, borderColor: `${t.accent}40` }}>
      <span className="absolute -right-20 -top-16 h-[320px] w-[320px]" style={{ backgroundImage: `radial-gradient(circle, ${t.accent}55, transparent 66%)` }} />
      {promo.imageUrl ? (
        <>
          <img src={promo.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <span className="absolute inset-0 bg-[linear-gradient(90deg,rgba(10,13,8,0.94),rgba(10,13,8,0.62)_48%,rgba(10,13,8,0.06))]" />
        </>
      ) : (
        <>
          {art[0] && <img src={art[0]} alt="" className={cx('absolute object-contain', promo.kind === 'livraison' ? 'right-3 top-3 h-[210px] w-[130px]' : '-right-5 bottom-5 h-[132px] w-[152px]')} />}
          {promo.kind === 'remise' && (
            <span className="absolute right-4 top-3 font-label text-[44px] font-black leading-none" style={{ color: t.accent }}>
              {promoTag(promo)}
            </span>
          )}
        </>
      )}
      <div className={cx('relative flex h-full flex-col items-start justify-center pl-5 pt-3', promo.kind === 'remise' || promo.imageUrl ? 'max-w-[68%]' : 'max-w-[56%]')}>
        <span className="text-[11px] font-extrabold uppercase leading-4 tracking-[0.12em]" style={{ color: t.accent }}>{kickerOf(promo)}</span>
        <span className="mt-1.5 line-clamp-2 font-label text-[31px] font-black uppercase leading-[0.98]">{promo.name || 'Nom de la promotion'}</span>
        <span className="mt-2 line-clamp-2 text-[13px] font-semibold leading-[18px] text-fg-dim">{promo.body || (promo.kind === 'cadeau' && !promo.gift ? 'Choisissez le cadeau' : (promoRule(promo, 'XOF', amount) ?? promoRule(promo, 'EUR', amount) ?? promoRule(promo, 'USD', amount) ?? promoTag(promo)))}</span>
        <span className="tabular mt-2 text-[12px] font-bold text-fg">Encore {leftText(promo.endsAt, now)}</span>
        <span className="mt-2.5 flex h-9 items-center rounded-full px-4 text-[13px] font-extrabold text-on-leaf" style={{ background: t.accent }}>Voir l’offre</span>
      </div>
    </div>
  );
}
