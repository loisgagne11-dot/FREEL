import { Suspense, lazy, useEffect, useId, useMemo, useState } from 'react';
import { LienPiece } from './LienPiece';
import { lienDe } from '../../domain/calculs/lienPiece';
import type { ReactNode } from 'react';
import { useFaits } from '../../state/store';
import { ajouterRecette, annulerRecette, attacherJustificatifRecette, consignerRelance, definirLienRecette, encaisserRecette, marquerEnvoyee, supprimerBrouillon } from '../../state/ecritures.recettes';
import { brouillonsDeFacture, emetteurDe, etatFacturier, numeroSuivant } from '../../state/selecteurs.facture';
import { numeroQuiCouvre } from '../../state/selecteurs.brouillon';
import { dernierModeDeReglement } from '../../state/selecteurs.encaissement';
import type { EcartDeFacturation } from '../../domain/calculs/brouillon';
import { euros, ratio } from '../../domain/types';
import type { Euros } from '../../domain/types';
import {
  LIBELLE_STATUT, montantsDeLaFacture,
  type FactureSuivie, type RecetteSuivie, type StatutFacture
} from '../../domain/calculs/facturier';
import type { ModeReglement } from '../../domain/calculs/livreRecettes';
import {
  type Granularite, type Periode, ancreDeLAnnee, periodeCourante
} from '../../domain/calculs/periode';
import type { Mois } from '../../domain/types';
import { dateISO } from '../../domain/types';
import type { Recette } from '../../state/schema';
import {
  type MetaJustificatif, type StockageJustificatifs,
  deposerJustificatif, stockageIndexedDB, verifierIntegrite
} from '../../infra/justificatifs';
import type { Recouvrement } from '../../domain/calculs/recouvrement';
import { BarrePeriode } from './BarrePeriode';
import { ConfirmationSurPlace } from './ConfirmationSurPlace';
import { ConsequenceAvoir } from './ConsequenceAvoir';
import { Info } from './Info';
import { Montant } from './Montant';
import { FormulaireEncaissement } from './FormulaireEncaissement';
import { Sheet } from './Sheet';
import { Statut, type TonStatut } from './Statut';
import { useToast } from './Toasts';
import { Vide } from './Vide';
import { dateCourte, eur, eurExact, formaterJours } from '../format';
import { decalerMois } from '../../domain/calculs/periode';
import { dateDuJour, moisCourant, tvaDueNonPortee } from '../../state/selecteurs';
import { defaireTvaACharge } from '../../state/ecritures.tvaACharge';
import { partsDe } from '../../domain/calculs/tvaEnDedans';
import { detteDeRetard, redigerRelance } from '../../domain/calculs/relance';
import {
  type BrouillonDeFacture, libelleDeLaFacture, lignesDuBrouillon
} from '../../domain/calculs/brouillon';
import styles from './Facturier.module.css';
import { TableDesFactures } from './Facturier.table';
import { sousRouteDuBrouillon } from '../adresseBrouillon';
import { emiseParFreel, seCorrigeIci } from '../../domain/calculs/emission';
import type { LigneDuFacturier } from '../../state/selecteurs.lignes';
import type { ContexteDeFacture } from './Facturier.externe';
import { type NavigateurPieces, navigateurReel, ouvrirPiece } from '../../infra/justificatifs.ouverture';
import { PanneauEnvoi } from './Facturier.envoi';

/*
 * Les factures émises dans un autre logiciel ont leur liste de lignes et leurs
 * volets, chacun dans son paquet : avec FREEL, personne ne les télécharge, et
 * le facturier — déjà l'écran le plus consulté de la fin de mois — n'a pas à
 * les attendre.
 */
const LignesDuFacturier = lazy(() => import('./Facturier.externe')
  .then((m) => ({ default: m.LignesDuFacturier })));
const FormulaireEmission = lazy(() => import('./Facturier.enregistrement')
  .then((m) => ({ default: m.FormulaireEmission })));
const FormulaireCorrection = lazy(() => import('./Facturier.enregistrement')
  .then((m) => ({ default: m.FormulaireCorrection })));
const PanneauTvaACharge = lazy(() => import('./Facturier.tvaACharge')
  .then((m) => ({ default: m.PanneauTvaACharge })));

/**
 * Le facturier — toutes les factures, et ce qu'on peut en faire.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE QUI MANQUAIT, ET CE QUE ÇA COÛTAIT
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'écran Facturer ne savait qu'ÉMETTRE. Les factures déjà émises n'étaient
 * visibles que dans Argent, réparties entre deux listes — les encaissements au
 * livre, les factures en attente juste en dessous — et aucune des deux ne
 * portait d'action.
 *
 * Le magasin savait pourtant encaisser une recette depuis le début. Personne
 * ne l'appelait. Conséquence : une facture émise ne pouvait JAMAIS passer en
 * encaissée. Le chiffre d'affaires encaissé restait donc figé, les provisions
 * calculées dessus étaient fausses, et la trésorerie disponible avec elles.
 *
 * Un bouton manquant ne se voit pas dans une capture d'écran ; il se voit au
 * bout d'un mois, quand les chiffres ne ressemblent plus à rien.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * ENCAISSER N'EST PAS COCHER UNE CASE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La date ET le mode de règlement sont exigés ensemble : ce sont deux mentions
 * obligatoires du livre des recettes. L'ancienne application portait un champ
 * `status` qu'on passait à « payée » sans rien d'autre — le registre affichait
 * alors une facture réglée qu'aucune écriture ne prouvait.
 *
 * D'où le panneau plutôt qu'une case à cocher : il n'y a pas de geste en un
 * clic qui produise une écriture conforme.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE FACTURE PEUT AVOIR UNE PIÈCE, SANS QUE CE SOIT UNE OBLIGATION
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `infra/justificatifs.ts` ne savait rattacher une pièce qu'à une DÉPENSE :
 * une facture de vente établie hors de l'application, ou reprise de
 * l'ancienne version, n'avait strictement aucun moyen d'être jointe à sa
 * recette. Une facture émise ICI n'en a pas besoin — elle se reconstruit
 * depuis les faits — d'où le panneau « Pièce jointe », séparé du reste et dit
 * comme facultatif, plutôt qu'une mention qui laisserait croire au contraire.
 */

const TONS: Readonly<Record<StatutFacture, TonStatut>> = {
  brouillon: 'neutre',
  emise: 'attente',
  // « Envoyée » n'est pas « en attente » d'un geste de notre part : la balle
  // est chez le client. Le ton le dit.
  envoyee: 'attente',
  en_retard: 'retard',
  encaissee: 'ok',
  annulee: 'neutre',
  annulation: 'neutre'
};

/**
 * Combien de lignes on rend d'un coup.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE LISTE QU'ON NE PEUT PAS LIRE N'EST PAS UNE LISTE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Trois ans d'activité font plus de quatre cents factures. Les rendre toutes
 * produit sept mille nœuds et près de neuf cents millisecondes avant
 * l'affichage — mesuré, pas supposé (`verifier:vitesse`). Et personne ne lit
 * quatre cents lignes : on cherche celles qui ne sont pas payées, ou celle
 * d'un mois précis, et les filtres sont là pour ça.
 *
 * Les TOTAUX, eux, restent calculés sur l'ensemble. Un « reste à rentrer » qui
 * ne compterait que les lignes affichées serait faux — et faux dans le sens
 * rassurant, le pire.
 */
const LIGNES_PAR_PAGE = 50;

/** La facture encaissée, sans TVA à ta charge encore fixée, que l'adresse désigne. */
const recetteATaxer = (faits: { readonly recettes: readonly Recette[] }, id: string | null): Recette | null =>
  faits.recettes.find((r) => r.id === id && r.encaisseeLe !== null && r.tvaEnDedans == null) ?? null;

/** Les filtres proposés. « Tout » d'abord : c'est la vue par défaut. */
const FILTRES: readonly { readonly id: StatutFacture | 'tout'; readonly libelle: string }[] = [
  { id: 'tout', libelle: 'Tout' },
  { id: 'en_retard', libelle: 'En retard' },
  { id: 'emise', libelle: 'À encaisser' },
  { id: 'encaissee', libelle: 'Encaissées' },
  { id: 'brouillon', libelle: 'Brouillons' }
];

const stockageParDefaut = stockageIndexedDB();
const navigateurParDefaut = navigateurReel();

