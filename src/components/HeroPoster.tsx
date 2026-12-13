import { useState } from 'react';
import { cx } from '../lib/ui';

export type Poster = {
  /** Photo du téléphone, et celle de l'ordinateur ; l'une remplace l'autre si elle manque. */
  photo?: string | null;
  photoWide?: string | null;
  /** Image de secours, quand l'équipe n'a pas mis de photo. */
  fallback?: string;
  kicker?: string;
  title: string;
  body: string;
  /** Texte du bouton ; `null` : pas de bouton. */
  cta: string | null;
  accent?: string;
  /** « −20 % », et le temps restant (promotions). */
  tag?: string | null;
  time?: string | null;
};

/** Photo haute : plein cadre sur le téléphone. Photo large : le sujet entier en haut, puis le fondu. */
const isTall = (ratio: number) => ratio < 1.15;
const LEFT_FADE = 'linear-gradient(90deg, transparent 0%, #000 42%)';
const DOWN_FADE = 'linear-gradient(180deg, #000 0%, #000 58%, transparent 100%)';
const mask = (m: string) => ({ maskImage: m, WebkitMaskImage: m });

/**
 * Le haut du Marché, tel que le client le voit (components/HomeHero.tsx dans l'application,
 * MarketHero.tsx sur le site) : la photo de l'équipe bord à bord, le titre, la phrase, le bouton.
 */
export function HeroPoster({ poster, wide = false, className }: { poster: Poster; wide?: boolean; className?: string }) {
  const own = wide ? poster.photoWide || poster.photo : poster.photo || poster.photoWide;
  const src = own || poster.fallback || '/decor/marche.webp';
  const [seen, setSeen] = useState<{ src: string; ratio: number } | null>(null);
  const ratio = seen?.src === src ? seen.ratio : wide ? 1.78 : 0.8;
  const accent = poster.accent ?? '#A8D54F';
  const bare = !poster.title && !poster.cta;
  const full = wide ? ratio >= 2.1 : isTall(ratio);
  const frame = full ? 'inset-0' : !wide ? 'inset-x-0 top-0 h-[76%]' : isTall(ratio) ? 'inset-y-0 right-0 w-1/2' : 'inset-y-0 right-0 w-[72%]';
  return (
    <div className={cx('relative overflow-hidden bg-[#0B0E09]', className)} data-apercu="bandeau">
      <div className="absolute inset-0" style={mask(DOWN_FADE)}>
        <div className={cx('absolute', frame)} style={full ? undefined : mask(wide ? LEFT_FADE : DOWN_FADE)}>
          <img key={src} src={src} alt="" onLoad={(e) => setSeen({ src, ratio: e.currentTarget.naturalWidth / Math.max(1, e.currentTarget.naturalHeight) })} className="h-full w-full object-cover" style={{ objectPosition: full ? '50% 30%' : '68% 50%' }} />
        </div>
      </div>
      {!bare && <span aria-hidden className="absolute inset-0" style={{ background: wide ? 'linear-gradient(90deg, rgba(11,14,9,.82), rgba(11,14,9,.35) 46%, transparent 66%)' : 'linear-gradient(180deg, rgba(11,14,9,.5), transparent 24%, transparent 44%, rgba(11,14,9,.9) 78%)' }} />}
      {!bare && (
        <div className={cx('absolute z-[1] flex flex-col items-start', wide ? 'inset-y-0 left-[5%] w-[46%] justify-center' : 'inset-x-0 bottom-0 px-4 pb-7')}>
          {(poster.tag || poster.time || poster.kicker) && (
            <span className={cx('flex items-center gap-2 font-bold', wide ? 'text-[9px]' : 'text-[12px]')}>
              {poster.tag && <span className={cx('rounded-full font-label font-black leading-none text-on-leaf', wide ? 'px-1.5 py-0.5 text-[11px]' : 'px-2.5 py-1 text-[16px]')} style={{ background: accent }}>{poster.tag}</span>}
              {poster.kicker && <span style={{ color: accent }}>{poster.kicker}</span>}
              {poster.time && <span className="tabular">{poster.time}</span>}
            </span>
          )}
          <span className={cx('mt-1.5 line-clamp-2 font-label font-black uppercase leading-[0.96]', wide ? 'text-[25px]' : 'text-[38px]')}>{poster.title || 'Votre titre'}</span>
          {poster.body && <span className={cx('mt-1.5 line-clamp-2 font-semibold text-[#E6E3D8]', wide ? 'text-[9px] leading-[13px]' : 'text-[13.5px] leading-[18px]')}>{poster.body}</span>}
          {poster.cta && <span className={cx('mt-2.5 flex items-center rounded-full font-extrabold text-on-leaf', wide ? 'h-6 px-3 text-[9px]' : 'h-10 px-5 text-[13.5px]')} style={{ background: accent }} data-apercu="bouton-annonce">{poster.cta}</span>}
        </div>
      )}
      {!own && !poster.fallback && <span className={cx('absolute z-[1] rounded-2xl border border-dashed border-white/40 bg-black/45 text-center font-bold', wide ? 'right-[10%] top-[40%] px-2 py-1.5 text-[9px]' : 'inset-x-4 top-[30%] px-3 py-2.5 text-[12px]')}>Votre photo s’affiche ici</span>}
    </div>
  );
}

/** Le même haut de page sur l'ordinateur, en petit. */
export function DesktopPoster({ poster }: { poster: Poster }) {
  return (
    <figure className="mt-6">
      <figcaption className="mb-2 text-center text-[12.5px] font-semibold text-fg-dim">Sur ordinateur</figcaption>
      <div className="clip overflow-hidden rounded-[14px] border border-line-strong">
        <div className="flex h-5 items-center gap-1 bg-white/[0.06] px-2.5">
          {[0, 1, 2].map((i) => (
            <span key={i} className="h-1.5 w-1.5 rounded-full bg-white/25" />
          ))}
        </div>
        <HeroPoster poster={poster} wide className="aspect-[2.45/1] w-full" />
      </div>
    </figure>
  );
}
