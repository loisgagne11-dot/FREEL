import { Suspense, lazy, useCallback, useEffect, useId, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useFaits } from '../../state/store';
import {
  ajouterDepense, attacherJustificatif, definirLienDepense, definirRapprochement, modifierDepense,
  rapprocherMouvement, supprimerDepense
} from '../../state/ecritures.achats';
import { peutDevenirRegle, poserRegle } from '../../state/ecritures.classement';
import { type LigneDepense, etatAchats } from '../../state/selecteurs.achats';
import { fournisseurDepuisLibelle, suiviRapprochement, tuilesAchats } from '../../state/selecteurs.achats.suivi';
import {
  type FiltreCompte, TOUS_LES_COMPTES, aDesLignesSansCompte, filtreEffectif
} from '../../state/selecteurs.achats.compte';
import { dateDuJour, moisCourant, regimeTvaAu, regimeTvaLe } from '../../state/selecteurs';
import { CATEGORIES_DEPENSE, estCategorieDepense } from '../../domain/calculs/depenses.categories';
import { depensesRecurrentes } from '../../domain/calculs/depenses.recurrence';
import type { MouvementBancaire } from '../../domain/calculs/banque';
import { libelleDuCompte } from '../../domain/calculs/comptes';
import { BlocRapprochement } from './Achats.rapprochement';
import { RegistreAchats } from './Achats.registre';

const PoidsDesFrais = lazy(() => import('./Achats.poidsFrais').then((m) => ({ default: m.PoidsDesFrais })));
import type { Depense } from '../../state/schema';
import {
  type EtatRapprochement, type ProvenanceFournisseur,
  libelleMotif
} from '../../domain/calculs/depenses';
import { type DateISO, type Mois, dateISO, euros, ratio } from '../../domain/types';
import {
  type MetaJustificatif, type StockageJustificatifs,
  deposerJustificatif, motifRefusFichier, stockageIndexedDB, verifierIntegrite
} from '../../infra/justificatifs';
import { Greet } from '../components/Greet';
import { BarrePeriode } from '../components/BarrePeriode';
import { SegmentCompte } from '../components/SegmentCompte';
import {
  type Granularite, ancreDuMois, decalerMois, periodeCourante
} from '../../domain/calculs/periode';
import { Info } from '../components/Info';
import { Vide } from '../components/Vide';
import { useRoute } from '../useRoute';
import { CartePliable } from '../components/CartePliable';
import { Sheet } from '../components/Sheet';
import { ConfirmationSurPlace } from '../components/ConfirmationSurPlace';
import { dateCourte, eur, eurExact } from '../format';
import styles from './Achats.module.css';
import { Montant } from '../components/Montant';
import { LienPiece } from '../components/LienPiece';
import { lienDe } from '../../domain/calculs/lienPiece';
import { partagerFichier, peutPartagerFichier } from '../../infra/partage';

/**
 * Écran Achats — dépenses, justificatifs et TVA déductible.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * L'ÉCRAN QUI PORTE L'INVARIANT LE PLUS IMPORTANT
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'ancienne application annonçait une TVA déductible sans qu'aucune pièce
 * n'existe nulle part : les justificatifs y étaient un booléen `piece: true`,
 * sans fichier ni trace. L'audit comptable classait ces pièces « sans valeur
 * probante ». Ici, la TVA n'est récupérable que si un fichier est réellement
 * conservé, et l'écran chiffre ce que les pièces manquantes coûtent — parce
 * que « justificatif manquant » n'incite personne à chercher une facture,
 * alors qu'un montant, si.
 *
 * Aucune règle n'est écrite dans cet écran. Tout vient de
 * `domain/calculs/depenses.ts` et de `infra/justificatifs.ts` : l'écran
 * affiche et déclenche, il ne décide pas.
 */

export interface ProprietesAchats {
  /**
   * Le stockage des pièces. Injectable pour les tests, où IndexedDB n'existe
   * pas — et pour qu'un jour un stockage distant puisse s'y substituer sans
   * toucher à l'écran.
   */
  readonly stockage?: StockageJustificatifs;
  /**
   * Le mois partagé par les écrans, tenu par `App` : il ANCRE la période de
   * l'écran, elle ne s'y ajoute pas. Voir `ancreDuMois`.
   *
   * `undefined` retombe sur un mois local, ouvert sur le mois courant — le cas
   * des tests qui montent cet écran seul.
   */
  readonly mois?: Mois;
  /**
   * De quoi le déplacer : les flèches de la barre de période. Le mois reste
   * celui de toute l'application — passer de l'écran Achats au Pilote ne le
   * remet pas au mois courant.
   */
  readonly onMois?: (m: Mois) => void;
}

/**
 * Combien de mois fait un pas de flèche, selon la maille : la flèche de
 * « Trimestre » doit mener au trimestre précédent, pas au mois précédent — qui
 * tomberait deux fois sur trois dans le même trimestre, et donnerait une
 * flèche qui ne fait rien.
 */
const MOIS_PAR_PAS: Readonly<Record<Granularite, number>> = {
  mois: 1, trimestre: 3, annee: 12, tout: 0
};

/** Ce qu'un panneau latéral affiche à un instant donné. */
type Panneau =
  | { readonly type: 'ferme' }
  | { readonly type: 'detail'; readonly id: string }
  /** `depuis` : l'opération du relevé dont la dépense est créée. */
  | { readonly type: 'ajout'; readonly depuis?: MouvementBancaire; readonly photoDabord?: boolean; readonly repas?: boolean }
  | { readonly type: 'edition'; readonly id: string };

const stockageParDefaut = stockageIndexedDB();
const RappelArchive = lazy(() => import('./Achats.archive'));

