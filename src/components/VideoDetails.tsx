import { useData, type Product } from '../contexts/DataContext';
import { MAX_VIDEO_PRODUCTS, TOPICS, type Topic } from '../../shared/videos.js';
import { CategoryRound } from './catalog';
import { Segmented } from './ui';

type Details = { topic: Topic | ''; productIds: string[] };

/** Fiche d'une vidéo : sa catégorie (les filtres du client) et les produits qu'on y voit. */
export function VideoDetails({ topic, productIds, products, onChange }: Details & { products: Product[]; onChange: (patch: Partial<Details>) => void }) {
  const { photoOf } = useData();
  const full = productIds.length >= MAX_VIDEO_PRODUCTS;
  const toggle = (id: string) => {
    if (productIds.includes(id)) onChange({ productIds: productIds.filter((x) => x !== id) });
    else if (!full) onChange({ productIds: [...productIds, id] });
  };
  // Les produits choisis d'abord : on voit tout de suite ce que la vidéo propose.
  const sorted = [...products].sort((a, b) => Number(productIds.includes(b.id)) - Number(productIds.includes(a.id)));
  return (
    <>
      <p className="mb-[7px] mt-4 text-[13px] font-semibold text-fg-dim">Catégorie</p>
      <Segmented label="Catégorie de la vidéo" full value={topic} onChange={(v) => onChange({ topic: v })} options={[{ value: '' as const, label: 'Aucune' }, ...TOPICS.map((t) => ({ value: t.id, label: t.label }))]} />
      <p className="mt-1.5 px-1 text-[12.5px] leading-[18px] text-fg-faint">Le client filtre les vidéos par catégorie. Sans catégorie, la vidéo n’apparaît que dans « Tout ».</p>
      <p className="mt-4 text-[13px] font-semibold text-fg-dim">
        Dans cette vidéo <span className="font-medium text-fg-faint">· {productIds.length === 0 ? `aucun produit, ${MAX_VIDEO_PRODUCTS} au plus` : productIds.map((id) => products.find((p) => p.id === id)?.name ?? id).join(', ')}</span>
      </p>
      <div className="no-scrollbar -mx-1 mt-1 flex gap-1 overflow-x-auto pb-1" role="group" aria-label="Produits de la vidéo">
        {sorted.map((p) => (
          <CategoryRound key={p.id} src={photoOf(p)} ratio={p.photo_ratio} label={p.name} active={productIds.includes(p.id)} onClick={() => toggle(p.id)} />
        ))}
      </div>
      <p className="px-1 text-[12.5px] leading-[18px] text-fg-faint">Le client passe de la vidéo à la fiche de ces produits. Le premier choisi est mis en avant.</p>
    </>
  );
}