export function Facturier(
  {
    onNouvelle, onRevoir, onReprendre, stockage = stockageParDefaut, annee, mois, onMois,
    navigateurPieces = navigateurParDefaut, tvaAOuvrir = null
  }: {
    /** La facture dont ouvrir le panneau « TVA à ta charge » à l'arrivée (lot 69 bis). */
    readonly tvaAOuvrir?: string | null;
    readonly onNouvelle: () => void;
    /**
     * Rouvre un brouillon enregistré dans la rédaction, par son identifiant
     * (lot 29). Même règle que `onRevoir` : sans navigation, pas de bouton.
     */
    readonly onReprendre?: (id: string) => void;
    /**
     * Le mois partagé par les écrans, et de quoi le changer : c'est le mois dont
     * le brouillon propose la facture. `undefined` retombe sur un état local —
     * le cas des tests qui montent ce composant seul.
     */
    readonly mois?: Mois;
    readonly onMois?: (m: Mois) => void;
    /**
     * L'année du mois partagé par les écrans.
     *
     * `undefined` retombe sur l'année de l'horloge — le cas des tests qui
     * montent ce composant seul.
     */
    readonly annee?: number;
    /**
     * Rouvre une facture déjà émise, par son numéro.
     *
     * Optionnel : le facturier se monte aussi dans des tests qui ne veulent
     * pas de navigation. Sans lui, le bouton ne s'affiche pas — plutôt qu'un
     * bouton présent qui ne ferait rien, ce qui apprend à ne plus le
     * regarder.
     */
    readonly onRevoir?: (numero: string) => void;
    /** Le stockage des pièces. Injectable pour les tests, comme dans Achats. */
    readonly stockage?: StockageJustificatifs;
    /** Ce qui ouvre une pièce dans un onglet. Injectable : jsdom n'ouvre pas d'onglet. */
    readonly navigateurPieces?: NavigateurPieces;
  }
) {
  const faits = useFaits((e) => e.faits);
  const signaler = useToast();

  const [granularite, setGranularite] = useState<Granularite>('tout');
  const [decalage, setDecalage] = useState(0);
  const [filtre, setFiltre] = useState<StatutFacture | 'tout'>('tout');
  const [aEncaisser, setAEncaisser] = useState<FactureSuivie<Recette> | null>(null);
  const [aRelancer, setARelancer] = useState<FactureSuivie<Recette> | null>(null);
  const [aJustifier, setAJustifier] = useState<FactureSuivie<Recette> | null>(null);
  const [aEnvoyer, setAEnvoyer] = useState<FactureSuivie<Recette> | null>(null);
  const [refusEnvoi, setRefusEnvoi] = useState<string | null>(null);
  const [limite, setLimite] = useState(LIGNES_PAR_PAGE);
  const [refus, setRefus] = useState<string | null>(null);
  /** Le volet « Émise » d'une ligne d'un autre logiciel — ou d'une facture complémentaire, dite. */
  const [aEmettre, setAEmettre] = useState<{ readonly ligne: LigneDuFacturier; readonly complementaire: boolean } | null>(null);
  /** Le volet « Corriger » d'une facture recopiée, depuis sa ligne ou depuis « Sans mission ». */
  const [aCorriger, setACorriger] = useState<{ readonly facture: FactureSuivie<Recette>; readonly ligne: LigneDuFacturier | null } | null>(null);
  /** Le panneau « TVA à ta charge » (lot 69 bis). */
  const [aTaxer, setATaxer] = useState<Recette | null>(() => recetteATaxer(faits, tvaAOuvrir));
  // L'écran déjà ouvert suit l'adresse : un second lien du dossier ouvre sa
  // facture. Les faits sont lus à l'instant, pas suivis : une autre écriture,
  // l'adresse restant la même, ne doit pas rouvrir un panneau refermé.
  useEffect(() => {
    if (tvaAOuvrir !== null) setATaxer(recetteATaxer(useFaits.getState().faits, tvaAOuvrir));
  }, [tvaAOuvrir]);
  // Le prédicat commun du compteur, du dossier et de la provision : l'état
  // « Encaissée sans TVA » désigne exactement les mêmes factures.
  const tvaDue = useMemo(() => tvaDueNonPortee(faits), [faits]);
  const [moisLocal, setMoisLocal] = useState<Mois>(() => moisCourant());
  const moisPartage = mois ?? moisLocal;
  const changerMois = onMois ?? setMoisLocal;
  const externe = faits.entreprise.emissionFactures === 'externe';

  /*
   * L'ANNÉE CHOISIE EST L'ANCRE, PAS UN FILTRE DE PLUS.
   *
   * Le mois partagé dit QUELLE ANNÉE, la barre de période dit QUELLE FINESSE.
   * Les empiler en deux filtres successifs donnerait « le mois d'août, dans
   * l'année 2025 » alors qu'on regarde août 2026 — un ensemble vide présenté
   * comme un résultat. Voir `ancreDeLAnnee`.
   */
  const ancre = useMemo(() => ancreDeLAnnee(annee ?? new Date().getFullYear()), [annee]);
  const periode: Periode = useMemo(
    () => periodeCourante(granularite, ancre, decalage),
    [granularite, ancre, decalage]
  );
  const etat = useMemo(() => etatFacturier(faits, periode), [faits, periode]);

  const retenues = filtre === 'tout'
    ? etat.factures
    : etat.factures.filter((f) => f.statut === filtre);
  const visibles = retenues.slice(0, limite);
  const restantes = retenues.length - visibles.length;

  function encaisser(id: string, date: string, mode: ModeReglement): void {
    const motif = encaisserRecette(id, dateISO(date), mode);
    if (motif !== null) { setRefus(motif); return; }
    setAEncaisser(null);
    setRefus(null);
    // L'effet est invisible : la ligne quitte « à encaisser » pour rejoindre
    // le livre, dans un écran qu'on ne regarde pas.
    signaler('Règlement enregistré au livre des recettes.');
  }

  /**
   * Consigne la date d'envoi choisie — la première, ou sa correction.
   *
   * La date se propose (aujourd'hui) au lieu de s'imposer : voir
   * `PanneauEnvoi`. Le refus reste dans le panneau, à côté du champ à
   * corriger, plutôt que dans un message qui disparaît.
   */
  function envoyer(f: FactureSuivie<Recette>, date: string): void {
    const correction = f.recette.envoyeeLe != null;
    const motif = /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? marquerEnvoyee(f.recette.id, dateISO(date))
      : 'Indique le jour où la facture est partie.';
    if (motif !== null) { setRefusEnvoi(motif); return; }
    setAEnvoyer(null);
    setRefusEnvoi(null);
    signaler(`Facture ${f.recette.numero || 'sans numéro'} ${correction ? ': date d’envoi corrigée' : 'marquée envoyée'} au ${dateCourte(date)}.`);
  }

  /*
   * Ouvre la pièce, depuis le clic même : l'onglet s'ouvre avant toute attente,
   * sans quoi le navigateur le prendrait pour une fenêtre surgissante.
   */
  function ouvrir(idPiece: string): void {
    void ouvrirPiece(stockage, idPiece, navigateurPieces).then((motif) => { if (motif !== null) signaler(motif); });
  }

  function annuler(f: FactureSuivie<Recette>): void {
    const motif = annulerRecette(f.recette.id);
    signaler(motif ?? `Avoir émis pour la facture ${f.recette.numero || 'sans numéro'}.`);
  }

  function jeter(f: FactureSuivie<Recette>): void {
    const motif = supprimerBrouillon(f.recette.id);
    signaler(motif ?? (f.recette.numero === ''
      ? 'Brouillon supprimé.'
      : `Brouillon supprimé, son numéro ${f.recette.numero} est de nouveau libre.`));
  }

  /*
   * LA RANGÉE D'UNE FACTURE, UNE SEULE FOIS. La liste de FREEL et les lignes
   * d'un autre logiciel la rendent toutes deux : deux jeux de boutons pour une
   * même facture finiraient par ne plus faire la même chose. Seuls changent,
   * avec un autre logiciel, les mots — « Envoyée le… », « Encaissée le… » — et
   * « Corriger », que n'a pas une facture de la suite de FREEL.
   */
  /*
   * Ce qui ouvre « Corriger » sur une facture, ou `undefined` quand elle ne se
   * corrige pas ici. La rangée de la facture et l'écart de sa ligne le lisent
   * tous deux : deux règles finiraient par offrir le geste à des factures
   * différentes.
   */
  function ouvrirCorrection(f: FactureSuivie<Recette>, ligne: LigneDuFacturier | null): (() => void) | undefined {
    const corrigeable = externe && f.recette.emiseLe !== null && seCorrigeIci(f.recette)
      && f.statut !== 'annulee' && f.statut !== 'annulation';
    return corrigeable ? () => setACorriger({ facture: f, ligne }) : undefined;
  }

  function rendreFacture(f: FactureSuivie<Recette>, contexte: ContexteDeFacture | null = null, enTable = false) {
    return (
      <Ligne
        key={f.recette.id}
        facture={f}
        enTable={enTable}
        externe={externe}
        dansLaLigne={contexte?.ligne != null}
        auNomDe={contexte?.auNomDe ?? null}
        onEncaisser={() => { setRefus(null); setAEncaisser(f); }}
        onAnnuler={() => annuler(f)}
        onJeter={() => jeter(f)}
        onRelancer={() => setARelancer(f)}
        onEnvoyer={() => { setRefusEnvoi(null); setAEnvoyer(f); }}
        onRevoir={onRevoir === undefined || f.recette.numero === '' || !emiseParFreel(f.recette)
          ? undefined
          : () => onRevoir(f.recette.numero)}
        onReprendre={onReprendre === undefined ? undefined : () => onReprendre(f.recette.id)}
        onJustifier={() => setAJustifier(f)}
        onOuvrirPiece={f.recette.justificatifId == null
          ? undefined
          : () => ouvrir(f.recette.justificatifId as string)}
        onCorriger={ouvrirCorrection(f, contexte?.ligne ?? null)}
        tvaACharge={f.recette.tvaEnDedans != null ? 'fixee'
          : f.statut === 'encaissee' && tvaDue(f.recette) ? 'due' : null}
        onTvaACharge={() => setATaxer(f.recette)}
        onDefaireTva={() => {
          const motif = defaireTvaACharge(f.recette.id);
          signaler(motif ?? `TVA à ta charge défaite sur la facture ${f.recette.numero || 'sans numéro'}.`);
        }}
      />
    );
  }

  return (
    <>
      <BarrePeriode
        periode={periode}
        onGranularite={(g) => { setGranularite(g); setDecalage(0); setLimite(LIGNES_PAR_PAGE); }}
        onDecaler={(pas) => { setDecalage((d) => d + pas); setLimite(LIGNES_PAR_PAGE); }}
      />

      {/* Avec un autre logiciel, pas de brouillon du mois : ses lignes le
          remplacent, plus bas, toutes à la fois. */}
      {!externe && <BrouillonDuMois mois={moisPartage} onMois={changerMois} />}

      <div className={styles.grille}>
        <Chiffre libelle="À encaisser (HT)" valeur={eur(etat.resteARentrer)} />
        <Chiffre
          libelle="Dont en retard"
          valeur={eur(etat.enRetard)}
          ton={etat.enRetard > 0 ? 'alerte' : 'neutre'}
        />
        <Chiffre libelle="Encaissé sur la période (HT)" valeur={eur(etat.encaisse)} ton="accent" />
        {/*
          * LE TAUX RÉPOND À LA QUESTION QUE LES TROIS AUTRES POSENT.
          *
          * « 6 010 € en attente » ne dit pas si c'est beaucoup. Sur un
          * trimestre à 8 000 € facturés c'est une alerte ; sur un trimestre à
          * 60 000 € c'est la respiration normale d'un délai de paiement.
          *
          * Absent tant que rien n'est facturé sur la période : « 0 % de
          * recouvrement » décrirait un échec là où il n'y a eu aucune
          * tentative, et c'est le cas de tout trimestre qui commence.
          */}
        {etat.recouvrement.taux !== null && (
          <Chiffre
            libelle="Recouvrement"
            valeur={partEntiere(etat.recouvrement.taux)}
            ton={tonRecouvrement(etat.recouvrement.taux, etat.enRetard)}
            note={<NoteRecouvrement r={etat.recouvrement} />}
          />
        )}
      </div>

      {/* LA LISTE D'UN AUTRE LOGICIEL EST CELLE DE SES LIGNES (28/11) : plus de
          bouton qui recopie une facture sans ligne — la recette orpheline
          qu'il créait n'était rattachée à rien. */}
      {externe
        ? (
          <Suspense fallback={<p role="status" className={styles.aide}>Chargement…</p>}>
            <LignesDuFacturier periode={periode} parPage={LIGNES_PAR_PAGE} rendreFacture={rendreFacture}
              onEmettre={(ligne, complementaire) => setAEmettre({ ligne, complementaire })}
              ouvrirCorrection={ouvrirCorrection} />
          </Suspense>
        )
        : (
          <section className={styles.carte} aria-labelledby="titre-facturier">
            <header className={styles.entete}>
              <h2 id="titre-facturier" className={styles.titreCarte}>
                Factures
                <Info libelle="Quelle date range les factures">
                  Celle d’ÉMISSION — celle que porte le document, et celle qu’on a
                  en tête en cherchant «&nbsp;la facture de juin&nbsp;». Filtrer sur
                  l’encaissement ferait sortir de juin une facture émise en juin et
                  réglée en août, alors que c’est justement celle qu’on cherche
                  quand on relance. Les brouillons restent visibles quelle que soit
                  la période&nbsp;: un brouillon caché est un brouillon oublié, et
                  il retient un numéro.
                </Info>
              </h2>
              <button type="button" className={styles.actionPrincipale} onClick={onNouvelle}>
                Nouvelle facture
              </button>
            </header>

            <div className={styles.filtres} role="group" aria-label="Filtrer par état">
              {FILTRES.map((f) => {
                const n = f.id === 'tout' ? etat.factures.length : etat.parStatut[f.id];
                return (
                  <button
                    key={f.id}
                    type="button"
                    className={`${styles.filtre} ${filtre === f.id ? styles.filtreActif : ''}`}
                    aria-pressed={filtre === f.id}
                    onClick={() => { setFiltre(f.id); setLimite(LIGNES_PAR_PAGE); }}
                  >
                    {f.libelle}
                    <span className={styles.compteur}>{n}</span>
                  </button>
                );
              })}
            </div>

            {visibles.length === 0
              ? (
                /* Aucune action ici : « Nouvelle facture » est déjà dans l'en-tête
                   de la carte, à deux centimètres. Deux boutons identiques dans le
                   même cadre font hésiter sur ce qui les distingue. */
                <Vide
                  message={filtre === 'tout'
                    ? 'Aucune facture sur cette période. Émets-en une, ou élargis la période.'
                    : 'Aucune facture dans cet état sur cette période.'}
                />
              )
              : (
                <TableDesFactures>{visibles.map((f) => rendreFacture(f, null, true))}</TableDesFactures>
              )}

            {restantes > 0 && (
              <button
                type="button"
                className={styles.actionSecondaire}
                onClick={() => setLimite((n) => n + LIGNES_PAR_PAGE)}
              >
                Voir {Math.min(restantes, LIGNES_PAR_PAGE)} facture
                {Math.min(restantes, LIGNES_PAR_PAGE) > 1 ? 's' : ''} de plus
                {' '}({restantes} restante{restantes > 1 ? 's' : ''})
              </button>
            )}
          </section>
        )}

      <Sheet
        ouvert={aEncaisser !== null}
        titre="Enregistrer le règlement"
        onFermer={() => { setAEncaisser(null); setRefus(null); }}
      >
        {aEncaisser !== null && (
          <PanneauEncaissement
            facture={aEncaisser}
            refus={refus}
            modeParDefaut={dernierModeDeReglement(faits, aEncaisser.recette.clientNom)}
            onValider={(date, mode) => encaisser(aEncaisser.recette.id, date, mode)}
          />
        )}
      </Sheet>

      <Sheet
        ouvert={aEnvoyer !== null}
        titre={aEnvoyer?.recette.envoyeeLe != null ? 'Corriger la date d’envoi' : 'Marquer envoyée'}
        onFermer={() => { setAEnvoyer(null); setRefusEnvoi(null); }}
      >
        {aEnvoyer !== null && (
          <PanneauEnvoi facture={aEnvoyer} refus={refusEnvoi} onValider={(date) => envoyer(aEnvoyer, date)} />
        )}
      </Sheet>

      <Sheet
        ouvert={aEmettre !== null}
        titre={aEmettre?.complementaire === true ? 'Facture complémentaire' : 'Facture émise'}
        onFermer={() => setAEmettre(null)}
      >
        {aEmettre !== null && (
          <Suspense fallback={<p role="status" className={styles.aide}>Chargement…</p>}>
            <FormulaireEmission
              ligne={aEmettre.ligne}
              complementaire={aEmettre.complementaire}
              stockage={stockage}
              onFini={(message) => { setAEmettre(null); signaler(message); }}
            />
          </Suspense>
        )}
      </Sheet>

      <Sheet
        ouvert={aCorriger !== null}
        titre="Corriger la facture"
        onFermer={() => setACorriger(null)}
      >
        {aCorriger !== null && (
          <Suspense fallback={<p role="status" className={styles.aide}>Chargement…</p>}>
            <FormulaireCorrection
              facture={aCorriger.facture}
              ligne={aCorriger.ligne}
              onFini={(message) => { setACorriger(null); signaler(message); }}
            />
          </Suspense>
        )}
      </Sheet>

      <Sheet
        ouvert={aTaxer !== null}
        titre="TVA à ta charge"
        onFermer={() => setATaxer(null)}
      >
        {aTaxer !== null && (
          <Suspense fallback={<p role="status" className={styles.aide}>Chargement…</p>}>
            <PanneauTvaACharge
              recette={aTaxer}
              onFini={(message) => { setATaxer(null); if (message !== null) signaler(message); }}
            />
          </Suspense>
        )}
      </Sheet>

      <Sheet
        ouvert={aRelancer !== null}
        titre="Relancer"
        onFermer={() => setARelancer(null)}
      >
        {aRelancer !== null && (
          <PanneauRelance
            facture={aRelancer}
            onConsigner={() => {
              consignerRelance(aRelancer.recette.id, dateISO(dateDuJour()));
              signaler('Relance consignée.');
              setARelancer(null);
            }}
          />
        )}
      </Sheet>

      <Sheet
        ouvert={aJustifier !== null}
        titre="Pièce jointe"
        onFermer={() => setAJustifier(null)}
      >
        {aJustifier !== null && (
          <PanneauJustificatif
            /* La recette telle qu'elle est MAINTENANT, et non celle du clic :
               la pièce déposée dans ce panneau s'y rattache, et « Ouvrir la
               pièce » n'apparaissait qu'après l'avoir refermé puis rouvert. */
            facture={{
              ...aJustifier,
              recette: faits.recettes.find((r) => r.id === aJustifier.recette.id) ?? aJustifier.recette
            }}
            stockage={stockage}
            onAttacher={(idJustificatif) =>
              attacherJustificatifRecette(aJustifier.recette.id, idJustificatif)}
            onLien={(lien) => definirLienRecette(aJustifier.recette.id, lien)}
            onOuvrir={ouvrir}
          />
        )}
      </Sheet>
    </>
  );
}

