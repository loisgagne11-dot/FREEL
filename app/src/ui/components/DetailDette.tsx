import { useState } from 'react';
import { AUTOLIQUIDEE_EXPLIQUEE } from '../../domain/calculs/autoliquidation.libelle';
import type { DetailDette, LigneDette, StatutLigneDette } from '../../domain/calculs/detailDette';
import { enregistrerPaiement } from '../../state/ecritures.echeances';
import { dateDuJour } from '../../state/selecteurs';
import { useFaits } from '../../state/store';
import { type Periodicite, periodeDuMois } from '../../domain/calculs/declarations';
import { DeclarationUrssaf } from './DeclarationUrssaf';
import type { DateISO, Euros, Mois } from '../../domain/types';
import { FormulairePaiement } from './FormulairePaiement';
import { Montant } from './Montant';
import { useToast } from './Toasts';
import { dateCourte, eur, moisLong } from '../format';
import styles from './DetailDette.module.css';

/**
 * Le détail d'une dette, et ce qu'il reste à faire dessus.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN TOTAL NE SE VÉRIFIE PAS, ET NE S'AGIT PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La vignette de provision disait « 5 414 € d'URSSAF ». C'est le bon chiffre,
 * et il ne permet ni de vérifier ni d'agir : on ne sait pas quel mois n'a pas
 * été déclaré, ni quel appel attend son règlement, ni pourquoi le total est
 * celui-là plutôt qu'un autre.
 *
 * Ce panneau répond aux trois : d'où sort le montant, où il en est, et quel
 * geste le fait avancer.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE GESTE SUIT L'ORIGINE DE LA LIGNE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Une dette ESTIMÉE avance en déclarant sa période — après quoi elle repasse
 * en dette appelée. Une dette APPELÉE se solde en enregistrant son paiement.
 * Proposer « enregistrer le paiement » sur une dette que personne n'a encore
 * appelée ferait inscrire un règlement sans appel en face : le rapprochement
 * bancaire ne retrouverait rien, et le montant sortirait deux fois le jour où
 * l'appel arrive vraiment.
 */
