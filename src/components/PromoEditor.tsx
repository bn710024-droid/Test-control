import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PROMO_THEMES, leftText, promoRule, type PromoKind, type PromoThemeId } from '../../shared/promotions.js';
import { useAuth } from '../contexts/AuthContext';
import { useData, type Product } from '../contexts/DataContext';
import { useToast } from '../contexts/ToastContext';
import { ApiError, api, messageOf } from '../lib/api';
import { amount, plural } from '../lib/format';
import { CURRENCIES, blankForm, covers, dataOf, formOf, packsOf, pricesOf, promoPrice, toLocal, toPromo, type PromoForm, type PromoRow } from '../lib/promo';
import { cx } from '../lib/ui';
import { CategoryRound } from './catalog';
import { CountryChips } from './CountryChips';
import { readPhoto, sendPhoto, type Shot } from './PhotoPost';
import { Phone, Workbench } from './Preview';
import { PromoPoster } from './PromoPoster';
import { Field, GhostButton, Notice, PrimaryButton, Segmented, Switch, TextArea } from './ui';

const URL_API = '/api/publications?promotions=1';
const KINDS: { value: PromoKind; title: string; detail: string }[] = [
  { value: 'remise', title: 'Une remise', detail: 'Prix barré et pourcentage, sur les produits que vous choisissez.' },
  { value: 'cadeau', title: 'Un cadeau', detail: 'À partir d’une quantité ou d’un montant, un produit offert.' },
  { value: 'livraison', title: 'La livraison offerte', detail: 'À partir d’une quantité ou d’un montant.' },
];
const CURRENCY_NAME = { XOF: 'F CFA', EUR: 'Euros', USD: 'Dollars' };

const Err = ({ text }: { text?: string }) =>
  text ? (
    <p role="alert" className="mt-2 px-1 text-[13.5px] font-semibold leading-[19px] text-danger">
      {text}
    </p>
  ) : null;

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="card mx-5 mt-3.5 p-[18px] first:mt-0">
    <h3 className="font-display text-[19px] font-semibold leading-6">{title}</h3>
    <div className="mt-3">{children}</div>
  </section>
);

function Toggle({ title, detail, checked, onChange }: { title: string; detail: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="mt-3 flex items-center gap-3 rounded-2xl bg-black/25 p-3.5">
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-bold leading-5">{title}</p>
        <p className="mt-0.5 text-[13px] leading-[18px] text-fg-dim">{detail}</p>
      </div>
      <Switch checked={checked} onChange={onChange} label={title} />
    </div>
  );
}

function Pick({ list, value, onPick, label }: { list: Product[]; value: string[]; onPick: (id: string) => void; label: string }) {
  const { photoOf } = useData();
  return (
    <div className="no-scrollbar -mx-[18px] flex gap-1 overflow-x-auto px-3 pb-1 pt-2" role="group" aria-label={label}>
      {list.map((p) => (
        <CategoryRound key={p.id} src={photoOf(p)} ratio={p.photo_ratio} label={p.name} active={value.includes(p.id)} onClick={() => onPick(p.id)} />
      ))}
    </div>
  );
}

const DateField = ({ label, value, min, onChange }: { label: string; value: string; min?: string; onChange: (v: string) => void }) => (
  <label className="mt-3 block">
    <span className="mb-[7px] block text-[13px] font-semibold text-fg-dim">{label}</span>
    <input type="datetime-local" className="field" value={value} min={min} onChange={(e) => onChange(e.target.value)} />
  </label>
);

