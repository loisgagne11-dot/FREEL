import { estLeJeuDeDemonstration } from '../../domain/calculs/demonstration';
import { useFaits } from '../../state/store';
import styles from './BandeauDemonstration.module.css';

/**
 * « Démonstration », tant qu'elle est là.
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
  if (!demo) return null;
  return (
    // `data-bandeau-demonstration` : la Synthèse le tait à l'impression.
    <p className={styles.bandeau} role="note" data-bandeau-demonstration="">
      <span>Démonstration&nbsp;: ces données sont fictives.</span>
      <a className={styles.bandeauLien} href="#/reglages/donnees">Commencer avec mes données</a>
    </p>
  );
}
