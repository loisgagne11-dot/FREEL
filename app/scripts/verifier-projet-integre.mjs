/**
 * Le projet Supabase intégré à la publication est-il publiable ?
 *
 * Tout ce que `vite build` reçoit en `VITE_…` part dans une page que n'importe
 * qui lit. La clé publique y a sa place ; la clé secrète ouvre toute la base
 * en contournant les règles d'accès, et le tableau de bord de Supabase les
 * montre l'une à côté de l'autre. Collée par erreur, elle serait en ligne deux
 * minutes plus tard : ce contrôle arrête la publication avant.
 *
 * Aucune valeur n'est affichée : le journal d'un dépôt public se lit aussi.
 */

/** Pourquoi refuser, ou `null` si c'est publiable (les deux vides compris). */
export function motifRefusProjet(url, cle) {
  const u = (url ?? '').trim();
  const c = (cle ?? '').trim();
  if (u === '' && c === '') return null;
  if (u === '' || c === '') return 'il manque l’adresse ou la clé : renseigne les deux variables, ou aucune.';
  // La politique de contenu n'ouvre que `*.supabase.co` : ailleurs, chaque
  // appel serait bloqué par le navigateur, sur un écran sans explication.
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co(\/|$)/.test(u)) return 'l’adresse attendue est https://….supabase.co.';
  if (c.startsWith('sb_publishable_')) return null;
  if (c.startsWith('sb_secret_')) return 'c’est la clé SECRÈTE. Mets la clé publique, et remplace la secrète si elle a circulé.';
  let role;
  try { role = JSON.parse(Buffer.from(c.split('.')[1] ?? '', 'base64url').toString('utf8')).role; } catch { role = undefined; }
  if (role === 'anon') return null;
  return role === 'service_role'
    ? 'c’est la clé service_role, SECRÈTE. Mets la clé publique (anon), et remplace la secrète si elle a circulé.'
    : 'la clé n’est pas une clé publique reconnue (sb_publishable_… ou anon).';
}

if (process.argv[1]?.endsWith('verifier-projet-integre.mjs')) {
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: cle } = process.env;
  const motif = motifRefusProjet(url, cle);
  if (motif !== null) {
    console.error(`✗ Projet intégré refusé : ${motif}`);
    process.exit(1);
  }
  console.log((url ?? '') === '' ? '· Aucun projet intégré.' : '✓ Projet intégré : clé publique.');
}