export function Achats({ stockage = stockageParDefaut, mois: moisChoisi, onMois }: ProprietesAchats = {}) {
  const faits = useFaits((e) => e.faits);

  /**
   * L'URL peut ouvrir la saisie.
   *
   * `#/achats/depense` ouvre le panneau d'ajout. C'est ce qui permet aux
   * actions rapides du Pilote de faire ce qu'elles annoncent : « ajouter une
   * dépense » doit ouvrir le formulaire, pas déposer sur un écran où il faut
   * encore trouver le bouton.
   *
   * Le relevé bancaire, qui était le second onglet de cet écran, est parti
   * sous la Trésorerie (lot 51) : il est la source du solde qu'elle affiche.
   * `#/achats/releve` y mène — voir `redirection`.
   */
  const { sousRoute } = useRoute();
  const [photoInitiale, setPhotoInitiale] = useState<{ readonly id: string; readonly fichier: File } | null>(null);
  /* « C'est un achat » depuis le relevé (`#/achats/depense:<opération>`) : la
     saisie s'ouvre préremplie et reliée à l'opération, comme « Créer la
     dépense » du rapprochement ci-dessous. Sans cette porte, une sortie
     inconnue du relevé — un restaurant — ne pouvait devenir qu'« ignorée » ou
     « sans contrepartie », sans pièce ni TVA récupérable. */
  // « Repas pro, photo du ticket » (`#/achats/repas:<opération>`) : la même porte, le ticket d'abord.
  const porte = /^(depense|repas):(.*)$/.exec(sousRoute);
  const repasDuReleve = porte?.[1] === 'repas';
  const depuisLeReleve = porte === null
    ? undefined : faits.mouvementsBancaires.find((m) => m.id === decodeURIComponent(porte[2] ?? ''));
  const [panneau, setPanneau] = useState<Panneau>(
    depuisLeReleve !== undefined ? { type: 'ajout', depuis: depuisLeReleve, repas: repasDuReleve }
      : sousRoute === 'depense' ? { type: 'ajout' } : sousRoute === 'photo' ? { type: 'ajout', photoDabord: true } : { type: 'ferme' }
  );
  useEffect(() => {
    if (depuisLeReleve !== undefined) setPanneau({ type: 'ajout', depuis: depuisLeReleve, repas: repasDuReleve });
    if (sousRoute === 'depense') setPanneau({ type: 'ajout' });
    // « Achat en photo » du Pilote : l'ajout s'ouvre sur la photo.
    if (sousRoute === 'photo') setPanneau({ type: 'ajout', photoDabord: true });
  }, [sousRoute, depuisLeReleve, repasDuReleve]);
  /* Une photo qui n'a pas pu être conservée à l'enregistrement : la dépense existe,
     la pièce non — on le dit, plutôt que de laisser croire qu'elle est jointe. */
  const [alertePiece, setAlertePiece] = useState<string | null>(null);
  const [granularite, setGranularite] = useState<Granularite>('mois');
  const [moisLocal, setMoisLocal] = useState<Mois>(() => moisCourant());
  const mois = moisChoisi ?? moisLocal;
  const changerMois = onMois ?? setMoisLocal;
  /*
   * LE MOIS PARTAGÉ EST L'ANCRE, PAS UN FILTRE DE PLUS.
   *
   * La barre de période dit QUELLE FINESSE, et ses flèches déplacent LE mois
   * de l'application — il n'y a plus de second mois en haut de page (lot 51).
   * Deux mois empilés en deux filtres donnaient « le mois d'août, dans le
   * mois de mars » : un ensemble vide présenté comme un résultat. Et changer
   * de maille repart du mois qu'on regardait, au lieu de garder un décalage
   * de « trois mois en arrière » devenu « trois ans en arrière ».
   */
  const ancre = useMemo(() => ancreDuMois(mois), [mois]);
  const periode = useMemo(() => periodeCourante(granularite, ancre), [granularite, ancre]);

  /* Le filtre par compte restreint les FAITS, puis tout se calcule dessus : les
     tuiles et le registre ne peuvent pas se contredire. Voir `selecteurs.achats.compte`. */
  const [filtreChoisi, setFiltreCompte] = useState<FiltreCompte>(TOUS_LES_COMPTES);
  const filtreCompte = filtreEffectif(filtreChoisi, faits.comptes);
  const etat = useMemo(() => etatAchats(faits, new Date(), periode, filtreCompte), [faits, periode, filtreCompte]);
  const suivi = useMemo(() => suiviRapprochement(faits, periode, undefined, filtreCompte), [faits, periode, filtreCompte]);
  const recurrentes = useMemo(() => depensesRecurrentes(faits.depenses), [faits.depenses]);
  const tuiles = useMemo(() => tuilesAchats(etat, suivi, recurrentes), [etat, suivi, recurrentes]);
  // Par `trouver` et non dans `etat.lignes` : la dépense qu'on vient de créer
  // sans date, ou d'un autre mois, n'est pas dans le registre filtré, et son
  // panneau doit pourtant s'ouvrir pour y déposer la pièce.
  const selection = panneau.type === 'detail' ? etat.trouver(panneau.id) : null;
  const enEdition = panneau.type === 'edition' ? etat.trouver(panneau.id)?.depense ?? null : null;
  const n = tuiles.justificatifsManquants;
  /* En franchise, l'écran ne parle plus de TVA (F8 de l'audit produit, tranché
     par le propriétaire le 6/12 : « comme l'audit ») : un micro en franchise
     n'en récupère aucune, et « une dépense sans pièce ne récupère pas sa TVA »
     lui était faux. Mais une période qui porte encore de la TVA récupérable —
     une année où la franchise a été perdue en cours de route — la garde : on
     ne cache pas un montant qui existe. */
  const enFranchise = regimeTvaAu(faits, mois) === 'franchise' && etat.resume.tvaRecuperable === 0;

  const fermer = useCallback(() => { setPanneau({ type: 'ferme' }); setAlertePiece(null); }, []);

  return (
    <>
      <Greet
        titre="Achats & justificatifs"
        sousTitre={enFranchise
          ? 'Au micro, tes frais ne se déduisent pas : l’abattement de 34 % en tient lieu. Garde tes pièces : elles comptent si tu passes au réel.'
          : 'Une dépense sans pièce ne récupère pas sa TVA : c’est la règle, et elle n’est pas contournable.'}
        repere={n === 0 ? 'Tout est justifié' : `${n} justificatif${n > 1 ? 's' : ''} manquant${n > 1 ? 's' : ''}`}
        actions={faits.depenses.length > 0 ? (
          <button
            type="button"
            className={styles.actionPrincipale}
            onClick={() => setPanneau({ type: 'ajout' })}
          >
            Ajouter une dépense
          </button>
        ) : undefined}
      />

      <Suspense fallback={null}><RappelArchive stockage={stockage} /></Suspense>

      {/* La seule commande de période de l'écran, en tête de ses dépenses. */}
      <BarrePeriode
        periode={periode}
        onGranularite={setGranularite}
        onDecaler={(pas) => changerMois(decalerMois(mois, pas * MOIS_PAR_PAS[granularite]))}
        droite={(
          <SegmentCompte
            comptes={faits.comptes}
            valeur={filtreCompte}
            sansCompte={aDesLignesSansCompte(faits)}
            onChoisir={setFiltreCompte}
          />
        )}
      />

      <div className={styles.grille}>
        <Tuile libelle={`Dépenses · ${etat.periode.libelle.toLowerCase()}`}>
          <Montant>{eur(tuiles.depenses.totalTtc)}</Montant>
          <span className={styles.tuileSous}>
            {tuiles.depenses.nombre} achat{tuiles.depenses.nombre > 1 ? 's' : ''} · TTC
          </span>
        </Tuile>
        {!enFranchise && (
          <Tuile libelle="TVA déductible">
            <Montant>{eur(tuiles.tva.deductible)}</Montant>
            {tuiles.tva.nonRecuperable > 0 && (
              <span className={styles.tuileSous}>
                <Montant>{eur(tuiles.tva.nonRecuperable)}</Montant> non récup. · pièce manquante
              </span>
            )}
          </Tuile>
        )}
        <Tuile libelle="À rapprocher" soulignee={tuiles.aRapprocher.total > 0}>
          {tuiles.aRapprocher.total}
          <span className={styles.tuileSous}>
            {tuiles.aRapprocher.operations} opération{tuiles.aRapprocher.operations > 1 ? 's' : ''}
            {' · '}{tuiles.aRapprocher.depenses} dépense{tuiles.aRapprocher.depenses > 1 ? 's' : ''}
          </span>
        </Tuile>
        <Tuile libelle="Justificatifs manquants" soulignee={n > 0}>
          {n}
          <span className={styles.tuileSous}>à joindre avant déclaration</span>
        </Tuile>
      </div>

      {/* Le poids des frais, sur l'exercice et non sur la période choisie : un
          ordinateur acheté en juin ferait 80 % du mois. Chargé à part : il
          porte le calcul du comparateur (barèmes, foyer). */}
      <Suspense fallback={null}><PoidsDesFrais /></Suspense>

      {/* Les avertissements sont au-dessus de la liste : les mettre en bas
          reviendrait à ne les montrer qu'à ceux qui n'en ont pas besoin. */}
      {etat.resume.sansJustificatif > 0 && (
        <p className={`${styles.bandeau} ${styles.bandeauDanger}`} role="status">
          <strong>{etat.resume.sansJustificatif}</strong>{' '}
          {etat.resume.sansJustificatif > 1 ? 'dépenses sont' : 'dépense est'} sans
          justificatif, soit <strong><Montant>{eur(etat.resume.tvaPerdueFauteDePiece)}</Montant></strong> de
          TVA non récupérable.
          <Info libelle="Pourquoi une pièce est indispensable">
            Une TVA déduite sans facture est un rappel assuré en contrôle. Une
            copie numérique ne vaut que si l’on peut montrer qu’elle n’a pas été
            modifiée depuis son dépôt : c’est le rôle de l’empreinte calculée
            lors de la conservation.
          </Info>
        </p>
      )}

      {etat.resume.tvaAAutoliquider > 0 && (
        <p className={`${styles.bandeau} ${styles.bandeauAttention}`} role="status">
          <strong><Montant>{eur(etat.resume.tvaAAutoliquider)}</Montant></strong> de TVA à autoliquider
          sur des achats hors de France.
          <Info libelle="Explication de l’autoliquidation">
            Sur un service acheté à un prestataire étranger, c’est l’acheteur
            qui déclare et paie la TVA française. En franchise en base, elle est
            due <em>et</em> non déductible : elle coûte réellement. Elle suppose
            un numéro de TVA intracommunautaire et une déclaration à part.
          </Info>
        </p>
      )}

      {!etat.banqueReliee && etat.lignes.length > 0 && (
        <p className={styles.bandeau}>
          Aucun relevé bancaire n’est disponible : le rapprochement est hors
          service, et aucune dépense n’est présentée comme rapprochée.
          <Info libelle="Pourquoi le rapprochement est indisponible">
            Afficher « rapprochée » sans relevé affirmerait un contrôle qui n’a
            pas lieu. L’ancienne application appariait des opérations sans
            jamais poser d’état consultable&nbsp;: on ne pouvait donc pas
            vérifier ce qu’elle avançait.
          </Info>
        </p>
      )}

      {suivi.aTraiter > 0 && (
        <BlocRapprochement
          suivi={suivi}
          onCreer={(m) => setPanneau({ type: 'ajout', depuis: m })}
          onOuvrir={(id) => setPanneau({ type: 'detail', id })}
        />
      )}

      {/*
        * Le registre est pliable, et sa synthèse est celle que la spec écrit
        * mot pour mot : « n achats · X € TTC · TVA déductible Y € · Z pièce(s)
        * manquante(s) ». Replié, il continue donc de dire s'il y a quelque
        * chose à faire — c'est ce qui distingue ce pli d'un accordéon, où il
        * faudrait déplier pour savoir s'il faut déplier.
        */}
      <CartePliable
        id="registre"
        ecran="achats"
        titre={`Registre des achats — ${etat.periode.libelle.toLowerCase()}`}
        resume={synthese(etat)}
        actions={(
          <>
            {/* La ligne entière s'ouvre : sans le dire, rien ne l'indique. */}
            <span className={styles.indice}>clic = détail &amp; pièce</span>
            {etat.sansDate > 0 && <span className={styles.compteur}>{etat.sansDate} sans date</span>}
          </>
        )}
      >

        {faits.depenses.length === 0
          ? (
            <Vide
              message={(
                <>
                  Aucune dépense enregistrée. Les charges de l’ancienne version
                  sont reprises à la migration, toutes sans
                  justificatif&nbsp;: l’ancien modèle n’en conservait aucun.
                </>
              )}
              action={(
                <button
                  type="button"
                  className={styles.actionPrincipale}
                  onClick={() => setPanneau({ type: 'ajout' })}
                >
                  Ajouter une dépense
                </button>
              )}
            />
          )
          : etat.lignes.length === 0
            ? <p className={styles.vide}>Aucune dépense sur cette période.</p>
            : (
              <RegistreAchats
                lignes={etat.lignes}
                periode={etat.periode}
                recurrentes={recurrentes}
                totalTtc={etat.resume.totalTtc}
                totalTva={etat.resume.tvaRecuperable}
                avecTva={!enFranchise}
                comptes={faits.comptes}
                onOuvrir={(id) => setPanneau({ type: 'detail', id })}
              />
            )}

        {tuiles.recurrentTtc > 0 && (
          <p className={styles.recurrentes}>
            <span aria-hidden="true">↻ </span>
            <strong><Montant>{eur(tuiles.recurrentTtc)}</Montant></strong>
            {' '}de dépenses récurrentes sur la période
          </p>
        )}

        <p className={styles.piedRegistre}>
          <a className={styles.lienTva} href="#/obligations/tva"><span aria-hidden="true">→</span>Suivi &amp; déclaration TVA</a>
        </p>
      </CartePliable>

      <Sheet
        ouvert={selection !== null}
        titre={selection?.depense.libelle || 'Dépense'}
        onFermer={fermer}
      >
        {/* Dans la feuille du détail, où l'on atterrit : sur la page, derrière elle, le message
            passerait inaperçu — surtout au téléphone, où la feuille couvre l'écran. */}
        {alertePiece !== null && <p role="alert" className={styles.verdictDanger}>{alertePiece}</p>}
        {selection !== null && (
          <DetailDepense
            key={selection.depense.id}
            ligne={selection}
            stockage={stockage}
            photoInitiale={photoInitiale?.id === selection.depense.id ? photoInitiale.fichier : null}
            banqueReliee={etat.banqueReliee}
            onAttacher={(idJustificatif) =>
              attacherJustificatif(selection.depense.id, idJustificatif)}
            onLien={(lien) => definirLienDepense(selection.depense.id, lien)}
            onRapprocher={(e) => definirRapprochement(selection.depense.id, e)}
            onCorriger={() => setPanneau({ type: 'edition', id: selection.depense.id })}
            onSupprimer={() => { supprimerDepense(selection.depense.id); fermer(); }}
          />
        )}
      </Sheet>

      <Sheet ouvert={panneau.type === 'ajout'} titre="Ajouter une dépense" onFermer={fermer}>
        {panneau.type === 'ajout' && (
          <FormulaireDepense
            // Une clé par opération : passer d'une opération à l'autre doit
            // repartir d'un formulaire neuf, pas garder la saisie précédente.
            key={panneau.depuis?.id ?? 'vierge'}
            {...(panneau.depuis === undefined ? {} : { prefill: prefillDepuis(panneau.depuis, panneau.repas === true) })}
            photoDabord={panneau.photoDabord === true || panneau.repas === true}
            onValider={(champs, photo, retenir) => {
              const depuis = panneau.depuis;
              const id = ajouterDepense({
                ...champs,
                // Une dépense naît sans pièce, et l'écran le dit immédiatement.
                // Créer avec une pièce supposée serait revenir au `piece: true`
                // de l'ancienne version.
                justificatifId: null,
                rapprochement: depuis === undefined ? 'en_attente' : 'rapproche'
              });
              // Créée DEPUIS une opération : le lien est posé dans le même
              // geste, sinon l'opération resterait « sans dépense associée ».
              if (depuis !== undefined) rapprocherMouvement(depuis.id, id);
              if (depuis !== undefined && retenir) {
                poserRegle(depuis.id, {
                  type: 'depense', categorie: champs.categorie ?? null, libelle: champs.libelle,
                  fournisseur: champs.fournisseur, tauxTva: champs.tauxTva, provenance: champs.provenance
                });
              }
              // Gardée aussi pour le détail : « Partager la photo… » doit s'y offrir, c'est
              // le geste du raccourci « photo d'abord ».
              setPhotoInitiale(photo === null ? null : { id, fichier: photo });
              // La photo n'est déposée qu'ICI, une fois la dépense enregistrée : un
              // ajout abandonné ne laisse aucune pièce orpheline derrière lui.
              setAlertePiece(null);
              if (photo !== null) {
                void deposerJustificatif(
                  stockage, { nom: photo.name, typeMime: photo.type, contenu: photo }, { nature: 'depense', id }
                ).then((r) => {
                  // Le refus prévisible (type, taille) est dit au choix du fichier ; ici
                  // il ne reste que ce qu'on ne pouvait pas savoir avant.
                  if (r.statut === 'refuse') setAlertePiece(r.motif);
                  else attacherJustificatif(id, r.meta.id);
                }).catch(() => setAlertePiece('La pièce n’a pas pu être conservée : la dépense est enregistrée sans elle.'));
              }
              // On enchaîne sur le détail : c'est là que la pièce se dépose, et
              // une dépense créée sans pièce est précisément le problème.
              setPanneau({ type: 'detail', id });
            }}
          />
        )}
      </Sheet>

      <Sheet
        ouvert={enEdition !== null}
        titre="Corriger la dépense"
        onFermer={fermer}
      >
        {enEdition !== null && (
          <FormulaireDepense
            initiale={enEdition}
            onValider={(champs) => {
              // SEULEMENT les champs du formulaire. La pièce déposée et l'état
              // de rapprochement ne sont pas des saisies : les renvoyer aux
              // valeurs d'une dépense neuve détacherait le justificatif au
              // premier changement de libellé.
              modifierDepense(enEdition.id, champs);
              setPanneau({ type: 'detail', id: enEdition.id });
            }}
          />
        )}
      </Sheet>
    </>
  );
}

