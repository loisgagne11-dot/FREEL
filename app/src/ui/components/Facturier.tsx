import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useFaits } from '../../state/store';
import { facturesSuivies } from '../../state/selecteurs.suivi';
import { annulerRecette, attacherJustificatifRecette, consignerRelance, definirLienRecette, supprimerBrouillon } from '../../state/ecritures.recettes';
import { type FactureDeLEcran, etatDesFactures } from '../../state/selecteurs.factures';
import type { FactureSuivie } from '../../domain/calculs/facturier';
import { emiseParFreel, seCorrigeIci } from '../../domain/calculs/emission';
import { cleDuNom } from '../../domain/calculs/lignesFacturation';
import {
  type FiltreFactures, AUCUN_FILTRE, bilanDe, choixDuFiltre, dansLaListe, retenue
} from '../../domain/calculs/partiesDesFactures';
import { type Granularite, type Periode, ancreDeLAnnee, periodeCourante } from '../../domain/calculs/periode';
import type { Mois } from '../../domain/types';
import { dateISO } from '../../domain/types';
import type { Recette } from '../../state/schema';
import { dateDuJour, moisCourant } from '../../state/selecteurs';
import type { LigneDuFacturier } from '../../state/selecteurs.lignes';
import { type StockageJustificatifs, stockageIndexedDB } from '../../infra/justificatifs';
import { type NavigateurPieces, navigateurReel, ouvrirPiece } from '../../infra/justificatifs.ouverture';
import { NavigationPeriode } from './BarrePeriode';
import { AFacturer } from './Facturier.aFacturer';
import {
  BoutonFiltre, FiltreBureau, FiltreEnCours, Indicateurs, ListeDesParties
} from './Facturier.parties';
import { type GestesDeFacture, RangeeFacture } from './Facturier.rangee';
import { Info } from './Info';
import { Sheet } from './Sheet';
import { useToast } from './Toasts';
import { Vide } from './Vide';
import styles from './Facturier.module.css';
import dessin from './Facturier.parties.module.css';

/*
 * Les lignes d'un autre logiciel et les volets ont chacun leur paquet : avec
 * FREEL, personne ne télécharge les premières, et le facturier — déjà l'écran
 * le plus consulté de la fin de mois — n'a pas à attendre des formulaires qui
 * ne s'ouvrent qu'au clic.
 */
const LignesAFacturer = lazy(() => import('./Facturier.externe').then((m) => ({ default: m.LignesAFacturer })));
const FormulaireEmission = lazy(() => import('./Facturier.enregistrement')
  .then((m) => ({ default: m.FormulaireEmission })));
const FormulaireCorrection = lazy(() => import('./Facturier.enregistrement')
  .then((m) => ({ default: m.FormulaireCorrection })));
/* La relance emporte ses lettres et le calcul des pénalités : elle ne s'ouvre
   que sur une facture en retard, et le facturier frôlait son budget (39,8 Ko
   sur 40) — elle se charge à l'ouverture. */
const PanneauRelance = lazy(() => import('./Facturier.relance').then((m) => ({ default: m.PanneauRelance })));
const PanneauEncaissement = lazy(() => import('./Facturier.encaissement').then((m) => ({ default: m.PanneauEncaissement })));
const PanneauFiltre = lazy(() => import('./Facturier.filtre').then((m) => ({ default: m.PanneauFiltre })));
const PanneauEnvoi = lazy(() => import('./Facturier.envoi').then((m) => ({ default: m.PanneauEnvoi })));
const PanneauEmission = lazy(() => import('./Facturier.emission').then((m) => ({ default: m.PanneauEmission })));
/* La pièce emporte le dépôt, l'empreinte et le lien : un geste facultatif. */
const PanneauJustificatif = lazy(() => import('./Facturier.piece').then((m) => ({ default: m.PanneauJustificatif })));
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

/** La facture encaissée, sans TVA à ta charge encore fixée, que l'adresse désigne. */
const recetteATaxer = (faits: { readonly recettes: readonly Recette[] }, id: string | null): Recette | null =>
  faits.recettes.find((r) => r.id === id && r.encaisseeLe !== null && r.tvaEnDedans == null && r.tvaNonDue == null) ?? null;

