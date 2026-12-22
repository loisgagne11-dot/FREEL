import { useMemo, useRef } from 'react';
import { useFaits } from '../../state/store';
import { dateDuJour, moisCourant } from '../../state/selecteurs';
import { etatPilote } from '../../state/selecteurs.pilote';
import { aujourdhuiDeTresorerie, tresorerieDeLAnnee } from '../../state/selecteurs.tresorerie';
import { useConfidentialite } from '../useConfidentialite';
import { useLargeur } from '../useLargeur';
import { CourbeDuDisponible } from './Tresorerie.graphe';
import tr from './Tresorerie.module.css';

/**
 * Le volet de « À toi sur ton compte » : le disponible de chaque fin de mois.
 * Les deux graphes vivent dans l'onglet
 * (`Activite.analyse.versements`).
 */

/**
 * Le disponible d'une année : constaté pour les mois clos, prévu ensuite — la
 * même projection que la Trésorerie, au-delà de laquelle rien n'est dessiné.
 */
export function DisponibleDeLAnnee({ annee }: { readonly annee: number }) {
  const faits = useFaits((e) => e.faits);
  const [confidentiel] = useConfidentialite();
  const cadre = useRef<HTMLDivElement>(null);
  const largeur = useLargeur(cadre) ?? 520;
  const maintenant = useMemo(() => new Date(), []);
  const m0 = moisCourant(maintenant);
  const mois = useMemo(() => tresorerieDeLAnnee(faits, annee, maintenant), [faits, annee, maintenant]);
  const aujourdhui = useMemo(() => aujourdhuiDeTresorerie(faits, maintenant), [faits, maintenant]);
  const courante = annee === maintenant.getFullYear();
  // Foyer incomplet au barème (lot fiscal) : le tenable est nul, la phrase ne le prétend pas pris.
  const foyerIncomplet = useMemo(() => etatPilote(faits, faits.echeances, maintenant).foyerIncomplet !== null, [faits, maintenant]);
  return (
    <section className={tr.carte} aria-labelledby="t-annee">
      <div className={tr.entete}>
        <h2 id="t-annee" className={tr.titreCarte}>Ton disponible en {annee}</h2>
      </div>
      <p className={tr.sousTitre}>
        Le disponible de chaque fin de mois — le solde moins ce qui est dû —, recalculé depuis les faits de
        ce soir-là. {courante ? (foyerIncomplet ? 'Les mois à venir sont prévus, sans versement : ton foyer fiscal est incomplet.' : 'Les mois à venir sont prévus, ton versement tenable pris chaque mois.') : ''}
      </p>
      <div className={tr.cadre} ref={cadre}>
        <CourbeDuDisponible
          mois={mois}
          aujourdhui={courante ? { date: dateDuJour(maintenant), mois: m0, ...aujourdhui } : null}
          reserve={faits.reserve}
          pointBas={null}
          si={null}
          largeur={largeur}
          confidentiel={confidentiel}
          libelleSi={null}
        />
      </div>
    </section>
  );
}
