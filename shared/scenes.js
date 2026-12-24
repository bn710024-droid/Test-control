/**
 * Photos de l'application réglées depuis la tour (réglage `scenes`, un par espace) :
 *  - les photos en haut des pages (Marché, Favoris, Panier…), une pour le téléphone (application)
 *    et une pour l'ordinateur (site) ;
 *  - les photos de fond du suivi de commande, étape par étape (particuliers).
 * Une photo absente : l'application et le site gardent la leur. `'aucune'` (haut des pages seulement) :
 * la page s'affiche sans photo. Publiées dans le catalogue (`scenes`).
 */

export const NO_PHOTO = 'aucune';

/** Pages qui ont une photo en haut. `phone` / `desktop` : la page existe sur cet écran. */
export const SCENE_PAGES = {
  b2c: [
    { id: 'marche', label: 'Marché', phone: true, desktop: true },
    { id: 'favoris', label: 'Favoris', phone: true, desktop: true },
    { id: 'panier', label: 'Panier', phone: true, desktop: true },
    { id: 'profil', label: 'Profil', phone: true, desktop: true },
    { id: 'notifications', label: 'Notifications', phone: true, desktop: false },
    { id: 'historique', label: 'Historique des commandes', phone: false, desktop: true },
  ],
  b2b: [
    { id: 'marche', label: 'Marché', phone: true, desktop: true },
    { id: 'favoris', label: 'Favoris', phone: true, desktop: true },
    { id: 'panier', label: 'Mes demandes', phone: true, desktop: true },
    { id: 'profil', label: 'Profil', phone: true, desktop: true },
    { id: 'notifications', label: 'Notifications', phone: true, desktop: false },
    { id: 'historique', label: 'Historique des demandes', phone: false, desktop: true },
    { id: 'suivi', label: 'Suivi des demandes', phone: false, desktop: true },
  ],
};

/** Étapes du suivi d'une commande de particulier (une photo de fond chacune). */
export const SCENE_STEPS = [
  { id: 'validee', label: 'Commande validée' },
  { id: 'preparation', label: 'En préparation' },
  { id: 'route', label: 'En route (moto, Sénégal)' },
  { id: 'ciel', label: 'En vol (avion)' },
  { id: 'mer', label: 'En mer (bateau)' },
  { id: 'livree', label: 'Livrée' },
];

const DEVICES = ['phone', 'desktop'];
const stepsOf = (space) => (space === 'b2c' ? SCENE_STEPS : []);

/**
 * Contrôle d'un réglage reçu de la tour : seules les photos envoyées par la tour (adresse du
 * stockage) sont gardées ; une case vide ou absente = la photo d'origine.
 * Renvoie `{ errors, value }` ; `value` : `{ pages: { id: { phone, desktop } }, steps: { … } }`.
 */
export function validateScenes(raw, space, storage) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const errors = {};
  const pick = (group, list) => {
    const out = {};
    for (const item of list) {
      const given = src[group]?.[item.id] ?? {};
      const kept = {};
      for (const d of DEVICES) {
        if (group === 'pages' && !item[d]) continue;
        const url = given[d] ? String(given[d]).trim() : null;
        if (url === NO_PHOTO && group === 'pages') kept[d] = NO_PHOTO;
        else if (url && !(storage && url.startsWith(storage))) errors[`${group}.${item.id}.${d}`] = `${item.label} : photo invalide, elle doit être envoyée depuis cette page.`;
        else if (url) kept[d] = url;
      }
      if (Object.keys(kept).length > 0) out[item.id] = kept;
    }
    return out;
  };
  return { errors, value: { pages: pick('pages', SCENE_PAGES[space] ?? []), steps: pick('steps', stepsOf(space)) } };
}

/** Ce qui est publié dans le catalogue : seulement les photos réglées. `null` s'il n'y en a aucune. */
export function publishedScenes(value) {
  const pages = value?.pages && typeof value.pages === 'object' ? value.pages : {};
  const steps = value?.steps && typeof value.steps === 'object' ? value.steps : {};
  return Object.keys(pages).length + Object.keys(steps).length > 0 ? { pages, steps } : null;
}

/** Toutes les adresses de photo d'un réglage (pour supprimer celles qui ne servent plus). */
export const sceneUrls = (value) =>
  ['pages', 'steps'].flatMap((g) => Object.values(value?.[g] ?? {}).flatMap((v) => DEVICES.map((d) => v?.[d]).filter((u) => u && u !== NO_PHOTO)));
