/** Ce qu'une vidéo de l'équipe porte en plus de son fichier : sa catégorie et les produits qu'on y voit. */
export const TOPICS = [
  { id: 'recolte', label: 'Récoltes' },
  { id: 'recette', label: 'Recettes' },
  { id: 'coulisses', label: 'Coulisses' },
];
export const MAX_VIDEO_PRODUCTS = 6;

/** Catégorie connue, sinon vide : la vidéo n'apparaît alors que dans « Tout ». */
export const topicOf = (v) => (TOPICS.some((t) => t.id === v) ? v : '');

/** Produits montrés : ceux du catalogue, sans doublon. Un produit retiré depuis est oublié, il ne bloque pas la vidéo. */
export const videoProducts = (list, known) => [...new Set(Array.isArray(list) ? list : [])].filter((id) => typeof id === 'string' && known.includes(id)).slice(0, MAX_VIDEO_PRODUCTS);

/** Prénom seul : les autres clients ne voient jamais le nom entier. */
export const firstName = (name) => String(name ?? '').trim().split(/\s+/)[0].slice(0, 24) || 'Client';