function Ligne(
  {
    facture, onEncaisser, onAnnuler, onJeter, onRelancer, onEnvoyer, onJustifier, onRevoir, onReprendre,
    onOuvrirPiece, onCorriger, tvaACharge = null, onTvaACharge, onDefaireTva, externe = false, dansLaLigne = false, auNomDe = null, enTable = false
  }: {
    readonly facture: FactureSuivie<Recette>;
    /**
     * Une rangée de la table des factures, et non une ligne de liste. Sous une
     * ligne de mission, la facture reste un élément de liste : elle n'a qu'un
     * numéro à dire, et des colonnes vides n'y aligneraient rien.
     */
    readonly enTable?: boolean;
    /** Les mots d'un autre logiciel : « Envoyée le… », « Encaissée le… », « Joindre le PDF ». */
    readonly externe?: boolean;
    /**
     * Rendue sous la ligne qu'elle couvre : la ligne porte déjà le nom que FREEL
     * gère, la facture ne répète que son numéro. Son libellé — « Prestation »
     * d'une reprise — ferait lire deux noms pour une seule facture.
     */
    readonly dansLaLigne?: boolean;
    /** Le nom que porte la facture, quand ce n'est pas celui du payeur de sa ligne. */
    readonly auNomDe?: string | null;
    /** `undefined` quand la facture ne se corrige pas ici. Voir `seCorrigeIci`. */
    readonly onCorriger?: (() => void) | undefined;
    readonly onEncaisser: () => void;
    readonly onAnnuler: () => void;
    readonly onJeter: () => void;
    readonly onRelancer: () => void;
    readonly onEnvoyer: () => void;
    /** `undefined` quand le facturier est monté sans navigation. */
    readonly onRevoir?: (() => void) | undefined;
    readonly onReprendre?: (() => void) | undefined;
    readonly onJustifier: () => void;
    /** `undefined` quand aucune pièce n'est jointe : rien à ouvrir. */
    readonly onOuvrirPiece?: (() => void) | undefined;
    /**
     * La TVA à ta charge (lot 69 bis) : `due` sur une prestation d'après le
     * passage encaissée sans TVA, `fixee` une fois le geste fait.
     */
    readonly tvaACharge?: 'due' | 'fixee' | null;
    readonly onTvaACharge?: () => void;
    readonly onDefaireTva?: () => void;
  }
) {
  const { recette: r, statut, echeanceLe, joursDeRetard } = facture;
  // « Encaissée » n'appelait rien ; sans TVA après le passage, elle appelle
  // le geste — une seule action visible, comme les autres états.
  const due = tvaACharge === 'due';
  const etat = due
    ? <Statut libelle="Encaissée sans TVA" ton="attente" signe="◇" />
    : <Statut libelle={LIBELLE_STATUT[statut]} ton={TONS[statut]} signe={statut === 'envoyee' ? '→' : undefined} />;
  const designation = `${r.numero || 'sans numéro'}, ${r.clientNom || 'client non renseigné'}`;
  const [detailOuvert, setDetailOuvert] = useState(false);
  const idDetail = useId();
  /* L'action que l'état appelle, et laquelle seule reste visible. Une facture
     « émise » n'est pas encore partie : la marquer envoyée précède le règlement. */
  const principale = statut === 'brouillon' && onReprendre !== undefined
    ? (
      <button type="button" className={styles.actionPrincipaleLigne} onClick={onReprendre}>
        Reprendre le brouillon
      </button>
    )
    : statut === 'emise'
      ? (
        <button type="button" className={styles.actionPrincipaleLigne} onClick={onEnvoyer}>
          {externe ? 'Envoyée le…' : 'Marquer envoyée'}
        </button>
      )
      : statut === 'envoyee'
        ? (
          <button type="button" className={styles.actionPrincipaleLigne} onClick={onEncaisser}>
            {externe ? 'Encaissée le…' : 'Enregistrer le règlement'}
          </button>
        )
        : statut === 'en_retard'
          ? (
            <button type="button" className={styles.actionPrincipaleLigne} onClick={onRelancer}>
              Relancer
            </button>
          )
          : due && onTvaACharge !== undefined
            ? (
              <button type="button" className={styles.actionPrincipaleLigne} onClick={onTvaACharge}>
                TVA à ta charge
              </button>
            )
            : null;

  const boutonPlus = (
    <button
      type="button"
      className={styles.plus}
      aria-expanded={detailOuvert}
      aria-controls={idDetail}
      aria-label={`${detailOuvert ? 'Masquer' : 'Voir'} les autres gestes de la facture ${r.numero || 'sans numéro'}`}
      onClick={() => setDetailOuvert((o) => !o)}
    >
      <span aria-hidden="true">{detailOuvert ? '⌃' : '⌄'}</span>
    </button>
  );
  const parts = tvaACharge === 'fixee' ? partsDe(r) : null;
  const detail = (
    <>
          {/* Le reçu et la TVA se lisent ici : la ligne montre le hors-taxes.
              Au centime, comme le volet qui l'a fixée : « 867 € » ici contre
              « 866,67 € » au volet faisait deux montants (contrôle du lot 30). */}
          {parts !== null && r.tvaEnDedans != null && (
            <span className={styles.sousLigne}>
              Reçu <Montant>{eurExact(r.montant)}</Montant> · dont TVA à ta charge <Montant>{eurExact(parts.tva ?? 0)}</Montant>
              {' '}(fixée le {dateCourte(r.tvaEnDedans.le)})
            </span>
          )}
          {/* LE CHEMIN DE RETOUR : le document n'existait qu'à l'instant de
              l'émission ; sans ce geste, plus moyen de le renvoyer à un client
              qui dit ne pas l'avoir reçu — la réponse la plus courante à une
              relance. Un brouillon n'a pas encore de document. */}
          {onRevoir !== undefined && statut !== 'brouillon' && (
            <button type="button" className={styles.actionLigne} onClick={onRevoir}>
              Revoir la facture
            </button>
          )}
          {/* « Émise » : marquer envoyée est l'action principale, déjà visible.
              Le geste manquant d'avant : une facture pouvait être réglée sans
              jamais être « partie », et on relançait des clients qui n'avaient
              rien reçu. */}
          {statut === 'en_retard' && r.envoyeeLe == null && (
            <button type="button" className={styles.actionLigne} onClick={onEnvoyer}>
              {externe ? 'Envoyée le…' : 'Marquer envoyée'}
            </button>
          )}
          {/* Partie, elle se corrige tant qu'elle attend son règlement : c'est
              la date que relit la relance. */}
          {(statut === 'envoyee' || (statut === 'en_retard' && r.envoyeeLe != null)) && (
            <button type="button" className={styles.actionSecondaire} onClick={onEnvoyer}>
              Corriger la date d’envoi
            </button>
          )}
          {/* « Envoyée » : c'est l'action principale, déjà visible. */}
          {(statut === 'emise' || statut === 'en_retard') && (
            <button type="button" className={styles.actionLigne} onClick={onEncaisser}>
              {externe ? 'Encaissée le…' : 'Enregistrer le règlement'}
            </button>
          )}
          {/* Au deuxième rang, comme la planche `tva-a-ta-charge` : le geste
              qu'on vient de faire se défait à côté de l'action principale, pas
              après la pièce jointe (contrôle du lot 30). */}
          {tvaACharge === 'fixee' && onDefaireTva !== undefined && (
            <button type="button" className={styles.actionSecondaire} onClick={onDefaireTva}>
              Défaire la TVA à ta charge
            </button>
          )}
          {/* Une facture émise ne se supprime pas : elle a circulé, et retirer
              son numéro laisserait un trou que le contrôle lit comme une
              facture escamotée. Elle s'annule par un avoir — confirmé, car rien
              ne le défait. */}
          {(statut === 'emise' || statut === 'envoyee' || statut === 'en_retard' || statut === 'encaissee') && (
            <ConfirmationSurPlace
              libelle="Annuler par un avoir"
              precision={designation}
              classeDeclencheur={styles.actionSecondaire}
              consequence={<ConsequenceAvoir recette={r} aujourdhui={dateDuJour()} />}
              libelleConfirmer="Émettre l’avoir"
              libelleGarder="Garder la facture"
              onConfirmer={onAnnuler}
            />
          )}
          {statut === 'brouillon' && (
            <ConfirmationSurPlace
              libelle="Supprimer le brouillon"
              precision={designation}
              classeDeclencheur={styles.actionSecondaire}
              consequence={(
                <>
                  Le brouillon de <Montant>{eur(r.montant)}</Montant> pour
                  {' '}{r.clientNom || 'un client non renseigné'} disparaît
                  {r.numero !== '' && <>&nbsp;; son numéro {r.numero} redevient libre</>}.
                </>
              )}
              libelleConfirmer="Supprimer le brouillon"
              onConfirmer={onJeter}
            />
          )}
          {/* La pièce se LIT d'ici : pour une facture de Tiime, c'est le seul
              document que FREEL en garde. Disponible quel que soit le statut. */}
          {onOuvrirPiece !== undefined && (
            <button type="button" className={styles.actionLigne} onClick={onOuvrirPiece}>
              Ouvrir la pièce
            </button>
          )}
          <button type="button" className={styles.actionSecondaire} onClick={onJustifier}>
            {externe
              ? (r.justificatifId != null ? 'Remplacer le PDF' : 'Joindre le PDF')
              : (r.justificatifId != null ? 'Pièce jointe' : 'Joindre une pièce')}
          </button>
          {/* FREEL n'est que le miroir de l'autre logiciel : une reprise au
              numéro approximatif se corrige pour dire ce que porte le
              document réel. */}
          {onCorriger !== undefined && (
            <button type="button" className={styles.actionSecondaire} onClick={onCorriger}>
              Corriger
            </button>
          )}
    </>
  );

  if (enTable) {
    return (
      <>
        <tr role="row" className={styles.rangee}>
          <td role="cell" className={styles.colFacture}>
            <span className={styles.ligneLibelle}>{r.libelle || 'Sans désignation'}</span>
            <span className={styles.sousLigne}>
              <span>{r.numero || 'Sans numéro'}</span>
              {/* Dit, parce que c'est ce qui explique l'absence de « Revoir la
                  facture » : son document est celui de l'autre logiciel. */}
              {!emiseParFreel(r) && <> · émise dans ton logiciel</>}
            </span>
          </td>
          <td role="cell" className={styles.colClient}>{r.clientNom || 'Client non renseigné'}</td>
          <td role="cell" className={styles.colDate}>
            {r.emiseLe === null ? '—' : <><span className={styles.horsEcranEtroit}>émise le </span>{dateCourte(r.emiseLe)}</>}
          </td>
          <td role="cell" className={styles.colDate}>
            {echeanceLe === null || statut === 'brouillon'
              ? '—'
              : <><span className={styles.horsEcranEtroit}>échéance </span>{dateCourte(echeanceLe)}</>}
          </td>
          <td role="cell" className={`${styles.colNombre} ${styles.colMontant}`}><MontantsDeLigne recette={r} /></td>
          <td role="cell" className={styles.colEtat}>
            {etat}
            {/* Sous l'état, ce qui le date. L'envoi ne se dit que s'il diffère
                de l'émission : c'est cet écart qui explique un client qui n'a
                rien reçu, et le même jour redit deux fois ne l'éclaire pas.
                SAUF EN RETARD : « Relancer » y est l'action visible, et une
                facture jamais partie ressemblait alors trait pour trait à une
                facture envoyée le jour même — on relançait un client qui
                n'avait rien reçu. */}
            {statut === 'en_retard' && (
              <span className={`${styles.sousLigne} ${styles.retard}`}>
                {joursDeRetard} jour{joursDeRetard > 1 ? 's' : ''} de retard
              </span>
            )}
            {statut === 'en_retard' && (
              <span className={styles.sousLigne}>
                {r.envoyeeLe == null ? 'jamais marquée envoyée' : `envoyée le ${dateCourte(r.envoyeeLe)}`}
              </span>
            )}
            {statut !== 'encaissee' && statut !== 'en_retard' && r.envoyeeLe != null && r.envoyeeLe !== r.emiseLe && (
              <span className={styles.sousLigne}>envoyée le {dateCourte(r.envoyeeLe)}</span>
            )}
            {r.encaisseeLe !== null && (
              <span className={styles.sousLigne}>réglée le {dateCourte(r.encaisseeLe)}</span>
            )}
          </td>
          <td role="cell" className={styles.colAction}>
            <span className={styles.ligneActions}>{principale}{boutonPlus}</span>
          </td>
        </tr>
        {detailOuvert && (
          <tr role="row" className={styles.rangeeDetail}>
            <td role="cell" colSpan={7}>
              <span id={idDetail} className={styles.detailLigne}>{detail}</span>
            </td>
          </tr>
        )}
      </>
    );
  }

  return (
    <li className={dansLaLigne ? styles.factureDeLaLigne : styles.ligne}>
      <span className={styles.ligneTitre}>
        <span className={styles.ligneLibelle}>
          {dansLaLigne ? `Facture ${r.numero || 'sans numéro'}` : (r.libelle || 'Sans désignation')}
        </span>
        <MontantsDeLigne recette={r} />
      </span>

      <span className={styles.ligneMeta}>
        {etat}
        {/* Sous sa ligne, le payeur est déjà dit : la facture ne dit son nom que
            s'il diffère — une reprise au nom du client final, sur la ligne de
            l'intermédiaire qui paie. */}
        {!dansLaLigne && (
          <>
            <span>{r.clientNom || 'Client non renseigné'}</span>
            <span aria-hidden="true">·</span>
            <span>{r.numero || 'Sans numéro'}</span>
          </>
        )}
        {dansLaLigne && auNomDe !== null && <span>au nom de {auNomDe}</span>}
        {/* Dit, parce que c'est ce qui explique l'absence de « Revoir la
            facture » : son document est celui de l'autre logiciel. */}
        {!emiseParFreel(r) && (
          <>
            <span aria-hidden="true">·</span>
            <span>émise dans ton logiciel</span>
          </>
        )}
        {r.emiseLe !== null && (
          <>
            <span aria-hidden="true">·</span>
            <span>émise le {dateCourte(r.emiseLe)}</span>
          </>
        )}
        {/* La date d'envoi se lit à côté de celle d'émission : c'est l'écart
            entre les deux qui explique un client qui n'a rien reçu. */}
        {r.envoyeeLe != null && (
          <>
            <span aria-hidden="true">·</span>
            <span>envoyée le {dateCourte(r.envoyeeLe)}</span>
          </>
        )}
        {r.encaisseeLe !== null && (
          <>
            <span aria-hidden="true">·</span>
            <span>réglée le {dateCourte(r.encaisseeLe)}</span>
          </>
        )}
        {statut === 'en_retard' && echeanceLe !== null && (
          <>
            <span aria-hidden="true">·</span>
            {/* Le nombre de jours, pas seulement l'étiquette : « en retard »
                se relativise, « 43 jours » se relance. */}
            <span className={styles.retard}>
              {joursDeRetard} jour{joursDeRetard > 1 ? 's' : ''} de retard
            </span>
          </>
        )}
        {(statut === 'emise' || statut === 'envoyee') && echeanceLe !== null && (
          <>
            <span aria-hidden="true">·</span>
            <span>échéance {dateCourte(echeanceLe)}</span>
          </>
        )}
      </span>

      {/* UNE ACTION VISIBLE PAR LIGNE, celle que l'état appelle (lot 55, maquette
          factures-liste) : douze factures portaient soixante boutons, et l'œil ne
          savait plus où était l'action utile. Le reste est dans le détail, au clic.
          Brouillon → reprendre ; émise → la marquer envoyée ; envoyée → enregistrer
          le règlement ; en retard → relancer ; encaissée ou annulée → aucune. */}
      <span className={styles.ligneActions}>
        {principale}
        {boutonPlus}
      </span>
      {detailOuvert && <span id={idDetail} className={styles.detailLigne}>{detail}</span>}
    </li>
  );
}

