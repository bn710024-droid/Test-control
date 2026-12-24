import crypto from 'node:crypto';
import supabase from './db-client.js';
import { requireAdmin, readBody, log } from './_lib.js';
import { loadSeals, stateOf, sealRows, unseal, rowSpace } from './_seal.js';
import { loadAppDocument } from './_catalog-data.js';
import { controlOrder, promoState, publishedPromo, stillCounts, validatePromo } from '../shared/promo-form.js';
import { announce } from './_push.js';
import { feesOf, transportZoneIdOf } from '../shared/transport.js';

/**
 * Promotions des PARTICULIERS (remise, cadeau, livraison offerte) — voir shared/promotions.js.
 *
 * Chaque promotion est une ligne scellée de `settings` (clé `promo:<id>`) : aucune table à créer.
 * Le nombre de commandes qui en ont profité est rangé à part (`promouse:<id>`), recompté d'après les
 * commandes elles-mêmes : une commande annulée rend sa place.
 *
 * Servi par /api/publications?promotions=1 (le nombre de fonctions de l'hébergeur est limité).
 */
const KEY = 'promo:';
const USE = 'promouse:';
const base = () => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/publications/`;
const isImage = (url) => url.startsWith(base());

async function readRows() {
  const { data, error } = await supabase.from('settings').select('*').like('key', 'promo%');
  if (error) throw error;
  const used = new Map(data.filter((r) => r.key.startsWith(USE)).map((r) => [r.key.slice(USE.length), Number(r.value?.used) || 0]));
  return data.filter((r) => r.key.startsWith(KEY)).map((r) => ({ id: r.key.slice(KEY.length), row: r, value: r.value ?? {}, used: used.get(r.key.slice(KEY.length)) ?? 0 }));
}

/** Promotions publiables, au format de l'application. `keep` : lesquelles garder d'après leur état. */
async function published(doc, seals, keep) {
  return (await readRows())
    .filter((p) => stateOf('settings', p.row, seals) === 'ok' && keep(p))
    .sort((a, b) => String(a.value.created_at).localeCompare(String(b.value.created_at)))
    .map((p) => publishedPromo(p.id, p.value, doc))
    .filter(Boolean);
}

/** Promotions en cours, pour le catalogue publié. Une promotion programmée n'est jamais dévoilée d'avance. */
export async function livePromotions(doc, seals) {
  const live = [];
  const list = await published(doc, seals, (p) => {
    if (promoState(p.value, p.used) !== 'live') return false;
    live.push(noticeOf(p.id, p.value));
    return true;
  });
  // Promotion programmée : c'est la première lecture du catalogue après son début qui prévient les clients.
  await announce(live);
  return list;
}

/** « Prévenir les clients » : daté à chaque demande, gardé quand on modifie autre chose. */
const noticeAt = (asked, current, now) => (asked?.notify === true ? now : asked?.notify === false ? null : (current?.value.notify_at ?? null));
const noticeOf = (id, v) => ({
  id,
  at: v.notify_at,
  since: v.starts_at,
  countries: v.countries,
  title: v.kind === 'remise' ? `${v.name} : −${v.percent} %` : v.name,
  body: v.body || (v.kind === 'remise' ? (v.ends_at ? 'Pour un temps limité, sur le Marché.' : 'À découvrir sur le Marché.') : 'À découvrir sur le Marché.'),
  open: v.own ? `produit:${v.own}` : `promo:${id}`,
});

/**
 * Contrôle d'une commande à sa réception. `null` : rien à contrôler (pro, ancienne application). Une
 * panne du contrôle ne fait jamais perdre une commande : elle est notée « non vérifiée ».
 */
export async function checkOrder(order, body) {
  if (order.type !== 'particulier') return null;
  try {
    const [doc, seals, transport] = await Promise.all([loadAppDocument('b2c'), loadSeals(), supabase.from('settings').select('*').eq('key', 'transport').maybeSingle()]);
    // Limite atteinte à l'instant : la promotion compte encore pour le client à qui elle était montrée.
    const shown = new Set(Array.isArray(body.promotions) ? body.promotions : []);
    const promos = await published(doc, seals, (p) => {
      const state = promoState(p.value, p.used);
      return state === 'live' || (state === 'full' && shown.has(p.id)) || (state === 'ended' && p.value.published === true && stillCounts({ startsAt: p.value.starts_at, endsAt: p.value.ends_at }));
    });
    const okFees = transport.data && stateOf('settings', transport.data, seals) === 'ok';
    const dest = /^[A-Z]{2}$/.test(order.country) ? order.country : body.accountCountry;
    return controlOrder(order, body, { doc, promos, fees: okFees ? feesOf(transport.data.value?.[transportZoneIdOf(dest)]) : null });
  } catch (err) {
    console.error('Contrôle de commande impossible :', err?.message || err);
    return { promos: [], gifts: [], saved: 0, transport_offered: 0, check: { state: 'partiel', notes: ['Contrôle du prix impossible à la réception.'], unknown: order.lines.length } };
  }
}

/** Recompte les commandes non annulées de ces promotions (après une réception ou une annulation). */
export async function recountPromotions(ids, loadOrders) {
  const wanted = [...new Set(ids)].filter(Boolean);
  if (wanted.length === 0) return;
  try {
    const orders = (await loadOrders()).filter((o) => o.status !== 'annulee' && !o.is_example);
    const rows = wanted.map((id) => ({ key: `${USE}${id}`, value: { used: orders.filter((o) => (o.promos ?? []).some((p) => p.id === id)).length }, updated_at: new Date().toISOString() }));
    const { error } = await supabase.from('settings').upsert(rows, { onConflict: 'key' });
    if (error) throw error;
  } catch (err) {
    console.error('Promotions non recomptées :', err?.message || err);
  }
}

const view = (p, seals) => ({ id: p.id, ...p.value, used: p.used, updated_at: p.row.updated_at, _seal: stateOf('settings', p.row, seals) });

async function catalogOf() {
  const [products, categories, doc] = await Promise.all([
    supabase.from('products').select('*').eq('archived', false),
    supabase.from('categories').select('*'),
    loadAppDocument('b2c'),
  ]);
  for (const r of [products, categories]) if (r.error) throw r.error;
  const formats = new Map(doc.products.map((p) => [p.id, (p.formats ?? []).filter((f) => f.available !== false)]));
  return {
    products: products.data.filter((p) => rowSpace(p) === 'b2c').map((p) => ({ id: p.id, name: p.name })),
    categories: categories.data.filter((c) => rowSpace(c) === 'b2c').map((c) => c.id),
    formatsOf: (id) => formats.get(id) ?? [],
  };
}

async function removeImage(url, rows, exceptId) {
  if (!url || !isImage(url) || rows.some((r) => r.id !== exceptId && (r.value.image_url === url || r.value.image_wide_url === url))) return;
  try {
    await supabase.storage.from('publications').remove([url.slice(base().length)]);
  } catch {
    // Le fichier reste dans le stockage : sans conséquence.
  }
}

export async function promotionsHandler(req, res) {
  if (req.method === 'GET') {
    const [rows, seals] = await Promise.all([readRows(), loadSeals()]);
    return res.status(200).json(rows.map((p) => view(p, seals)).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))));
  }
  const admin = await requireAdmin(req, res);
  if (!admin) return undefined;
  const body = readBody(req);
  const rows = await readRows();
  const now = new Date().toISOString();

  if (req.method === 'DELETE') {
    const current = rows.find((p) => p.id === body.id);
    if (!current) return res.status(404).json({ error: 'Promotion introuvable : elle a peut-être déjà été supprimée.' });
    const { error } = await supabase.from('settings').delete().in('key', [current.row.key, `${USE}${current.id}`]);
    if (error) throw error;
    await unseal('settings', current.row.key);
    for (const url of [current.value.image_url, current.value.image_wide_url]) await removeImage(url, rows, current.id);
    await log(admin, 'delete', 'promotion', current.id, `Promotion « ${current.value.name} » supprimée`);
    return res.status(200).json({ ok: true });
  }
  if (req.method !== 'POST' && req.method !== 'PUT') return res.status(405).json({ error: 'Method not allowed' });

  const current = req.method === 'PUT' ? rows.find((p) => p.id === body.id) : null;
  if (req.method === 'PUT' && !current) return res.status(404).json({ error: 'Promotion introuvable : elle a peut-être été supprimée.' });
  const { errors, value } = validatePromo({ ...current?.value, ...(body.data && typeof body.data === 'object' ? body.data : {}) }, await catalogOf(), isImage);
  if (value.published && value.ends_at && Date.parse(value.ends_at) <= Date.now()) errors.ends_at ??= 'Cette date est déjà passée : choisissez une nouvelle fin.';
  if (Object.keys(errors).length > 0) return res.status(400).json({ error: Object.values(errors)[0], fields: errors });

  const id = current?.id ?? crypto.randomBytes(7).toString('hex');
  const { data, error } = await supabase
    .from('settings')
    .upsert({ key: `${KEY}${id}`, value: { ...value, notify_at: noticeAt(body.data, current, now), created_at: current?.value.created_at ?? now }, updated_at: now }, { onConflict: 'key' })
    .select()
    .single();
  if (error) throw error;
  await sealRows('settings', [data]);
  for (const url of [current?.value.image_url, current?.value.image_wide_url]) if (url && url !== value.image_url && url !== value.image_wide_url) await removeImage(url, rows, id);
  const change = !current ? (value.published ? 'créée et activée' : 'créée en brouillon') : current.value.published === value.published ? 'modifiée' : value.published ? 'activée' : 'désactivée';
  await log(admin, current ? 'update' : 'create', 'promotion', id, `Promotion « ${value.name} » ${change}`);
  if (promoState(data.value, current?.used ?? 0) === 'live') await announce([noticeOf(id, data.value)]);
  return res.status(current ? 200 : 201).json(view({ id, row: data, value: data.value, used: current?.used ?? 0 }, await loadSeals()));
}
