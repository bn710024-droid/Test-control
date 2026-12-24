import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useData } from '../contexts/DataContext';
import { useToast } from '../contexts/ToastContext';
import { Chip, ErrorPanel, Field, GhostButton, Notice, Page, PageHeader, PrimaryButton, Segmented, Sheet, SkeletonRows, Switch, TextArea } from '../components/ui';
import { api, messageOf } from '../lib/api';
import { useSpace } from '../lib/space';
import { cx } from '../lib/ui';
import { INFO_PAGES, RULES, slugify, type PerLang, type PlanPage, type PlanReport, type Seo, type SeoLang, type SeoMarket, type SeoOrigin, type SeoProduct, type SeoSite } from '../../shared/seo.js';

/**
 * Référencement : ce que le site public (vitrine) montre aux moteurs de recherche, page par page,
 * dans chaque langue. Le plan vient de la tour elle-même (`/api/catalog?v=2&seo=1&rapport=1`) :
 * une page n'est publiée que si elle a tout ce qu'il faut (shared/seo.js). Ici, l'équipe voit ce qui
 * manque, traduit, écrit les textes des rayons, origines, marchés et pages d'information.
 */
type Plan = { site: { url: string; languages: SeoLang[] }; pages: PlanPage[]; report: PlanReport };
type Tab = 'apercu' | 'produits' | 'rayons' | 'origines' | 'marches' | 'site';
const ALL: SeoLang[] = ['fr', 'en', 'es', 'it', 'pt', 'ar', 'nl', 'de'];
const FOREIGN = ['en', 'es', 'it', 'pt', 'ar', 'nl', 'de'] as const;
/** Noms des langues, en français, pour l'équipe. */
const LANG_NAME: Record<SeoLang, string> = { fr: 'Français', en: 'Anglais', es: 'Espagnol', it: 'Italien', pt: 'Portugais', ar: 'Arabe', nl: 'Néerlandais', de: 'Allemand' };
const EMPTY_SEO: Seo = { products: {}, categories: {}, origins: [], markets: [] };
const EMPTY_SITE: SeoSite = { url: '', languages: [], organization: { name: '', phone: '', whatsapp: '', email: '', address: { street: '', city: '', country: 'SN' }, sameAs: [] }, verification: { google: '', bing: '' }, pages: {}, home: {} };

export default function Referencement() {
  const { settings, products, categories, saveSeo, saveSeoSite } = useData();
  const { canEdit } = useAuth();
  const { space } = useSpace();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('apercu');
  const [plan, setPlan] = useState<Plan | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seo = settings?.seo ?? EMPTY_SEO;
  const site = { ...EMPTY_SITE, ...(settings?.seosite ?? {}) };

  const load = useCallback(async () => {
    try {
      setError(null);
      setPlan(await api<Plan>('/api/catalog?v=2&seo=1&rapport=1'));
    } catch (err) {
      setError(messageOf(err));
    }
  }, []);
  useEffect(() => {
    load();
  }, [load, settings?.seo, settings?.seosite, products]);

  /** Enregistre, recalcule le plan, prévient. */
  const save = async (what: 'seo' | 'site', value: Seo | SeoSite, done: string) => {
    if (what === 'seo') await saveSeo(value as Seo);
    else await saveSeoSite(value as SeoSite);
    toast(done);
    await load();
  };

  const tabs: { value: Tab; label: string }[] = [
    { value: 'apercu', label: 'Aperçu' },
    { value: 'produits', label: 'Produits' },
    { value: 'rayons', label: 'Rayons' },
    { value: 'origines', label: 'Origines' },
    ...(space === 'b2b' ? [{ value: 'marches' as Tab, label: 'Marchés' }] : []),
    { value: 'site', label: 'Site' },
  ];

  return (
    <Page>
      <PageHeader title="Référencement" accent={space === 'b2b' ? 'Pros' : 'Particuliers'} subtitle="Ce que Google et les assistants IA voient de Tropicaura. Chaque produit complet devient une page publique, toute seule, dans chaque langue traduite." />
      <div className="no-scrollbar overflow-x-auto px-5 pb-1">
        <Segmented value={tab} onChange={setTab} options={tabs} label="Partie du référencement" />
      </div>
      <div className="px-5 pb-28 pt-5">
        {error ? (
          <ErrorPanel message={error} onRetry={load} />
        ) : !plan || !settings ? (
          <SkeletonRows rows={5} />
        ) : tab === 'apercu' ? (
          <Overview plan={plan} site={site} space={space} />
        ) : tab === 'produits' ? (
          <Products plan={plan} seo={seo} products={products} canEdit={canEdit} onSave={(v, m) => save('seo', v, m)} />
        ) : tab === 'rayons' ? (
          <Categories plan={plan} seo={seo} categories={categories} canEdit={canEdit} onSave={(v, m) => save('seo', v, m)} />
        ) : tab === 'origines' ? (
          <Origins plan={plan} seo={seo} canEdit={canEdit} onSave={(v, m) => save('seo', v, m)} />
        ) : tab === 'marches' ? (
          <Markets plan={plan} seo={seo} canEdit={canEdit} onSave={(v, m) => save('seo', v, m)} />
        ) : (
          <SiteSettings plan={plan} site={site} space={space} canEdit={canEdit} onSave={(v, m) => save('site', v, m)} />
        )}
      </div>
    </Page>
  );
}