/** Aperçu : l'affiche sur le Marché, puis les prix avant / après ou la règle par devise. */
function Preview({ form, image, now, sold, products }: { form: PromoForm; image: string; now: number; sold: Product[]; products: Product[] }) {
  const data = dataOf(form, image);
  const promo = toPromo({ ...data, ends_at: data.ends_at || new Date(now).toISOString() }, products);
  const covered = sold.filter((p) => covers({ scope: form.scope }, p));
  const percent = Number(form.percent) || 0;
  const samples = covered.flatMap((p) => pricesOf(p).map((x) => ({ ...x, name: p.name, id: p.id })));
  const ready = form.kind !== 'cadeau' || promo.gift;
  const rules = form.kind === 'remise' || !ready ? [] : CURRENCIES.flatMap((c) => {
    const text = promoRule(promo, c, amount);
    return text ? [{ c, text }] : [];
  });
  return (
    <div className="relative">
      <img src="/decor/marche.webp" alt="" className="absolute inset-x-0 -top-8 h-[190px] w-full object-cover [mask-image:linear-gradient(#000_45%,transparent)]" />
      <p className="relative px-4 pb-16 pt-3 font-label text-[30px] font-black">LE MARCHÉ</p>
      <div className="relative px-3">
        <PromoPoster promo={promo} products={covered} now={now} small />
      </div>
      <div className="relative px-4 pb-6 pt-4">
        {form.kind === 'remise' ? (
          <>
            <p className="text-[13px] font-bold">
              {covered.length === 0 ? 'Aucun produit concerné' : samples.length === 0 ? 'Aucun de ces produits n’a encore de prix : la remise ne changera rien.' : 'Prix après remise'}
            </p>
            <ul className="mt-2 divide-y divide-line">
              {samples.slice(0, 12).map((x) => (
                <li key={`${x.id}-${x.label}-${x.currency}`} className="flex items-baseline justify-between gap-2 py-2 text-[12.5px]">
                  <span className="min-w-0 truncate">
                    <b>{x.name}</b> <span className="text-fg-faint">{x.label}</span>
                  </span>
                  <span className="tabular shrink-0">
                    <s className="text-fg-faint">{amount(x.price, x.currency)}</s> <b className="text-leaf">{amount(percent > 0 ? promoPrice(x.price, x.currency, percent) : x.price, x.currency)}</b>
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : rules.length === 0 ? (
          <p className="text-[13px] text-fg-dim">Complétez les réglages : la règle vue par le client s’écrira ici.</p>
        ) : (
          <ul className="space-y-2">
            {rules.map((r) => (
              <li key={r.c} className="rounded-2xl border border-line bg-surface p-3 text-[13px] font-semibold leading-[18px]">
                <span className="mb-0.5 block text-[11px] text-fg-faint">Client qui paie en {CURRENCY_NAME[r.c].replace(/^[ED]/, (x) => x.toLowerCase())}</span>
                {r.text}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** Création et réglage d'une promotion, avec l'affiche et les prix tels que le client les verra. */
export function PromoEditor({ target, onClose, onSaved }: { target: PromoRow | 'new' | null; onClose: () => void; onSaved: () => void }) {
  const { canEdit } = useAuth();
  const { products, categories, artOf } = useData();
  const toast = useToast();
  const current = target && target !== 'new' ? target : null;
  const [form, setForm] = useState<PromoForm>(blankForm);
  const [shot, setShot] = useState<Shot | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [sure, setSure] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const file = useRef<HTMLInputElement>(null);
  const key = target === 'new' ? 'new' : (target?.id ?? '');
  useEffect(() => {
    setErrors({});
    setSure(false);
    setNow(Date.now());
    setForm(current ? formOf(current) : blankForm());
    setShot(current?.image_url ? { key: 'en-ligne', url: current.image_url, width: 0, height: 0 } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const set = (patch: Partial<PromoForm>) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors({});
  };

  const sold = useMemo(() => products.filter((p) => !p.archived && p.available), [products]);
  const packsOfGift = packsOf(products.find((p) => p.id === form.giftProduct));
  const data = dataOf(form, shot?.url ?? '');
  const percent = Number(form.percent) || 0;
  const count = sold.filter((p) => covers({ scope: form.scope }, p)).length;
  const later = form.later && Date.parse(data.starts_at ?? '') > now;
  const { ids } = form.scope;
  const toggleId = (id: string) => set({ scope: { ...form.scope, ids: ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id] } });

  const pickImage = async (f: File | undefined) => {
    if (file.current) file.current.value = '';
    if (!f) return;
    setReading(true);
    try {
      setShot(await readPhoto(f));
      setErrors({});
    } catch (err) {
      setErrors({ image_url: messageOf(err) });
    } finally {
      setReading(false);
    }
  };

  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    try {
      toast(await work());
      onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.fields) setErrors(err.fields);
      toast(`Non enregistré. ${messageOf(err)}`, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  const save = () =>
    run(async () => {
      let url = shot?.url ?? '';
      if (shot?.blob) {
        url = await sendPhoto(shot.blob);
        // Envoyée une fois : un nouvel essai d'enregistrement ne la renvoie pas.
        setShot({ ...shot, url, blob: undefined });
      }
      await api(URL_API, { method: current ? 'PUT' : 'POST', body: { id: current?.id, data: dataOf(form, url) } });
      return !form.published ? 'Promotion enregistrée en brouillon' : later ? 'Promotion programmée : elle démarrera seule' : 'Promotion en ligne sur l’application et le site';
    });
  const remove = () =>
    run(async () => {
      await api(URL_API, { method: 'DELETE', body: { id: current?.id } });
      return 'Promotion supprimée';
    });

  const caption = !form.published ? 'Brouillon : aucun client ne la voit.' : later ? 'Elle démarrera et s’arrêtera seule, aux dates choisies.' : data.ends_at ? `En ligne dès l’enregistrement, encore ${leftText(data.ends_at, now)}.` : 'Choisissez la date de fin.';
  return (
    <Workbench
      open={!!target}
      onClose={() => (busy ? undefined : onClose())}
      title={target === 'new' ? 'Nouvelle promotion' : 'Promotion'}
      preview={
        <Phone caption={caption}>
          <Preview form={form} image={shot?.url ?? ''} now={now} sold={sold} products={products} />
        </Phone>
      }
      footer={
        canEdit ? (
          <div className="flex items-center gap-3">
            <p className="hidden min-w-0 flex-1 text-[13px] leading-[18px] text-fg-dim sm:block">{caption}</p>
            <PrimaryButton label={form.published ? 'Enregistrer et publier' : 'Enregistrer le brouillon'} loading={busy} onClick={save} className="shrink-0 sm:!w-auto sm:min-w-[260px]" />
          </div>
        ) : undefined
      }
    >
      <Block title="Ce que le client gagne">
        <div className="flex flex-col gap-2" role="radiogroup" aria-label="Ce que le client gagne">
          {KINDS.map((k) => {
            const on = form.kind === k.value;
            return (
              <button key={k.value} type="button" role="radio" aria-checked={on} onClick={() => set({ kind: k.value })} className={cx('press flex min-h-[56px] items-center gap-3 rounded-2xl border px-3.5 py-2.5 text-left', on ? 'border-leaf bg-leaf-wash' : 'border-line bg-surface')}>
                <span className={cx('grid h-5 w-5 shrink-0 place-items-center rounded-full border-2', on ? 'border-leaf' : 'border-line-strong')}>{on && <span className="h-2.5 w-2.5 rounded-full bg-leaf" />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-bold leading-5">{k.title}</span>
                  <span className="block text-[12.5px] leading-[17px] text-fg-dim">{k.detail}</span>
                </span>
              </button>
            );
          })}
        </div>
        {form.kind === 'remise' && (
          <Field label="Remise" inputMode="numeric" value={form.percent} maxLength={2} suffix="%" placeholder="20" onValue={(v) => set({ percent: v.replace(/\D/g, '') })} error={errors.percent} hint="Deux remises ne s’additionnent jamais : sur un produit, la plus forte s’applique." />
        )}
        {form.kind === 'remise' && percent > 50 && (
          <div className="mt-3">
            <Notice tone="star" title="Remise très forte">Vérifiez dans l’aperçu que vous ne vendez pas à perte.</Notice>
          </div>
        )}
        {form.kind === 'cadeau' && (
          <>
            <p className="mt-4 text-[13px] font-semibold text-fg-dim">Produit offert</p>
            <Pick list={sold} value={[form.giftProduct]} label="Produit offert" onPick={(id) => set({ giftProduct: id, giftFormat: packsOf(products.find((x) => x.id === id))[0]?.id ?? '' })} />
            {packsOfGift.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {packsOfGift.map((k) => (
                  <button key={k.id} type="button" aria-pressed={form.giftFormat === k.id} onClick={() => set({ giftFormat: k.id })} className={cx('press h-11 rounded-full border px-4 text-[13.5px] font-bold', form.giftFormat === k.id ? 'border-leaf bg-leaf text-on-leaf' : 'border-line bg-surface text-fg-dim')}>
                    {k.label}
                  </button>
                ))}
              </div>
            )}
            <Err text={errors.gift} />
            <Field label="Quantité offerte" inputMode="numeric" value={form.giftQty} maxLength={2} onValue={(v) => set({ giftQty: v.replace(/\D/g, '') })} hint="Une seule fois par commande." />
          </>
        )}
      </Block>

      {form.kind !== 'remise' && (
        <Block title="À partir de combien">
          <Segmented label="Seuil" full value={form.mode} onChange={(mode) => set({ mode })} options={[{ value: 'montant', label: 'Un montant' }, { value: 'quantite', label: 'Une quantité' }]} />
          {form.mode === 'quantite' ? (
            <Field label="Nombre d’articles à acheter" inputMode="decimal" value={form.qty} onValue={(qty) => set({ qty })} hint="Emballages, pièces, ou kilos pour un produit vendu au poids." />
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2">
                {CURRENCIES.map((c) => (
                  <Field key={c} compact label={CURRENCY_NAME[c]} inputMode="decimal" value={form.amounts[c]} onValue={(v) => set({ amounts: { ...form.amounts, [c]: v } })} />
                ))}
              </div>
              <p className="mt-2 px-1 text-[12.5px] leading-[18px] text-fg-faint">Une case vide : la promotion n’existe pas pour les clients de cette devise. Rien n’est converti.</p>
            </>
          )}
          <Err text={errors.threshold} />
          <Toggle title="Compter aussi les produits déjà en remise" detail={form.include ? 'Les avantages se cumulent : surveillez votre marge.' : 'Un produit remisé ne compte pas : pas de double avantage.'} checked={form.include} onChange={(include) => set({ include })} />
        </Block>
      )}

      <Block title={form.kind === 'remise' ? 'Produits en remise' : 'Achats qui comptent'}>
        <Segmented label="Produits concernés" full value={form.scope.mode} onChange={(mode) => set({ scope: { mode, ids: [] } })} options={[{ value: 'tout', label: 'Tout l’étal' }, { value: 'rayons', label: 'Des rayons' }, { value: 'produits', label: 'Des produits' }]} />
        {form.scope.mode === 'rayons' && (
          <div className="no-scrollbar -mx-[18px] flex gap-1 overflow-x-auto px-3 pb-1 pt-3">
            {categories.map((c) => {
              const art = artOf(c);
              return <CategoryRound key={c.id} src={art.src} ratio={art.ratio} label={c.label} active={ids.includes(c.id)} onClick={() => toggleId(c.id)} />;
            })}
          </div>
        )}
        {form.scope.mode === 'produits' && <Pick list={sold} value={ids} label="Produits concernés" onPick={toggleId} />}
        <p className="mt-2 px-1 text-[12.5px] text-fg-faint">{plural(count, 'produit concerné', 'produits concernés')}</p>
        <Err text={errors.scope} />
      </Block>

      <Block title="L’affiche">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Temps fort">
          {(Object.keys(PROMO_THEMES) as PromoThemeId[]).map((id) => (
            <button key={id} type="button" role="radio" aria-checked={form.theme === id} onClick={() => set({ theme: id })} className={cx('press flex h-11 items-center gap-2 rounded-full border px-4 text-[13.5px] font-bold', form.theme === id ? 'border-fg bg-white/10 text-fg' : 'border-line bg-surface text-fg-dim')}>
              <span className="h-3 w-3 rounded-full" style={{ background: PROMO_THEMES[id].accent }} />
              {PROMO_THEMES[id].label}
            </button>
          ))}
        </div>
        <Field label="Nom de la promotion" value={form.name} maxLength={40} placeholder="Black Friday" onValue={(name) => set({ name })} error={errors.name} hint="Le grand titre de l’affiche et de la page." />
        <TextArea label="Texte" optional value={form.body} maxLength={120} className="!min-h-[76px]" placeholder="Trois jours pour faire le plein de saveurs." onValue={(body) => set({ body })} error={errors.body} />
        {shot && <img src={shot.url} alt="Image de l’affiche" className="mt-3 aspect-[16/10] w-full rounded-[18px] object-cover" />}
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-label="Image de l’affiche" onChange={(e) => pickImage(e.target.files?.[0])} />
        <div className="mt-3 flex gap-2">
          <GhostButton compact label={reading ? 'Lecture…' : shot ? 'Remplacer l’image' : 'Ajouter votre image'} disabled={reading || busy} onClick={() => file.current?.click()} />
          {shot && <GhostButton compact label="Retirer" onClick={() => setShot(null)} />}
        </div>
        <p className="mt-2 px-1 text-[12.5px] leading-[18px] text-fg-faint">Facultatif. Image sans texte, horizontale (1 600 × 1 000 px) : le titre s’écrit à gauche, gardez le sujet à droite.</p>
        <Err text={errors.image_url} />
        <Toggle title="Affiche en haut du Marché" detail={form.banner ? 'En grand sur l’accueil, avant les annonces.' : 'Seulement sur les produits et dans le panier.'} checked={form.banner} onChange={(banner) => set({ banner })} />
      </Block>

      <Block title="Quand, où, combien">
        <Segmented label="Début" full value={form.later ? 'date' : 'now'} onChange={(v) => set({ later: v === 'date' })} options={[{ value: 'now', label: 'Tout de suite' }, { value: 'date', label: 'À une date' }]} />
        {form.later && <DateField label="Début" value={form.start} onChange={(start) => set({ start })} />}
        <DateField label="Fin" value={form.end} min={toLocal(now)} onChange={(end) => set({ end })} />
        <Err text={errors.ends_at} />
        <p className="mb-2 mt-5 text-[13px] font-semibold text-fg-dim">Pays</p>
        <Segmented label="Pays" full value={form.countries.mode} onChange={(mode) => set({ countries: { mode, list: [] } })} options={[{ value: 'monde', label: 'Partout' }, { value: 'pays', label: 'Choisis' }, { value: 'sauf', label: 'Sauf' }]} />
        {form.countries.mode !== 'monde' && (
          <div className="mt-3">
            <CountryChips value={form.countries.list} onChange={(list) => set({ countries: { ...form.countries, list } })} label="Pays choisis" placeholder="Ajouter un pays" />
          </div>
        )}
        <Err text={errors.countries} />
        <Field label="Nombre maximum de commandes" optional inputMode="numeric" value={form.max} onValue={(v) => set({ max: v.replace(/\D/g, '') })} error={errors.max_orders} hint="La promotion se retire seule une fois ce nombre atteint. Une commande annulée rend sa place." />
        {form.kind === 'cadeau' && !form.max && (
          <div className="mt-3">
            <Notice tone="star" title="Pas de limite">Indiquez combien de cadeaux vous avez : sans limite, vous pourriez en promettre trop.</Notice>
          </div>
        )}
        <Toggle title="Promotion activée" detail={caption} checked={form.published} onChange={(published) => set({ published })} />
      </Block>

      {current && canEdit && (
        <div className="mx-5 mt-4">
          <GhostButton compact tone="danger" label={sure ? 'Confirmer la suppression' : 'Supprimer la promotion'} disabled={busy} onClick={() => (sure ? remove() : setSure(true))} />
        </div>
      )}
    </Workbench>
  );
}
