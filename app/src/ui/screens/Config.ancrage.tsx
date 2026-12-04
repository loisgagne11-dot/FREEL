import { useId, useState } from 'react';
import { useFaits } from '../../state/store';
import { enregistrerPaiementsPasses } from '../../state/ecritures.echeances';
import { apercuAncrage } from '../../state/selecteurs.reglages';
import { dateDuJour } from '../../state/selecteurs';
import { dateISO } from '../../domain/types';
import { Champ } from '../components/Champ';
import { Montant } from '../components/Montant';
import { eur } from '../format';
import styles from './Config.module.css';

/**
 * La date du solde : un choix MONTRÉ UNE FOIS, puis confirmé.
 *
 * Poser ou changer cette date change le sens du montant saisi au-dessus : de
 * « solde pris tel quel » à « point de départ auquel s'ajoutent les faits
 * postérieurs ». Écrite à la volée, elle faisait bouger le solde affiché sans
 * que rien ne le dise — le propriétaire a vu un solde faux pendant des mois
 * parce que rien de ce qu'il enregistrait ne le faisait bouger, puis l'aurait
 * vu sauter sans comprendre pourquoi.
 *
 * L'aperçu appelle `soldeDerive` avec les valeurs tapées (`apercuAncrage`) :
 * jamais une seconde formule. Effacer la date, lui, s'écrit tout de suite —
 * c'est un retour à l'abstention, qui n'invente aucun chiffre.
 *
 * Le montant, lui, reste une saisie directe : c'est le chiffre que l'utilisateur
 * lit sur sa banque, il n'a pas à être confirmé deux fois.
 */
export function DateDuSolde({ id }: { readonly id: string }) {
  const faits = useFaits((e) => e.faits);
  const ancrerSolde = useFaits((e) => e.ancrerSolde);
  const definirSoldeInitialAu = useFaits((e) => e.definirSoldeInitialAu);
  const [brouillon, setBrouillon] = useState<string | null>(null);
  const idApercu = useId();
  const [refus, setRefus] = useState<string | null>(null);

  const valeur = brouillon ?? faits.soldeInitialAu ?? '';
  const propose = brouillon !== null && /^\d{4}-\d{2}-\d{2}$/.test(brouillon)
    && brouillon !== faits.soldeInitialAu
    ? dateISO(brouillon) : null;
  const apercu = propose === null
    ? null
    : apercuAncrage(faits, faits.soldeInitial, propose, dateDuJour());

  return (
    <>
      <Champ
        id={id}
        libelle="Ce solde était vrai le"
        aide={faits.soldeInitialAu === null
          ? 'Sans cette date, l’application ne peut pas savoir si une recette '
            + 'ou une dépense que tu enregistres ensuite est déjà comptée '
            + 'dans ce montant — elle s’abstient donc de l’ajouter, et le '
            + 'solde affiché reste exactement celui du dessus.'
          : 'Tout ce que tu encaisses ou paies APRÈS cette date s’ajoute '
            + 'désormais au solde affiché ; ce qui est daté d’avant, ou de '
            + 'ce jour-là, est déjà compté dans le montant ci-dessus.'}
      >
        <input
          id={id}
          type="date"
          value={valeur}
          aria-describedby={apercu === null ? undefined : idApercu}
          onChange={(e) => {
            if (e.target.value === '') {
              setBrouillon(null);
              definirSoldeInitialAu(null);
              return;
            }
            setBrouillon(e.target.value);
          }}
        />
      </Champ>

      {apercu !== null && propose !== null && (
        <div id={idApercu} className={styles.confirmation} role="group" aria-label="Aperçu du solde daté">
          <p>
            Avec ces <strong>{eur(faits.soldeInitial)}</strong> au{' '}
            <strong>{propose}</strong>, ton solde deviendrait{' '}
            <strong><Montant>{eur(apercu.derive)}</Montant></strong>
            {' '}(il s’affiche <Montant>{eur(apercu.actuel)}</Montant> aujourd’hui).
          </p>
          {apercu.depensesSansDatePaiement > 0 && (
            <p>
              {apercu.depensesSansDatePaiement} dépense{apercu.depensesSansDatePaiement > 1 ? 's' : ''} sans
              date de paiement ne sort{apercu.depensesSansDatePaiement > 1 ? 'ent' : ''} pas
              du solde : si l’argent est parti, il est trop haut.
            </p>
          )}
          {apercu.echeancesEchuesNonPayees > 0 && (
            <p>
              {apercu.echeancesEchuesNonPayees} échéance{apercu.echeancesEchuesNonPayees > 1 ? 's' : ''} échue
              {apercu.echeancesEchuesNonPayees > 1 ? 's' : ''} depuis cette date{' '}
              n’{apercu.echeancesEchuesNonPayees > 1 ? 'ont' : 'a'} pas été marquée
              {apercu.echeancesEchuesNonPayees > 1 ? 's' : ''} payée
              {apercu.echeancesEchuesNonPayees > 1 ? 's' : ''} : même écart si tu l’as réglée.
            </p>
          )}
          {apercu.echeancesAPointer.length > 0 && (
            <p>
              <button
                type="button"
                className={styles.action}
                onClick={() => {
                  // Le montant appelé, à la date d'échéance : ce qui se pointe d'un geste.
                  // Un débit à une autre date ou d'un autre montant se corrige ensuite, échéance par échéance.
                  const verdict = enregistrerPaiementsPasses(
                    apercu.echeancesAPointer.map((e) => ({ id: e.id, date: e.echeanceLe, montant: null })),
                    dateDuJour()
                  );
                  setRefus(verdict.ok ? null : verdict.erreur);
                }}
              >
                Les marquer payées à leur date d’échéance
              </button>
              {refus !== null && <span role="alert"> {refus}</span>}
            </p>
          )}
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.action}
              onClick={() => { ancrerSolde(faits.soldeInitial, propose); setBrouillon(null); }}
            >
              Dater le solde au {propose}
            </button>
            <button type="button" className={styles.action} onClick={() => setBrouillon(null)}>
              Annuler
            </button>
          </div>
        </div>
      )}
    </>
  );
}
