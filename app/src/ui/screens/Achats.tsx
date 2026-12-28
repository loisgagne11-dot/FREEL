import { ecrituresDeLaLigne } from '../../domain/calculs/banque.regroupements';
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { useFaits } from '../../state/store';
import {
  ajouterDepense, attacherJustificatif, definirLienDepense, definirRapprochement, modifierDepense,
  rapprocherMouvement, supprimerDepense
} from '../../state/ecritures.achats';
import { creerRecurrenteDepuis } from '../../state/ecritures.recurrentes';
import { type FiltreCompte, TOUS_LES_COMPTES, aDesLignesSansCompte, filtreEffectif } from '../../state/selecteurs.achats.compte';
import { type FiltrePoste, TOUS_LES_POSTES, duPoste, pageAchats } from '../../state/selecteurs.achats.page';
import { moisCourant, regimeTvaAu } from '../../state/selecteurs';
import type { MouvementBancaire } from '../../domain/calculs/banque';
import { type Granularite, ancreDuMois, decalerMois, finDuMois, periodeCourante } from '../../domain/calculs/periode';
import { type Mois, dateISO, mois as enMois } from '../../domain/types';
import { type StockageJustificatifs, deposerJustificatif, stockageIndexedDB } from '../../infra/justificatifs';
import { Info } from '../components/Info';
import { Sheet } from '../components/Sheet';
import { Vide } from '../components/Vide';
import { composantALaDemande } from '../composantALaDemande';
import { useRoute } from '../useRoute';
import { useEtroit, useTelephone } from '../useTelephone';
import { Montant } from '../components/Montant';
import { eur, eurExact } from '../format';
import { Chiffres, Mailles, PiedDeCarte, TeteDeCarte, nomDuPoste, pluriel } from './Achats.carte';
import { Achats as ListeDAchats, AutresLignes, type Contexte, Groupes } from './Achats.groupes';
import styles from './Achats.module.css';
import carte from './Achats.carte.module.css';

/* Téléchargés au repos : prêts au premier clic, hors de ce que l'écran attend pour s'afficher. */
const FormulaireDepense = composantALaDemande(() => import('./Achats.formulaire').then((m) => m.FormulaireDepense), true);
const MoisParMois = composantALaDemande(() => import('./Achats.graphes').then((m) => m.MoisParMois), true);
const ParCategorie = composantALaDemande(() => import('./Achats.graphes').then((m) => m.ParCategorie), true);
const DetailDepense = lazy(() => import('./Achats.detail'));
const PoidsDesFrais = lazy(() => import('./Achats.poidsFrais').then((m) => ({ default: m.PoidsDesFrais })));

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
const Doublons = lazy(() => import('./Achats.doublons'));
const Reviennent = lazy(() => import('./Achats.revient').then((m) => ({ default: m.Reviennent })));
const RappelArchive = lazy(() => import('./Achats.archive'));