const stockageParDefaut = stockageIndexedDB();
const navigateurParDefaut = navigateurReel();

export function Facturier(
  {
    onNouvelle, onRevoir, onReprendre, stockage = stockageParDefaut, annee, mois, onMois,
    navigateurPieces = navigateurParDefaut, tvaAOuvrir = null, clientAOuvrir = null, relanceAOuvrir = null,
    granularite: granularitePartagee, onGranularite
  }: {
    /** Le client dont montrer les factures à l'arrivée, par son nom : depuis sa fiche. */
    readonly clientAOuvrir?: string | null;
    /**
     * La maille de temps, choisie à côté du titre de l'écran. `undefined`
     * retombe sur « Tout » : le cas des tests qui montent ce composant seul.
     */
    readonly granularite?: Granularite;
    readonly onGranularite?: (g: Granularite) => void;
    /** La facture dont ouvrir le panneau « TVA à ta charge » à l'arrivée (lot 69 bis). */
    readonly tvaAOuvrir?: string | null;
    /** La facture dont ouvrir la relance à l'arrivée : depuis « À encaisser », à l'Analyse. */
    readonly relanceAOuvrir?: string | null;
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

  const [granulariteLocale, setGranulariteLocale] = useState<Granularite>('tout');
  const granularite = granularitePartagee ?? granulariteLocale;
  const changerGranularite = onGranularite ?? setGranulariteLocale;
  /* Le décalage vaut pour SA maille : « trois ans en arrière », relu en mois,
     montrerait un mois que personne n'a choisi. */
  const [decale, setDecale] = useState<{ readonly maille: Granularite; readonly pas: number }>({ maille: granularite, pas: 0 });
  const decalage = decale.maille === granularite ? decale.pas : 0;
  const [filtre, setFiltre] = useState<FiltreFactures>(
    () => (clientAOuvrir === null ? AUCUN_FILTRE : { client: cleDuNom(clientAOuvrir), mission: null }));
  const [filtreOuvert, setFiltreOuvert] = useState(false);
  const [aEncaisser, setAEncaisser] = useState<FactureSuivie<Recette> | null>(null);
  const [aRelancer, setARelancer] = useState<FactureSuivie<Recette> | null>(null);
  const [aJustifier, setAJustifier] = useState<FactureSuivie<Recette> | null>(null);
  const [aEnvoyer, setAEnvoyer] = useState<FactureSuivie<Recette> | null>(null);
  /** Le volet « Émise » d'une ligne d'un autre logiciel — ou d'une facture complémentaire, dite. */
  const [aEmettre, setAEmettre] = useState<{ readonly ligne: LigneDuFacturier; readonly complementaire: boolean } | null>(null);
  /** Le volet « Corriger » d'une facture recopiée, depuis sa ligne ou depuis « Sans mission ». */
  const [aCorriger, setACorriger] = useState<{ readonly facture: FactureSuivie<Recette>; readonly ligne: LigneDuFacturier | null } | null>(null);
  /** Une facture payée dont la date d'émission manque (lot 124). */
  const [aDater, setADater] = useState<FactureSuivie<Recette> | null>(null);
  /** Le panneau « TVA à ta charge » (lot 69 bis). */
  const [aTaxer, setATaxer] = useState<Recette | null>(() => recetteATaxer(faits, tvaAOuvrir));
  // L'écran déjà ouvert suit l'adresse : un second lien du dossier ouvre sa
  // facture. Les faits sont lus à l'instant, pas suivis : une autre écriture,
  // l'adresse restant la même, ne doit pas rouvrir un panneau refermé.
  useEffect(() => {
    if (tvaAOuvrir !== null) setATaxer(recetteATaxer(useFaits.getState().faits, tvaAOuvrir));
  }, [tvaAOuvrir]);
  // Une facture réglée entre-temps ne se relance pas : le lien n'ouvre alors que la liste.
  useEffect(() => {
    if (relanceAOuvrir === null) return;
    setARelancer(facturesSuivies(useFaits.getState().faits).find((f) => f.recette.id === relanceAOuvrir && f.statut === 'en_retard') ?? null);
  }, [relanceAOuvrir]);
  // Depuis la fiche d'un client : toutes ses factures, et pas celles de l'année.
  useEffect(() => {
    if (clientAOuvrir === null) return;
    setFiltre({ client: cleDuNom(clientAOuvrir), mission: null });
    changerGranularite('tout');
    // Seule l'adresse commande : refaire ce choix à chaque rendu empêcherait
    // de revenir à l'année.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clientAOuvrir]);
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
  const etat = useMemo(() => etatDesFactures(faits), [faits]);
  /* Le filtre s'applique AVANT les calculs : la barre, les montants et le délai
     disent le client choisi, et non toute l'activité au-dessus de sa liste. */
  const dePeriode = useMemo(() => etat.factures.filter((x) => dansLaListe(x, periode)), [etat, periode]);
  const bilan = useMemo(() => bilanDe(dePeriode.filter((x) => retenue(x, filtre))), [dePeriode, filtre]);
  const choix = useMemo(() => choixDuFiltre(dePeriode), [dePeriode]);
  const filtree = filtre.client !== null || filtre.mission !== null;
  const vide = Object.values(bilan.groupes).every((g) => g.factures.length === 0);

  /*
   * Ouvre la pièce, depuis le clic même : l'onglet s'ouvre avant toute attente,
   * sans quoi le navigateur le prendrait pour une fenêtre surgissante.
   */
  function ouvrir(idPiece: string): void {
    void ouvrirPiece(stockage, idPiece, navigateurPieces).then((motif) => { if (motif !== null) signaler(motif); });
  }

  function annuler(f: FactureSuivie<Recette>): void {
    const motif = annulerRecette(f.recette.id);
    if (motif !== null) { signaler(motif); return; }
    /* L'avoir a son numéro (lot 73) : le message le donne, c'est celui que le
       client recevra. Celui d'une facture d'un autre logiciel n'en a pas ici. */
    const avoir = useFaits.getState().faits.recettes.find((r) => r.annuleEcriture === f.recette.id);
    const sien = avoir !== undefined && avoir.numero !== '' && avoir.numero !== f.recette.numero;
    signaler(`Avoir${sien ? ` ${avoir.numero}` : ''} émis pour la facture ${f.recette.numero || 'sans numéro'}.`);
  }

  function jeter(f: FactureSuivie<Recette>): void {
    const motif = supprimerBrouillon(f.recette.id);
    signaler(motif ?? (f.recette.numero === ''
      ? 'Brouillon supprimé.'
      : `Brouillon supprimé, son numéro ${f.recette.numero} est de nouveau libre.`));
  }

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

  /* Un avoir d'avant le lot 73 recopiait le numéro de sa facture : « revoir »
     sous ce numéro rouvrait la facture, pas l'avoir. Il n'a pas de document
     à lui ; la ligne de la facture garde le sien. */
  function recopieSonNumero(r: Recette): boolean {
    if (typeof r.annuleEcriture !== 'string') return false;
    const origine = faits.recettes.find((x) => x.id === r.annuleEcriture);
    return origine !== undefined && origine.numero.trim().toLowerCase() === r.numero.trim().toLowerCase();
  }

  /** Le numéro de l'autre moitié : l'avoir d'une facture annulée, la facture d'un avoir. */
  function numeroLie(r: Recette): string | null {
    const autre = typeof r.annuleEcriture === 'string'
      ? faits.recettes.find((x) => x.id === r.annuleEcriture)
      : faits.recettes.find((x) => x.annuleEcriture === r.id);
    return autre === undefined || autre.numero === '' || autre.numero === r.numero ? null : autre.numero;
  }

  /* Les gestes d'une facture, une seule fois pour les deux façons de facturer :
     deux jeux de boutons finiraient par ne plus faire la même chose. */
  function gestesDe(x: FactureDeLEcran): GestesDeFacture {
    const f = x.facture;
    const r = f.recette;
    const ligne = x.lignes[0] ?? null;
    return {
      encaisser: () => setAEncaisser(f),
      annuler: () => annuler(f),
      jeter: () => jeter(f),
      relancer: () => setARelancer(f),
      envoyer: () => setAEnvoyer(f),
      justifier: () => setAJustifier(f),
      payerLaTva: () => setATaxer(r),
      dater: () => setADater(f),
      /* Les deux retours chargent leur écriture au clic : un geste rare, et la
         liste est au bord de son budget. */
      defaireLaTva: () => {
        void import('../../state/ecritures.tvaACharge').then((m) => signaler(m.defaireTvaACharge(r.id)
          ?? `TVA à ta charge défaite sur la facture ${r.numero || 'sans numéro'}.`));
      },
      revenirSurLaTva: () => {
        void import('../../state/ecritures.tvaNonDue').then((m) => signaler(m.revenirSurTvaNonDue(r.id)
          ?? `Réponse reprise sur la facture ${r.numero || 'sans numéro'}.`));
      },
      revoir: onRevoir === undefined || r.numero === '' || !emiseParFreel(r) || recopieSonNumero(r)
        ? undefined : () => onRevoir(r.numero),
      reprendre: onReprendre === undefined ? undefined : () => onReprendre(r.id),
      ouvrirPiece: r.justificatifId == null ? undefined : () => ouvrir(r.justificatifId as string),
      corriger: ouvrirCorrection(f, ligne),
      completer: externe && ligne !== null ? () => setAEmettre({ ligne, complementaire: true }) : undefined
    };
  }

  return (
    <>
      {externe
        ? (
          <Attente>
            <LignesAFacturer etat={etat.lignes} onEmettre={(ligne) => setAEmettre({ ligne, complementaire: false })} />
          </Attente>
        )
        : <AFacturer mois={moisPartage} onMois={changerMois} />}

      <section className={dessin.carte} aria-labelledby="titre-facturier">
        <header className={dessin.entete}>
          <h2 id="titre-facturier">Factures</h2>
          <Info libelle="Quelles factures sont comptées">
            L’argent reçu dans la période, hors taxes&nbsp;: une facture de décembre payée
            en janvier compte en janvier. C’est ce que tu déclares, et le montant de
            l’Analyse. «&nbsp;À encaisser&nbsp;» réunit tout ce qui n’est pas payé aujourd’hui,
            quelle que soit la période. Une facture qui couvre deux missions compte
            dans les deux au filtre.
            {externe && <> Sans mission, son client ou son mois ne correspond à aucune
            ligne du planning&nbsp;: «&nbsp;Corriger la facture&nbsp;» la range.</>}
          </Info>
          <NavigationPeriode discrete periode={periode}
            onDecaler={(pas) => setDecale({ maille: granularite, pas: decalage + pas })} />
          <div className={dessin.commandes}>
            <FiltreBureau choix={choix} missions={etat.missions} filtre={filtre} onFiltre={setFiltre} />
            <BoutonFiltre ouvert={filtreOuvert} onBascule={() => setFiltreOuvert((o) => !o)} />
            {/* Avec un autre logiciel, pas de « Nouvelle facture » : une facture
                sans ligne n'était rattachée à rien (28/11). */}
            {!externe && (
              <button type="button" className={dessin.nouvelle} onClick={onNouvelle}>Nouvelle facture</button>
            )}
          </div>
        </header>

        {filtreOuvert && (
          <Attente>
            <PanneauFiltre choix={choix} missions={etat.missions} filtre={filtre}
              total={bilanDe(dePeriode).total}
              onFiltre={(f) => { setFiltre(f); setFiltreOuvert(false); }} />
          </Attente>
        )}
        {filtree && !filtreOuvert && (
          <FiltreEnCours choix={choix} missions={etat.missions} filtre={filtre} onFiltre={setFiltre} />
        )}

        {vide
          ? (
            <Vide message={filtree
              ? 'Aucune facture pour ce choix sur cette période. Élargis la période, ou retire le filtre.'
              : 'Aucune facture sur cette période. Émets-en une, ou élargis la période.'} />
          )
          : (
            <>
              {/* Un avoir remboursé seul dans l'année retire de l'encaissé : il se lit aussi. */}
              {(bilan.encaisse.nombre + bilan.aEncaisser.nombre > 0 || bilan.encaisse.total !== 0) && (
                <Indicateurs bilan={bilan} periode={periode} />
              )}
            </>
          )}
      </section>

      {!vide && (
        <div className={dessin.liste}>
          <ListeDesParties key={`${filtre.client ?? ''}·${filtre.mission ?? ''}`} bilan={bilan} periode={periode}
            rendre={(x) => (
              <RangeeFacture x={x} missions={etat.missions} gestes={gestesDe(x)} parMission={externe} liee={numeroLie(x.facture.recette)}
                avecAnnee={periode.du === null || x.mois?.slice(0, 4) !== periode.du.slice(0, 4)} />
            )} />
        </div>
      )}

      <Volet
        ouvert={aEncaisser !== null}
        titre="Noter le paiement"
        onFermer={() => setAEncaisser(null)}
      >
        {aEncaisser !== null && (
          <PanneauEncaissement facture={aEncaisser} onFini={(message) => { setAEncaisser(null); signaler(message); }} />
        )}
      </Volet>

      <Volet
        ouvert={aEnvoyer !== null}
        titre={aEnvoyer?.recette.envoyeeLe != null ? 'Corriger la date d’envoi' : 'Marquer envoyée'}
        onFermer={() => setAEnvoyer(null)}
      >
        {aEnvoyer !== null && (
          <PanneauEnvoi facture={aEnvoyer} onFini={(message) => { setAEnvoyer(null); signaler(message); }} />
        )}
      </Volet>

      <Volet ouvert={aDater !== null} titre="Ajouter la date d’émission" onFermer={() => setADater(null)}>
        {aDater !== null && (
          <PanneauEmission facture={aDater} onFini={(message) => { setADater(null); signaler(message); }} />
        )}
      </Volet>

      <Volet
        ouvert={aEmettre !== null}
        titre={aEmettre?.complementaire === true ? 'Facture complémentaire' : 'Facture émise'}
        onFermer={() => setAEmettre(null)}
      >
        {aEmettre !== null && (
          <FormulaireEmission
            ligne={aEmettre.ligne}
            complementaire={aEmettre.complementaire}
            stockage={stockage}
            onFini={(message) => { setAEmettre(null); signaler(message); }}
          />
        )}
      </Volet>

      <Volet
        ouvert={aCorriger !== null}
        titre="Corriger la facture"
        onFermer={() => setACorriger(null)}
      >
        {aCorriger !== null && (
          <FormulaireCorrection
            facture={aCorriger.facture}
            ligne={aCorriger.ligne}
            onFini={(message) => { setACorriger(null); signaler(message); }}
          />
        )}
      </Volet>

      {/* Le volet pose la question (lot 107) : « Payer la TVA moi-même »
          supposait la réponse, sur une facture qui n'en devait parfois pas. */}
      <Volet
        ouvert={aTaxer !== null}
        titre={`${aTaxer?.encaisseeLe === null ? 'Émise' : 'Payée'} sans TVA`}
        onFermer={() => setATaxer(null)}
      >
        {aTaxer !== null && (
          <PanneauTvaACharge
            recette={aTaxer}
            onFini={(message) => { setATaxer(null); if (message !== null) signaler(message); }}
          />
        )}
      </Volet>

      <Volet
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
      </Volet>

      <Volet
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
      </Volet>
    </>
  );
}

/** Ce qui se charge à la demande se dit, le temps d'arriver. */
const Attente = ({ children }: { readonly children: ReactNode }) => (
  <Suspense fallback={<p role="status" className={styles.aide}>Chargement…</p>}>{children}</Suspense>
);

/** Un volet dont le contenu a son paquet : téléchargé à la première ouverture. */
const Volet = ({ children, ...volet }: {
  readonly ouvert: boolean; readonly titre: string; readonly onFermer: () => void; readonly children: ReactNode;
}) => <Sheet {...volet}><Attente>{children}</Attente></Sheet>;