function PanneauEncaissement(
  { facture, refus, modeParDefaut, onValider }: {
    readonly facture: FactureSuivie<Recette>;
    readonly refus: string | null;
    readonly modeParDefaut: ModeReglement;
    readonly onValider: (date: string, mode: ModeReglement) => void;
  }
) {
  return (
    <div className={styles.panneau}>
      <p className={styles.rappel}>
        {facture.recette.numero || 'Sans numéro'} — {facture.recette.clientNom || 'client non renseigné'}
        <strong className={styles.rappelMontant}>
          <MontantsEnClair recette={facture.recette} />
        </strong>
      </p>

      {/* Le même formulaire que le panneau « Encaissements » du Pilote : voir
          l'en-tête de `FormulaireEncaissement`. */}
      <FormulaireEncaissement
        avecAides
        modeParDefaut={modeParDefaut}
        refus={refus}
        libelleValider="Porter au livre des recettes"
        onValider={onValider}
      />
    </div>
  );
}

/** Ce que le dépôt d'une pièce a donné. Affiché tel quel, succès comme refus. */
type RetourJustificatif = { readonly ton: 'succes' | 'echec'; readonly texte: string } | null;

/**
 * Le panneau de pièce jointe d'une recette.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * FACULTATIF, ET DIT COMME TEL
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Contrairement à Achats, où l'absence de pièce coûte une TVA non
 * récupérable, aucun calcul de ce panneau ne dépend de la présence d'une
 * pièce : une facture émise par l'application se reconstruit déjà entière
 * depuis ses faits. Sans le dire, l'écran laisserait croire à une obligation
 * qui n'existe pas ici — c'est le cas contraire de celui d'Achats, mais la
 * même exigence de ne rien laisser deviner.
 *
 * Le geste — déposer, remplacer, vérifier l'intégrité, détacher — est
 * délibérément le même qu'en Achats : c'est la même pièce, au même sens
 * probant, seule la nature du fait change.
 */
