import { useMemo, type ReactNode } from 'react';
import { useFaits } from '../../state/store';
import { dateDuJour } from '../../state/selecteurs';
import { type EtatEtape, clotureDuMois } from '../../state/selecteurs.cloture';
import type { Mois } from '../../domain/types';
import { Statut, type TonStatut } from '../components/Statut';
import { Montant } from '../components/Montant';
import { dateCourte, eur, formaterJours, moisLong } from '../format';
import styles from './Activite.cloture.module.css';

/**
 * « Clôturer le mois » — quatre étapes dans l'ordre où le mois se ferme
 * (maquette `direction/cloture-du-mois.html`, validée le 4/12, lot 55).
 *
 * Rien n'est coché ni stocké : « clôturé » est un constat, pas un bouton. Une
 * case « terminé » dirait vrai le jour où on la presse et faux dès qu'on
 * corrige une journée ; ici l'étape se défait toute seule avec ce qu'elle lit.
 * Un état est un signe ET un mot — jamais la couleur seule.
 *
 * L'envoi du compte rendu par courriel n'est pas ici (lot 44) : l'étape ne
 * mène qu'au PDF, qui se tire dans l'onglet Compte rendu.
 */
export interface ProprietesCloture {
  readonly mois: Mois;
  /** Les écrans que mènent les gestes : facturier, déclaration, compte rendu. */
  readonly onAller: (cible: 'compte-rendu' | 'factures' | 'declaration') => void;
}

const TON: Readonly<Record<EtatEtape, TonStatut>> = {
  fait: 'ok', a_faire: 'attente', a_venir: 'neutre', en_retard: 'retard'
};

const pluriel = (n: number, un: string, plusieurs: string): string => (n > 1 ? plusieurs : un);