// ───────────── Petits éléments communs
function Card({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <section className="mb-4 rounded-[22px] border border-line bg-surface p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <h2 className="font-display text-[19px] font-semibold leading-6">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

/** Une puce par langue : publiée (vert) ou non (gris, avec la raison au survol et en dessous). */
function LangStatus({ report, langs }: { report: Record<string, string[]> | undefined; langs: SeoLang[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {langs.map((l) => {
        const why = report?.[l] ?? ['—'];
        const on = why.length === 0;
        return (
          <Chip key={l} tone={on ? 'leaf' : 'neutral'}>
            <span title={on ? 'Publiée' : why.join(' · ')}>{l.toUpperCase()} {on ? '✓' : '·'}</span>
          </Chip>
        );
      })}
    </div>
  );
}
const firstReason = (report: Record<string, string[]> | undefined) => report?.fr?.[0] ?? null;

function LangTabs({ value, onChange, langs }: { value: SeoLang; onChange: (l: SeoLang) => void; langs: SeoLang[] }) {
  return <Segmented value={value} onChange={onChange} options={langs.map((l) => ({ value: l, label: l === 'fr' ? 'Français' : l.toUpperCase() }))} label="Langue" />;
}

/** Aperçu d'un résultat Google : titre bleu, adresse, description, avec la longueur conseillée. */
function Snippet({ url, title, description }: { url: string; title: string; description: string }) {
  return (
    <div className="rounded-2xl border border-line bg-white p-3.5 text-left" aria-label="Aperçu dans Google">
      <p className="truncate text-[12.5px] text-[#4d5156]">{url}</p>
      <p className={cx('mt-0.5 text-[18px] leading-6 text-[#1a0dab]', title.length > RULES.titleMax && 'text-[#c5221f]')}>{title || '—'}</p>
      <p className="mt-1 line-clamp-2 text-[13.5px] leading-5 text-[#4d5156]">{description || '—'}</p>
      <p className="mt-2 text-[11.5px] text-[#70757a]">
        Titre : {title.length}/{RULES.titleMax} · Description : {description.length}/{RULES.descriptionMax}
      </p>
    </div>
  );
}

// ───────────── Aperçu
function Overview({ plan, site, space }: { plan: Plan; site: SeoSite; space: 'b2c' | 'b2b' }) {
  const mine = plan.pages.filter((p) => p.space === space);
  const byLang = ALL.map((l) => ({ l, n: mine.filter((p) => p.lang === l).length }));
  const count = (type: string) => mine.filter((p) => p.type === type && p.lang === 'fr').length;
  const waiting = Object.entries(plan.report.products).filter(([, r]) => (r.fr ?? []).length > 0).length;
  const todo = [
    !site.url && 'Indiquer le nom de domaine officiel (onglet Site) dès qu’il est acheté.',
    !site.verification.google && 'Coller le code de vérification Google Search Console (onglet Site).',
    !site.organization.whatsapp && !site.organization.phone && 'Renseigner un numéro de contact (onglet Site) : il apparaît sur toutes les pages et dans Google.',
    plan.site.languages.length === 1 && 'Ouvrir l’anglais (onglet Site) pour toucher les importateurs et la diaspora.',
    count('product') === 0 && 'Aucun produit publié : complétez une fiche (photo, origine, description, prix) et retirez la marque « Exemple ».',
  ].filter(Boolean) as string[];
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Pages publiées', mine.length],
          ['Produits publiés', count('product')],
          ['Rayons publiés', count('category')],
          ['Produits à compléter', waiting],
        ].map(([label, n]) => (
          <div key={label} className="rounded-[20px] border border-line bg-surface p-4">
            <p className="font-display text-[30px] font-semibold leading-9">{n}</p>
            <p className="text-[13px] text-fg-dim">{label}</p>
          </div>
        ))}
      </div>
      {todo.length > 0 && (
        <Notice tone="star" title="À faire pour être vu">
          <ul className="ml-4 list-disc space-y-1">{todo.map((t) => <li key={t}>{t}</li>)}</ul>
        </Notice>
      )}
      <div className="mt-4" />
      <Card title="Par langue">
        <div className="flex flex-wrap gap-2">
          {byLang.map(({ l, n }) => (
            <Chip key={l} tone={n ? 'leaf' : 'neutral'}>
              {LANG_NAME[l]} · {n} page{n > 1 ? 's' : ''}
            </Chip>
          ))}
        </div>
      </Card>
      <Card title="Pages publiées" right={<a className="text-[13px] font-bold text-leaf" href={`${plan.site.url}/sitemap.xml`} target="_blank" rel="noreferrer">Plan du site ↗</a>}>
        <ul className="divide-y divide-line">
          {mine.map((p) => (
            <li key={p.path} className="flex items-center gap-3 py-2.5">
              <Chip>{p.lang.toUpperCase()}</Chip>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14.5px] font-semibold">{p.title}</p>
                <p className="truncate text-[12.5px] text-fg-faint">{p.path}</p>
              </div>
              <a className="shrink-0 text-[13px] font-bold text-leaf" href={`${plan.site.url}${p.path}`} target="_blank" rel="noreferrer">Voir ↗</a>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

// ───────────── Produits
type ProductRow = { id: string; name: string; is_example?: boolean };
function Products({ plan, seo, products, canEdit, onSave }: { plan: Plan; seo: Seo; products: ProductRow[]; canEdit: boolean; onSave: (v: Seo, msg: string) => Promise<void> }) {
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<'tous' | 'publies' | 'attente'>('tous');
  const langs = plan.site.languages;
  const list = products.filter((p) => {
    const on = (plan.report.products[p.id]?.fr ?? ['x']).length === 0;
    return filter === 'tous' || (filter === 'publies' ? on : !on);
  });
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented value={filter} onChange={setFilter} options={[{ value: 'tous', label: 'Tous' }, { value: 'publies', label: 'Publiés' }, { value: 'attente', label: 'À compléter' }]} label="Filtre" />
        <p className="text-[13px] text-fg-faint">Une fiche publiée devient une page Google toute seule, sans rien faire de plus.</p>
      </div>
      <ul className="grid gap-3 lg:grid-cols-2">
        {list.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => setOpen(p.id)} className="press w-full rounded-[20px] border border-line bg-surface p-4 text-left" data-seo-produit={p.id}>
              <div className="flex items-start justify-between gap-3">
                <p className="font-display text-[17px] font-semibold leading-6">{p.name}</p>
                <LangStatus report={plan.report.products[p.id]} langs={langs} />
              </div>
              {firstReason(plan.report.products[p.id]) && <p className="mt-1.5 text-[13px] text-fg-faint">{plan.report.products[p.id].fr.join(' · ')}</p>}
            </button>
          </li>
        ))}
      </ul>
      <ProductSheet id={open} plan={plan} seo={seo} product={products.find((p) => p.id === open)} canEdit={canEdit} onClose={() => setOpen(null)} onSave={onSave} />
    </>
  );
}