function PanneauJustificatif(
  { facture, stockage, onAttacher, onLien, onOuvrir }: {
    readonly facture: FactureSuivie<Recette>;
    readonly stockage: StockageJustificatifs;
    readonly onAttacher: (idJustificatif: string | null) => void;
    readonly onLien: (lien: string | null) => void;
    readonly onOuvrir: (idJustificatif: string) => void;
  }
) {
  const { recette } = facture;
  // `?? null` et non `=== null` : une recette antérieure au schéma 16 ne
  // porte pas le champ du tout (`undefined`), et le confondre avec « une
  // pièce existe » afficherait un faux positif sur tout compte repris.
  const justificatifId = recette.justificatifId ?? null;
  const [retour, setRetour] = useState<RetourJustificatif>(null);
  const [enCours, setEnCours] = useState(false);
  const idChamp = useId();

  async function deposer(fichier: File): Promise<void> {
    setEnCours(true);
    setRetour(null);
    try {
      const resultat = await deposerJustificatif(
        stockage,
        { nom: fichier.name, typeMime: fichier.type, contenu: fichier },
        { nature: 'recette', id: recette.id }
      );
      if (resultat.statut === 'refuse') {
        setRetour({ ton: 'echec', texte: resultat.motif });
        return;
      }
      onAttacher(resultat.meta.id);
      setRetour({ ton: 'succes', texte: resumerPieceRecette(resultat.meta) });
    } catch {
      // Un stockage indisponible ne doit pas laisser croire que la pièce est
      // conservée : l'utilisateur doit pouvoir réessayer en connaissance de
      // cause, pas découvrir l'absence de pièce au moment d'un contrôle.
      setRetour({
        ton: 'echec',
        texte: 'La pièce n’a pas pu être conservée. Rien n’a été enregistré.'
      });
    } finally {
      setEnCours(false);
    }
  }

  async function verifier(): Promise<void> {
    if (justificatifId === null) return;
    setEnCours(true);
    try {
      const verdict = await verifierIntegrite(stockage, justificatifId);
      setRetour(verdict.intacte
        ? { ton: 'succes', texte: 'La pièce est intacte depuis son dépôt.' }
        : { ton: 'echec', texte: verdict.motif ?? 'Vérification impossible.' });
    } catch {
      setRetour({ ton: 'echec', texte: 'La pièce n’a pas pu être relue.' });
    } finally {
      setEnCours(false);
    }
  }

  return (
    <div className={styles.panneau}>
      <p className={styles.rappel}>
        {recette.numero || 'Sans numéro'} — {recette.clientNom || 'client non renseigné'}
      </p>

      {/* Les deux cas ne disent pas la même chose : une facture de FREEL se
          reconstruit, une facture de Tiime n'existe ici que par sa pièce. Le
          même texte pour les deux laisserait croire la seconde facultative au
          même titre. */}
      <p className={styles.aide}>
        {emiseParFreel(recette)
          ? <>Une facture émise dans l’application n’a besoin d’aucune pièce
            jointe&nbsp;: elle se reconstruit depuis les faits. Cette pièce sert
            aux factures établies AILLEURS, ou reprises de l’ancienne version — la
            joindre est ce qui leur donne une valeur probante en contrôle.</>
          : <>Cette facture a été émise dans ton logiciel&nbsp;: FREEL n’en a pas le
            document, et sa pièce est la seule copie qu’il en garde. La joindre est
            ce qui lui donne une valeur probante en contrôle.</>}
      </p>

      {justificatifId === null
        ? <p className={styles.verdict}>Aucune pièce conservée.</p>
        : <p className={styles.verdictAccent}>Une pièce est conservée.</p>}
      {/* Une phrase, pas un mur : la pièce n'existe que dans ce navigateur
          tant que les justificatifs ne suivent pas le compte (lot 40). Un
          autre appareil relié verra la facture, pas son PDF. */}
      <p className={styles.aide}>
        Elle vit sur cet appareil&nbsp;: les pièces ne suivent pas encore ton
        compte — l’archive complète, dans Réglages › Données, les emporte.
      </p>

      <label className={styles.champFichier} htmlFor={`${idChamp}-fichier`}>
        {justificatifId === null ? 'Déposer une pièce' : 'Remplacer la pièce'}
      </label>
      <input
        id={`${idChamp}-fichier`}
        type="file"
        accept="application/pdf,image/jpeg,image/png,image/heic,image/webp"
        disabled={enCours}
        onChange={(e) => {
          const fichier = e.target.files?.[0];
          if (fichier) void deposer(fichier);
        }}
      />

      {justificatifId !== null && (
        <div className={styles.ligneActions}>
          <button type="button" className={styles.actionLigne} disabled={enCours}
            onClick={() => onOuvrir(justificatifId)}>
            Ouvrir la pièce
          </button>
          <button
            type="button"
            className={styles.actionSecondaire}
            disabled={enCours}
            onClick={() => void verifier()}
          >
            Vérifier l’intégrité
          </button>
          <ConfirmationSurPlace
            libelle="Détacher"
            precision="la pièce de cette facture"
            classeDeclencheur={styles.actionSecondaire}
            consequence={(
              <>
                La pièce ne sera plus rattachée à la facture
                {' '}{facture.recette.numero || 'sans numéro'}. Le fichier reste dans
                l’archive des justificatifs, parmi les pièces sans fait&nbsp;; pour
                le rattacher, il faudra le redéposer.
              </>
            )}
            libelleConfirmer="Détacher la pièce"
            desactive={enCours}
            onConfirmer={() => { onAttacher(null); setRetour(null); }}
          />
        </div>
      )}

      {retour !== null && (
        <p
          role="status"
          className={retour.ton === 'succes' ? styles.verdictAccent : styles.verdictDanger}
        >
          {retour.texte}
        </p>
      )}

      <LienPiece lien={lienDe(recette)} onEnregistrer={onLien} />
    </div>
  );
}

