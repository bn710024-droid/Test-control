import supabase from './db-client.js';
import { loadSeals, sealRows, stateOf } from './_seal.js';
import { firstName } from '../shared/videos.js';

/**
 * Commentaires montrés aux autres clients. Aucun ne l'est d'office : l'équipe les choisit un par un
 * dans la fiche de la publication. Le choix tient dans une ligne scellée de `settings`
 * (`commentaires:<publication>`). Un commentaire supprimé par son auteur disparaît avec sa ligne.
 */
const KEY = 'commentaires:';
const REACTIONS = 'publication_reactions';
const MAX_SHOWN = 50;

async function choices(seals) {
  const { data, error } = await supabase.from('settings').select('*').like('key', `${KEY}%`);
  if (error) throw error;
  return new Map(data.filter((r) => stateOf('settings', r, seals) === 'ok').map((r) => [r.key.slice(KEY.length), Array.isArray(r.value?.ids) ? r.value.ids : []]));
}

/** Pour l'application et le site : `{ [publication]: [{ id, name, text, at }] }`, du plus récent au plus ancien. */
export async function publicComments(seals) {
  const picked = [...(await choices(seals)).values()].flat();
  const out = {};
  if (picked.length === 0) return out;
  const { data, error } = await supabase.from(REACTIONS).select('id, publication_id, account_name, body, client_id, at, kind').in('id', picked);
  if (error) throw error;
  for (const r of data.filter((x) => x.kind === 'comment').sort((a, b) => String(b.at).localeCompare(String(a.at)))) {
    const list = (out[r.publication_id] ??= []);
    if (list.length < MAX_SHOWN) list.push({ id: r.client_id, name: firstName(r.account_name), text: r.body, at: r.at });
  }
  return out;
}

/** Commentaires affichés d'une publication (leurs numéros). */
export const shownIds = async (seals, publication) => new Set((await choices(seals)).get(publication) ?? []);

/** L'équipe affiche ou retire un commentaire. Renvoie le commentaire, ou `null` s'il n'existe plus. */
export async function showComment(publication, commentId, shown) {
  const { data: rows, error } = await supabase.from(REACTIONS).select('id, body, account_name').eq('publication_id', publication).eq('kind', 'comment');
  if (error) throw error;
  const target = rows.find((r) => r.id === commentId);
  if (!target) return null;
  const alive = new Set(rows.map((r) => r.id));
  const before = [...(await shownIds(await loadSeals(), publication))].filter((id) => alive.has(id) && id !== commentId);
  const { data, error: saved } = await supabase
    .from('settings')
    .upsert({ key: `${KEY}${publication}`, value: { ids: shown ? [...before, commentId] : before }, updated_at: new Date().toISOString() }, { onConflict: 'key' })
    .select()
    .single();
  if (saved) throw saved;
  await sealRows('settings', [data]);
  return target;
}