function ProductSheet({ id, plan, seo, product, canEdit, onClose, onSave }: { id: string | null; plan: Plan; seo: Seo; product?: ProductRow; canEdit: boolean; onClose: () => void; onSave: (v: Seo, msg: string) => Promise<void> }) {
  const [entry, setEntry] = useState<SeoProduct>({});
  const [lang, setLang] = useState<SeoLang>('fr');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (id) {
      setEntry(structuredClone(seo.products[id] ?? {}));
      setLang('fr');
      setErr(null);
    }
  }, [id, seo]);
  const page = plan.pages.find((p) => p.type === 'product' && p.product?.id === id && p.lang === lang);
  const report = id ? plan.report.products[id] : undefined;
  const set = (patch: Partial<SeoProduct>) => setEntry((e) => ({ ...e, ...patch }));
  const setPer = (k: 'title' | 'description', v: string) => set({ [k]: { ...(entry[k] ?? {}), [lang]: v } } as Partial<SeoProduct>);
  const tr = lang === 'fr' ? null : (entry.i18n?.[lang as 'en'] ?? { name: '', variety: '', origin: '', description: '' });
  const setTr = (k: 'name' | 'variety' | 'origin' | 'description', v: string) => set({ i18n: { ...(entry.i18n ?? {}), [lang]: { ...(tr ?? { name: '', variety: '', origin: '', description: '' }), [k]: v } } });
  const submit = async () => {
    if (!id) return;
    setBusy(true);
    setErr(null);
    try {
      await onSave({ ...seo, products: { ...seo.products, [id]: entry } }, `Référencement enregistré : ${product?.name ?? id}`);
      onClose();
    } catch (e) {
      setErr(messageOf(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={!!id} side onClose={() => (busy ? undefined : onClose())} title={product?.name ?? ''} footer={canEdit ? <PrimaryButton label="Enregistrer" loading={busy} loadingLabel="Enregistrement…" onClick={submit} /> : undefined}>
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-line p-3.5">
        <div>
          <p className="text-[14.5px] font-bold">Référencer ce produit</p>
          <p className="text-[12.5px] text-fg-faint">Éteint : jamais de page publique, même complet.</p>
        </div>
        <Switch checked={entry.index !== 'non'} onChange={(on) => set({ index: on ? undefined : 'non' })} label="Référencer ce produit" disabled={!canEdit} />
      </div>
      <div className="mt-4"><LangTabs value={lang} onChange={setLang} langs={plan.site.languages} /></div>
      {(report?.[lang] ?? []).length > 0 ? (
        <Notice tone="neutral" title={`Pas encore publiée en ${LANG_NAME[lang].toLowerCase()}`}>{report![lang].join(' · ')}</Notice>
      ) : (
        <Notice tone="leaf" title="Page publiée">{page?.path}</Notice>
      )}
      {tr && (
        <div className="mt-4 space-y-3">
          <p className="text-[13px] font-semibold text-fg-dim">Traduction en {LANG_NAME[lang].toLowerCase()}</p>
          <Field label="Nom" value={tr.name} maxLength={80} onValue={(v) => setTr('name', v)} disabled={!canEdit} />
          <Field label="Variété" optional value={tr.variety} maxLength={80} onValue={(v) => setTr('variety', v)} disabled={!canEdit} />
          <Field label="Origine" value={tr.origin} maxLength={60} onValue={(v) => setTr('origin', v)} disabled={!canEdit} hint="Exemple : Senegal, Senegal (Casamance)." />
          <TextArea label="Description" value={tr.description} rows={5} maxLength={4000} onValue={(v) => setTr('description', v)} disabled={!canEdit} hint={`${tr.description.trim().length} caractères · ${RULES.descriptionMin} au moins.`} />
        </div>
      )}
      <div className="mt-5 space-y-3">
        <p className="text-[13px] font-semibold text-fg-dim">Résultat Google</p>
        <Snippet url={`${plan.site.url}${page?.path ?? ''}`} title={entry.title?.[lang] || page?.title || ''} description={entry.description?.[lang] || page?.description || ''} />
        <Field label="Titre Google" optional value={entry.title?.[lang] ?? ''} maxLength={70} placeholder={page?.title ?? 'Écrit tout seul à partir de la fiche'} onValue={(v) => setPer('title', v)} disabled={!canEdit} hint="Vide : écrit tout seul à partir de la fiche." />
        <TextArea label="Description Google" optional value={entry.description?.[lang] ?? ''} rows={3} maxLength={170} placeholder={page?.description ?? ''} onValue={(v) => setPer('description', v)} disabled={!canEdit} hint="Vide : écrite toute seule à partir de la fiche." />
        {lang === 'fr' && <Field label="Adresse de la page" optional value={entry.slug ?? ''} maxLength={60} placeholder={id ?? ''} onValue={(v) => set({ slug: v })} disabled={!canEdit} hint={`Lettres, chiffres et tirets : ${slugify(entry.slug || id || '')}. Changer l’adresse d’une page déjà connue de Google lui fait perdre sa place.`} />}
      </div>
      {err && <p className="mt-3 text-[13px] font-semibold text-danger">{err}</p>}
    </Sheet>
  );
}

// ───────────── Rayons
function Categories({ plan, seo, categories, canEdit, onSave }: { plan: Plan; seo: Seo; categories: { id: string; label: string }[]; canEdit: boolean; onSave: (v: Seo, msg: string) => Promise<void> }) {
  const [open, setOpen] = useState<string | null>(null);
  const [lang, setLang] = useState<SeoLang>('fr');
  const [draft, setDraft] = useState(seo.categories[open ?? ''] ?? {});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) setDraft(structuredClone(seo.categories[open] ?? {}));
  }, [open, seo]);
  const cat = categories.find((c) => c.id === open);
  return (
    <>
      <p className="mb-4 text-[13px] text-fg-faint">Un rayon devient une page dès qu’il a {RULES.categoryMin} produits publiés. Un texte d’introduction le rend bien plus fort dans Google.</p>
      <ul className="grid gap-3 lg:grid-cols-2">
        {categories.map((c) => (
          <li key={c.id}>
            <button type="button" onClick={() => setOpen(c.id)} className="press w-full rounded-[20px] border border-line bg-surface p-4 text-left">
              <div className="flex items-start justify-between gap-3">
                <p className="font-display text-[17px] font-semibold">{c.label}</p>
                <LangStatus report={plan.report.categories[c.id]} langs={plan.site.languages} />
              </div>
              {firstReason(plan.report.categories[c.id]) && <p className="mt-1.5 text-[13px] text-fg-faint">{plan.report.categories[c.id].fr.join(' · ')}</p>}
            </button>
          </li>
        ))}
      </ul>
      <Sheet open={!!open} side onClose={() => (busy ? undefined : setOpen(null))} title={cat?.label ?? ''} footer={canEdit ? <PrimaryButton label="Enregistrer" loading={busy} loadingLabel="Enregistrement…" onClick={async () => { setBusy(true); try { await onSave({ ...seo, categories: { ...seo.categories, [open!]: draft } }, `Rayon enregistré : ${cat?.label}`); setOpen(null); } finally { setBusy(false); } }} /> : undefined}>
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-line p-3.5">
          <p className="text-[14.5px] font-bold">Référencer ce rayon</p>
          <Switch checked={draft.index !== 'non'} onChange={(on) => setDraft({ ...draft, index: on ? undefined : 'non' })} label="Référencer ce rayon" disabled={!canEdit} />
        </div>
        <div className="mt-4"><LangTabs value={lang} onChange={setLang} langs={plan.site.languages} /></div>
        <div className="mt-4 space-y-3">
          {lang !== 'fr' && <Field label={`Nom du rayon (${LANG_NAME[lang]})`} value={draft.label?.[lang as 'en'] ?? ''} maxLength={40} onValue={(v) => setDraft({ ...draft, label: { ...(draft.label ?? {}), [lang]: v } })} disabled={!canEdit} />}
          <TextArea label="Texte d’introduction" optional rows={6} maxLength={4000} value={draft.intro?.[lang] ?? ''} onValue={(v) => setDraft({ ...draft, intro: { ...(draft.intro ?? {}), [lang]: v } })} disabled={!canEdit} hint="150 à 250 mots conseillés : ce que contient le rayon, l’origine, comment choisir. Uniquement des faits vrais." />
          <Field label="Titre Google" optional maxLength={70} value={draft.title?.[lang] ?? ''} onValue={(v) => setDraft({ ...draft, title: { ...(draft.title ?? {}), [lang]: v } })} disabled={!canEdit} hint="Vide : écrit tout seul." />
          <TextArea label="Description Google" optional rows={3} maxLength={170} value={draft.description?.[lang] ?? ''} onValue={(v) => setDraft({ ...draft, description: { ...(draft.description ?? {}), [lang]: v } })} disabled={!canEdit} hint="Vide : écrite toute seule." />
        </div>
      </Sheet>
    </>
  );
}