function resumerPieceRecette(meta: MetaJustificatif): string {
  const ko = Math.max(1, Math.round(meta.taille / 1024));
  return `Pièce conservée : ${meta.nomFichier} (${ko} Ko), empreinte ${meta.empreinte.slice(0, 12)}…`;
}

function Chiffre(
  { libelle, valeur, ton = 'neutre', note }: {
    readonly libelle: string;
    readonly valeur: string;
    readonly ton?: 'neutre' | 'accent' | 'alerte';
    /**
     * Ce que le chiffre recouvre, sous lui.
     *
     * Un pourcentage sans son assiette ne se vérifie contre rien : « 98 % »
     * peut porter sur deux factures comme sur quarante, et ce n'est pas la
     * même nouvelle.
     *
     * `ReactNode` et non `string` : la note porte des SOMMES, et une somme
     * doit passer par `Montant` sous peine de rester lisible en mode
     * confidentiel — la vérification automatisée l'a attrapée sur la première
     * version. Le reste de la phrase, lui, n'est pas masqué : c'est justement
     * ce qui permet de savoir ce qu'on lit quand les montants sont couverts.
     */
    readonly note?: ReactNode;
  }
) {
  return (
    <div className={`${styles.tuile} ${styles[ton]}`}>
      <span className={styles.tuileLibelle}>{libelle}</span>
      <strong className={styles.tuileValeur}><Montant>{valeur}</Montant></strong>
      {note !== undefined && <span className={styles.tuileNote}>{note}</span>}
    </div>
  );
}

/**
 * Ce que la tuile de recouvrement écrit sous son pourcentage.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * L'ASSIETTE D'ABORD, LE DÉLAI ENSUITE, L'ANOMALIE SEULEMENT SI ELLE EXISTE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « 98 % » ne dit pas s'il porte sur deux factures ou sur quarante. La note
 * donne donc les deux montants, puis le délai habituel — la MÉDIANE, parce que
 * c'est ce qu'on attend la prochaine fois.
 *
 * La moyenne n'apparaît que lorsqu'elle s'écarte franchement de la médiane :
 * c'est le seul moment où elle apprend quelque chose, et ce qu'elle apprend
 * alors n'est pas un délai, c'est qu'UN dossier traîne. L'afficher toujours en
 * ferait un second délai concurrent dont on ne saurait lequel croire.
 */
/**
 * La teinte du taux, et ce qui la commande vraiment.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * C'EST LE RETARD QUI ALARME, PAS LE TAUX
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Une première version passait au rouge sous 70 %. Le contrôle visuel l'a
 * montrée rouge à 68 % sur un dossier où la tuile voisine annonçait « dont en
 * retard : 0 € » — deux tuiles côte à côte disant le contraire l'une de
 * l'autre.
 *
 * Elles ne se contredisaient pas vraiment : un taux bas SANS retard ne dit pas
 * que l'argent ne rentre pas, il dit qu'on vient de facturer. C'est même l'état
 * normal d'un trimestre qui se termine sur une grosse facture émise le 30, et
 * l'alarmer reviendrait à crier au loup une fois par trimestre — après quoi
 * personne ne regarde plus la tuile.
 *
 * Le rouge est donc réservé à ce qui est RÉELLEMENT en retard. Le vert reste
 * au taux : au-dessus de 90 %, l'encaissement suit la facturation, et c'est
 * une bonne nouvelle qui mérite d'être vue.
 */
function tonRecouvrement(taux: number, enRetard: Euros): 'neutre' | 'accent' | 'alerte' {
  if (enRetard > 0) return 'alerte';
  return taux >= 0.9 ? 'accent' : 'neutre';
}

/**
 * Une part, en pourcentage entier.
 *
 * `pct` — le formateur partagé — garde une à deux décimales, ce qu'il faut
 * pour un taux de cotisations où 2,2 % et 2 % ne sont pas la même chose. Sur
 * un taux de recouvrement, la décimale est du bruit : le contrôle visuel a
 * donné « 68,32 % », qui se lit moins vite que « 68 % » et ne dit rien de
 * plus. C'est l'arrondi qu'emploient déjà l'occupation et les jauges.
 */
const partEntiere = (r: number): string => `${Math.round(r * 100)} %`;