function etiquetteRapprochement(etat: EtatRapprochement): string {
  switch (etat) {
    case 'rapproche': return 'Rapprochée';
    case 'en_attente': return 'À rapprocher';
    case 'sans_banque': return 'Hors banque';
  }
}

/* ─────────────────────────────────────────────────────────────────────────
   Détail
   ───────────────────────────────────────────────────────────────────────── */

/** Ce que le dépôt d'une pièce a donné. Affiché tel quel, succès comme refus. */
type Retour = { readonly ton: 'succes' | 'echec'; readonly texte: string } | null;

function DetailDepense(
  { ligne, stockage, photoInitiale, banqueReliee, onAttacher, onLien, onRapprocher, onCorriger, onSupprimer }: {
    ligne: LigneDepense;
    stockage: StockageJustificatifs;
    /** La photo prise à l'ajout (« photo d'abord »), à partager depuis ce détail. */
    photoInitiale: File | null;
    banqueReliee: boolean;
    onAttacher: (idJustificatif: string | null) => void;
    onLien: (lien: string | null) => void;
    onRapprocher: (etat: EtatRapprochement) => void;
    onCorriger: () => void;
    onSupprimer: () => void;
  }
) {
  const { depense, tva } = ligne;
  const rapprocheeAuReleve = useFaits(
    (e) => e.faits.mouvementsBancaires.some((m) => m.rapprocheAvec === depense.id)
  );
  const comptes = useFaits((e) => e.faits.comptes);
  const [retour, setRetour] = useState<Retour>(null);
  const [enCours, setEnCours] = useState(false);
  // La photo prise ici, gardée en mémoire le temps de l'envoyer ailleurs : sans
  // copie dans FREEL (case décochée), elle n'existe nulle part d'autre.
  const [garderCopie, setGarderCopie] = useState(true);
  const [photo, setPhoto] = useState<File | null>(photoInitiale);
  const [inviterLien, setInviterLien] = useState(false);
  const idChamp = useId();

  function prendrePhoto(fichier: File): void {
    setPhoto(fichier);
    setInviterLien(false);
    if (garderCopie) void deposer(fichier);
  }

  async function envoyerPhoto(): Promise<void> {
    if (photo === null) return;
    const issue = await partagerFichier(photo);
    if (issue === 'partage') setInviterLien(true);
    else if (issue === 'indisponible') {
      setRetour({ ton: 'echec', texte: 'Ton navigateur ne peut pas envoyer ce fichier : enregistre la photo sur le téléphone, puis dépose-la dans OneDrive.' });
    }
  }

  async function deposer(fichier: File): Promise<void> {
    setEnCours(true);
    setRetour(null);
    try {
      const resultat = await deposerJustificatif(
        stockage,
        { nom: fichier.name, typeMime: fichier.type, contenu: fichier },
        { nature: 'depense', id: depense.id }
      );
      if (resultat.statut === 'refuse') {
        setRetour({ ton: 'echec', texte: resultat.motif });
        return;
      }
      onAttacher(resultat.meta.id);
      setRetour({ ton: 'succes', texte: resumerPiece(resultat.meta) });
    } catch {
      // Un stockage indisponible ne doit pas laisser croire que la pièce est
      // conservée : sans elle, la TVA n'est pas récupérable, et l'utilisateur
      // doit pouvoir réessayer en connaissance de cause.
      setRetour({
        ton: 'echec',
        texte: 'La pièce n’a pas pu être conservée. Rien n’a été enregistré.'
      });
    } finally {
      setEnCours(false);
    }
  }

  async function verifier(): Promise<void> {
    if (depense.justificatifId === null) return;
    setEnCours(true);
    try {
      const verdict = await verifierIntegrite(stockage, depense.justificatifId);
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
    <div className={styles.detail}>
      <dl className={styles.faits}>
        <Fait terme="Fournisseur" valeur={depense.fournisseur || '—'} />
        <Fait terme="Payée le" valeur={dateCourte(depense.payeeLe)} />
        <Fait terme="Montant TTC" valeur={eurExact(depense.montantTtc)} />
        <Fait terme="Taux de TVA" valeur={`${(depense.tauxTva * 100).toFixed(1).replace('.', ',')} %`} />
        <Fait terme="Provenance" valeur={libelleProvenance(depense.provenance)} />
        <Fait terme="Catégorie" valeur={depense.categorie ?? 'Non classée'} />
        {comptes.length > 0 && (
          <Fait
            terme="Compte"
            valeur={libelleDuCompte(comptes, ligne.compteId)
              ?? (ligne.compteId === null ? 'Non précisé' : 'Compte inconnu')}
          />
        )}
        <Fait
          terme="Régime au paiement"
          valeur={ligne.regimeTva === 'franchise' ? 'Franchise en base' : 'Assujetti à la TVA'}
        />
      </dl>

      <section className={styles.bloc} aria-labelledby={`${idChamp}-tva`}>
        <h3 id={`${idChamp}-tva`} className={styles.titreBloc}>TVA</h3>
        {tva.motifNonRecuperable === null
          ? (
            <p className={styles.verdictAccent}>
              <Montant>{eurExact(tva.recuperable)}</Montant> récupérables.
            </p>
          )
          : (
            <>
              <p className={styles.verdict}>{libelleMotif(tva.motifNonRecuperable, ligne.regimeTva)}</p>
              {tva.aAutoliquider > 0 && (
                <p className={styles.verdictAttention}>
                  <Montant>{eurExact(tva.aAutoliquider)}</Montant> à autoliquider et à déclarer.
                </p>
              )}
            </>
          )}
      </section>

      <section className={styles.bloc} aria-labelledby={`${idChamp}-piece`}>
        <h3 id={`${idChamp}-piece`} className={styles.titreBloc}>
          Justificatif
          <Info libelle="Ce que conserve l’application">
            Le fichier lui-même est conservé, avec son empreinte et la date du
            dépôt. L’empreinte permet de montrer que la pièce n’a pas changé
            depuis&nbsp;: sans elle, une copie numérique ne prouve rien.
          </Info>
        </h3>

        {depense.justificatifId === null
          ? <p className={styles.verdictDanger}>Aucune pièce conservée.</p>
          : <p className={styles.verdictAccent}>Une pièce est conservée.</p>}

        <label className={styles.champFichier} htmlFor={`${idChamp}-fichier`}>
          {depense.justificatifId === null ? 'Déposer une pièce' : 'Remplacer la pièce'}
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

        {/* AVANT le champ photo : la case est lue au moment de la photo, et placée
            dessous, on la décoche une fois la copie déjà déposée. */}
        <label className={styles.champFichier}>
          <input type="checkbox" checked={garderCopie} onChange={(e) => setGarderCopie(e.target.checked)} />
          {' '}Pour la photo : garder aussi une copie dans FREEL
        </label>
        {!garderCopie && (
          <p className={styles.aide}>
            Sans copie ici, il n’y a ni empreinte ni preuve que la pièce n’a pas changé, et la TVA
            de cet achat ne sera pas récupérable&nbsp;: seul le lien reste.
          </p>
        )}

        {/* Sur téléphone, `capture` ouvre l'appareil photo d'un geste. Il reste un
            second déclencheur et ne remplace pas le premier : `capture` seul
            interdirait de choisir un reçu déjà dans la galerie ou un PDF. */}
        <label className={styles.champFichier} htmlFor={`${idChamp}-photo`}>Photographier la pièce</label>
        <input
          id={`${idChamp}-photo`}
          type="file"
          accept="image/*"
          capture="environment"
          disabled={enCours}
          onChange={(e) => {
            const fichier = e.target.files?.[0];
            if (fichier) prendrePhoto(fichier);
          }}
        />
        {photo !== null && peutPartagerFichier(photo) && (
          <button type="button" className={styles.action} disabled={enCours} onClick={() => void envoyerPhoto()}>
            Partager la photo… (OneDrive, par exemple)
          </button>
        )}

        {depense.justificatifId !== null && (
          <div className={styles.actions}>
            <button type="button" className={styles.action} disabled={enCours} onClick={() => void verifier()}>
              Vérifier l’intégrité
            </button>
            {/* Détacher fait perdre la TVA récupérable, et le fichier ne se
                rattache qu'en le redéposant : confirmé, comme le reste de ce
                qui ne se défait pas d'un clic. */}
            <ConfirmationSurPlace
              libelle="Détacher"
              precision="la pièce de cette dépense"
              classeDeclencheur={styles.action}
              consequence={(
                <>
                  La pièce ne sera plus rattachée à cette dépense
                  {tva.recuperable > 0 && (
                    <>&nbsp;: ses <Montant>{eurExact(tva.recuperable)}</Montant> de TVA ne seront plus récupérables</>
                  )}. Le fichier reste dans l’archive des justificatifs, parmi les
                  pièces sans fait&nbsp;; pour le rattacher, il faudra le redéposer.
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
      </section>

      <LienPiece lien={lienDe(depense)} onEnregistrer={onLien} classeBloc={styles.bloc} classeTitre={styles.titreBloc} inviter={inviterLien} />

      <section className={styles.bloc} aria-labelledby={`${idChamp}-banque`}>
        <h3 id={`${idChamp}-banque`} className={styles.titreBloc}>Rapprochement</h3>
        {banqueReliee
          ? (
            <div className={styles.actions}>
              {(['rapproche', 'en_attente', 'sans_banque'] as const).map((etat) => (
                <button
                  key={etat}
                  type="button"
                  className={`${styles.action} ${depense.rapprochement === etat ? styles.actionActive : ''}`}
                  aria-pressed={depense.rapprochement === etat}
                  onClick={() => onRapprocher(etat)}
                >
                  {etiquetteRapprochement(etat)}
                </button>
              ))}
            </div>
          )
          : (
            <p className={styles.verdict}>
              Aucun relevé bancaire n’est disponible. L’état stocké est conservé
              et sera repris dès qu’un relevé le sera.
            </p>
          )}
      </section>

      <div className={styles.actionsDetail}>
        {/* Corriger AVANT supprimer, et à distance : jusqu'ici la seule façon
            de rattraper une faute de saisie était de supprimer puis ressaisir
            — ce qui détachait la pièce et perdait l'état de rapprochement. */}
        <button type="button" className={styles.actionPrincipale} onClick={onCorriger}>
          Corriger cette dépense
        </button>
        <ConfirmationSurPlace
          libelle="Supprimer cette dépense"
          classeDeclencheur={styles.supprimer}
          consequence={(
            <>
              La dépense de <Montant>{eurExact(depense.montantTtc)}</Montant>
              {depense.fournisseur !== '' && <> chez {depense.fournisseur}</>}
              {depense.payeeLe !== null && <> du {dateCourte(depense.payeeLe)}</>}
              {' '}quitte le registre{tva.recuperable > 0 && <>, et sa TVA déductible avec elle</>}
              {rapprocheeAuReleve && <>&nbsp;; l’opération du relevé qui lui était rapprochée revient à traiter</>}.
              {depense.justificatifId !== null && <> Sa pièce n’est pas effacée&nbsp;: l’archive des justificatifs la garde, parmi les pièces sans fait.</>}
            </>
          )}
          libelleConfirmer="Supprimer la dépense"
          onConfirmer={onSupprimer}
        />
      </div>
    </div>
  );
}

function resumerPiece(meta: MetaJustificatif): string {
  const ko = Math.max(1, Math.round(meta.taille / 1024));
  return `Pièce conservée : ${meta.nomFichier} (${ko} Ko), empreinte ${meta.empreinte.slice(0, 12)}…`;
}

function libelleProvenance(p: ProvenanceFournisseur): string {
  switch (p) {
    case 'france': return 'France';
    case 'ue': return 'Union européenne';
    case 'hors_ue': return 'Hors Union européenne';
  }
}

/* ─────────────────────────────────────────────────────────────────────────
   Saisie
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Formulaire d'ajout.
 *
 * Le taux de TVA est saisi, jamais supposé : l'ancienne version appliquait
 * 20 % par défaut, y compris sur des dépenses qui n'en portaient pas.
 */
/**
 * Les champs qu'un humain saisit sur une dépense.
 *
 * Volontairement SANS `justificatifId` ni `rapprochement` : ce ne sont pas des
 * saisies mais des états acquis — une pièce déposée, un mouvement rapproché.
 * Les faire passer par le formulaire ferait détacher le justificatif au
 * premier changement de libellé, ce qui est exactement la raison pour laquelle
 * corriger une dépense était impossible jusqu'ici : il fallait la supprimer et
 * la ressaisir, et tout ce travail-là était perdu.
 */
type ChampsDepense = Pick<
  Depense, 'libelle' | 'fournisseur' | 'provenance' | 'montantTtc' | 'tauxTva' | 'payeeLe' | 'compteId' | 'categorie'
>;

/** Le régime de TVA se lit au jour du paiement ; sans date encore, aujourd'hui. */
const jourDuPaiement = (date: string): DateISO =>
  (/^\d{4}-\d{2}-\d{2}$/.test(date) ? dateISO(date) : dateDuJour());

/** Ce qu'une opération du relevé donne au formulaire : à relire, pas à croire. */
function prefillDepuis(m: MouvementBancaire, repas: boolean): Prefill {
  return {
    repas,
    peutRevenir: peutDevenirRegle(m.libelle),
    libelle: fournisseurDepuisLibelle(m.libelle),
    fournisseur: fournisseurDepuisLibelle(m.libelle),
    montant: String(Math.abs(m.montant)),
    date: m.date,
    // Le compte de l'opération : c'est lui qui l'emporte de toute façon.
    compteId: m.compteId ?? null
  };
}

interface Prefill {
  readonly repas: boolean;
  /** Le libellé nomme quelqu'un : la réponse peut servir de règle. */
  readonly peutRevenir: boolean;
  readonly libelle: string;
  readonly fournisseur: string;
  readonly montant: string;
  readonly date: string;
  readonly compteId: string | null;
}

function FormulaireDepense(
  { onValider, initiale, prefill, photoDabord = false }: {
    readonly onValider: (champs: ChampsDepense, photo: File | null, retenir: boolean) => void;
    /** Ouvert par « Achat en photo » : la photo est le premier champ. */
    readonly photoDabord?: boolean;
    /** Valeurs de départ d'une création, tirées d'une opération bancaire. */
    readonly prefill?: Prefill;
    /** La dépense à corriger. Absente, le formulaire en crée une. */
    readonly initiale?: Depense;
  }
) {
  const idChamp = useId();
  const correction = initiale !== undefined;
  const [libelle, setLibelle] = useState(initiale?.libelle ?? prefill?.libelle ?? '');
  const [fournisseur, setFournisseur] = useState(initiale?.fournisseur ?? prefill?.fournisseur ?? '');
  const [montant, setMontant] = useState(
    initiale === undefined ? (prefill?.montant ?? '') : String(initiale.montantTtc)
  );
  const [taux, setTaux] = useState(
    // Un ticket de repas porte souvent deux taux : 20 % posé d'avance s'y enregistrerait sans être lu.
    initiale === undefined ? (prefill?.repas === true ? '' : '20') : String(Math.round(initiale.tauxTva * 1000) / 10)
  );
  const [date, setDate] = useState(initiale?.payeeLe ?? prefill?.date ?? '');
  const [provenance, setProvenance] = useState<ProvenanceFournisseur>(
    initiale?.provenance ?? 'france'
  );
  const comptes = useFaits((e) => e.faits.comptes);
  const [compteId, setCompteId] = useState<string>(initiale?.compteId ?? prefill?.compteId ?? '');
  const [categorie, setCategorie] = useState<string>(initiale?.categorie ?? (prefill?.repas === true ? 'Repas' : ''));
  const [retenir, setRetenir] = useState(false);
  const redevable = useFaits((e) => regimeTvaLe(e.faits, jourDuPaiement(date))) === 'assujetti';
  const [erreur, setErreur] = useState<string | null>(null);
  /* La photo reste un fichier EN MÉMOIRE jusqu'à « Enregistrer » : rien n'est déposé
     tant que la dépense n'existe pas. */
  const [photo, setPhoto] = useState<File | null>(null);
  const [refusPhoto, setRefusPhoto] = useState<string | null>(null);

  function soumettre(evenement: React.FormEvent): void {
    evenement.preventDefault();
    const valeur = Number.parseFloat(montant.replace(',', '.'));
    if (!Number.isFinite(valeur) || valeur <= 0) {
      setErreur('Le montant doit être un nombre supérieur à zéro.');
      return;
    }
    const points = Number.parseFloat(taux.replace(',', '.'));
    if (!Number.isFinite(points) || points < 0) {
      setErreur('Le taux de TVA doit être un nombre positif ou nul, lu sur la pièce.');
      return;
    }
    setErreur(null);
    onValider({
      libelle: libelle.trim(),
      fournisseur: fournisseur.trim(),
      provenance,
      montantTtc: euros(valeur),
      tauxTva: ratio(points / 100),
      payeeLe: /^\d{4}-\d{2}-\d{2}$/.test(date) ? dateISO(date) : null,
      // Vide : « non précisé ». Un identifiant qui ne désigne plus aucun compte
      // (jamais offert par la liste) retombe aussi à `null`.
      compteId: comptes.some((c) => c.id === compteId) ? compteId : null,
      // Vide : « non classée » — pas « Autre », qui dirait qu'on a regardé.
      categorie: estCategorieDepense(categorie) ? categorie : null
    }, photo, retenir && categorie !== 'Repas');
  }

  return (
    <form className={styles.formulaire} onSubmit={soumettre}>
      {!correction && (
        <Champ id={`${idChamp}-photo`} libelle="Photo de la pièce">
          {/* Sur téléphone, `capture` ouvre l'appareil photo ; sur ordinateur, c'est le
              sélecteur de fichier. Aucune lecture automatique du ticket : elle
              demanderait un service externe. */}
          <input
            id={`${idChamp}-photo`}
            type="file"
            accept="image/*,application/pdf"
            capture="environment"
            autoFocus={photoDabord}
            onChange={(e) => {
              // Un type ou une taille refusés se disent TOUT DE SUITE, avant que la dépense
              // existe : après l'enregistrement, le message tomberait derrière le détail.
              const f = e.target.files?.[0] ?? null;
              const refus = f === null ? null : motifRefusFichier({ typeMime: f.type, taille: f.size });
              setRefusPhoto(refus);
              setPhoto(refus === null ? f : null);
            }}
          />
          {refusPhoto !== null && <span role="alert" className={styles.verdictDanger}>{refusPhoto}</span>}
          <span className={styles.aide}>
            {photo === null
              ? categorie === 'Repas' ? 'Le ticket. Tu peux l’ajouter plus tard : d’ici là, l’achat reste « sans pièce ».' : 'Facultative. Elle n’est enregistrée qu’avec l’achat : si tu abandonnes, rien n’est gardé.'
              : `${photo.name} — enregistrée avec l’achat.`}
          </span>
        </Champ>
      )}

      <Champ id={`${idChamp}-libelle`} libelle="Libellé">
        <input id={`${idChamp}-libelle`} value={libelle}
          onChange={(e) => setLibelle(e.target.value)} required />
      </Champ>

      <Champ id={`${idChamp}-fournisseur`} libelle="Fournisseur">
        <input id={`${idChamp}-fournisseur`} value={fournisseur}
          onChange={(e) => setFournisseur(e.target.value)} />
      </Champ>

      <Champ id={`${idChamp}-montant`} libelle="Montant TTC (€)">
        <input id={`${idChamp}-montant`} inputMode="decimal" value={montant}
          onChange={(e) => setMontant(e.target.value)} required />
      </Champ>

      <Champ id={`${idChamp}-taux`} libelle="Taux de TVA (%)">
        <input id={`${idChamp}-taux`} inputMode="decimal" value={taux}
          onChange={(e) => setTaux(e.target.value)} />
        {categorie === 'Repas' && (
          <span className={styles.aide}>
            Lis-le sur le ticket. S’il en porte plusieurs, divise la TVA totale par le total hors taxe.
          </span>
        )}
      </Champ>

      <Champ id={`${idChamp}-date`} libelle="Payée le">
        <input id={`${idChamp}-date`} type="date" value={date}
          onChange={(e) => setDate(e.target.value)} />
      </Champ>

      <Champ id={`${idChamp}-provenance`} libelle="Provenance du fournisseur">
        <select id={`${idChamp}-provenance`} value={provenance}
          onChange={(e) => setProvenance(e.target.value as ProvenanceFournisseur)}>
          <option value="france">France</option>
          <option value="ue">Union européenne</option>
          <option value="hors_ue">Hors Union européenne</option>
        </select>
      </Champ>

      <Champ id={`${idChamp}-categorie`} libelle="Catégorie">
        <select id={`${idChamp}-categorie`} value={categorie} onChange={(e) => {
          setCategorie(e.target.value);
          // Le 20 % posé d'avance s'efface, un taux déjà saisi reste.
          if (e.target.value === 'Repas' && !correction && taux === '20') setTaux('');
        }}>
          <option value="">Non classée</option>
          {CATEGORIES_DEPENSE.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        {/* BOI-TVA-DECLA-30-20-20-20, § 130 à 150, version du 19/01/2022, lue le 21/12/2026 :
            https://bofip.impots.gouv.fr/bofip/142-PGP.html
            Rien sur le repas pris seul : aucun texte officiel trouvé, donc rien d'affiché. */}
        {categorie === 'Repas' && redevable && (
          <span className={styles.aide}>
            Jusqu’à 150 € hors taxe, le restaurant peut te laisser écrire toi-même ton nom et ton adresse sur
            le ticket&nbsp;: sans eux, sa TVA ne se déduit pas. Au-delà, il te faut une facture complète.
          </span>
        )}
      </Champ>

      {comptes.length > 0 && (
        <Champ id={`${idChamp}-compte`} libelle="Compte">
          <select id={`${idChamp}-compte`} value={compteId} onChange={(e) => setCompteId(e.target.value)}>
            <option value="">Non précisé</option>
            {comptes.map((c) => <option key={c.id} value={c.id}>{c.libelle}</option>)}
          </select>
        </Champ>
      )}

      {prefill?.peutRevenir === true && categorie !== 'Repas' && (
        <label className={styles.champFichier}>
          <input type="checkbox" checked={retenir} onChange={(e) => setRetenir(e.target.checked)} />
          {' '}Il revient au même montant&nbsp;: la prochaine fois, le classer seul
        </label>
      )}

      {erreur !== null && <p role="alert" className={styles.verdictDanger}>{erreur}</p>}

      <button type="submit" className={styles.actionPrincipale}>
        {correction ? 'Enregistrer la correction' : prefill === undefined ? (photo === null ? 'Ajouter, puis déposer la pièce' : 'Ajouter l’achat') : 'Créer et relier à l’opération'}
      </button>
    </form>
  );
}

function Champ(
  { id, libelle, children }: { id: string; libelle: string; children: React.ReactNode }
) {
  return (
    <p className={styles.champ}>
      <label htmlFor={id}>{libelle}</label>
      {children}
    </p>
  );
}

function Fait({ terme, valeur }: { terme: string; valeur: string }) {
  return (
    <div className={styles.fait}>
      <dt>{terme}</dt>
      <dd><Montant>{valeur}</Montant></dd>
    </div>
  );
}

function Tuile(
  { libelle, soulignee = false, children }: {
    libelle: string;
    /** Liseré ambre : il y a quelque chose à faire. */
    soulignee?: boolean;
    children: ReactNode;
  }
) {
  return (
    <div className={`${styles.tuile} ${soulignee ? styles.tuileSoulignee : ''}`}>
      <span className={styles.libelle}>{libelle}</span>
      <span className={styles.montant}>{children}</span>
    </div>
  );
}

/**
 * Ce que le registre dit une fois replié.
 *
 * La formule est celle de la spec de design, mot pour mot : « n achats · X €
 * TTC · TVA déductible Y € · Z pièce(s) manquante(s) ». Chacun de ces quatre
 * chiffres répond à une question qu'on se pose sans ouvrir la carte — et le
 * dernier est le seul qui appelle une action.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DES NŒUDS, PAS UNE CHAÎNE, ET CE N'EST PAS UN DÉTAIL
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La première version rendait une chaîne, montants compris. Le masquage du mode
 * confidentiel ne cible que `[data-montant]` : une carte repliée affichait donc
 * le total TTC et la TVA déductible EN CLAIR, écran partagé.
 *
 * Et `verifier:confidentialite` ne pouvait pas le voir : les cartes s'ouvrent
 * dépliées, la synthèse n'était pas dans le DOM au moment du contrôle. Un vert
 * qui ne prouve rien — exactement ce contre quoi ce contrôle existe. Le
 * vérificateur replie désormais les cartes avant sa passe.
 */
function synthese(etat: ReturnType<typeof etatAchats>): ReactNode {
  const n = etat.lignes.length;
  const p = etat.resume.sansJustificatif;
  return (
    <>
      {n} achat{n > 1 ? 's' : ''}
      {' · '}<Montant>{eur(etat.resume.totalTtc)}</Montant> TTC
      {' · '}TVA déductible <Montant>{eur(etat.resume.tvaRecuperable)}</Montant>
      {p > 0 && <>{' · '}{p} pièce{p > 1 ? 's' : ''} manquante{p > 1 ? 's' : ''}</>}
    </>
  );
}