// ───────────── Origines et marchés : listes de textes écrits par l'équipe
function PerLangText({ label, value, onChange, langs, rows = 6, hint, canEdit }: { label: string; value: PerLang; onChange: (v: PerLang) => void; langs: SeoLang[]; rows?: number; hint?: string; canEdit: boolean }) {
  const [lang, setLang] = useState<SeoLang>('fr');
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] font-semibold text-fg-dim">{label}</p>
        <LangTabs value={lang} onChange={setLang} langs={langs} />
      </div>
      <TextArea label={`${label} (${LANG_NAME[lang]})`} rows={rows} maxLength={4000} value={value?.[lang] ?? ''} onValue={(v) => onChange({ ...(value ?? {}), [lang]: v })} disabled={!canEdit} hint={hint} />
    </div>
  );
}

function Origins({ plan, seo, canEdit, onSave }: { plan: Plan; seo: Seo; canEdit: boolean; onSave: (v: Seo, msg: string) => Promise<void> }) {
  const [list, setList] = useState<SeoOrigin[]>(seo.origins);
  const [busy, setBusy] = useState(false);
  useEffect(() => setList(seo.origins), [seo]);
  const langs = plan.site.languages;
  const patch = (i: number, p: Partial<SeoOrigin>) => setList((l) => l.map((o, j) => (j === i ? { ...o, ...p } : o)));
  return (
    <>
      <p className="mb-4 text-[13px] text-fg-faint">Une page par origine (Sénégal, Casamance, Niayes…), avec {RULES.originMin} produits publiés au moins et un texte réel de {RULES.originTextMin} caractères ou plus.</p>
      {list.map((o, i) => (
        <Card key={i} title={o.name.fr || 'Nouvelle origine'} right={<LangStatus report={plan.report.origins[slugify(o.slug || o.name.fr || '')]} langs={langs} />}>
          <div className="grid gap-3 lg:grid-cols-2">
            <Field label="Nom (français)" value={o.name.fr ?? ''} maxLength={80} onValue={(v) => patch(i, { name: { ...o.name, fr: v } })} disabled={!canEdit} />
            <Field label="Mots reconnus dans l’origine des produits" value={o.match.join(', ')} onValue={(v) => patch(i, { match: v.split(',').map((x) => x.trim()).filter(Boolean) })} disabled={!canEdit} hint="Séparés par des virgules : Sénégal, Casamance." />
            {FOREIGN.filter((l) => langs.includes(l)).map((l) => <Field key={l} label={`Nom (${LANG_NAME[l]})`} value={o.name[l] ?? ''} maxLength={80} onValue={(v) => patch(i, { name: { ...o.name, [l]: v } })} disabled={!canEdit} />)}
          </div>
          <div className="mt-3"><PerLangText label="Présentation" value={o.intro} onChange={(v) => patch(i, { intro: v })} langs={langs} canEdit={canEdit} hint="La région, ses produits, ses saisons, vos producteurs. Uniquement des faits vrais." /></div>
          {canEdit && <GhostButton compact className="mt-3" label="Retirer cette origine" onClick={() => setList((l) => l.filter((_, j) => j !== i))} />}
        </Card>
      ))}
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <GhostButton compact tone="leaf" label="Ajouter une origine" onClick={() => setList((l) => [...l, { slug: '', name: { fr: '' }, match: [], intro: {} }])} />
          <PrimaryButton label="Enregistrer les origines" loading={busy} loadingLabel="Enregistrement…" onClick={async () => { setBusy(true); try { await onSave({ ...seo, origins: list.map((o) => ({ ...o, slug: slugify(o.name.fr ?? '') })) }, 'Origines enregistrées'); } finally { setBusy(false); } }} />
        </div>
      )}
    </>
  );
}

