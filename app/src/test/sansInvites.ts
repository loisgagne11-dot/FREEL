/**
 * Un serveur de test sans propriétaire : la question « qui ai-je invité ? »,
 * posée par l'écran Compte à chaque ouverture, reçoit `null` à part.
 *
 * Les autres tests de l'écran rendent leurs réponses DANS L'ORDRE des appels :
 * celle-ci en volait une, et chacun lisait celle du voisin (24/12).
 */
export function sansInvites<A extends unknown[], R>(appel: (...a: A) => R): (...a: A) => R {
  return (...a) => (String(a[0]).endsWith('/rpc/freel_invites')
    ? Promise.resolve({ ok: true, status: 200, headers: new Headers(), text: async () => 'null' }) as R
    : appel(...a));
}
