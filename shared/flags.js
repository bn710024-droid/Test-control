/**
 * Interrupteurs de la phase de test, lus par le catalogue publié.
 *
 * SHOW_ALL_PRODUCTS : TOUT le catalogue est publié, dans tous les pays, y compris les produits
 * sans prix (particuliers : prix `null`, « Prix à compléter », ajout bloqué ; pros sans offre dans
 * le groupe du visiteur : mêmes offres à prix `null`, « Prix sur demande », dans la devise de ce
 * groupe). Aucun prix n'est inventé, aucune devise convertie. Même interrupteur dans l'application
 * (lib/config.ts). Repasser à `false` : seuls les produits chiffrés et autorisés dans le pays.
 */
export const SHOW_ALL_PRODUCTS = true;
