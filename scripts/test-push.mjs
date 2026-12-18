// Notifications du téléphone : abonnement, suivi de commande, annonce envoyée une seule fois.
// Base locale jetable et faux service d'envoi : rien ne sort de ce poste.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';

process.env.TOWER_LOCAL_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'tour-push-'));
process.env.SEAL_SECRET = 'test-scelle';
process.env.VAULT_SECRET = 'test-coffre';
process.env.VAPID_PUBLIC_KEY = 'cle-publique-test';
process.env.VAPID_PRIVATE_KEY = 'cle-privee-test';

const sent = [];
const dead = new Set();
globalThis.__push = { sendNotification: async (sub, body) => {
  if (dead.has(sub.endpoint)) throw Object.assign(new Error('parti'), { statusCode: 410 });
  sent.push({ to: sub.endpoint, ...JSON.parse(body) });
} };
const localDb = new URL('./local/db.mjs', import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'web-push') return { url: 'data:text/javascript,export const sendNotification = (...a) => globalThis.__push.sendNotification(...a)', shortCircuit: true };
    const out = next(specifier, context);
    return out.url.endsWith('/api/db-client.js') ? { ...out, url: localDb, shortCircuit: true } : out;
  },
});
// Le vrai module d'envoi doit offrir ce que la tour importe : le faux ci-dessus ne le prouverait pas.
const real = await import(new URL('../node_modules/web-push/src/index.js', import.meta.url).href);
assert.equal(typeof real.sendNotification, 'function');
const { announce, annonceNotice, pushHandler, pushToAccount, validEndpoint } = await import('../api/_push.js');
const { default: db } = await import(localDb);

let passed = 0;
const test = async (name, fn) => {
  sent.length = 0;
  await fn();
  passed += 1;
  console.log(`ok  ${name}`);
};
const call = async (method, body, query = {}) => {
  const out = { status: 200 };
  const res = { status: (s) => { out.status = s; return res; }, json: (b) => { out.body = b; return res; }, setHeader: () => res };
  await pushHandler({ method, body, query, headers: {}, socket: {} }, res);
  return out;
};
const FCM = 'https://fcm.googleapis.com/fcm/send/';
const device = (n, extra = {}) => ({ subscription: { endpoint: FCM + n, keys: { p256dh: 'p', auth: 'a' } }, account: `compte-${n}`, country: 'SN', ...extra });
const NOW = new Date().toISOString();
const offer = (o) => ({ id: 'promo1', at: NOW, since: null, title: 'Black Friday : −20 %', body: 'Trois jours.', open: 'promo:promo1', ...o });

await test('seuls les vrais services de notification sont acceptés', () => {
  assert.equal(validEndpoint(`${FCM}abc`), true);
  assert.equal(validEndpoint('https://web.push.apple.com/abc'), true);
  for (const bad of ['http://fcm.googleapis.com/x', 'https://169.254.169.254/x', 'https://fcm.googleapis.com.mechant.io/x', 'https://fcm.googleapis.com:8443/x', 'https://moi@fcm.googleapis.com/x', '', null]) assert.equal(validEndpoint(bad), false, String(bad));
});
await test('abonnement : rangé chiffré, la clé privée ne sort jamais', async () => {
  for (const d of [device('a'), device('b', { offers: false }), device('c', { country: 'FR' }), device('d', { space: 'b2b' })]) assert.equal((await call('POST', d)).status, 200);
  assert.deepEqual((await call('GET')).body, { key: 'cle-publique-test' });
  const { data } = await db.from('settings').select('*').like('key', 'push:%');
  assert.equal(data.length, 4);
  assert.ok(!JSON.stringify(data).includes('googleapis') && !JSON.stringify(data).includes('compte-a'));
  assert.equal((await call('POST', { ...device('x'), account: '' })).status, 400);
  assert.equal((await call('POST', { ...device('x'), subscription: { endpoint: 'https://mechant.io', keys: {} } })).status, 400);
});
await test('suivi d’une commande : seulement les appareils de ce compte', async () => {
  await pushToAccount('compte-b', { title: 'Commande en livraison', message: 'En route.', reference: 'TA-1' });
  assert.deepEqual(sent.map((s) => [s.to, s.title, s.open]), [[`${FCM}b`, 'Commande en livraison', 'commandes']]);
});
await test('offre : ni ceux qui l’ont refusée, ni les pros ; une seule fois, même lue dix fois à la fois', async () => {
  await Promise.all(Array.from({ length: 10 }, () => announce([offer()])));
  await announce([offer()]);
  assert.deepEqual(sent.map((s) => s.to).sort(), [`${FCM}a`, `${FCM}c`]);
});
await test('offre réservée au Sénégal : pas envoyée en France', async () => {
  await announce([offer({ id: 'promo2', countries: { mode: 'pays', list: ['SN'] } })]);
  assert.deepEqual(sent.map((s) => s.to), [`${FCM}a`]);
});
await test('sans demande de l’équipe, ou trop tard : rien ne part', async () => {
  await announce([offer({ id: 'p3', at: null }), offer({ id: 'p4', at: new Date(Date.now() - 5 * 86400000).toISOString() })]);
  assert.equal(sent.length, 0);
});
await test('annonce sans titre : rien à écrire, rien ne part', () => {
  assert.equal(annonceNotice({ id: 'a1', data: { title: '', notify_at: NOW } }).at, null);
});
await test('appareil disparu : oublié ; désabonnement : effacé', async () => {
  dead.add(`${FCM}a`);
  await announce([offer({ id: 'p5' })]);
  await call('POST', { ...device('c'), off: true });
  const { data } = await db.from('settings').select('key').like('key', 'push:%');
  assert.equal(data.length, 2);
});
await test('sans clés chez l’hébergeur : tout est éteint, sans erreur', async () => {
  delete process.env.VAPID_PRIVATE_KEY;
  assert.deepEqual((await call('GET')).body, { key: null });
  assert.equal((await call('POST', device('z'))).status, 503);
  await announce([offer({ id: 'p6' })]);
  await pushToAccount('compte-b', { title: 'x', message: 'y', reference: 'r' });
  assert.equal(sent.length, 0);
});
fs.rmSync(process.env.TOWER_LOCAL_DIR, { recursive: true, force: true });
console.log(`\n${passed} tests réussis`);
process.exit(0);