/** Les trois lectures d'une même liste, une à la fois (planche validée le 28/12). */
type Vue = 'ranger' | 'categories' | 'revient';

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
  // « Ajouter la facture » depuis le relevé (`#/achats/piece:<achat>`) : le détail, où elle se dépose.
  const idDeLaPiece = sousRoute.startsWith('piece:') ? decodeURIComponent(sousRoute.slice('piece:'.length)) : null;
  const [panneau, setPanneau] = useState<Panneau>(
    idDeLaPiece !== null ? { type: 'detail', id: idDeLaPiece } : depuisLeReleve !== undefined ? { type: 'ajout', depuis: depuisLeReleve, repas: repasDuReleve }
      : sousRoute === 'depense' ? { type: 'ajout' } : sousRoute === 'photo' ? { type: 'ajout', photoDabord: true } : { type: 'ferme' }
  );
  /* Par l'identifiant : relier l'opération à l'achat qu'on enregistre en change
     l'objet, et le formulaire se rouvrait par-dessus le détail. */
  const idDuReleve = depuisLeReleve?.id;
  useEffect(() => {
    const depuis = useFaits.getState().faits.mouvementsBancaires.find((m) => m.id === idDuReleve);
    if (depuis !== undefined) setPanneau({ type: 'ajout', depuis, repas: repasDuReleve });
    if (sousRoute === 'depense') setPanneau({ type: 'ajout' });
    // « Achat en photo » du Pilote : l'ajout s'ouvre sur la photo.
    if (sousRoute === 'photo') setPanneau({ type: 'ajout', photoDabord: true });
    if (idDeLaPiece !== null) setPanneau({ type: 'detail', id: idDeLaPiece });
  }, [sousRoute, idDuReleve, repasDuReleve, idDeLaPiece]);
  /* Une photo qui n'a pas pu être conservée à l'enregistrement : la dépense existe,
     la pièce non — on le dit, plutôt que de laisser croire qu'elle est jointe. */
  const [alertePiece, setAlertePiece] = useState<string | null>(null);
  /* L'année, pas le mois (planche validée le 22/12) : le mois en cours, souvent
     vide, cachait la pièce manquante d'octobre jusqu'à ce qu'on pense à reculer. */
  const [granularite, setGranularite] = useState<Granularite>('annee');
  const [moisLocal, setMoisLocal] = useState<Mois>(() => moisCourant());
  const mois = moisChoisi ?? moisLocal;
  const changerMois = onMois ?? setMoisLocal;
  /*
   * LE MOIS PARTAGÉ EST L'ANCRE, PAS UN FILTRE DE PLUS.
   *
   * Les mailles disent QUELLE FINESSE, et les flèches déplacent LE mois de
   * l'application. Deux mois empilés en deux filtres donnaient « le mois
   * d'août, dans le mois de mars » : un ensemble vide présenté comme un
   * résultat. Et changer de maille repart du mois qu'on regardait.
   */
  const ancre = useMemo(() => ancreDuMois(mois), [mois]);
  const periode = useMemo(() => periodeCourante(granularite, ancre), [granularite, ancre]);

  /* Le compte restreint les lignes, puis tout se calcule dessus. La catégorie, elle,
     ne filtre que le graphe et sa liste : les chiffres du haut restent ceux du tout. */
  const [filtreChoisi, setFiltreCompte] = useState<FiltreCompte>(TOUS_LES_COMPTES);
  const compte = filtreEffectif(filtreChoisi, faits.comptes);
  const [poste, setPoste] = useState<FiltrePoste>(TOUS_LES_POSTES);
  const [vue, setVue] = useState<Vue>('ranger');
  const page = useMemo(() => pageAchats(faits, periode, compte), [faits, periode, compte]);
  const telephone = useTelephone();
  const etroit = useEtroit('achats');
  // Par `trouver` et non dans les groupes : l'achat qu'on vient de créer sans
  // date, ou d'une autre année, n'est pas dans la période, et son panneau doit
  // pourtant s'ouvrir pour y déposer la pièce.
  const selection = panneau.type === 'detail' ? page.trouver(panneau.id) : null;
  const enEdition = panneau.type === 'edition' ? page.trouver(panneau.id)?.depense ?? null : null;
  // Devinée, elle se préremplit : enregistrer la confirme, la changer la corrige.
  const aCorriger = enEdition === null ? null : { ...enEdition, categorie: page.lire(enEdition).categorie };
  /* En franchise, l'écran ne parle plus de TVA (F8 de l'audit produit, tranché
     par le propriétaire le 6/12 : « comme l'audit ») : un micro en franchise
     n'en récupère aucune. Mais une période qui porte encore de la TVA
     récupérable — l'année où la franchise a été perdue — la garde : on ne
     cache pas un montant qui existe. */
  const avecTva = regimeTvaAu(faits, mois) !== 'franchise' || page.resume.tvaRecuperable > 0;
  const mouvements = useMemo(
    () => new Map(faits.mouvementsBancaires.flatMap((m) => ecrituresDeLaLigne(m, faits.regroupements).map((id) => [id, m] as const))),
    [faits.mouvementsBancaires, faits.regroupements]
  );

  const fermer = useCallback(() => {
    setPanneau({ type: 'ferme' });
    setAlertePiece(null);
    // L'adresse revient à la page : restée sur `depense:<opération>`, un second
    // clic sur « Un achat, avec sa pièce » n'aurait rien rouvert.
    if (/^#\/achats\/./.test(window.location.hash)) window.location.replace('#/achats');
  }, []);
  const ajouter = (): void => setPanneau({ type: 'ajout', photoDabord: telephone });

  async function joindre(id: string, fichier: File): Promise<string | null> {
    try {
      const r = await deposerJustificatif(
        stockage, { nom: fichier.name, typeMime: fichier.type, contenu: fichier }, { nature: 'depense', id }
      );
      if (r.statut === 'refuse') return r.motif;
      attacherJustificatif(id, r.meta.id);
      return null;
    } catch {
      return 'La pièce n’a pas pu être conservée. Rien n’a été enregistré.';
    }
  }

  const dedans = (m: string): boolean => {
    const mm = enMois(m);
    return periode.du === null || periode.au === null || (dateISO(`${mm}-01`) >= periode.du && finDuMois(mm) <= periode.au);
  };
  const choisis = page.lignes.filter((l) => duPoste(poste, l.lue.categorie));
  const depense = choisis.reduce((s, l) => s + l.depense.montantTtc, 0);
  const recuperee = choisis.reduce((s, l) => s + l.tva.recuperable, 0);
  const graphe = page.graphe(poste);
  const duGraphe = graphe.moyenne !== null && (
    <MoisParMois titre={poste === TOUS_LES_POSTES ? 'Mois par mois' : telephone ? `${nomDuPoste(poste)}, ${eur(depense)}` : `${nomDuPoste(poste)}, mois par mois`}
      graphe={graphe} telephone={etroit} dansLaPeriode={dedans} />
  );
  const parCategorie = (
    <ParCategorie postes={page.postes} choisi={poste} telephone={telephone}
      onChoisir={(p) => { setPoste(p); setVue('categories'); }} />
  );
  const contexte: Contexte = {
    telephone: etroit, comptes: faits.comptes, avecTva, sansAnnee: granularite !== 'tout',
    mouvementDe: (id) => mouvements.get(id), onPiece: joindre,
    onOuvrir: (id) => setPanneau({ type: 'detail', id }), onCorriger: (id) => setPanneau({ type: 'edition', id })
  };
  const vues: readonly (readonly [Vue, string])[] = [
    ['ranger', 'À ranger'], ['categories', telephone ? 'Catégories' : 'Par catégorie'], ['revient', 'Ce qui revient']
  ];
  const choixDeVue = (
    <div className={carte.vues} role="group" aria-label="Tes achats, vus">
      {vues.map(([v, nom]) => (
        <button key={v} type="button" aria-pressed={vue === v} onClick={() => { setVue(v); if (v !== 'categories') setPoste(TOUS_LES_POSTES); }}>{nom}</button>
      ))}
    </div>
  );
  const liste = vue === 'ranger' ? (
    <Groupes
      // Une période ou un filtre de plus : la liste repart de ce qui presse là.
      key={`${periode.libelle}|${compte}`} page={page} {...contexte} />
  ) : vue === 'revient' ? (
    <>
      <Suspense fallback={null}>{telephone && duGraphe}<Reviennent liste={page.reviennent} telephone={etroit} /></Suspense>
    </>
  ) : telephone && poste === TOUS_LES_POSTES ? <Suspense fallback={null}>{parCategorie}</Suspense> : (
    <>
      {telephone && <button type="button" className={carte.lien} onClick={() => setPoste(TOUS_LES_POSTES)}><span aria-hidden="true">‹ </span>Toutes les catégories</button>}
      {telephone && <Suspense fallback={null}>{duGraphe}</Suspense>}
      <div className={carte.teteDeListe}>
        {!telephone && <h3>{nomDuPoste(poste)}, <Montant>{eur(depense)}</Montant></h3>}
        <small>{pluriel(choisis.length, 'achat')}{choisis.length > 0 && <>, <Montant>{eurExact(depense / choisis.length)}</Montant> en moyenne</>}
          {recuperee > 0 && <>, <Montant>{eurExact(recuperee)}</Montant> de TVA récupérée</>}</small>
      </div>
      {choisis.length > 0 && <ListeDAchats key={`${periode.libelle}|${compte}|${poste}`} lignes={choisis} {...contexte} parCategorie />}
    </>
  );

  const rienAMontrer = page.nombre === 0 && page.sansDate.length === 0;
  return (
    <>
      <header className={carte.haut}>
        <h1>Tes achats</h1>
        <Mailles valeur={granularite} telephone={telephone} onChoisir={setGranularite} />
        <Info libelle="Ce que tes achats changent">
          {avecTva
            ? 'Une dépense sans pièce ne récupère pas sa TVA : c’est la règle, et elle n’est pas contournable. Une copie numérique ne vaut que si l’on peut montrer qu’elle n’a pas changé depuis son dépôt : FREEL en garde l’empreinte.'
            : 'Au micro, tes frais ne se déduisent pas : l’abattement de 34 % en tient lieu. Garde tes pièces : elles comptent si tu passes au réel.'}
        </Info>
        {!telephone && <button type="button" className={carte.bouton} onClick={ajouter}>Ajouter un achat</button>}
      </header>

      <Suspense fallback={null}><Doublons /></Suspense>
      <section className={carte.carte} aria-label="Achats payés">
        <TeteDeCarte
          page={page}
          telephone={telephone}
          onDecaler={(pas) => changerMois(decalerMois(mois, pas * MOIS_PAR_PAS[granularite]))}
          onAjouter={ajouter}
          filtres={{
            compte, comptes: faits.comptes, sansCompte: aDesLignesSansCompte(faits),
            onCompte: setFiltreCompte
          }}
        />
        <Chiffres page={page} avecTva={avecTva} telephone={telephone} />
        {!telephone && (duGraphe !== false || page.postes.length > 0) && <div className={carte.graphes}><Suspense fallback={null}>{duGraphe}{parCategorie}</Suspense></div>}
        {!telephone && <AutresLignes nombre={page.autresLignes} />}
        {rienAMontrer && (faits.depenses.length === 0
          ? <Vide message="Aucun achat noté. Commence par le dernier : une photo du ticket suffit." />
          : <p className={carte.note}>{compte === TOUS_LES_COMPTES
            ? 'Aucun achat noté sur cette période.' : 'Aucun achat noté sur cette période avec ce filtre.'}</p>)}
        {telephone && faits.depenses.length + page.aNoter.length + page.reviennent.length > 0 && <>{choixDeVue}{vue === 'ranger' && <AutresLignes nombre={page.autresLignes} />}{liste}</>}
        <PiedDeCarte page={page}>
          <Suspense fallback={null}><RappelArchive stockage={stockage} /></Suspense>
        </PiedDeCarte>
      </section>

      {!telephone && faits.depenses.length + page.aNoter.length + page.reviennent.length > 0 && (
        <section className={carte.carte} aria-label="Tes achats, un par un">{choixDeVue}{liste}</section>
      )}

      {/* Le poids des frais, sur l'exercice et non sur la période choisie : un
          ordinateur acheté en juin ferait 80 % du mois. Chargé à part : il
          porte le calcul du comparateur (barèmes, foyer). */}
      {(!telephone || vue === 'ranger') && <Suspense fallback={null}><PoidsDesFrais /></Suspense>}

      <Sheet
        ouvert={selection !== null}
        titre={selection?.depense.libelle || 'Dépense'}
        onFermer={fermer}
      >
        {/* Dans la feuille du détail, où l'on atterrit : sur la page, derrière elle, le message
            passerait inaperçu — surtout au téléphone, où la feuille couvre l'écran. */}
        {alertePiece !== null && <p role="alert" className={styles.verdictDanger}>{alertePiece}</p>}
        {selection !== null && (
          <Suspense fallback={null}><DetailDepense
            key={selection.depense.id}
            ligne={selection}
            categorie={page.lire(selection.depense).categorie}
            stockage={stockage}
            photoInitiale={photoInitiale?.id === selection.depense.id ? photoInitiale.fichier : null}
            banqueReliee={page.banqueReliee}
            onAttacher={(idJustificatif) =>
              attacherJustificatif(selection.depense.id, idJustificatif)}
            onLien={(lien) => definirLienDepense(selection.depense.id, lien)}
            onRapprocher={(e) => definirRapprochement(selection.depense.id, e)}
            onCorriger={() => setPanneau({ type: 'edition', id: selection.depense.id })}
            onSupprimer={() => { supprimerDepense(selection.depense.id); fermer(); }}
          /></Suspense>
        )}
      </Sheet>

      <Sheet ouvert={panneau.type === 'ajout'} titre="Ajouter un achat" onFermer={fermer}>
        {panneau.type === 'ajout' && (
          <Suspense fallback={null}><FormulaireDepense
            // Une clé par opération : passer d'une opération à l'autre doit
            // repartir d'un formulaire neuf, pas garder la saisie précédente.
            key={panneau.depuis?.id ?? 'vierge'}
            depuis={panneau.depuis}
            repasDabord={panneau.repas === true}
            photoDabord={panneau.photoDabord === true || panneau.repas === true}
            onValider={(champs, photo, rythme) => {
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
              // Il revient : l'achat qu'on vient d'enregistrer en est la première fois.
              if (depuis !== undefined && rythme !== null) {
                creerRecurrenteDepuis(depuis.id, {
                  libelle: champs.libelle, fournisseur: champs.fournisseur, tauxTva: champs.tauxTva, provenance: champs.provenance,
                  categorie: champs.categorie ?? null, variable: false, rythme
                }, id);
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
          /></Suspense>
        )}
      </Sheet>

      <Sheet
        ouvert={enEdition !== null}
        titre="Corriger la dépense"
        onFermer={fermer}
      >
        {enEdition !== null && aCorriger !== null && (
          <Suspense fallback={null}><FormulaireDepense
            initiale={aCorriger}
            onValider={(champs) => {
              // SEULEMENT les champs du formulaire. La pièce déposée et l'état
              // de rapprochement ne sont pas des saisies : les renvoyer aux
              // valeurs d'une dépense neuve détacherait le justificatif au
              // premier changement de libellé.
              modifierDepense(enEdition.id, champs);
              setPanneau({ type: 'detail', id: enEdition.id });
            }}
          /></Suspense>
        )}
      </Sheet>
    </>
  );
}
