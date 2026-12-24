import { useRef, useState } from 'react';
import { messageOf } from '../lib/api';
import { cx } from '../lib/ui';
import { NO_SHOTS, type PosterShots } from '../lib/posterShots';
import { readPhoto } from './PhotoPost';
import { GhostButton } from './ui';

const SLOTS = [
  { id: 'phone', title: 'Téléphone', detail: 'Verticale, 4:5 (1 200 × 1 500). Sujet en haut, bas sombre.', box: 'aspect-[4/5] w-[118px]', max: 1600 },
  { id: 'wide', title: 'Ordinateur', detail: 'Horizontale, 16:9 ou plus large (2 000 × 1 100). Sujet à droite, gauche vide.', box: 'aspect-[16/9] w-full max-w-[260px]', max: 2200 },
] as const;

/** Les deux photos d'une affiche : une pour le téléphone, une pour l'ordinateur. */
export function PosterPhotos({ value = NO_SHOTS, onChange, errors, disabled }: { value?: PosterShots; onChange: (v: PosterShots) => void; errors: Record<string, string>; disabled?: boolean }) {
  const phone = useRef<HTMLInputElement>(null);
  const wide = useRef<HTMLInputElement>(null);
  const inputs = { phone, wide };
  const [busy, setBusy] = useState<'phone' | 'wide' | null>(null);
  const [problem, setProblem] = useState('');
  const pick = async (slot: 'phone' | 'wide', max: number, input: HTMLInputElement) => {
    const file = input.files?.[0];
    if (!file) return;
    setBusy(slot);
    setProblem('');
    try {
      onChange({ ...value, [slot]: await readPhoto(file, max) });
    } catch (err) {
      setProblem(messageOf(err));
    } finally {
      input.value = '';
      setBusy(null);
    }
  };
  const single = !!value.phone !== !!value.wide;
  const lying = !!value.phone && value.phone.width > value.phone.height * 1.15;
  const text = problem || errors.image_url || errors.image_wide_url;
  return (
    <div>
      <div className="flex flex-wrap items-start gap-4">
        {SLOTS.map((s) => {
          const shot = value[s.id];
          return (
            <div key={s.id} className={s.id === 'wide' ? 'min-w-[200px] flex-1' : undefined}>
              <p className="mb-2 text-[13.5px] font-bold">{s.title}</p>
              <button
                type="button"
                disabled={disabled || busy !== null}
                onClick={() => inputs[s.id].current?.click()}
                aria-label={`${shot ? 'Remplacer' : 'Ajouter'} la photo ${s.title.toLowerCase()}`}
                className={cx('press clip grid place-items-center overflow-hidden rounded-[18px] border', s.box, shot ? 'border-line' : 'border-dashed border-line-strong bg-white/[0.03]')}
              >
                {busy === s.id ? <span className="spinner text-leaf" /> : shot ? <img src={shot.url} alt={`Photo ${s.title.toLowerCase()}`} className="h-full w-full object-cover" /> : <span className="text-[28px] font-bold leading-none text-leaf">+</span>}
              </button>
              <input ref={inputs[s.id]} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-label={`Photo ${s.title.toLowerCase()}`} onChange={(e) => pick(s.id, s.max, e.currentTarget)} />
              {shot && <GhostButton compact className="mt-2" label="Retirer" disabled={disabled} onClick={() => onChange({ ...value, [s.id]: null })} />}
              <p className={cx('mt-2 text-[12px] leading-[16px] text-fg-faint', s.id === 'phone' && 'max-w-[130px]')}>{s.detail}</p>
            </div>
          );
        })}
      </div>
      {single && <p className="mt-3 text-[12.5px] leading-[18px] text-star">Une seule photo : elle servira aux deux écrans. Deux photos donnent un meilleur cadrage.</p>}
      {lying && <p className="mt-2 text-[12.5px] leading-[18px] text-star">La photo du téléphone est couchée : elle n’occupera que le haut. Une photo verticale remplit mieux l’écran.</p>}
      {text && (
        <p role="alert" className="mt-2 text-[13.5px] font-semibold leading-[19px] text-danger">
          {text}
        </p>
      )}
    </div>
  );
}
