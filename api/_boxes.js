import supabase from './db-client.js';
import { stateOf } from './_seal.js';
import { annonceState } from '../shared/orders.js';
import { boxSoldOut, publishedBox } from '../shared/box-form.js';
import { boxContents } from '../shared/box.js';
import { PROMO_GRACE_MS } from '../shared/promo-form.js';

/**
 * Les box vendues par une annonce (`link: 'box'`, voir shared/box.js). La box n'existe que dans son
 * annonce : même durée, même interrupteur. Le nombre de box vendues est rangé à part
 * (`boxused:<annonce>`), recompté d'après les commandes : une commande annulée rend ses box.
 */
const USED = 'boxused:';
const isBox = (r) => r.data?.link === 'box' && !!r.data.box;

export async function soldBoxes() {
  const { data, error } = await supabase.from('settings').select('*').like('key', `${USED}%`);
  if (error) throw error;
  return new Map(data.map((r) => [r.key.slice(USED.length), Number(r.value?.used) || 0]));
}

/** Annonces à afficher : celles dont toutes les box sont vendues se retirent. */
export async function withoutSoldOut(rows) {
  if (!rows.some((r) => isBox(r) && r.data.box.stock)) return rows;
  const sold = await soldBoxes();
  return rows.filter((r) => !isBox(r) || !boxSoldOut(r.data.box, sold.get(r.id)));
}

/**
 * Box en vente, pour le prix d'un panier ou d'une commande : `[{ id, name, box }]`. Une commande
 * partie juste avant la fin garde son prix (même tolérance que les promotions).
 */
export async function boxesOnSale(seals) {
  const { data, error } = await supabase.from('publications').select('*').eq('kind', 'annonce').eq('published', true);
  if (error) throw error;
  const now = Date.now();
  return data
    .filter((r) => isBox(r) && stateOf('publications', r, seals) === 'ok' && (annonceState(r, now) === 'live' || annonceState(r, now - PROMO_GRACE_MS) === 'live'))
    .map((r) => ({ id: r.id, name: r.data.title, box: publishedBox(r.data.box, () => null) }));
}

/** Contenu de chaque box commandée, figé dans la commande : l'équipe sait quoi mettre dedans. */
export async function fillBoxes(order) {
  const ids = order.type === 'particulier' ? [...new Set(order.lines.map((l) => l.product_id).filter((id) => /^a-/.test(id)))] : [];
  if (ids.length === 0) return [];
  const [ads, products] = await Promise.all([supabase.from('publications').select('*').in('id', ids), supabase.from('products').select('*')]);
  for (const r of [ads, products]) if (r.error) throw r.error;
  const names = new Map(products.data.map((p) => [p.id, p.name]));
  for (const line of order.lines) {
    const ad = ads.data.find((r) => r.id === line.product_id && isBox(r));
    if (ad) line.contents = boxContents(publishedBox(ad.data.box, (id) => names.get(id)));
  }
  return ids;
}

/** Recompte les box vendues (après une réception, une annulation ou une suppression). */
export async function recountBoxes(lines, loadOrders) {
  const ids = [...new Set((lines ?? []).map((l) => l.product_id).filter((id) => /^a-/.test(String(id))))];
  if (ids.length === 0) return;
  try {
    const orders = (await loadOrders()).filter((o) => o.status !== 'annulee' && !o.is_example);
    const soldOf = (id) => orders.reduce((n, o) => n + (o.lines ?? []).filter((l) => l.product_id === id).reduce((s, l) => s + (Number(l.qty) || 0), 0), 0);
    const { error } = await supabase.from('settings').upsert(ids.map((id) => ({ key: `${USED}${id}`, value: { used: soldOf(id) }, updated_at: new Date().toISOString() })), { onConflict: 'key' });
    if (error) throw error;
  } catch (err) {
    console.error('Box non recomptées :', err?.message || err);
  }
}