function Markets({ plan, seo, canEdit, onSave }: { plan: Plan; seo: Seo; canEdit: boolean; onSave: (v: Seo, msg: string) => Promise<void> }) {
  const [list, setList] = useState<SeoMarket[]>(seo.markets);
  const [busy, setBusy] = useState(false);
  useEffect(() => setList(seo.markets), [seo]);
  const langs = plan.site.languages;
  const patch = (i: number, p: Partial<SeoMarket>) => setList((l) => l.map((m, j) => (j === i ? { ...m, ...p } : m)));
  return (
    <>
      <p className="mb-4 text-[13px] text-fg-faint">Une page par pays de destination, seulement avec un texte propre à ce marché ({RULES.marketTextMin} caractères au moins) : port d’arrivée, délais, normes, documents. Jamais la même page avec un autre nom de pays.</p>
      {list.map((m, i) => (
        <Card key={i} title={m.name.fr || m.country || 'Nouveau marché'} right={<LangStatus report={plan.report.markets[m.country]} langs={langs} />}>
          <div className="grid gap-3 lg:grid-cols-3">
            <Field label="Code du pays" value={m.country} maxLength={2} onValue={(v) => patch(i, { country: v.toUpperCase() })} disabled={!canEdit} hint="Deux lettres : FR, NL, DE…" />
            <Field label="Nom (français)" value={m.name.fr ?? ''} maxLength={80} onValue={(v) => patch(i, { name: { ...m.name, fr: v } })} disabled={!canEdit} />
            <Field label="Port ou aéroport d’arrivée" optional value={m.port} maxLength={80} onValue={(v) => patch(i, { port: v })} disabled={!canEdit} />
            {FOREIGN.filter((l) => langs.includes(l)).map((l) => <Field key={l} label={`Nom (${LANG_NAME[l]})`} value={m.name[l] ?? ''} maxLength={80} onValue={(v) => patch(i, { name: { ...m.name, [l]: v } })} disabled={!canEdit} />)}
          </div>
          <div className="mt-3"><PerLangText label="Texte du marché" value={m.intro} onChange={(v) => patch(i, { intro: v })} langs={langs} canEdit={canEdit} /></div>
          {canEdit && <GhostButton compact className="mt-3" label="Retirer ce marché" onClick={() => setList((l) => l.filter((_, j) => j !== i))} />}
        </Card>
      ))}
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <GhostButton compact tone="leaf" label="Ajouter un marché" onClick={() => setList((l) => [...l, { country: '', name: { fr: '' }, port: '', transit: {}, intro: {} }])} />
          <PrimaryButton label="Enregistrer les marchés" loading={busy} loadingLabel="Enregistrement…" onClick={async () => { setBusy(true); try { await onSave({ ...seo, markets: list }, 'Marchés enregistrés'); } finally { setBusy(false); } }} />
        </div>
      )}
    </>
  );
}

