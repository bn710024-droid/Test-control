import { BOX_UNITS, boxAmount, boxWeight, type BoxUnit } from '../../shared/box.js';
import { useData, type Product } from '../contexts/DataContext';
import { amount } from '../lib/format';
import { CURRENCIES, boxDataOf, type BoxForm } from '../lib/boxForm';
import { CategoryRound } from './catalog';
import { Field, TextArea } from './ui';

const CURRENCY_NAME = { XOF: 'F CFA', EUR: 'Euros', USD: 'Dollars' };
const Err = ({ text }: { text?: string }) =>
  text ? (
    <p role="alert" className="mt-2 px-1 text-[13.5px] font-semibold leading-[19px] text-danger">
      {text}
    </p>
  ) : null;

/** Composition d'une box : ses produits et leurs quantités, sa présentation, son prix, son stock. */
export function BoxEditor({ value, onChange, products, errors, sold }: { value: BoxForm; onChange: (v: BoxForm) => void; products: Product[]; errors: Record<string, string>; sold: number }) {
  const { photoOf } = useData();
  const set = (patch: Partial<BoxForm>) => onChange({ ...value, ...patch });
  const has = (id: string) => value.items.some((i) => i.id === id);
  const toggle = (id: string) => set({ items: has(id) ? value.items.filter((i) => i.id !== id) : [...value.items, { id, amount: '1', unit: 'kg' }] });
  const edit = (id: string, patch: Partial<BoxForm['items'][number]>) => set({ items: value.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) });
  const weight = boxWeight(boxDataOf(value).items);
  return (
    <>
      <section className="card mx-5 mt-3.5 p-[18px]">
        <h3 className="font-display text-[19px] font-semibold leading-6">Dans la box</h3>
        <p className="mt-1 text-[12.5px] leading-[18px] text-fg-faint">Touchez un produit pour l’ajouter ou le retirer, puis indiquez sa quantité.</p>
        <div className="no-scrollbar -mx-[18px] mt-2 flex gap-1 overflow-x-auto px-3 pb-1" role="group" aria-label="Produits de la box">
          {products.map((p) => (
            <CategoryRound key={p.id} src={photoOf(p)} ratio={p.photo_ratio} label={p.name} active={has(p.id)} onClick={() => toggle(p.id)} />
          ))}
        </div>
        {value.items.length > 0 && (
          <ul className="mt-3 divide-y divide-line rounded-2xl bg-black/20 px-3">
            {value.items.map((i) => {
              const p = products.find((x) => x.id === i.id);
              const photo = p && photoOf(p);
              return (
                <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
                  <span className="grid h-10 w-10 shrink-0 place-items-center">{photo && <img src={photo} alt="" className="max-h-10 max-w-10 object-contain" />}</span>
                  <span className="min-w-[90px] flex-1 truncate text-[14.5px] font-bold">{p?.name ?? i.id}</span>
                  <span className="flex items-center gap-2">
                    <input className="field field-compact !w-[84px] text-center" inputMode="decimal" value={i.amount} maxLength={7} aria-label={`Quantité de ${p?.name ?? i.id}`} onChange={(e) => edit(i.id, { amount: e.target.value })} />
                    <select className="field field-compact !w-[112px]" value={i.unit} aria-label={`Unité de ${p?.name ?? i.id}`} onChange={(e) => edit(i.id, { unit: e.target.value as BoxUnit })}>
                      {(Object.keys(BOX_UNITS) as BoxUnit[]).map((u) => (
                        <option key={u} value={u}>
                          {BOX_UNITS[u][1]}
                        </option>
                      ))}
                    </select>
                    <button type="button" onClick={() => toggle(i.id)} aria-label={`Retirer ${p?.name ?? i.id}`} className="press grid h-11 w-9 place-items-center text-[20px] font-bold text-fg-faint">
                      ×
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {weight && <p className="mt-2 px-1 text-[12.5px] text-fg-dim">Poids total : {weight}</p>}
        <Err text={errors.box_items} />
        <TextArea label="Présentation de la box" optional value={value.details} maxLength={400} className="!min-h-[92px]" placeholder="Préparée à Dakar, livrée dans sa boîte cadeau." onValue={(details) => set({ details })} error={errors.box_details || undefined} />
      </section>

      <section className="card mx-5 mt-3.5 p-[18px]">
        <h3 className="font-display text-[19px] font-semibold leading-6">Prix de la box</h3>
        <div className="grid grid-cols-3 gap-2">
          {CURRENCIES.map((c) => (
            <Field key={c} compact label={CURRENCY_NAME[c]} inputMode="decimal" value={value.prices[c]} onValue={(v) => set({ prices: { ...value.prices, [c]: v } })} />
          ))}
        </div>
        <p className="mt-2 px-1 text-[12.5px] leading-[18px] text-fg-faint">Le prix de la box entière, sans la livraison. Une case vide : les clients de cette devise ne voient pas l’annonce. Rien n’est converti.</p>
        <Err text={errors.box_prices} />
        <Field label="Nombre de box à vendre" optional inputMode="numeric" value={value.stock} onValue={(v) => set({ stock: v.replace(/\D/g, '') })} error={errors.box_stock || undefined} hint={`L’annonce se retire seule une fois ce nombre atteint.${sold > 0 ? ` Déjà vendues : ${sold}.` : ''}`} />
      </section>
    </>
  );
}

/** La page de la box, telle que le client la voit après « Découvrir ». */
export function BoxPagePreview({ title, value, products }: { title: string; value: BoxForm; products: Product[] }) {
  const { photoOf } = useData();
  const { items, prices } = boxDataOf(value);
  const price = CURRENCIES.map((c) => ({ c, v: prices[c] })).filter((x): x is { c: (typeof CURRENCIES)[number]; v: number } => typeof x.v === 'number' && x.v > 0);
  return (
    <figure className="mt-6">
      <figcaption className="mb-2 text-center text-[12.5px] font-semibold text-fg-dim">La page ouverte par le bouton</figcaption>
      <div className="clip rounded-[26px] border border-line-strong bg-bg p-4">
        <p className="font-label text-[26px] font-black uppercase leading-none">{title || 'Votre titre'}</p>
        {value.details && <p className="mt-2 text-[12.5px] leading-[18px] text-fg-dim">{value.details}</p>}
        <p className="mt-4 text-[14px] font-bold">Dans la box</p>
        {items.length === 0 ? (
          <p className="mt-1 text-[12.5px] text-fg-faint">Choisissez les produits.</p>
        ) : (
          <ul className="mt-1 divide-y divide-line">
            {items.map((i) => {
              const p = products.find((x) => x.id === i.product_id);
              const photo = p && photoOf(p);
              return (
                <li key={i.product_id} className="flex items-center gap-2.5 py-2 text-[13px]">
                  <span className="grid h-8 w-8 place-items-center">{photo && <img src={photo} alt="" className="max-h-8 max-w-8 object-contain" />}</span>
                  <span className="min-w-0 flex-1 truncate font-bold">{p?.name}</span>
                  <span className="tabular text-fg-dim">{i.amount > 0 ? boxAmount(i) : '—'}</span>
                </li>
              );
            })}
          </ul>
        )}
        <div className="mt-3 flex items-center gap-3">
          <span className="min-w-0 flex-1 text-[13px] font-extrabold">{price.length > 0 ? price.map((x) => amount(x.v, x.c)).join(' · ') : 'Prix à fixer'}</span>
          <span className="flex h-9 items-center rounded-full bg-leaf px-4 text-[13px] font-extrabold text-on-leaf">Commander</span>
        </div>
      </div>
    </figure>
  );
}
