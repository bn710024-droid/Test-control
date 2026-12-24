import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { leftText } from '../../shared/promotions.js';
import { promoState } from '../../shared/promo-form.js';
import { useAuth } from '../contexts/AuthContext';
import { useData, type Product } from '../contexts/DataContext';
import { useToast } from '../contexts/ToastContext';
import { ApiError, api, messageOf } from '../lib/api';
import { amount, dateTime } from '../lib/format';
import { covers, pricesOf, promoPrice, toLocal, type PromoRow } from '../lib/promo';
import { cx } from '../lib/ui';
import { NotifyToggle } from './NotifyToggle';
import { Chip, Field, GhostButton, Notice, PrimaryButton } from './ui';

const URL_API = '/api/publications?promotions=1';
const HOUR = 3_600_000;
const DURATIONS = [
  { value: '24', label: '24 h' },
  { value: '72', label: '3 jours' },
  { value: '168', label: '7 jours' },
  { value: 'date', label: 'Jusqu’au…' },
  { value: 'none', label: 'Jusqu’à ce que je l’enlève' },
] as const;
type Duration = (typeof DURATIONS)[number]['value'] | 'keep';

/**
 * Remise d'un seul produit, réglée dans sa fiche : un pourcentage et une durée. Elle s'enregistre
 * à part de la fiche et se voit tout de suite chez les clients (prix barré, rayon « En promo »).
 */