function NoteRecouvrement({ r }: { readonly r: Recouvrement }) {
  // Un tiers d'écart : en deçà, la moyenne et la médiane racontent la même
  // histoire et la répéter encombre. Au-delà, l'écart EST l'information.
  const traine = r.delaiMoyen !== null
    && r.delaiMedian !== null
    && r.delaiMedian > 0
    && r.delaiMoyen > r.delaiMedian * 1.3;

  return (
    <>
      <Montant>{eur(r.encaisse)}</Montant> rentrés sur{' '}
      <Montant>{eur(r.facture)}</Montant>
      {r.delaiMedian === null
        ? ' · aucun règlement daté'
        : ` · règlement à ${r.delaiMedian} j en médiane`}
      {traine && `, ${r.delaiMoyen} j de moyenne — un dossier traîne`}
    </>
  );
}

/**
 * Le panneau de relance.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * L'APPLICATION RÉDIGE, ELLE N'ENVOIE PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Elle n'a aucun service d'expédition, et un envoi qu'elle ne saurait ni tracer
 * ni prouver ne vaudrait rien le jour où il faudrait démontrer qu'on a relancé.
 * Le texte se copie, part de la messagerie de l'utilisateur, et c'est LUI qui
 * consigne l'avoir envoyé.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE TAUX SE SAISIT, IL NE SE DEVINE PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le taux de pénalité est celui des conditions de vente. À défaut, le code
 * retient le taux BCE majoré de dix points, avec un plancher à trois fois
 * l'intérêt légal — deux valeurs semestrielles qu'aucune source automatisable
 * ne fournit. Sans lui, la relance RÉSERVE les pénalités au lieu de les
 * chiffrer : réclamer un montant calculé sur un taux supposé fragiliserait
 * précisément le document qu'on cherche à rendre solide.
 *
 * L'indemnité forfaitaire de 40 €, elle, est certaine, datée et sourcée : elle
 * s'affiche toujours.
 */
