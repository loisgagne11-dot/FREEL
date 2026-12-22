import { useMemo, useRef } from 'react';
import { useFaits } from '../../state/store';
import { dateDuJour, moisCourant } from '../../state/selecteurs';
import { etatPilote } from '../../state/selecteurs.pilote';
import { fluxDUnAutreMois } from '../../state/selecteurs.flux';
import { aujourdhuiDeTresorerie, tresorerieDeLAnnee } from '../../state/selecteurs.tresorerie';
import type { Mois } from '../../domain/types';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import { useConfidentialite } from '../useConfidentialite';
import { useLargeur } from '../useLargeur';
import { CourbeDuDisponible } from './Tresorerie.graphe';
import { moisSeul } from './Tresorerie.lecture';
import tr from './Tresorerie.module.css';

/**
 * Deux volets de l'onglet « Ce que tu te verses » : le disponible de chaque
 * fin de mois, et le flux d'un mois hors du mois courant. Le graphe « versable
 * et versé » et celui des natures vivent dans l'onglet
 * (`Activite.analyse.versements`).
 */

/**
 * Le flux d'un mois passé ou à venir (`fluxDUnAutreMois`) : un mois passé en
 * CONSTAT — rentré, sorti, versé —, un mois à venir en ÉCHÉANCES. Ni l'un ni
 * l'autre n'a de versable : c'est celui de l'instant t, sur la Trésorerie.
 */
export function CarteFluxDuMois({ m }: { readonly m: Mois }) {
  const faits = useFaits((e) => e.faits);
  const aujourdhui = dateDuJour();
  const f = useMemo(() => (m === aujourdhui.slice(0, 7) ? null : fluxDUnAutreMois(faits, m, aujourdhui)), [faits, m, aujourdhui]);
  if (f === null) return null;
  const passe = f.temps === 'passe';
  return (
    <section className={tr.carte} aria-labelledby="t-flux-mois">
      <div className={tr.entete}>
        <h2 id="t-flux-mois" className={tr.titreCarte}>Flux de trésorerie, {moisSeul(m)} {m.slice(0, 4)}</h2>
      </div>
      <ul className={tr.lignesFlux}>
        <li><span>{passe ? 'Encaissé' : 'Attendu'}</span><Montant>{eur(passe ? f.entrees.encaisse : f.entrees.attendu)}</Montant></li>
        {passe && f.entrees.attendu > 0 && (
          <li><span>▲ Échu, pas encore encaissé</span><Montant>{eur(f.entrees.attendu)}</Montant></li>
        )}
        <li><span>{passe ? 'Sorti (échéances réglées)' : 'À payer'}</span><Montant>{eur(passe ? f.sorties.regle : f.sorties.total)}</Montant></li>
        {passe && (
          <li>
            <span>Versé sur ton compte perso</span>
            {f.verse === null ? <span>inconnu — aucun relevé suivi</span> : <Montant>{eur(f.verse)}</Montant>}
          </li>
        )}
      </ul>
    </section>
  );
}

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
