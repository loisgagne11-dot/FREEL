import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useFaits } from '../../state/store';
import { type EtatDesLignes, type LigneDuFacturier, facturesARattacher, lignesDeFacturation } from '../../state/selecteurs.lignes';
import { rattacherAuMois } from '../../state/ecritures.recettes';
import type { Recette } from '../../state/schema';
import { type FactureSuivie, LIBELLE_STATUT } from '../../domain/calculs/facturier';
import { type StatutLigne, cleDuNom } from '../../domain/calculs/lignesFacturation';
import { type Periode, dansLaPeriode } from '../../domain/calculs/periode';
import type { DateISO } from '../../domain/types';
import { Info } from './Info';
import { Montant } from './Montant';
import { Statut, type TonStatut } from './Statut';
import { useToast } from './Toasts';
import { Vide } from './Vide';
import { dateCourte, eur, formaterJours, moisLong } from '../format';
import styles from './Facturier.module.css';

/** Ce que la liste dit d'une facture qu'elle confie au facturier. */
export interface ContexteDeFacture {
  /** La ligne qu'elle couvre, ou `null` pour une facture sans mission. */
  readonly ligne: LigneDuFacturier | null;
  /** Le nom qu'elle porte, quand ce n'est pas celui du payeur de la ligne : « au nom du client final ». */
  readonly auNomDe: string | null;
}

type FiltreLigne = 'tout' | 'a_emettre' | 'en_retard' | 'a_encaisser' | 'encaissee';

/** Les filtres des lignes. « À émettre » d'abord après « Tout » : c'est le geste qu'on vient faire. */
const FILTRES: readonly { readonly id: FiltreLigne; readonly libelle: string }[] = [
  { id: 'tout', libelle: 'Tout' },
  { id: 'a_emettre', libelle: 'À émettre' },
  { id: 'en_retard', libelle: 'En retard' },
  { id: 'a_encaisser', libelle: 'À encaisser' },
  { id: 'encaissee', libelle: 'Encaissées' }
];

const retenue = (filtre: FiltreLigne, l: LigneDuFacturier): boolean =>
  filtre === 'tout'
  || (filtre === 'a_encaisser' ? l.statut === 'emise' || l.statut === 'envoyee' : l.statut === filtre);

/* « À émettre » se dit avec le signe de l'attente (direction visuelle, règle 4) :
   ce n'est pas un retard, c'est un geste qui reste à faire. Le reste est le
   statut de la facture qui couvre la ligne, dit comme partout ailleurs. */
const LIBELLE_LIGNE: Readonly<Record<StatutLigne, string>> = {
  a_emettre: 'À émettre',
  emise: LIBELLE_STATUT.emise,
  envoyee: LIBELLE_STATUT.envoyee,
  en_retard: LIBELLE_STATUT.en_retard,
  encaissee: LIBELLE_STATUT.encaissee
};

const TON_LIGNE: Readonly<Record<StatutLigne, TonStatut>> = {
  a_emettre: 'attente', emise: 'attente', envoyee: 'attente', en_retard: 'retard', encaissee: 'ok'
};

/**
 * Le facturier quand les factures s'émettent dans un autre logiciel : la liste
 * des lignes que FREEL tire du planning.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LA LISTE EST LA LISTE DES LIGNES
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « Les lignes sont générées par FREEL et attendent que je leur donne des
 * statuts d'avancement et le PDF de la facture envoyée » (28/11). Il n'y a
 * donc plus de « mois en attente » d'un côté et de factures de l'autre, ni de
 * bouton qui recopie une facture sans ligne : la recette orpheline qu'il
 * créait n'était rattachée à rien, et c'est par elle que des mois facturés
 * ont paru à facturer. Chaque ligne dit son état ; une facture qui ne trouve
 * pas la sienne se montre à part, « Sans mission », jamais tue.
 *
 * Les gestes sur une facture (envoi, règlement, pièce, correction, relance)
 * restent ceux du facturier, qui les rend (`rendreFacture`) : deux listes de
 * boutons pour une même facture finiraient par ne plus faire la même chose.
 *
 * Chargé à la demande : avec FREEL, personne ne le télécharge.
 */
