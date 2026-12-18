import supabase from './db-client.js';
import { removeUnusedPhotos } from './_files.js';
import { preflight, requireAdmin, readBody, log, serverError } from './_lib.js';
import { loadSeals, stateOf, sealRows, unseal, SEALED_TABLES, keyColumn, spaceOf, settingKey, SPACE_SETTINGS, COMMON_SETTINGS } from './_seal.js';
import { PRO_LIMITS } from '../shared/pro.js';
import { validateRules, validateProduct, validateCategory, DEFAULT_RULES } from '../shared/catalog.js';
import { validateRequestMessage } from '../shared/requests.js';
import { validatePayments } from '../shared/payments.js';
import { validateTransport } from '../shared/transport.js';
import { validateScenes, sceneUrls } from '../shared/scenes.js';
import { validateSeo, validateSeoSite } from '../shared/seo.js';

/**
 * Réglages du catalogue :
 *  - `rules`  : règles de quantité des professionnels (publiées dans le document) ;
 *  - `compat` : ce que l'application d'achat connaît en dur (rayons, photos embarquées) ;
 *  - `link`   : état, déclaré à la main, du branchement de l'application d'achat ;
 *  - `filters`: nom et photo des deux filtres de l'accueil, « Tout » et « De saison » ;
 *  - `scenes` : photos des pages et du suivi de commande (shared/scenes.js) ;
 *  - `missing`: le message qui demande au client quel produit il recherche, quand il ne le trouve
 *               pas, et qui lui dit que nous reviendrons vers lui (publié dans le catalogue).
 */