export function ProductDiscount({ product }: { product: Product }) {
  const { canEdit } = useAuth();
  const { products } = useData();
  const toast = useToast();
  const [rows, setRows] = useState<PromoRow[] | null>(null);
  const [percent, setPercent] = useState('');
  const [duration, setDuration] = useState<Duration>('24');
  const [until, setUntil] = useState(() => toLocal(Date.now() + 72 * HOUR));
  const [notify, setNotify] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      const list = await api<PromoRow[]>(URL_API);
      const mine = list.find((r) => r.own === product.id);
      setRows(list);
      setPercent(mine ? String(mine.percent) : '');
      setDuration(mine && promoState(mine) === 'live' ? 'keep' : '24');
      setNotify(false);
      setErrors({});
    } catch (err) {
      setErrors({ load: messageOf(err) });
    } finally {
      setNow(Date.now());
    }
  }, [product.id]);
  useEffect(() => {
    load();
    const id = window.setInterval(() => setNow(Date.now()), 20_000);
    return () => window.clearInterval(id);
  }, [load]);

  // Venu de la page Promotions : on arrive directement sur ce bloc.
  const { hash } = useLocation();
  const ready = rows !== null;
  useEffect(() => {
    if (ready && hash === '#remise') document.getElementById('remise')?.scrollIntoView({ block: 'center' });
  }, [ready, hash]);

  const mine = rows?.find((r) => r.own === product.id) ?? null;
  const live = !!mine && promoState(mine, mine.used, now) === 'live';
  const value = Number(percent) || 0;
  const prices = pricesOf(products.find((p) => p.id === product.id) ?? product);
  // Une promotion générale plus forte garde la main : deux remises ne s'additionnent jamais.
  const stronger = rows?.filter((r) => r.kind === 'remise' && !r.own && covers(r, product) && promoState(r, r.used, now) === 'live' && r.percent > value).sort((a, b) => b.percent - a.percent)[0];
  const endsAt = duration === 'none' ? '' : duration === 'keep' ? (mine?.ends_at ?? '') : duration === 'date' ? (Number.isFinite(Date.parse(until)) ? new Date(until).toISOString() : 'illisible') : new Date(now + Number(duration) * HOUR).toISOString();

  const run = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await work();
      toast(done);
      await load();
    } catch (err) {
      setErrors(err instanceof ApiError && err.fields ? err.fields : { load: messageOf(err) });
      toast(`Non enregistré. ${messageOf(err)}`, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  const save = () => {
    if (endsAt === 'illisible') return setErrors({ ends_at: 'Indiquez la date et l’heure de fin.' });
    // « 24 h » se compte à partir de l'appui sur le bouton.
    const ends_at = duration === 'none' || duration === 'keep' || duration === 'date' ? endsAt : new Date(Date.now() + Number(duration) * HOUR).toISOString();
    const data = { own: product.id, percent: value, starts_at: duration === 'keep' ? (mine?.starts_at ?? null) : null, ends_at, countries: { mode: 'monde', list: [] }, notify, published: true };
    return run(() => api(URL_API, { method: mine ? 'PUT' : 'POST', body: { id: mine?.id, data } }), `Remise de ${value} % en ligne sur ${product.name}`);
  };
  const stop = () => run(() => api(URL_API, { method: 'DELETE', body: { id: mine?.id } }), 'Remise enlevée : le prix normal revient en une minute environ');

  return (
    <section id="remise" aria-labelledby="remise-titre" className="card mx-5 mt-3.5 scroll-mt-24 p-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="remise-titre" className="font-display text-[19px] font-semibold leading-6">Remise</h2>
        <Chip tone={live ? 'leaf' : 'neutral'}>{!rows ? 'Lecture…' : live ? `−${mine.percent} % · ${mine.ends_at ? `encore ${leftText(mine.ends_at, now)}` : 'sans date de fin'}` : 'Aucune'}</Chip>
      </div>
      {prices.length === 0 ? (
        <div className="mt-3">
          <Notice tone="star" title="Prix manquant">Fixez d’abord le prix de ce produit : sans prix, une remise ne change rien pour le client.</Notice>
        </div>
      ) : (
        <>
          <p className="mt-1 text-[13px] leading-[19px] text-fg-dim">Prix barré et étiquette chez les clients, retour au prix normal tout seul. S’enregistre avec son propre bouton.</p>
          <Field label="Remise" inputMode="numeric" value={percent} maxLength={2} suffix="%" placeholder="70" onValue={(v) => { setPercent(v.replace(/\D/g, '')); setErrors({}); }} error={errors.percent} />
          <p className="mb-2 mt-4 text-[13px] font-semibold text-fg-dim">Pendant combien de temps</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Durée de la remise">
            {[...(live ? [{ value: 'keep' as const, label: 'Durée en cours' }] : []), ...DURATIONS].map((d) => (
              <button
                key={d.value}
                type="button"
                role="radio"
                aria-checked={duration === d.value}
                onClick={() => { setDuration(d.value); setErrors({}); }}
                className={cx('press flex h-11 items-center rounded-full border px-4 text-[13.5px]', duration === d.value ? 'border-leaf bg-leaf font-extrabold text-on-leaf' : 'border-line bg-surface font-bold text-fg-dim')}
              >
                {d.label}
              </button>
            ))}
          </div>
          {duration === 'date' && (
            <label className="mt-3 block">
              <span className="mb-[7px] block text-[13px] font-semibold text-fg-dim">Fin de la remise</span>
              <input type="datetime-local" className="field" value={until} min={toLocal(now)} onChange={(e) => setUntil(e.target.value)} />
            </label>
          )}
          {(errors.ends_at || errors.own || errors.load) && <p role="alert" className="mt-2 px-1 text-[13.5px] font-semibold text-danger">{errors.ends_at || errors.own || errors.load}</p>}

          <ul className="mt-4 divide-y divide-line rounded-2xl bg-black/20 px-3.5">
            {prices.map((x) => (
              <li key={`${x.label}-${x.currency}`} className="flex items-baseline justify-between gap-3 py-2.5 text-[14px]">
                <span className="min-w-0 truncate text-fg-dim">{x.label}</span>
                <span className="tabular shrink-0">
                  {value > 0 && <s className="mr-2 text-fg-faint">{amount(x.price, x.currency)}</s>}
                  <b className={value > 0 ? 'text-leaf' : ''}>{amount(value > 0 ? promoPrice(x.price, x.currency, value) : x.price, x.currency)}</b>
                </span>
              </li>
            ))}
          </ul>
          {value > 50 && (
            <div className="mt-3">
              <Notice tone="star" title="Remise très forte">Vérifiez les prix ci-dessus : vous ne devez pas vendre à perte.</Notice>
            </div>
          )}
          {duration === 'none' && (
            <div className="mt-3">
              <Notice title="Prix barré sans fin">Un prix barré en permanence n’est plus une vraie promotion : en France et en Europe, il peut être sanctionné comme trompeur. Enlevez-la après quelques semaines, ou baissez le prix normal.</Notice>
            </div>
          )}
          {stronger && value > 0 && (
            <div className="mt-3">
              <Notice tone="star" title={`« ${stronger.name} » est plus forte`}>Elle retire déjà {stronger.percent} % sur ce produit, et les remises ne s’additionnent pas : le client aura la plus forte.</Notice>
            </div>
          )}
          <NotifyToggle checked={notify} onChange={setNotify} when="dès l’enregistrement" />
          {canEdit && (
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <PrimaryButton label={live ? 'Modifier la remise' : 'Mettre en promotion'} loading={busy} disabled={!rows || value < 1 || value > 90} onClick={save} className="!w-auto min-w-[220px] flex-1" />
              {mine && <GhostButton compact tone="danger" label="Enlever la remise" disabled={busy} onClick={stop} />}
            </div>
          )}
          {mine && !live && mine.ends_at && <p className="mt-2 px-1 text-[12.5px] text-fg-faint">Dernière remise : −{mine.percent} %, terminée {dateTime(mine.ends_at)}.</p>}
        </>
      )}
    </section>
  );
}