export function LignesDuFacturier(
  { periode, parPage, rendreFacture, onEmettre }: {
    readonly periode: Periode;
    /** Combien de lignes d'un coup : la règle de la liste des factures. */
    readonly parPage: number;
    readonly rendreFacture: (f: FactureSuivie<Recette>, contexte: ContexteDeFacture) => ReactNode;
    /** Ouvre le volet « Émise » d'une ligne — ou d'une facture complémentaire, dite. */
    readonly onEmettre: (l: LigneDuFacturier, complementaire: boolean) => void;
  }
) {
  const faits = useFaits((e) => e.faits);
  const etat = useMemo(() => lignesDeFacturation(faits), [faits]);
  const [filtre, setFiltre] = useState<FiltreLigne>('tout');
  const [limite, setLimite] = useState(parPage);

  /* La période range une ligne par son MOIS, celui des journées : la ligne de
     mai reste en mai, que sa facture soit partie en mai ou en juin. */
  const dansPeriode = etat.lignes.filter((l) => dansLaPeriode(`${l.mois}-01` as DateISO, periode));
  const retenues = dansPeriode.filter((l) => retenue(filtre, l));
  const visibles = retenues.slice(0, limite);
  const restantes = retenues.length - visibles.length;
  // Les brouillons restent visibles quelle que soit la période, comme dans la
  // liste de FREEL : un brouillon caché est un brouillon oublié.
  const sansLigne = etat.sansLigne.filter((f) => f.statut === 'brouillon' || dansLaPeriode(f.recette.emiseLe, periode));

  return (
    <>
      <section className={styles.carte} aria-labelledby="titre-lignes">
        <header className={styles.entete}>
          <h2 id="titre-lignes" className={styles.titreCarte}>
            Factures
            <Info libelle="D’où viennent ces lignes, et ce qui les couvre">
              Une ligne par mois travaillé, par mission et par payeur&nbsp;: FREEL la
              tire du <strong>planning</strong> et lui donne son nom. Elle attend la
              facture émise dans ton logiciel — «&nbsp;Émise&nbsp;», puis son envoi,
              son règlement et son PDF. Une facture la couvre quand elle est de ce
              mois et au nom du payeur, d’un client opérationnel ou du payeur
              d’une plage&nbsp;: une facture reprise au nom du client final se range
              sur la ligne de l’intermédiaire qui paie.
            </Info>
          </h2>
        </header>

        <div className={styles.filtres} role="group" aria-label="Filtrer les lignes par état">
          {FILTRES.map((f) => (
            <button key={f.id} type="button"
              className={`${styles.filtre} ${filtre === f.id ? styles.filtreActif : ''}`}
              aria-pressed={filtre === f.id}
              onClick={() => { setFiltre(f.id); setLimite(parPage); }}>
              {f.libelle}
              <span className={styles.compteur}>{dansPeriode.filter((l) => retenue(f.id, l)).length}</span>
            </button>
          ))}
        </div>

        {visibles.length === 0
          ? (
            <Vide message={filtre === 'tout'
              ? 'Aucune ligne sur cette période : rien n’y est travaillé au planning. Élargis la période.'
              : 'Aucune ligne dans cet état sur cette période.'} />
          )
          : (
            <ul className={styles.liste}>
              {visibles.map((l) => (
                <LigneDuMois key={l.cle} ligne={l} etat={etat} rendreFacture={rendreFacture} onEmettre={onEmettre} />
              ))}
            </ul>
          )}

        {restantes > 0 && (
          <button type="button" className={styles.actionSecondaire} onClick={() => setLimite((n) => n + parPage)}>
            Voir {Math.min(restantes, parPage)} ligne{Math.min(restantes, parPage) > 1 ? 's' : ''} de plus
            {' '}({restantes} restante{restantes > 1 ? 's' : ''})
          </button>
        )}
      </section>

      {sansLigne.length > 0 && (
        <section className={styles.carte} aria-labelledby="titre-sans-mission">
          <header className={styles.entete}>
            <h2 id="titre-sans-mission" className={styles.titreCarte}>
              Sans mission
              <Info libelle="Ce qui range une facture ici">
                Une facture qu’aucune ligne ne reconnaît&nbsp;: son client n’est le
                payeur ni un client opérationnel d’aucune mission, sa mission a été
                supprimée, ou son mois n’a aucune journée au planning. S’y ajoutent
                les brouillons. «&nbsp;Corriger&nbsp;» son payeur ou son mois la range
                sur sa ligne.
              </Info>
            </h2>
          </header>
          <p className={styles.aide}>
            Elles comptent au chiffre d’affaires comme les autres&nbsp;: c’est pour
            cela qu’elles restent sous tes yeux.
          </p>
          <ul className={styles.liste}>
            {sansLigne.map((f) => rendreFacture(f, { ligne: null, auNomDe: null }))}
          </ul>
        </section>
      )}
    </>
  );
}

