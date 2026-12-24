import { useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useToast } from '../contexts/ToastContext';
import { Chip, ConfirmSheet, GhostButton, Page, PageHeader, SkeletonRows } from '../components/ui';
import { messageOf } from '../lib/api';
import { preparePhoto } from '../lib/image';
import { useSpace } from '../lib/space';
import { cx } from '../lib/ui';
import { NO_PHOTO, SCENE_PAGES, SCENE_STEPS, type SceneDevice, type Scenes } from '../../shared/scenes.js';

/**
 * Photos de l'application : la photo en haut de chaque page et les photos du suivi de commande,
 * pour le téléphone (application) et l'ordinateur (site). Une photo changée part chez les clients
 * à la relecture suivante du catalogue (moins d'une minute). « Photo d'origine » : celle livrée
 * avec l'application.
 */
type Group = 'pages' | 'steps';
type Slot = { group: Group; id: string; label: string; device: SceneDevice };

/** Format conseillé et taille d'envoi de chaque case. */
const SHAPE: Record<Group, Record<SceneDevice, { ratio: string; hint: string; max: number }>> = {
  pages: {
    phone: { ratio: '972 / 821', hint: 'presque carrée', max: 1600 },
    desktop: { ratio: '16 / 9', hint: 'large 16:9', max: 2400 },
  },
  steps: {
    phone: { ratio: '9 / 16', hint: 'en hauteur 9:16', max: 1800 },
    desktop: { ratio: '16 / 9', hint: 'large 16:9', max: 2400 },
  },
};
const DEVICE_LABEL: Record<SceneDevice, string> = { phone: 'Téléphone', desktop: 'Ordinateur' };
const EMPTY: Scenes = { pages: {}, steps: {} };