export function ClotureDuMois({ mois, onAller }: ProprietesCloture) {
  const faits = useFaits((e) => e.faits);
  const c = useMemo(() => clotureDuMois(faits, mois, dateDuJour()), [faits, mois]);
  const { journees, comptesRendus, factures, declaration } = c;
  const nbAEmettre = factures.aEmettre.length;

  return (
    <div className={styles.cloture}>
      <ol className={styles.etapes}>
        <Etape
          rang={1} titre="Les journées" etat={journees.etat}
          mot={journees.etat === 'fait' ? 'Vérifiées' : 'À vérifier'}
        >
          {journees.joursTravailles === 0
            ? <>Aucune journée au planning de {moisLong(mois)}. Sans elles, ni compte rendu ni facture.</>
            : (
              <>
                {formaterJours(journees.joursTravailles)}&nbsp;j sur {formaterJours(journees.joursOuvrables)} ouvrés
                {journees.joursDeConge > 0 && <> · {formaterJours(journees.joursDeConge)}&nbsp;j de congé</>}.
                {' '}{journees.sansLieu > 0
                  ? <>{formaterJours(journees.sansLieu)}&nbsp;j sans lieu : dis où elles se sont passées.</>
                  : 'Aucune journée sans lieu.'}
              </>
            )}
        </Etape>

        <Etape
          rang={2} titre="Comptes rendus" etat={comptesRendus.etat}
          mot={comptesRendus.etat === 'fait' ? 'Prêts' : 'À compléter'}
        >
          {comptesRendus.parClient.length === 0
            ? 'Rien à rendre : aucun client n’a de journée ce mois-ci.'
            : (
              <ul className={styles.lignes}>
                {comptesRendus.parClient.map((v) => (
                  <li key={v.client} className={styles.ligne}>
                    <span>{v.client}</span><b>{formaterJours(v.total)}&nbsp;j</b>
                  </li>
                ))}
              </ul>
            )}
          {comptesRendus.parClient.length > 0 && (
            <div className={styles.actions}>
              <button type="button" className={styles.bouton} onClick={() => onAller('compte-rendu')}>
                Ouvrir le compte rendu
              </button>
            </div>
          )}
        </Etape>

        <Etape
          rang={3} titre="Factures du mois" etat={factures.etat}
          mot={factures.etat === 'fait' ? (factures.total === 0 ? 'Rien à facturer' : 'Émises') : 'À émettre'}
        >
          {factures.total === 0
            ? 'Le planning du mois ne porte aucune facture.'
            : (
              <ul className={styles.lignes}>
                {factures.aEmettre.map((b) => (
                  <li key={b.cle} className={styles.ligne}>
                    <span>{b.clientNom} · {formaterJours(b.jours)}&nbsp;j</span>
                    <b><Montant>{eur(b.total)}</Montant></b>
                  </li>
                ))}
                {/* Une facture déjà émise qui ne tombe plus sur le planning : son
                    ÉCART, pas le total du planning. Le second contrôle du lot 30
                    lisait « Studio Lumen 5 460 € » à côté de « Préparer les 2
                    factures » — un montant qu'on aurait cru à émettre en entier,
                    quand 2 410 € l'étaient déjà. */}
                {factures.enEcart.length > 0 && factures.aEmettre.length > 0 && (
                  <li className={styles.sousTitreListe} aria-hidden="true">Déjà émises, à revoir</li>
                )}
                {factures.enEcart.map((b) => (
                  <li key={b.cle} className={styles.ligne}>
                    <span>{b.clientNom} · émise <Montant>{eur(b.ecart?.facture ?? 0)}</Montant>, le planning dit <Montant>{eur(b.total)}</Montant></span>
                    <b><Montant>{`${(b.ecart?.montant ?? 0) > 0 ? '+' : ''}${eur(b.ecart?.montant ?? 0)}`}</Montant></b>
                  </li>
                ))}
              </ul>
            )}
          {factures.brouillonsEnregistres.length > 0 && (
            <p className={styles.note}>
              Un brouillon est déjà enregistré pour {factures.brouillonsEnregistres.join(', ')}&nbsp;: reprends-le
              dans Factures plutôt que d’en préparer un second.
            </p>
          )}
          {factures.enEcart.length > 0 && (
            <p className={styles.note}>
              {factures.enEcart.length}{' '}
              {pluriel(factures.enEcart.length, 'facture émise ne tombe', 'factures émises ne tombent')}{' '}
              plus sur le planning : à revoir dans Factures.
            </p>
          )}
          {(nbAEmettre > 0 || factures.enEcart.length > 0) && (
            <div className={styles.actions}>
              <button type="button" className={`${styles.bouton} ${styles.plein}`} onClick={() => onAller('factures')}>
                {nbAEmettre > 0
                  ? `Préparer ${nbAEmettre === 1 ? 'la facture' : `les ${nbAEmettre} factures`}`
                  : 'Voir les factures'}
              </button>
            </div>
          )}
        </Etape>

        <Etape
          rang={4} titre="Déclaration" etat={declaration.etat}
          mot={{
            fait: 'Déclarée', a_faire: 'À déclarer', a_venir: 'À venir', en_retard: 'En retard'
          }[declaration.etat]}
        >
          {declaration.declaree
            ? <>URSSAF, {declaration.periode.libelle} : déclarée.</>
            : declaration.etat === 'a_venir'
              ? <>URSSAF, {declaration.periode.libelle} : la période n’est pas close ; elle se déclare avant le {dateCourte(declaration.periode.limite)}.</>
              : (
                <>
                  URSSAF, {declaration.periode.libelle} : à déposer avant le {dateCourte(declaration.periode.limite)}.
                  {' '}Tu déclares ce qui est <strong>encaissé</strong> sur la période
                  ({<Montant>{eur(declaration.encaisse)}</Montant>}), pas ce qui est facturé.
                </>
              )}
          {declaration.etat !== 'fait' && (
            <div className={styles.actions}>
              <button type="button" className={styles.bouton} onClick={() => onAller('declaration')}>
                Ouvrir la déclaration
              </button>
            </div>
          )}
        </Etape>
      </ol>

      <p className={styles.bilan} role="status">
        <span>
          {c.faites === 4
            ? `Le mois de ${moisLong(mois)} est clôturé.`
            : `Le mois de ${moisLong(mois)} se clôture quand les quatre étapes sont faites.`}
        </span>
        <b>{c.faites}&nbsp;/&nbsp;4</b>
      </p>
    </div>
  );
}

function Etape(
  { rang, titre, etat, mot, children }: {
    readonly rang: number;
    readonly titre: string;
    readonly etat: EtatEtape;
    readonly mot: string;
    readonly children: ReactNode;
  }
) {
  return (
    <li className={`${styles.etape} ${etat === 'fait' ? styles.fait : ''}`} aria-label={`Étape ${rang}, ${titre}`}>
      <span className={styles.num} aria-hidden="true">{rang}</span>
      <div>
        <div className={styles.tete}>
          <h3 className={styles.titreEtape}>{titre}</h3>
          <Statut libelle={mot} ton={TON[etat]} />
        </div>
        <div className={styles.corps}>{children}</div>
      </div>
    </li>
  );
}
