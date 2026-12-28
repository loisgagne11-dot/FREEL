import { useState } from 'react';
import { estLeJeuDeDemonstration } from '../../domain/calculs/demonstration';
import { useFaits } from '../../state/store';
import styles from './BandeauDemonstration.module.css';

/**
 * « Démo », tant qu'elle est là.
 *
 * Sans ce rappel, un dossier fictif passe pour le sien au bout de dix
 * minutes — et c'est par là qu'on finit par envoyer des factures fictives
 * sur son compte. La reconnaissance est celle du garde-fou de l'envoi
 * (`estLeJeuDeDemonstration`) : une seule règle, pas deux.
 *
 * Chargé avec l'application, pas différé avec l'accueil : arrivé avec le
 * paquet de l'accueil, 150 à 200 ms après l'écran, il poussait la page de
 * 19 px au-dessus de ce qu'on lisait déjà (CLS 0,05 à 1 440 px, 0,14 à
 * 390). La règle de reconnaissance ne tire aucune dépendance : le bandeau
 * coûte quelques lignes au paquet d'entrée, et il est là au premier rendu
 * des faits.
 */
export function BandeauDemonstration() {
  const demo = useFaits((e) => estLeJeuDeDemonstration(e.faits.entreprise));
  const [refus, setRefus] = useState<string | null>(null);
  if (!demo) return null;

  async function quitter(): Promise<void> {
    // À la demande : une sortie qu'on prend une fois n'a rien à faire dans l'entrée.
    const { quitterDemonstration } = await import('../../state/quitterDemonstration');
    const r = await quitterDemonstration(window.localStorage);
    if ('refus' in r) { setRefus(r.refus); return; }
    // Déjà sur l'écran du compte : il ne se lit qu'à l'ouverture, on le rouvre.
    if (window.location.hash === r.vers && r.vers !== '#/pilote') window.location.reload();
    else window.location.hash = r.vers;
  }

  return (
    // `data-bandeau-demonstration` : la Synthèse le tait à l'impression.
    <div className={styles.bandeau} role="note" data-bandeau-demonstration="">
      <span><strong>Démo.</strong> Ces chiffres sont fictifs.</span>
      <button type="button" className={styles.quitter} onClick={() => void quitter()}>Quitter la démo</button>
      {refus !== null && <span role="alert">{refus}</span>}
    </div>
  );
}
