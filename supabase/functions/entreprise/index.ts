/**
 * `POST /functions/v1/entreprise` — { siret } → { fiche } ou { fiche: null }.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI PASSER PAR LE PROJET, ALORS QUE L'ANNUAIRE EST PUBLIC
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La politique de contenu de l'application n'autorise que le projet Supabase :
 * appeler l'annuaire depuis la page demanderait de l'assouplir, et elle ne
 * s'assouplit pas. La fonction demande à sa place, et ne transmet rien de
 * l'utilisateur : ni son adresse, ni son courriel, seulement le SIRET.
 *
 * Réservée à une session ouverte, vérifiée auprès du projet : la clé publique
 * est dans une page servie, et la fonction deviendrait sinon un relais gratuit.
 *
 * Rien n'est enregistré ni journalisé.
 */
import { ficheDepuis, siretLisible } from './fiche.ts';

const ANNUAIRE = 'https://recherche-entreprises.api.gouv.fr/search';
const DELAI_MS = 8_000;

const ENTETES = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
  'Cache-Control': 'no-store'
};
const repondre = (statut: number, corps: unknown): Response =>
  new Response(JSON.stringify(corps), { status: statut, headers: ENTETES });

async function sessionOuverte(requete: Request): Promise<boolean> {
  const url = Deno.env.get('SUPABASE_URL');
  const cle = requete.headers.get('apikey');
  const jeton = requete.headers.get('authorization');
  if (url === undefined || cle === null || jeton === null) return false;
  const r = await fetch(`${url}/auth/v1/user`, {
    headers: { apikey: cle, Authorization: jeton }, signal: AbortSignal.timeout(DELAI_MS)
  });
  await r.body?.cancel();
  return r.ok;
}

Deno.serve(async (requete: Request): Promise<Response> => {
  if (requete.method === 'OPTIONS') return new Response(null, { status: 204, headers: ENTETES });
  if (requete.method !== 'POST') return repondre(405, { message: 'Méthode refusée.' });
  try {
    if (!await sessionOuverte(requete)) return repondre(401, { message: 'Session requise.' });
    const corps: unknown = await requete.json().catch(() => null);
    const siret = (corps as { siret?: unknown } | null)?.siret;
    if (!siretLisible(siret)) return repondre(422, { message: 'SIRET illisible.' });
    const r = await fetch(`${ANNUAIRE}?q=${siret}&page=1&per_page=1`, {
      headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(DELAI_MS)
    });
    if (!r.ok) { await r.body?.cancel(); return repondre(502, { message: 'Annuaire indisponible.' }); }
    return repondre(200, { fiche: ficheDepuis(await r.json(), siret) });
  } catch {
    return repondre(502, { message: 'Annuaire indisponible.' });
  }
});
