import crypto from 'node:crypto';
import { sendNotification } from 'web-push';
import supabase from './db-client.js';
import { optionalAdmin, readBody } from './_lib.js';
import { tooMany } from './_limit.js';
import { rowSpace, vaultOpen, vaultSeal } from './_seal.js';
import { promoInCountry } from '../shared/promotions.js';

/**
 * Notifications sur le téléphone des clients (Web Push), même application fermée :
 *  - le suivi de LEUR commande, à chaque changement de statut (api/orders.js) ;
 *  - les promotions et annonces pour lesquelles l'équipe a choisi « Prévenir les clients ».
 *
 * Servi par /api/publications?push=1 (le nombre de fonctions de l'hébergeur est limité).
 * Un appareil abonné = une ligne de `settings` (`push:<empreinte>`), chiffrée comme les commandes.
 * Sans les clés VAPID dans l'environnement, tout est éteint : l'application ne propose rien.
 */
const KEY = 'push:';
const SENT = 'pushsent:';
const BATCH = 40;
/** Une offre dont l'envoi a été manqué plus longtemps que cela n'est plus annoncée. */
const LATE_MS = 2 * 86_400_000;
const keys = () => {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey } = process.env;
  return publicKey && privateKey ? { publicKey, privateKey, subject: process.env.VAPID_SUBJECT || 'https://tropicaura-site.vercel.app' } : null;
};

/** Services de notification des navigateurs : la tour n'écrit à aucune autre adresse. */
const HOSTS = [/^fcm\.googleapis\.com$/, /^([\w-]+\.)*push\.services\.mozilla\.com$/, /^([\w-]+\.)*push\.apple\.com$/, /^([\w-]+\.)*notify\.windows\.com$/];
export function validEndpoint(raw) {
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && !url.port && !url.username && raw.length < 1000 && HOSTS.some((h) => h.test(url.hostname));
  } catch {
    return false;
  }
}
const idOf = (endpoint) => `${KEY}${crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 40)}`;
const clip = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

async function readDevices() {
  const { data, error } = await supabase.from('settings').select('*').like('key', `${KEY}%`);
  if (error) throw error;
  return data.map((r) => ({ key: r.key, ...vaultOpen(r.key, r.value?.enc) })).filter((d) => d.subscription);
}

/** Abonnement, réglage et désabonnement d'un appareil. */
export async function pushHandler(req, res) {
  const vapid = keys();
  if (req.method === 'GET') {
    const admin = req.query?.push === 'equipe' ? await optionalAdmin(req) : null;
    return res.status(200).json({ key: vapid?.publicKey ?? null, ...(admin ? { devices: vapid ? (await readDevices()).filter((d) => d.offers).length : 0 } : null) });
  }
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!vapid) return res.status(503).json({ error: 'Les notifications ne sont pas encore ouvertes.' });
  if (await tooMany(req, res, 'push', 20, 60)) return undefined;
  const body = readBody(req);
  const sub = body.subscription;
  if (!validEndpoint(sub?.endpoint) || typeof sub?.keys?.p256dh !== 'string' || typeof sub?.keys?.auth !== 'string') return res.status(400).json({ error: 'Abonnement illisible.' });
  const key = idOf(sub.endpoint);
  if (body.off === true) {
    const { error } = await supabase.from('settings').delete().in('key', [key]);
    if (error) throw error;
    return res.status(200).json({ ok: true, off: true });
  }
  const account = clip(body.account, 80);
  if (account.length < 6) return res.status(400).json({ error: 'Compte manquant.' });
  const device = {
    subscription: { endpoint: sub.endpoint, keys: { p256dh: clip(sub.keys.p256dh, 200), auth: clip(sub.keys.auth, 100) } },
    account,
    space: body.space === 'b2b' ? 'b2b' : 'b2c',
    country: /^[A-Z]{2}$/.test(body.country) ? body.country : null,
    orders: body.orders !== false,
    offers: body.offers !== false,
  };
  const { error } = await supabase.from('settings').upsert({ key, value: { enc: vaultSeal(key, device) }, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) throw error;
  return res.status(200).json({ ok: true });
}

/** Envoie un message à ces appareils ; ceux qui n'existent plus sont oubliés. Renvoie le nombre reçu. */
async function send(devices, message) {
  const vapid = keys();
  if (!vapid || devices.length === 0) return 0;
  const gone = [];
  let ok = 0;
  for (let i = 0; i < devices.length; i += BATCH) {
    const results = await Promise.allSettled(devices.slice(i, i + BATCH).map((d) => sendNotification(d.subscription, JSON.stringify(message), { vapidDetails: vapid, TTL: 86_400, timeout: 6000, topic: message.topic })));
    results.forEach((r, j) => {
      if (r.status === 'fulfilled') ok += 1;
      else if (r.reason?.statusCode === 404 || r.reason?.statusCode === 410) gone.push(devices[i + j].key);
      else console.error('Notification non remise :', r.reason?.statusCode ?? r.reason?.message);
    });
  }
  if (gone.length > 0) await supabase.from('settings').delete().in('key', gone);
  return ok;
}

/** Suivi d'une commande : seulement les appareils de ce compte. Ne fait jamais échouer la commande. */
export async function pushToAccount(account, { title, message, reference }) {
  if (!keys() || !account) return;
  try {
    const devices = (await readDevices()).filter((d) => d.account === account && d.orders);
    await send(devices, { title, body: message, open: 'commandes', tag: `commande-${reference}` });
  } catch (err) {
    console.error('Notification de commande non envoyée :', err?.message || err);
  }
}

/**
 * Promotions et annonces à annoncer : en cours, « Prévenir les clients » choisi, pas encore parties.
 * `items` : `{ id, at, since, space, countries, title, body, open }` — `at` : moment où l'équipe l'a
 * demandé (une par demande). La ligne `pushsent:` est créée AVANT l'envoi : une seule lecture du
 * catalogue gagne, jamais deux envois.
 */
export async function announce(items, now = Date.now()) {
  if (!keys()) return;
  try {
    const due = items.filter((x) => x.at && now - Math.max(Date.parse(x.at), Date.parse(x.since ?? '') || 0) < LATE_MS);
    if (due.length === 0) return;
    const key = (x) => `${SENT}${x.id}:${Date.parse(x.at)}`;
    const { data, error } = await supabase.from('settings').select('key').in('key', due.map(key));
    if (error) throw error;
    const done = new Set(data.map((r) => r.key));
    for (const x of due.filter((d) => !done.has(key(d)))) {
      const { error: taken } = await supabase.from('settings').insert({ key: key(x), value: { at: new Date(now).toISOString() }, updated_at: new Date(now).toISOString() });
      if (taken) continue; // une autre lecture s'en charge
      const devices = (await readDevices()).filter((d) => d.offers && d.space === (x.space ?? 'b2c') && (!x.countries || promoInCountry({ countries: x.countries }, d.country)));
      await send(devices, { title: x.title, body: x.body, open: x.open, tag: x.id });
    }
  } catch (err) {
    console.error('Annonce non notifiée :', err?.message || err);
  }
}

/** Annonce en cours → notification. Sans titre, il n'y a rien à écrire : pas d'envoi. */
export const annonceNotice = (r) => ({ id: r.id, at: r.data.title ? r.data.notify_at : null, since: r.data.starts_at, space: rowSpace(r), title: r.data.title, body: r.data.body || 'À découvrir sur le Marché.', open: r.data.link === 'box' ? `box:${r.id}` : r.data.product_id ? `produit:${r.data.product_id}` : 'marche' });