export function PanneauDetailDette({ detail }: { readonly detail: DetailDette }) {
  return (
    <div className={styles.detail}>
      <dl className={styles.totaux}>
        {/* « Ce qui est dû » et non plus « Reste à sortir » (décision 8,
            16/11) : « dû » est le mot de l'argent pour cette notion partout
            ailleurs — l'anneau de répartition, l'en-tête d'Argent —, et
            « sortir » se lisait comme un mouvement du compte, pas comme une
            dette. */}
        <div className={styles.totalBloc}>
          <dt>Ce qui est dû</dt>
          <dd className={styles.resteValeur}><Montant>{eur(detail.reste)}</Montant></dd>
        </div>
        <div className={styles.totalBloc}>
          <dt>Déjà payé</dt>
          <dd className={styles.payeValeur}><Montant>{eur(detail.paye)}</Montant></dd>
        </div>
      </dl>

      {/*
        * UN TOTAL PARTIEL SE DIT, sinon il a l'air d'une réponse.
        *
        * Le barème ne couvre pas toujours le mois d'un encaissement ancien.
        * On s'abstient alors de calculer sa part plutôt que d'inventer un
        * taux — mais le total affiché est incomplet d'autant, et le lecteur
        * n'a aucun moyen de le deviner.
        */}
      {detail.nonCalculables.length > 0 && (
        <p className={styles.abstention} role="status">
          {detail.nonCalculables.length === 1 ? 'Un mois n’est pas compté' : `${detail.nonCalculables.length} mois ne sont pas comptés`}
          {' '}dans ce total&nbsp;: {detail.nonCalculables[0]?.motif}
        </p>
      )}

      {/* Les parts du reste qui ne tiennent pas dans un mois. COMPRISES dans
          le total ci-dessus (lot 33) : « en plus des lignes » faisait du
          détail un second total, qui ne retombait pas sur la vignette. */}
      {detail.horsLignes.map((h) => (
        <p key={h.libelle} className={styles.provisionIr} role="status">
          dont {h.libelle.charAt(0).toLowerCase() + h.libelle.slice(1)}&nbsp;:{' '}
          <strong><Montant>{eur(h.montant)}</Montant></strong>
          {h.hypothese && ' (estimation)'}
        </p>
      ))}
      {detail.impotRevenu !== null && detail.impotRevenu.statut === 'refuse' && (
        <p className={styles.provisionIr} role="status">
          Impôt sur le revenu non compté dans le dû&nbsp;: {detail.impotRevenu.motif}
        </p>
      )}
      {/* Un écart entre le total et ce que les lignes expliquent est une
          faute de calcul, pas un arrondi : il se montre, il ne s'absorbe pas. */}
      {Math.abs(detail.ecart) >= 0.01 && (
        <p className={styles.abstention} role="status">
          {eur(Math.abs(detail.ecart))} du total ne s’expliquent pas par les lignes ci-dessous.
        </p>
      )}

      {/* « dont » : la part autoliquidée est déjà dans la provision de TVA,
          elle ne s'y ajoute pas. Pas de date : aucune n'est connue. */}
      {detail.tvaAutoliquidee !== null && detail.tvaAutoliquidee.statut !== 'refuse' && (
        <p className={styles.provisionIr} role="status">
          dont TVA autoliquidée sur tes achats de services dans l’Union ({AUTOLIQUIDEE_EXPLIQUEE})&nbsp;:{' '}
          <strong><Montant>{eur(detail.tvaAutoliquidee.valeur)}</Montant></strong>
          {' '}— date de dépôt à confirmer auprès de ton service des impôts
        </p>
      )}

      {detail.annees.length === 0 && detail.impotRevenu === null && detail.tvaAutoliquidee === null
        ? (
          <p className={styles.vide}>
            Rien à ce titre pour l’instant. Cette enveloppe se remplira quand un
            appel arrivera, ou quand un encaissement produira sa part.
          </p>
        )
        : detail.annees.map((a) => (
          <section key={a.annee} className={styles.annee}>
            <h3 className={styles.anneeTitre}>
              {a.annee}
              <span className={styles.anneeReste}>
                <Montant>{eur(a.reste)}</Montant> à sortir
              </span>
            </h3>
            <ul className={styles.lignes}>
              {a.lignes.map((l) => (
                <Ligne key={`${l.mois}-${l.echeanceId ?? 'estime'}`} ligne={l} />
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}

/**
 * Le geste « Déclarée le … pour … € », le même que la liste des périodes.
 *
 * Le mois d'encaissement se déclare avec SA période : un mois d'un trimestre
 * déclaré seul laissait le trimestre déclaré aux deux tiers, et sa dette
 * quittait l'estimation sans qu'aucun appel la porte — « attend son appel »,
 * disait le message, pendant que ce qu'on pouvait se verser montait. Une
 * période pas encore close ne se déclare pas, ici non plus.
 */
function Declarer({ mois, periodicite }: { readonly mois: Mois; readonly periodicite: Periodicite }) {
  const periode = periodeDuMois(mois, periodicite, dateDuJour());
  if (!periode.close) {
    return <span className={styles.attente}>{periode.libelle} en cours, pas encore déclarable</span>;
  }
  return (
    <DeclarationUrssaf
      periode={periode}
      libelle="Marquer déclaré"
      classeDeclencheur={styles.action}
      classeConteneur={styles.confirmation}
    />
  );
}

const LIBELLE_STATUT: Readonly<Record<StatutLigneDette, string>> = {
  a_declarer: 'à déclarer',
  a_payer: 'à payer',
  payee: 'payée'
};

/** Une ligne du détail, avec le geste qui la fait avancer. */
function Ligne({ ligne }: { readonly ligne: LigneDette }) {
  const signaler = useToast();
  const [confirme, setConfirme] = useState(false);
  const periodicite = useFaits((e) => e.faits.entreprise.urssafPeriodicite);

  function payer(payeeLe: DateISO, montantPaye: Euros | null): void {
    if (ligne.echeanceId === null) return;
    enregistrerPaiement(ligne.echeanceId, payeeLe, montantPaye);
    signaler(`Paiement enregistré. Le solde s’en trouve allégé d’autant.`);
  }

  return (
    <li className={`${styles.ligne} ${styles[ligne.statut]}`}>
      <span className={styles.ligneTexte}>
        {/* Le mois en toutes lettres : « 2026-04 » est une clé, pas un mot. */}
        <span className={styles.ligneLibelle}>{ligne.libelle.replace(ligne.mois, moisLong(ligne.mois))}</span>
        <span className={styles.ligneMeta}>
          <span className={`${styles.statut} ${styles[`statut_${ligne.statut}`]}`}>
            {LIBELLE_STATUT[ligne.statut]}
          </span>
          {ligne.echeanceLe !== null && (
            <>
              <span aria-hidden="true">·</span>
              <span>échéance le {dateCourte(ligne.echeanceLe)}</span>
            </>
          )}
        </span>
      </span>

      <span className={styles.ligneMontant}><Montant>{eur(ligne.montant)}</Montant></span>

      {/* Le geste n'apparaît que là où il a un sens. Un bouton présent qui ne
          ferait rien apprend à ne plus le regarder. */}
      {ligne.statut === 'a_declarer' && (
        <Declarer mois={ligne.mois} periodicite={periodicite} />
      )}

      {/*
        * ENREGISTRER UN PAIEMENT DEMANDE UNE CONFIRMATION.
        *
        * Déclarer une période se défait (`annulerDeclaration`). Un
        * paiement enregistré fait bouger le solde et le disponible, donc ce
        * qu'on croit pouvoir se verser. Un clic malencontreux sur une liste
        * qu'on parcourt coûterait plus cher que le clic de confirmation.
        */}
      {ligne.statut === 'a_payer' && !confirme && (
        <button type="button" className={styles.action} onClick={() => setConfirme(true)}>
          Enregistrer le paiement
        </button>
      )}
      {/* « Payé aujourd'hui » ne laissait ni la date ni le montant : un
          prélèvement passé hier tombait dans le mauvais mois le premier du
          mois, et l'écart à l'appel partait à l'échéancier. Le formulaire de
          l'échéancier, le même partout. */}
      {ligne.statut === 'a_payer' && confirme && (
        <div className={styles.confirmation}>
          <FormulairePaiement
            focaliser
            montantAppele={ligne.montant}
            libelleValider="Confirmer le paiement"
            onValider={payer}
            onAnnuler={() => setConfirme(false)}
          />
        </div>
      )}
    </li>
  );
}