// ───────────── Site : adresse, langues, entreprise, vérifications, accueil, pages
function SiteSettings({ plan, site, space, canEdit, onSave }: { plan: Plan; site: SeoSite; space: 'b2c' | 'b2b'; canEdit: boolean; onSave: (v: SeoSite, msg: string) => Promise<void> }) {
  const [d, setD] = useState<SeoSite>(structuredClone(site));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [page, setPage] = useState(INFO_PAGES.find((p) => p.space === space)?.id ?? 'a-propos');
  const [lang, setLang] = useState<SeoLang>('fr');
  const key = useMemo(() => JSON.stringify(site), [site]);
  useEffect(() => setD(structuredClone(site)), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const org = d.organization;
  const setOrg = (p: Partial<SeoSite['organization']>) => setD({ ...d, organization: { ...org, ...p } });
  const langs: SeoLang[] = ['fr', ...d.languages];
  const info = d.pages[page]?.[lang] ?? { title: '', body: '' };
  const setInfo = (p: Partial<{ title: string; body: string }>) => setD({ ...d, pages: { ...d.pages, [page]: { ...(d.pages[page] ?? {}), [lang]: { ...info, ...p } } } });
  return (
    <>
      <Card title="Adresse officielle du site">
        <Field label="Nom de domaine" optional value={d.url} placeholder={plan.site.url} onValue={(v) => setD({ ...d, url: v.trim() })} disabled={!canEdit} hint="Exemple : https://www.tropicaura.com. À remplir le jour où le domaine est branché : toutes les pages, le plan du site et Google suivront." />
      </Card>
      <Card title="Langues ouvertes">
        <p className="mb-3 text-[13px] text-fg-faint">Le français est toujours publié. Une autre langue ne publie que les pages traduites.</p>
        <div className="space-y-2.5">
          {FOREIGN.map((l) => (
            <div key={l} className="flex items-center justify-between gap-3 rounded-2xl border border-line p-3">
              <span className="text-[14.5px] font-bold">{LANG_NAME[l]}</span>
              <Switch checked={d.languages.includes(l)} onChange={(on) => setD({ ...d, languages: on ? [...d.languages, l] : d.languages.filter((x) => x !== l) })} label={LANG_NAME[l]} disabled={!canEdit} />
            </div>
          ))}
        </div>
      </Card>
      <Card title="L’entreprise">
        <p className="mb-3 text-[13px] text-fg-faint">Affiché en bas de chaque page et donné à Google (fiche de l’entreprise). Mêmes nom, adresse et numéro partout, sur Google Maps aussi.</p>
        <div className="grid gap-3 lg:grid-cols-2">
          <Field label="Nom" value={org.name} placeholder="Tropicaura" maxLength={80} onValue={(v) => setOrg({ name: v })} disabled={!canEdit} />
          <Field label="WhatsApp" optional value={org.whatsapp} placeholder="+221 …" maxLength={30} onValue={(v) => setOrg({ whatsapp: v })} disabled={!canEdit} />
          <Field label="Téléphone" optional value={org.phone} maxLength={30} onValue={(v) => setOrg({ phone: v })} disabled={!canEdit} />
          <Field label="E-mail" optional value={org.email} maxLength={120} onValue={(v) => setOrg({ email: v })} disabled={!canEdit} />
          <Field label="Adresse" optional value={org.address.street} maxLength={120} onValue={(v) => setOrg({ address: { ...org.address, street: v } })} disabled={!canEdit} />
          <Field label="Ville" optional value={org.address.city} placeholder="Dakar" maxLength={60} onValue={(v) => setOrg({ address: { ...org.address, city: v } })} disabled={!canEdit} />
          <Field label="Réseaux sociaux" optional value={org.sameAs.join(', ')} onValue={(v) => setOrg({ sameAs: v.split(',').map((x) => x.trim()).filter(Boolean) })} disabled={!canEdit} hint="Adresses https séparées par des virgules : YouTube, Instagram, LinkedIn…" wrapClassName="lg:col-span-2" />
        </div>
      </Card>
      <Card title="Vérification des moteurs">
        <div className="grid gap-3 lg:grid-cols-2">
          <Field label="Code Google Search Console" optional value={d.verification.google} onValue={(v) => setD({ ...d, verification: { ...d.verification, google: v } })} disabled={!canEdit} hint="La valeur « content » de la balise donnée par Google." />
          <Field label="Code Bing Webmaster" optional value={d.verification.bing} onValue={(v) => setD({ ...d, verification: { ...d.verification, bing: v } })} disabled={!canEdit} />
        </div>
      </Card>
      <Card title={`Texte d’accueil · ${space === 'b2b' ? 'Pros' : 'Particuliers'}`}>
        <PerLangText label="Phrase d’accueil" value={d.home[space] ?? {}} onChange={(v) => setD({ ...d, home: { ...d.home, [space]: v } })} langs={langs} rows={3} hint="Vide : la phrase écrite par défaut." canEdit={canEdit} />
      </Card>
      <Card title="Pages d’information">
        <div className="mb-3 flex flex-wrap gap-2">
          <Segmented value={page} onChange={setPage} options={INFO_PAGES.filter((p) => p.space === space).map((p) => ({ value: p.id, label: p.label }))} label="Page" />
          <LangTabs value={lang} onChange={setLang} langs={langs} />
        </div>
        <LangStatus report={plan.report.pages[page]} langs={langs} />
        <div className="mt-3 space-y-3">
          <Field label="Titre" value={info.title} maxLength={90} onValue={(v) => setInfo({ title: v })} disabled={!canEdit} />
          <TextArea label="Texte" rows={10} maxLength={4000} value={info.body} onValue={(v) => setInfo({ body: v })} disabled={!canEdit} hint={`${info.body.trim().length} caractères · ${RULES.pageTextMin} au moins pour être publiée. Une ligne vide sépare les paragraphes.`} />
        </div>
      </Card>
      {err && <p className="mb-3 text-[13px] font-semibold text-danger">{err}</p>}
      {canEdit && <PrimaryButton label="Enregistrer les réglages du site" loading={busy} loadingLabel="Enregistrement…" onClick={async () => { setBusy(true); setErr(null); try { await onSave(d, 'Réglages du site enregistrés'); } catch (e) { setErr(messageOf(e)); } finally { setBusy(false); } }} />}
    </>
  );
}