export default async function handler(req, res) {
  if (preflight(req, res)) return;
  try {
    if (req.method === 'GET') {
      // Mode visite : lecture ouverte (aucune donnée personnelle dans ces réglages).
      const [{ data, error }, seals] = await Promise.all([supabase.from('settings').select('*'), loadSeals()]);
      if (error) throw error;
      // Chaque espace lit SES réglages (ceux des Pros sous « pro.<clé> ») et les réglages communs.
      const space = spaceOf(req);
      const out = { space, rules: DEFAULT_RULES, compat: null, link: null, filters: null, missing: null, payments: null, transport: null, terms: null, scenes: null, seo: null, seosite: null, updated: {}, seals: {} };
      const wanted = new Map([...COMMON_SETTINGS, 'compat', ...SPACE_SETTINGS[space]].map((k) => [settingKey(space, k), k]));
      for (const row of data) {
        const key = wanted.get(row.key);
        if (!key) continue;
        out[key] = row.value;
        out.updated[key] = row.updated_at;
        out.seals[key] = stateOf('settings', row, seals);
      }
      return res.status(200).json(out);
    }

    if (req.method === 'PUT') {
      const body = readBody(req);
      const { key, value } = body;
      const space = spaceOf(req, body);
      if (![...COMMON_SETTINGS, ...SPACE_SETTINGS[space]].includes(key)) {
        return res.status(400).json({ error: space === 'b2b' ? 'Ce réglage appartient à l’espace Particuliers.' : 'Ce réglage appartient à l’espace Pros.' });
      }
      const stored = settingKey(space, key);
      // Les filtres de l'accueil et le message des produits introuvables se règlent par toute
      // l'équipe, comme les rayons et les publications ; le reste est réservé aux responsables.
      const admin = await requireAdmin(req, res, { owner: !['filters', 'missing', 'terms', 'scenes', 'seo'].includes(key) });
      if (!admin) return;
      const now = new Date().toISOString();

      const save = async (row) => {
        const { data, error } = await supabase
          .from('settings')
          .upsert({ ...row, updated_at: now }, { onConflict: 'key' })
          .select()
          .single();
        if (error) throw error;
        await sealRows('settings', [data]);
        return data;
      };

      if (key === 'rules') {
        const { errors, value: rules } = validateRules(value);
        if (Object.keys(errors).length > 0) {
          return res.status(400).json({ error: Object.values(errors)[0], fields: errors });
        }
        const data = await save({ key: 'rules', value: rules });
        await log(admin, 'update', 'settings', 'rules', 'Règles de quantité des professionnels modifiées');
        return res.status(200).json({ key, value: data.value });
      }

      if (key === 'link') {
        const link = {
          appLinked: value?.appLinked === true,
          note: String(value?.note ?? '').slice(0, 200),
          declaredBy: 'administration',
          declaredAt: now,
        };
        const data = await save({ key: 'link', value: link });
        await log(
          admin,
          'update',
          'settings',
          'link',
          link.appLinked ? 'Application d’achat déclarée reliée' : 'Application d’achat déclarée non reliée',
        );
        return res.status(200).json({ key, value: data.value });
      }

      if (key === 'filters') {
        const storage = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/catalogue/`;
        const filters = {};
        for (const id of ['tout', 'saison']) {
          const f = value?.[id] ?? {};
          const label = String(f.label ?? '').trim();
          if (label.length > 30) return res.status(400).json({ error: 'Nom du filtre : 30 caractères au plus.', fields: { [id]: 'Nom du filtre : 30 caractères au plus.' } });
          const image = f.image_url ? String(f.image_url).trim() : null;
          if (image && !image.startsWith(storage)) {
            return res.status(400).json({ error: 'Photo invalide : elle doit être envoyée depuis cette page.' });
          }
          const ratio = typeof f.image_ratio === 'number' && f.image_ratio >= 0.1 && f.image_ratio <= 10 ? Math.round(f.image_ratio * 1000) / 1000 : 1;
          filters[id] = { label, image_url: image, image_ratio: image ? ratio : 1 };
        }
        const { data: old } = await supabase.from('settings').select('value').eq('key', stored).maybeSingle();
        const data = await save({ key: stored, value: filters });
        // Images remplacées ou retirées : supprimées si plus rien ne les cite (celles gardées le sont).
        await removeUnusedPhotos(['tout', 'saison'].map((id) => old?.value?.[id]?.image_url));
        await log(admin, 'update', 'settings', stored, `Filtres de l’accueil${space === 'b2b' ? ' (Pros)' : ''} modifiés (nom ou photo)`);
        return res.status(200).json({ key, value: data.value });
      }

      // Référencement : fiches, rayons, origines et marchés de l'espace (toute l'équipe) ; réglage
      // commun du site public (adresse, langues, entreprise, pages) réservé aux responsables.
      if (key === 'seo' || key === 'seosite') {
        const { errors, value: v } = key === 'seo' ? validateSeo(value) : validateSeoSite(value);
        if (Object.keys(errors).length > 0) return res.status(400).json({ error: Object.values(errors)[0], fields: errors });
        const data = await save({ key: stored, value: v });
        await log(admin, 'update', 'settings', stored, key === 'seo' ? `Référencement${space === 'b2b' ? ' (Pros)' : ''} modifié` : 'Site public : réglages du référencement modifiés');
        return res.status(200).json({ key, value: data.value });
      }

      if (key === 'scenes') {
        // Adresse du stockage telle que le stockage la donne (en ligne comme sur la tour locale).
        const storage = supabase.storage.from('catalogue').getPublicUrl('scenes/').data.publicUrl;
        const { errors, value: scenes } = validateScenes(value, space, storage);
        if (Object.keys(errors).length > 0) return res.status(400).json({ error: Object.values(errors)[0], fields: errors });
        const { data: old } = await supabase.from('settings').select('value').eq('key', stored).maybeSingle();
        const data = await save({ key: stored, value: scenes });
        // Photos remplacées ou retirées : supprimées si plus rien ne les cite.
        await removeUnusedPhotos(sceneUrls(old?.value));
        await log(admin, 'update', 'settings', stored, `Photos de l’application${space === 'b2b' ? ' (Pros)' : ''} modifiées`);
        return res.status(200).json({ key, value: data.value });
      }

      if (key === 'payments') {
        const { errors, value: states } = validatePayments(value);
        if (Object.keys(errors).length > 0) {
          return res.status(400).json({ error: Object.values(errors)[0], fields: errors });
        }
        const data = await save({ key: 'payments', value: states });
        const off = Object.entries(states).filter(([, on]) => !on).map(([id]) => id);
        await log(admin, 'update', 'settings', 'payments', off.length ? `Moyens de paiement : ${off.join(', ')} désactivé(s)` : 'Moyens de paiement : tous activés');
        return res.status(200).json({ key, value: data.value });
      }

      if (key === 'transport') {
        // `null` : forfaits retirés, l'application reprend son barème d'exemple.
        if (value === null) {
          const { error } = await supabase.from('settings').delete().eq('key', 'transport');
          if (error) throw error;
          await unseal('settings', 'transport');
          await log(admin, 'update', 'settings', 'transport', 'Forfaits de transport retirés : barème de l’application');
          return res.status(200).json({ key, value: null });
        }
        const { errors, value: fees } = validateTransport(value);
        if (Object.keys(errors).length > 0) {
          return res.status(400).json({ error: Object.values(errors)[0], fields: errors });
        }
        const data = await save({ key: 'transport', value: fees });
        await log(admin, 'update', 'settings', 'transport', 'Forfaits de transport des particuliers modifiés');
        return res.status(200).json({ key, value: data.value });
      }

      if (key === 'missing') {
        const { errors, value: message } = validateRequestMessage(value);
        if (Object.keys(errors).length > 0) {
          return res.status(400).json({ error: Object.values(errors)[0], fields: errors });
        }
        const data = await save({ key: stored, value: message });
        await log(admin, 'update', 'settings', stored, `Produits introuvables${space === 'b2b' ? ' (Pros)' : ''} : message au client ${message.enabled ? 'modifié' : 'désactivé'}`);
        return res.status(200).json({ key, value: data.value });
      }

      if (key === 'terms') {
        // Espace Pros : conditions de paiement, port, aéroport et station de conditionnement par
        // défaut — pré-remplis dans chaque nouvelle fiche pro.
        const cut = (v, max) => String(v ?? '').trim().slice(0, max);
        const terms = {
          terms: cut(value?.terms, PRO_LIMITS.terms),
          port: cut(value?.port, PRO_LIMITS.place),
          airport: cut(value?.airport, PRO_LIMITS.place),
          station: cut(value?.station, PRO_LIMITS.place),
        };
        const data = await save({ key: stored, value: terms });
        await log(admin, 'update', 'settings', stored, 'Pros : conditions de paiement et logistique par défaut modifiées');
        return res.status(200).json({ key, value: data.value });
      }

      return res.status(400).json({ error: 'Réglage inconnu.' });
    }

    // Validation de lignes par un responsable : une ligne « à valider » est une ligne que
    // l'administration n'a pas écrite elle-même (import initial, écriture directe en base).
    if (req.method === 'POST') {
      const admin = await requireAdmin(req, res, { owner: true });
      if (!admin) return;
      const refs = Array.isArray(readBody(req).refs) ? readBody(req).refs.slice(0, 500) : [];
      const wanted = {};
      for (const ref of refs) {
        const cut = String(ref).indexOf(':');
        const table = String(ref).slice(0, cut);
        const id = String(ref).slice(cut + 1);
        if (cut > 0 && SEALED_TABLES.includes(table) && id) (wanted[table] ||= []).push(id);
      }

      const [categories, rules] = await Promise.all([
        supabase.from('categories').select('id'),
        supabase.from('settings').select('value').eq('key', 'rules').maybeSingle(),
      ]);
      if (categories.error) throw categories.error;
      const categoryIds = categories.data.map((c) => c.id);

      const sealed = [];
      const refused = [];
      for (const table of Object.keys(wanted)) {
        const column = keyColumn(table);
        const { data, error } = await supabase.from(table).select('*').in(column, wanted[table]);
        if (error) throw error;
        const accepted = [];
        for (const row of data) {
          let errors = {};
          if (table === 'products') {
            errors = validateProduct(row, { categoryIds, rules: rules.data?.value }).errors;
          } else if (table === 'categories') {
            errors = validateCategory(row, {}).errors;
          } else if (row.key === 'rules') {
            errors = validateRules(row.value).errors;
          }
          const first = Object.values(errors)[0];
          if (first) refused.push({ ref: `${table}:${row[column]}`, error: first });
          else accepted.push(row);
        }
        await sealRows(table, accepted);
        sealed.push(...accepted.map((row) => `${table}:${row[column]}`));
      }

      if (sealed.length > 0) {
        await log(
          admin,
          'update',
          'integrity',
          null,
          `${sealed.length} ligne${sealed.length > 1 ? 's validées' : ' validée'} pour publication`,
        );
      }
      return res.status(200).json({ sealed, refused });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return serverError(res, err);
  }
}
