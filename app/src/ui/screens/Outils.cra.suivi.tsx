import type { DateISO, Mois } from '../../domain/types';
import { LIBELLE_STATUT_CRA, statutCra, suiviDe } from '../../domain/calculs/suiviCra';
import { daterEtapeCra } from '../../state/ecritures.activite';
import { dateDuJour } from '../../state/selecteurs';
import { useFaits } from '../../state/store';
import styles from './Outils.cra.module.css';

/**
 * Où en est CE compte rendu : à envoyer, envoyé, validé, archivé.
 *
 * Ce que l'utilisateur pose ici, c'est une DATE — celle du jour — et non un
 * statut : le libellé se lit des dates (`statutCra`), et « Annuler » défait la
 * dernière étape sans qu'aucun autre champ ne reste à corriger. Pas de saisie
 * de date libre : un CRA envoyé hier se date aujourd'hui avec l'écart d'un
 * jour, et une saisie libre ouvrirait la porte aux dates futures.
 *
 * Absent pour le récapitulatif « tous clients » : il ne part chez personne.
 */
const SUITE = {
  a_envoyer: { etape: 'envoyeLe', geste: 'Marquer comme envoyé' },
  envoye: { etape: 'valideLe', geste: 'Marquer comme validé' },
  valide: { etape: 'archiveLe', geste: 'Archiver' },
  archive: null
} as const;

const GESTE_ANNULER = {
  envoyeLe: 'Annuler l’envoi', valideLe: 'Annuler la validation', archiveLe: 'Annuler l’archivage'
} as const;

const ETAPES = ['archiveLe', 'valideLe', 'envoyeLe'] as const;

function jourLisible(d: DateISO): string {
  const [a, m, j] = d.split('-');
  return `${j}/${m}/${a}`;
}

export function SuiviCra({ mois, destinataire }: { mois: Mois; destinataire: string }) {
  const suivis = useFaits((e) => e.faits.suiviCra);
  const suivi = suiviDe(suivis, mois, destinataire);
  const statut = statutCra(suivi);
  const suite = SUITE[statut];
  const derniere = ETAPES.find((e) => suivi?.[e] != null);
  const date = derniere === undefined ? null : (suivi?.[derniere] ?? null);

  return (
    <div className={styles.suivi} role="group" aria-label="Suivi de ce compte rendu">
      <span className={styles.libelle}>Suivi</span>
      <span className={styles.statut} data-statut={statut}>
        {LIBELLE_STATUT_CRA[statut]}{date !== null && ` le ${jourLisible(date)}`}
      </span>
      {suite !== null && (
        <button type="button" className={styles.bouton}
          onClick={() => daterEtapeCra(mois, destinataire, suite.etape, dateDuJour())}>
          {suite.geste}
        </button>
      )}
      {derniere !== undefined && (
        <button type="button" className={styles.bouton}
          onClick={() => daterEtapeCra(mois, destinataire, derniere, null)}>
          {GESTE_ANNULER[derniere]}
        </button>
      )}
    </div>
  );
}