export default function Photos() {
  const { settings, loading } = useData();
  const { space } = useSpace();
  const pages = SCENE_PAGES[space];
  const steps = space === 'b2c' ? SCENE_STEPS : [];
  const scenes = settings?.scenes ?? EMPTY;
  const custom = (g: Group) => Object.values(scenes[g] ?? {}).reduce((n, v) => n + Object.keys(v ?? {}).length, 0);
  const { saveScenes } = useData();
  const { canEdit } = useAuth();
  const toast = useToast();
  const [ask, setAsk] = useState<'aucune' | 'origine' | null>(null);
  const [busy, setBusy] = useState(false);
  /** Toutes les pages sans photo, ou toutes les photos d'origine (pages et suivi). */
  const applyAll = async (what: 'aucune' | 'origine') => {
    setBusy(true);
    try {
      if (what === 'origine') await saveScenes(EMPTY);
      else await saveScenes({ ...scenes, pages: Object.fromEntries(pages.map((p) => [p.id, { ...(p.phone ? { phone: NO_PHOTO } : null), ...(p.desktop ? { desktop: NO_PHOTO } : null) }])) });
      toast(what === 'origine' ? 'Toutes les photos d’origine sont remises' : 'Plus aucune photo en haut des pages');
      setAsk(null);
    } catch (err) {
      toast(`Non enregistré. ${messageOf(err)}`, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      <PageHeader
        title="Photos"
        accent="de l’application"
        subtitle="La photo en haut de chaque page et celles du suivi de commande. Elles changent chez les clients en moins d’une minute."
      />
      {!settings && loading ? (
        <SkeletonRows rows={4} />
      ) : (
        <div className="px-5 pb-28">
          {canEdit && (
            <div className="mb-2 flex flex-wrap gap-2">
              <GhostButton compact label="Aucune photo sur toutes les pages" disabled={busy} onClick={() => setAsk('aucune')} />
              <GhostButton compact label="Tout remettre d’origine" disabled={busy || custom('pages') + custom('steps') === 0} onClick={() => setAsk('origine')} />
            </div>
          )}
          <Head title={`Haut des pages${custom('pages') ? ` · ${custom('pages')} réglée${custom('pages') > 1 ? 's' : ''}` : ''}`} />
          <div className="grid gap-4 lg:grid-cols-2">
            {pages.map((p) => (
              <Card key={p.id} title={p.label}>
                {(['phone', 'desktop'] as const).filter((d) => p[d]).map((d) => (
                  <PhotoSlot key={d} slot={{ group: 'pages', id: p.id, label: p.label, device: d }} scenes={scenes} space={space} alone={!(p.phone && p.desktop)} />
                ))}
              </Card>
            ))}
          </div>
          {steps.length > 0 && (
            <>
              <Head title={`Suivi de commande${custom('steps') ? ` · ${custom('steps')} changée${custom('steps') > 1 ? 's' : ''}` : ''}`} />
              <p className="-mt-1 mb-4 px-1 text-[13px] leading-[18px] text-fg-faint">
                Le fond de chaque étape. La boîte, la moto, l’avion et le bateau s’animent par-dessus : gardez le centre de la photo assez dégagé.
              </p>
              <div className="grid gap-4 lg:grid-cols-2">
                {steps.map((st) => (
                  <Card key={st.id} title={st.label}>
                    {(['phone', 'desktop'] as const).map((d) => (
                      <PhotoSlot key={d} slot={{ group: 'steps', id: st.id, label: st.label, device: d }} scenes={scenes} space={space} />
                    ))}
                  </Card>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      <ConfirmSheet
        open={!!ask}
        onClose={() => (busy ? undefined : setAsk(null))}
        title={ask === 'aucune' ? 'Aucune photo sur toutes les pages ?' : 'Tout remettre d’origine ?'}
        confirmLabel={ask === 'aucune' ? 'Retirer les photos' : 'Remettre d’origine'}
        busy={busy}
        danger={ask === 'aucune'}
        onConfirm={() => ask && applyAll(ask)}
      >
        {ask === 'aucune'
          ? 'Le haut de chaque page s’affichera sans photo, sur téléphone et sur ordinateur. Les photos du suivi de commande ne changent pas. Vous pourrez remettre une photo page par page.'
          : 'Chaque page et chaque étape du suivi reprend la photo livrée avec l’application. Vos photos envoyées sont retirées.'}
      </ConfirmSheet>
    </Page>
  );
}

/** Titre de section, aligné sur les cartes. */
function Head({ title }: { title: string }) {
  return <h2 className="mb-3 mt-8 px-0.5 font-display text-[22px] font-semibold leading-7 first:mt-2">{title}</h2>;
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-[22px] border border-line bg-surface p-4">
      <h3 className="mb-3 px-0.5 font-display text-[19px] font-semibold leading-6">{title}</h3>
      <div className="flex items-start gap-3">{children}</div>
    </section>
  );
}

function PhotoSlot({ slot, scenes, space, alone = false }: { slot: Slot; scenes: Scenes; space: 'b2c' | 'b2b'; alone?: boolean }) {
  const { saveScenes, uploadImage } = useData();
  const { canEdit } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const shape = SHAPE[slot.group][slot.device];
  const mine = scenes[slot.group]?.[slot.id]?.[slot.device] ?? null;
  const none = mine === NO_PHOTO;
  const base = slot.group === 'pages' ? `/defauts/${space}-${slot.id}-${slot.device}.webp` : `/defauts/etape-${slot.id}-${slot.device}.webp`;
  const where = `${slot.label} · ${DEVICE_LABEL[slot.device].toLowerCase()}`;

  /** Enregistre le réglage avec cette case changée (`url` nul : photo d'origine ; `NO_PHOTO` : aucune). */
  const store = async (url: string | null) => {
    const group = { ...(scenes[slot.group] ?? {}) };
    const photos = { ...(group[slot.id] ?? {}) };
    if (url) photos[slot.device] = url;
    else delete photos[slot.device];
    if (Object.keys(photos).length > 0) group[slot.id] = photos;
    else delete group[slot.id];
    await saveScenes({ ...EMPTY, ...scenes, [slot.group]: group });
  };

  const pick = async (file: File | undefined) => {
    if (input.current) input.current.value = '';
    if (!file) return;
    setError(null);
    try {
      setBusy('Préparation…');
      const photo = await preparePhoto(file, shape.max);
      setBusy('Envoi…');
      const url = await uploadImage('scenes', `${space}-${slot.id}-${slot.device}`, photo.blob);
      URL.revokeObjectURL(photo.previewUrl);
      setBusy('Enregistrement…');
      await store(url);
      toast(`Photo changée : ${where}`);
    } catch (err) {
      setError(messageOf(err));
      toast(`Non enregistré. ${messageOf(err)}`, { tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const restore = async (to: string | null) => {
    setError(null);
    try {
      setBusy('Enregistrement…');
      await store(to);
      toast(to === NO_PHOTO ? `Plus de photo : ${where}` : `Photo d’origine remise : ${where}`);
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={cx('min-w-0', slot.device === 'phone' ? (slot.group === 'steps' ? 'w-[34%]' : 'w-[42%]') : alone ? 'w-[58%]' : 'flex-1')} data-photo={`${slot.group}.${slot.id}.${slot.device}`}>
      <p className="mb-1.5 truncate px-0.5 text-[12.5px] font-bold text-fg-dim">
        {DEVICE_LABEL[slot.device]}
        <span className="font-medium text-fg-faint"> · {shape.hint}</span>
      </p>
      <button
        type="button"
        disabled={!canEdit || !!busy}
        onClick={() => input.current?.click()}
        aria-label={`Changer la photo : ${where}`}
        className="press relative block w-full overflow-hidden rounded-2xl border border-line bg-bg disabled:cursor-default"
        style={{ aspectRatio: shape.ratio }}
      >
        {none ? (
          <span className="absolute inset-0 grid place-items-center bg-[repeating-linear-gradient(135deg,rgba(255,255,255,0.03)_0_10px,transparent_10px_20px)] px-3 text-center text-[13px] font-semibold text-fg-faint">Page sans photo</span>
        ) : (
          <img src={mine ?? base} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
        )}
        <Chip tone={none ? 'star' : mine ? 'leaf' : 'neutral'} className="absolute left-2 top-2 backdrop-blur">{none ? 'Aucune photo' : mine ? 'Votre photo' : 'D’origine'}</Chip>
        {busy && <span className="absolute inset-0 grid place-items-center bg-black/55 text-[13px] font-bold text-white">{busy}</span>}
      </button>
      {canEdit ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          <GhostButton compact tone="leaf" label={none ? 'Mettre une photo' : 'Changer'} disabled={!!busy} onClick={() => input.current?.click()} />
          {slot.group === 'pages' && !none && <GhostButton compact label="Aucune photo" disabled={!!busy} onClick={() => restore(NO_PHOTO)} />}
          {mine && <GhostButton compact label="Remettre l’origine" disabled={!!busy} onClick={() => restore(null)} />}
        </div>
      ) : (
        <GhostButton compact className="mt-2" tone="leaf" label="Se connecter" onClick={() => navigate('/connexion')} />
      )}
      {error && <p className="mt-2 px-0.5 text-[12.5px] font-semibold leading-[17px] text-danger">{error}</p>}
      <input ref={input} type="file" accept="image/png,image/webp,image/jpeg" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  );
}