function PanneauRelance(
  { facture, onConsigner }: {
    readonly facture: FactureSuivie<Recette>;
    readonly onConsigner: () => void;
  }
) {
  const [tauxSaisi, setTauxSaisi] = useState('');
  const [copie, setCopie] = useState(false);
  const id = useId();

  const taux = tauxSaisi.trim() === '' ? null : Number(tauxSaisi.replace(',', '.'));
  const tauxValide = taux !== null && Number.isFinite(taux) && taux >= 0 ? taux / 100 : null;

  const relancesFaites = facture.recette.relancesLe?.length ?? 0;
  const echeance = facture.echeanceLe;

  // Sans échéance, il n'y a pas de retard à calculer — et le bouton « Relancer »
  // n'apparaît que sur une facture en retard, qui en a donc une.
  if (echeance === null) return <p>Cette facture n’a pas d’échéance.</p>;

  const dette = detteDeRetard(
    facture.recette.montant, echeance, dateISO(dateDuJour()), tauxValide
  );
  const brouillon = redigerRelance({
    numero: facture.recette.numero,
    montant: facture.recette.montant,
    echeanceLe: echeance,
    dette,
    relancesFaites
  });

  return (
    <div className={styles.relance}>
      <p className={styles.relanceEtat}>
        {relancesFaites === 0
          ? 'Jamais relancée.'
          : `${relancesFaites} relance${relancesFaites > 1 ? 's' : ''} — la dernière le `
            + `${dateCourte(facture.recette.relancesLe?.[relancesFaites - 1] ?? null)}.`}
        {' '}{dette.joursDeRetard} jour{dette.joursDeRetard > 1 ? 's' : ''} de retard.
      </p>

      <dl className={styles.relanceDus}>
        <div className={styles.ligne}>
          <dt>
            Indemnité forfaitaire
            <Info libelle="Ce qu’est l’indemnité forfaitaire">
              Due de plein droit entre professionnels, par facture en retard, quels
              que soient la durée du retard et le montant (article L441-10 du code
              de commerce). Elle n’a pas à être réclamée en justice, mais elle
              n’est exigible que si la facture l’annonce&nbsp;— ce que fait le
              document émis ici.
            </Info>
          </dt>
          <dd><Montant>{eur(dette.indemniteForfaitaire)}</Montant></dd>
        </div>
        <div className={styles.ligne}>
          <dt>Pénalités de retard</dt>
          <dd>
            {dette.penalites === null
              ? <span className={styles.relanceInconnu}>taux non renseigné</span>
              : <Montant>{eur(dette.penalites)}</Montant>}
          </dd>
        </div>
      </dl>

      <label className={styles.champ} htmlFor={`${id}-taux`}>
        <span className={styles.libelle}>Taux de pénalité de tes conditions de vente (%)</span>
        <input
          id={`${id}-taux`}
          type="text"
          inputMode="decimal"
          className={styles.saisie}
          value={tauxSaisi}
          onChange={(e) => setTauxSaisi(e.target.value)}
          placeholder="Laisser vide si tu ne le connais pas"
        />
      </label>

      <p className={styles.libelle}>Objet</p>
      <p className={styles.relanceObjet}>{brouillon.objet}</p>

      <p className={styles.libelle}>Message</p>
      <textarea className={styles.relanceCorps} readOnly value={brouillon.corps} rows={12} />

      <div className={styles.relanceActions}>
        <button
          type="button"
          className={styles.actionSecondaire}
          onClick={() => {
            // `clipboard` peut être absent ou refusé : la sélection manuelle
            // reste toujours possible, le texte est à l'écran.
            void navigator.clipboard?.writeText(brouillon.corps)
              .then(() => setCopie(true))
              .catch(() => setCopie(false));
          }}
        >
          {copie ? 'Copié' : 'Copier le message'}
        </button>
        {/* Consigner est un geste SÉPARÉ de la copie : on copie souvent pour
            relire, on ne relance qu'une fois. Les confondre ferait passer au
            ton suivant sans qu'un message soit parti. */}
        <button type="button" className={styles.actionLigne} onClick={onConsigner}>
          J’ai envoyé cette relance
        </button>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────────────────
   La facture du mois, avant qu'elle existe
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Le brouillon de la facture du mois, qui n'a pas été demandé.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * IL SUIT L'ACTIVITÉ PARCE QU'IL N'EN EST PAS SÉPARÉ
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Rien n'est stocké : le brouillon se recalcule à chaque lecture depuis le
 * planning, celui-là même qui produit le compte rendu et la prévision. Une
 * journée corrigée à l'Activité change la facture dans le même mouvement, non
 * par un mécanisme de mise à jour mais parce qu'il n'y a rien à mettre à jour.
 *
 * Émettre est le geste qui ENGAGE : à partir de là, la facture porte un
 * numéro, entre au registre, et ne bouge plus qu'à l'annulation. C'est
 * pourquoi c'est un bouton, et le seul de cette carte.
 */
function BrouillonDuMois(
  { mois, onMois: setMois }: { readonly mois: Mois; readonly onMois: (m: Mois) => void }
) {
  const faits = useFaits((e) => e.faits);
  const signaler = useToast();

  /*
   * LE MOIS FACTURÉ EST CELUI DE L'APPLICATION.
   *
   * Le brouillon avait ses propres flèches, à côté du « ‹ juin 2026 › » que
   * portait alors la barre du haut : on pouvait regarder mai en haut et la
   * facture de juin en bas, sans que rien ne le signale. Ses flèches déplacent
   * désormais le mois de l'application — elles restent là parce que c'est ici
   * qu'on cherche la facture du mois précédent, le jour où on l'émet. Le repli
   * sur un mois local, pour un facturier monté seul, vit dans le facturier :
   * le haut des factures émises ailleurs lit le même.
   */
  const brouillons = useMemo(() => brouillonsDeFacture(faits, mois), [faits, mois]);
  // Au mois des brouillons, pas au jour (lot 69 : voir `emetteurDe`).
  const enFranchise = emetteurDe(faits, new Date(), mois).enFranchise;

  if (brouillons.length === 0) return null;

  function emettre(b: BrouillonDeFacture): void {
    // Appelée en franchise seulement (voir le bouton) : la TVA de la facture y
    // est CONNUE — zéro — et ses lignes aussi. Sans elles, la facture ne
    // pouvait pas être revue, et le dossier de TVA la signalait « inconnue ».
    // Relu dans le magasin, pas dans le rendu : un second clic parti avant que
    // l'écran ne se redessine émettait une deuxième facture numérotée pour le
    // même mois — et le livre ne s'efface pas.
    const couvert = numeroQuiCouvre(useFaits.getState().faits, b.mois, b.cle);
    if (couvert !== null) { signaler(`Ce mois est déjà facturé (${couvert}).`); return; }
    const suite = numeroSuivant(faits, { emiseLe: dateDuJour(), moisFacture: b.mois });
    if (suite.statut === 'refuse') { signaler(suite.motif); return; }
    ajouterRecette({
      clientNom: b.clientNom,
      libelle: libelleDeLaFacture(b),
      montant: b.total,
      emiseLe: dateDuJour(),
      // Le mois du brouillon : il date le numéro et range la facture sur sa ligne.
      moisFacture: b.mois,
      encaisseeLe: null,
      modeReglement: null,
      tvaCollectee: euros(0),
      lignes: lignesDuBrouillon(b, ratio(0))
    });
    signaler(`Facture émise pour ${b.clientNom}. Elle porte un numéro et entre au registre.`);
  }

  return (
    <section className={styles.carte} aria-labelledby="titre-brouillon">
      <header className={styles.entete}>
        <h2 id="titre-brouillon" className={styles.titreCarte}>
          La facture de {moisLisible(mois)}
          <Info libelle="D’où vient ce brouillon et pourquoi il bouge">
            Il n’est enregistré nulle part&nbsp;: il se recalcule depuis le
            <strong> planning</strong>, celui-là même qui produit le compte
            rendu d’activité. Corriger une journée à l’Activité corrige la
            facture dans le même mouvement — et garantit que le document et le
            compte rendu signé disent le même nombre de jours. Les journées
            valorisées sont celles <em>retenues</em>, ajustements compris&nbsp;:
            on facture ce qui a été fait.
          </Info>
        </h2>
        <div className={styles.navigationMois}>
          <button type="button" className={styles.pas}
            onClick={() => setMois(decalerMois(mois, -1))} aria-label="Mois précédent">
            ‹
          </button>
          <span className={styles.moisCourant} role="status" aria-label="Mois facturé">
            {moisLisible(mois)}
          </span>
          <button type="button" className={styles.pas}
            onClick={() => setMois(decalerMois(mois, 1))} aria-label="Mois suivant">
            ›
          </button>
        </div>
      </header>

      <ul className={styles.liste}>
        {brouillons.map((b) => (
          <li key={b.cle} className={styles.ligneBrouillon}>
            <div className={styles.brouillonTitre}>
              <span className={styles.brouillonClient}>{b.clientNom}</span>
              <span className={styles.brouillonTotal}>
                <Montant>{eur(b.total)}</Montant>
              </span>
            </div>

            <ul className={styles.brouillonLignes}>
              {b.lignes.map((l) => (
                <li key={`${l.missionId}-${l.entiteId}`}>
                  <span>{l.libelle}</span>
                  <span className={styles.brouillonDetail}>
                    {formaterJours(l.jours)}&nbsp;j · <Montant>{eur(l.montant)}</Montant>
                  </span>
                </li>
              ))}
            </ul>

            {/* Le brouillon d'un client déjà facturé reste affiché, marqué.
                Le faire disparaître empêcherait de voir qu'on a facturé douze
                jours là où le planning en compte quatorze — l'écart qu'on veut
                constater avant que le client le constate. */}
            {/*
              * EN UN CLIC SEULEMENT QUAND TOUT EST CONNU.
              *
              * En franchise, la TVA est nulle et les lignes se déduisent du
              * planning : l'émission en un clic porte au livre une facture
              * complète (lot 18). Hors franchise, le taux n'est pas choisi ici,
              * et émettre d'ici portait au livre une facture sans TVA ni
              * lignes — impossible ensuite à revoir ou à télécharger. Le
              * brouillon ouvre alors l'éditeur prérempli, où le taux se choisit.
              */}
            {b.dejaEmise === null && enFranchise && (
              <span className={styles.actionsBrouillon}>
                <button type="button" className={styles.actionPrincipale}
                  onClick={() => emettre(b)}>
                  Émettre cette facture
                </button>
                <a className={styles.actionLigne}
                  href={`#/facture/${sousRouteDuBrouillon(b)}`}>
                  Ajuster avant d’émettre
                </a>
              </span>
            )}
            {b.dejaEmise === null && !enFranchise && (
              <a className={styles.actionPrincipale} href={`#/facture/${sousRouteDuBrouillon(b)}`}>
                Rédiger cette facture
              </a>
            )}
            {b.dejaEmise !== null && (
              <>
                <p className={styles.dejaEmise}>
                  Facture {b.dejaEmise} déjà émise pour {moisLisible(mois)},
                  pour <Montant>{eur(b.ecart?.facture ?? euros(0))}</Montant>.
                </p>
                <EcartDeFacture ecart={b.ecart} />
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Le montant d'une ligne de facture : le TTC en tête, le HT dessous.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LEQUEL DES DEUX EN GROS, ET POURQUOI CELUI-LÀ
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La liste n'affichait qu'un chiffre, sans dire lequel : le HT. C'est le bon
 * pour les déclarations — l'assiette du chiffre d'affaires en micro. Ce n'est
 * pas celui que le client vire, ni celui qu'on retrouve sur le relevé.
 *
 * Sur CETTE liste, on suit des règlements : on y cherche « est-ce que les
 * 12 000 € du relevé correspondent à cette facture-là ». Le TTC prend donc la
 * place principale, et le HT reste juste dessous, nommé — la déclaration se
 * fait ailleurs, où le HT reprend la tête.
 *
 * Sans TVA, un seul chiffre : afficher deux fois le même montant sur deux
 * lignes ferait chercher la différence entre eux.
 */
function MontantsDeLigne({ recette }: { readonly recette: RecetteSuivie }) {
  const m = montantsDeLaFacture(recette);

  // TVA à ta charge (lot 69 bis) : la ligne dit le hors-taxes, celui du
  // chiffre d'affaires ; le reçu reste lisible dessous.
  if (recette.tvaEnDedans != null) {
    return (
      <span className={styles.ligneMontant}>
        <Montant>{eur(partsDe(recette).ht)}</Montant>
        <span className={styles.montantNote}> HT</span>
        <span className={styles.montantSecondaire}>reçu <Montant>{eur(recette.montant)}</Montant></span>
      </span>
    );
  }

  if (m.ttc === null) {
    return (
      <span className={styles.ligneMontant}>
        <Montant>{eur(m.ht)}</Montant>
        {/* La TVA de cette facture n'est pas connue : on ne peut pas en
            déduire un TTC, et en afficher un serait l'inventer. */}
        <span className={styles.montantNote}> HT · TTC inconnu</span>
      </span>
    );
  }

  if (m.sansTva) {
    return (
      <span className={styles.ligneMontant}>
        <Montant>{eur(m.ht)}</Montant>
        <span className={styles.montantNote}> sans TVA</span>
      </span>
    );
  }

  return (
    <span className={styles.ligneMontant}>
      <Montant>{eur(m.ttc)}</Montant>
      <span className={styles.montantNote}> TTC</span>
      <span className={styles.montantSecondaire}>
        <Montant>{eur(m.ht)}</Montant> HT
      </span>
    </span>
  );
}

/**
 * Les trois montants en une phrase, pour un rappel de facture.
 *
 * Au moment d'encaisser, c'est le TTC qu'on lit sur le relevé et qu'on vient
 * comparer. Le HT l'accompagne parce que c'est lui qui entrera au livre des
 * recettes : voir les deux ensemble évite de se demander lequel a été
 * enregistré.
 */
function MontantsEnClair({ recette }: { readonly recette: RecetteSuivie }) {
  const m = montantsDeLaFacture(recette);
  if (m.ttc === null) {
    return <><Montant>{eur(m.ht)}</Montant> HT</>;
  }
  if (m.sansTva) {
    return <><Montant>{eur(m.ht)}</Montant> (sans TVA)</>;
  }
  return (
    <>
      <Montant>{eur(m.ttc)}</Montant> TTC
      <span className={styles.montantSecondaire}>
        dont <Montant>{eur(m.tva as Euros)}</Montant> de TVA
      </span>
    </>
  );
}

/**
 * De combien la facture émise et le planning divergent.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * MONTRER LES DEUX NOMBRES NE SUFFISAIT PAS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le brouillon restait affiché à côté de la facture émise « pour que l'écart
 * se voie ». Il se voyait au sens où les deux montants étaient à l'écran —
 * mais il fallait les soustraire de tête, sur une carte qui en porte déjà
 * plusieurs. Un écart qu'on doit calculer soi-même est un écart qu'on ne
 * remarque pas, et celui-ci se remarque d'ordinaire quand le client le
 * remarque.
 *
 * Le SIGNE porte le conseil, parce que les deux sens n'appellent pas le même
 * geste : facturé en moins, c'est du travail fait qui se perd à la clôture et
 * il reste une facture complémentaire à émettre ; facturé en plus, c'est le
 * client qui contestera, et c'est un avoir.
 *
 * L'égalité se dit AUSSI, plutôt que de laisser un blanc : « rien à signaler »
 * est une réponse, et l'absence de message ne se distingue pas d'un calcul qui
 * n'a pas tourné.
 */
function EcartDeFacture({ ecart }: { readonly ecart: EcartDeFacturation | null }) {
  if (ecart === null) return null;

  if (ecart.montant === 0) {
    return (
      <p className={styles.ecartNul} role="status">
        Le planning et la facture disent la même chose.
      </p>
    );
  }

  // Facturé moins planning, comme sur les lignes : négatif, du travail non facturé.
  const nonFacture = ecart.montant < 0;
  return (
    <p className={styles.ecartFacture} role="status">
      <strong>
        <Montant>{eur(euros(Math.abs(ecart.montant)))}</Montant>
      </strong>
      {nonFacture
        ? ' de travail au planning n’ont pas été facturés. Une facture complémentaire les rattrape ; sans elle, ils se perdent à la clôture.'
        : ' ont été facturés en plus de ce que le planning porte. C’est le client qui le remarquera : un avoir corrige.'}
    </p>
  );
}

/** « 2026-07 » → « juillet 2026 ». */
function moisLisible(m: Mois): string {
  return new Date(`${m}-01T00:00:00Z`).toLocaleDateString('fr-FR', {
    month: 'long', year: 'numeric', timeZone: 'UTC'
  });
}

