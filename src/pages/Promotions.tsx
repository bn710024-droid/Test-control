import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { leftText } from '../../shared/promotions.js';
import { promoState, type PromoState } from '../../shared/promo-form.js';
import { PromoEditor } from '../components/PromoEditor';
import { PromoPoster } from '../components/PromoPoster';
import { Chip, EmptyState, ErrorPanel, Notice, Page, PageHeader, RoundButton, SkeletonRows, Switch } from '../components/ui';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useToast } from '../contexts/ToastContext';
import { api, messageOf } from '../lib/api';
import { dateTime, plural } from '../lib/format';
import { add } from '../lib/glyphs';
import { covers, toPromo, type PromoRow } from '../lib/promo';
import { useSpace } from '../lib/space';

const URL_API = '/api/publications?promotions=1';
const ORDER: PromoState[] = ['live', 'full', 'scheduled', 'off', 'ended'];
const TONE = { live: 'leaf', scheduled: 'star', full: 'star', off: 'neutral', ended: 'neutral' } as const;

function stateText(p: PromoRow, state: PromoState, now: number) {
  if (state === 'live') return `En ligne · encore ${leftText(p.ends_at, now)}`;
  if (state === 'scheduled') return `Démarre ${dateTime(p.starts_at ?? '')}`;
  if (state === 'full') return 'Limite atteinte : retirée';
  return state === 'off' ? 'Brouillon' : `Terminée ${dateTime(p.ends_at)}`;
}

/** Temps forts des particuliers : remises, cadeaux et livraison offerte, avec leurs dates. */
export default function Promotions() {
  const { canEdit } = useAuth();
  const { space } = useSpace();
  const { products } = useData();
  const toast = useToast();
  const [items, setItems] = useState<PromoRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<PromoRow | 'new' | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      setItems(await api<PromoRow[]>(URL_API));
      setError(null);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setNow(Date.now());
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
    const id = window.setInterval(() => setNow(Date.now()), 20_000);
    return () => window.clearInterval(id);
  }, [load]);

  const toggle = async (p: PromoRow, published: boolean) => {
    if (published && promoState(p, p.used) === 'ended') {
      toast('Cette promotion est terminée : choisissez une nouvelle fin.');
      setEdit(p);
      return;
    }
    setBusy(p.id);
    try {
      await api(URL_API, { method: 'PUT', body: { id: p.id, data: { published } } });
      toast(published ? 'Promotion activée' : 'Promotion arrêtée : les prix normaux reviennent en une minute environ');
      await load();
    } catch (err) {
      toast(messageOf(err), { tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  if (space === 'b2b') {
    return (
      <Page>
        <PageHeader title="Promotions" />
        <div className="px-5">
          <Notice title="Réservées aux particuliers">Les grossistes et importateurs négocient leurs prix : aucune promotion ne s’affiche chez eux. Passez à l’espace Particuliers pour en créer une.</Notice>
        </div>
      </Page>
    );
  }
  const list = items.map((p) => ({ p, state: promoState(p, p.used, now) })).sort((a, b) => ORDER.indexOf(a.state) - ORDER.indexOf(b.state));
  const live = list.filter((x) => x.state === 'live').length;
  const create = canEdit ? () => setEdit('new') : undefined;
  return (
    <Page>
      <PageHeader
        title="Promotions"
        subtitle={loading ? 'Lecture des promotions…' : live > 0 ? `${plural(live, 'promotion en ligne', 'promotions en ligne')} sur l’application et le site` : 'Aucune promotion en ligne : les clients voient les prix normaux.'}
        right={create ? <RoundButton icon={add} label="Créer une promotion" solid size={48} onClick={create} /> : undefined}
      />
      {error ? (
        <ErrorPanel message={error} onRetry={load} />
      ) : loading ? (
        <SkeletonRows rows={3} />
      ) : list.length === 0 ? (
        <EmptyState title="Votre premier temps fort" body="Black Friday, fêtes, Tabaski : choisissez une remise, un cadeau ou la livraison offerte, et des dates. Tout démarre et s’arrête seul." cta={create ? 'Créer une promotion' : undefined} onPress={create} />
      ) : (
        <ul className="grid grid-cols-1 gap-5 px-5 md:grid-cols-2 xl:grid-cols-3">
          {list.map(({ p, state }, i) => (
            <motion.li key={p.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 26, delay: i * 0.04 }}>
              <button type="button" onClick={() => setEdit(p)} aria-label={`Modifier la promotion ${p.name}`} className={`press block w-full text-left ${state === 'live' || state === 'scheduled' ? '' : 'opacity-60'}`}>
                <PromoPoster promo={toPromo(p, products)} products={products.filter((x) => !x.archived && x.available && covers(p, x))} now={now} />
              </button>
              <div className="mt-2.5 flex items-center gap-2 px-1">
                <span className="flex min-w-0 flex-1 flex-wrap gap-1.5">
                  <Chip tone={TONE[state]}>{stateText(p, state, now)}</Chip>
                  <Chip>{p.max_orders ? `${p.used} / ${plural(p.max_orders, 'commande', 'commandes')}` : plural(p.used, 'commande', 'commandes')}</Chip>
                  {p._seal !== 'ok' && <Chip tone="danger">À valider</Chip>}
                </span>
                {canEdit && <Switch checked={p.published && state !== 'ended'} busy={busy === p.id} onChange={(v) => toggle(p, v)} label={`${p.name} : ${p.published ? 'arrêter' : 'activer'}`} />}
              </div>
            </motion.li>
          ))}
        </ul>
      )}
      <PromoEditor target={edit} onClose={() => setEdit(null)} onSaved={load} />
    </Page>
  );
}