/**
 * Une ligne du mois : son nom, son payeur, le planning — et ce qui la couvre,
 * ou le geste qui l'attend.
 */
function LigneDuMois(
  { ligne, etat, rendreFacture, onEmettre }: {
    readonly ligne: LigneDuFacturier;
    readonly etat: EtatDesLignes;
    readonly rendreFacture: (f: FactureSuivie<Recette>, contexte: ContexteDeFacture) => ReactNode;
    readonly onEmettre: (l: LigneDuFacturier, complementaire: boolean) => void;
  }
) {
  const signaler = useToast();
  const payeur = cleDuNom(ligne.payeur);
  // Le client final se dit à côté du payeur : c'est lui qu'on a en tête en
  // cherchant la facture, et c'est souvent son nom que porte une reprise.
  const chez = ligne.entites.filter((e) => cleDuNom(e) !== payeur && e !== '');
  const contexte = (f: FactureSuivie<Recette>): ContexteDeFacture => ({
    ligne, auNomDe: cleDuNom(f.recette.clientNom) === payeur ? null : f.recette.clientNom
  });
  const aEmettre = ligne.statut === 'a_emettre';

  return (
    <li className={`${styles.ligneMois} ${aEmettre ? styles.ligneAEmettre : ''}`}>
      <span className={styles.ligneTitre}>
        <span className={styles.ligneLibelle}>{ligne.nom}</span>
        <span className={styles.ligneMontant}>
          <Montant>{eur(ligne.montant)}</Montant>
          <span className={styles.montantNote}> HT au planning</span>
        </span>
      </span>
      <span className={styles.ligneMeta}>
        <Statut libelle={LIBELLE_LIGNE[ligne.statut]} ton={TON_LIGNE[ligne.statut]}
          signe={ligne.statut === 'envoyee' ? '→' : undefined} />
        <span>{ligne.payeur}</span>
        {chez.length > 0 && (
          <>
            <span aria-hidden="true">·</span>
            <span>chez {chez.join(', ')}</span>
          </>
        )}
        <span aria-hidden="true">·</span>
        <span>{formaterJours(ligne.jours)} j</span>
      </span>

      {aEmettre && (
        <span className={styles.ligneActions}>
          <button type="button" className={styles.actionPrincipale}
            aria-label={`Émise : ${ligne.nom}, ${ligne.payeur}`}
            onClick={() => onEmettre(ligne, false)}>
            Émise
          </button>
          {/* La facture est peut-être déjà au livre, sans mois dit : l'enregistrer
              de nouveau en ferait un doublon sous un autre numéro. On la désigne. */}
          {facturesARattacher(etat, ligne).map((r) => (
            <button key={r.id} type="button" className={styles.actionSecondaire}
              onClick={() => {
                const motif = rattacherAuMois(r.id, ligne.mois);
                signaler(motif ?? `La facture ${r.numero || 'sans numéro'} couvre désormais ${moisLong(ligne.mois)}.`);
              }}>
              C’est la {r.numero || 'facture sans numéro'}, émise le {dateCourte(r.emiseLe)}
            </button>
          ))}
        </span>
      )}

      {ligne.factures.length > 0 && (
        <ul className={styles.facturesDeLaLigne} aria-label={`Facture de ${ligne.nom}`}>
          {ligne.factures.map((f) => rendreFacture(f, contexte(f)))}
        </ul>
      )}
      {ligne.annulees.length > 0 && (
        <ul className={styles.facturesDeLaLigne} aria-label={`Annulées sur ${ligne.nom}`}>
          {ligne.annulees.map((f) => rendreFacture(f, contexte(f)))}
        </ul>
      )}

      {/* UNE SECONDE FACTURE SE DIT. Une facture complémentaire existe — un
          rattrapage de journées —, mais elle ne naît jamais par défaut : c'est
          exactement ainsi que des mois facturés l'ont été deux fois. */}
      {!aEmettre && (
        <button type="button" className={styles.actionDiscrete} onClick={() => onEmettre(ligne, true)}>
          Ajouter une facture complémentaire pour ce mois
        </button>
      )}
    </li>
  );
}
