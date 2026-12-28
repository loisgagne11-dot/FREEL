/**
 * Le solde du compte, dérivé de TOUS les faits enregistrés — pas seulement du
 * relevé importé.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE BUG QUE CE MODULE CORRIGE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `soldeBancaire` (voir `banque.ts`) sommait le solde initial et les
 * mouvements importés — correctement, mais sur une assiette trop étroite.
 * Tant qu'aucun relevé n'était importé, le solde ne bougeait JAMAIS, quoi que
 * l'utilisateur enregistre par ailleurs : des recettes encaissées, des
 * dépenses payées, des échéances URSSAF ou de TVA réglées. La tuile avouait
 * « saisi, aucun relevé importé », mais l'aveu ne corrigeait rien — l'argent
 * réellement entré et sorti restait invisible du calcul.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LÀ OÙ LE RELEVÉ COUVRE, IL FAIT FOI (lot 126, décision 76)
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Jusqu'ici les faits faisaient toujours foi, et une ligne ne comptait qu'une
 * fois classée « sans contrepartie ». Le solde bougeait donc à chaque réponse,
 * alors que l'argent, lui, n'avait pas bougé ; et des dizaines de dépenses
 * reprises de l'ancienne version, jamais passées en banque, le baissaient.
 *
 * Avec une date de départ, le solde est la somme de :
 *
 *   · TOUTES les lignes du relevé postérieures à cette date, répondues ou non.
 *     Deux exceptions : la ligne IGNORÉE, que l'utilisateur a sortie de son
 *     activité, et le virement vers l'AUTRE compte professionnel, dont l'argent
 *     est toujours à lui (`resteSurLAutreCompte`) ;
 *   · les faits que le relevé ne peut pas encore montrer : d'après sa dernière
 *     ligne, d'un trou de plus d'un mois, d'un compte sans relevé, ou payés par
 *     l'autre compte professionnel.
 *
 * Un fait relié à une ligne, ou dont une ligne sans réponse porte le montant
 * exact, est compté PAR la ligne : jamais deux fois. Un fait que le relevé
 * aurait dû montrer et ne montre pas ne compte plus (`lireLeReleve`).
 */

import { type DateISO, type Euros, euros } from '../types';
import type { MouvementBancaire } from './banque';
import { estATraiter } from './banque.etat';
import type { Regroupement } from './banque.regroupements';
import { soldeBancaire } from './banque.solde';
import type { Depense } from './depenses';
import type { MouvementDuCompte } from './mouvementsCompte';
import { type Echeance, type RecetteEncaissee, estPayee } from './provisions';
import { type FaitDate, type LectureDuReleve, lireLeReleve } from './solde.releve';

/**
 * D'où vient le chiffre affiché — jamais tu, toujours vrai.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI PAS `Resolution<Euros>`
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `Resolution<T>` exige de son variant `publie` une `source` et un
 * `verifieLe` — pertinents pour un barème daté, publié par une autorité à
 * une date précise. Un solde n'a rien de tel : sa « source » est l'ensemble
 * mouvant des faits que l'utilisateur vient de saisir, pas un texte officiel
 * qu'on pourrait citer. Forcer `Resolution<T>` obligerait à fabriquer une
 * fausse source — exactement le genre de mensonge que le type existe pour
 * empêcher.
 *
 * Le solde, par ailleurs, n'est JAMAIS « refusé » : une somme de faits connus
 * (fût-elle vide) est toujours défendable, contrairement à un taux qui peut
 * manquer. Ce qui varie, c'est la CONFIANCE qu'on peut lui accorder — d'où ce
 * type dédié, à quatre états qui correspondent aux quatre phrases que l'écran
 * doit pouvoir dire.
 */
export type ProvenanceSolde =
  /**
   * Au moins un fait (recette, dépense ou échéance) ou un mouvement contribue,
   * mais le relevé — s'il existe — laisse des mouvements « à traiter » : le
   * total les compte déjà, sa répartition attend une réponse.
   */
  | 'derive'
  /**
   * Un relevé existe ET chaque mouvement qu'il porte est classé — rapproché
   * à un fait ou déclaré sans contrepartie. Rien n'y attend de décision : le
   * chiffre est celui de la banque autant que celui des faits.
   */
  | 'rapproche'
  /**
   * Ni fait ni relevé : le seul chiffre disponible est celui saisi une fois,
   * en Config. Il peut être juste, mais rien ne le confirme.
   */
  | 'saisi'
  /**
   * Le montant est saisi, mais SANS DATE : `soldeInitialAu` vaut `null`.
   *
   * ─────────────────────────────────────────────────────────────────────────
   * POURQUOI C'EST UN ÉTAT À PART, ET PAS UNE VARIANTE DE « saisi »
   * ─────────────────────────────────────────────────────────────────────────
   *
   * Sans date, l'application ne peut pas savoir si une recette encaissée ou
   * une dépense payée est déjà comptée dans le montant saisi ou si elle est
   * arrivée APRÈS — c'est le bug corrigé par ce lot : un utilisateur qui
   * reportait le solde de sa banque « aujourd'hui » voyait ensuite ses
   * recettes s'y rajouter, alors qu'elles y étaient déjà. Le cas `saisi`
   * (rien d'autre à recouper, la question ne se pose même pas) ne dit pas la
   * même chose que celui-ci, où des faits existent peut-être mais où
   * l'application s'abstient délibérément de les recouper plutôt que de
   * deviner. L'écran doit pouvoir le dire, et inviter à dater le solde plutôt
   * que de laisser croire qu'il est déjà à jour des faits saisis depuis.
   */
  | 'sansDate';

/**
 * D'où vient chaque euro du solde, part par part.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI C'EST RENDU ICI ET NON RECALCULÉ AILLEURS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'écran doit pouvoir répondre à « d'où sort ce solde ». Le refaire dans un
 * module de présentation supposerait de recopier les trois règles de tri de
 * `soldeDerive` — la borne de date, le sort des mouvements rapprochés, et
 * l'abstention totale quand aucune date n'est posée. Elles sont subtiles, et
 * elles ont déjà produit deux bugs à elles seules. Une copie qui en oublierait
 * une afficherait un détail qui ne retombe pas sur son propre total : le
 * lecteur venu vérifier son chiffre repartirait avec une raison de plus de ne
 * pas y croire.
 *
 * La somme signée `depart + recettes − depenses − echeances + releve` vaut
 * `montant`, par construction et non par accord. Un test le vérifie quand
 * même, parce que c'est cette identité que l'écran donne à lire.
 *
 * `depenses` et `echeances` sont POSITIVES : ce sont des montants sortis, et
 * le signe est porté par la formule, pas par la valeur. Les rendre négatives
 * ferait écrire « − −1 200 € » à l'écran le jour où quelqu'un les additionne
 * dans le mauvais sens.
 */
export interface PartsSolde {
  /** Le solde de départ, tel que saisi en Config. */
  readonly depart: Euros;
  /** Ce qui est entré depuis : recettes encaissées retenues. */
  readonly recettes: Euros;
  /** Ce qui est sorti depuis : dépenses payées retenues. Positif. */
  readonly depenses: Euros;
  /** Ce qui est sorti depuis : échéances réglées retenues. Positif. */
  readonly echeances: Euros;
  /**
   * Le net des lignes du relevé comptées, signé : `entrees − sorties`.
   */
  readonly releve: Euros;
  /** Ce que ces lignes ont fait entrer, et sortir. Positifs tous les deux. */
  readonly entrees: Euros;
  readonly sorties: Euros;
  /** Le net des mouvements du compte saisis à la main, après la date du solde. Signé. */
  readonly compte: Euros;
  /**
   * Combien de faits chaque part recouvre.
   *
   * « 12 encaissements » sous un montant permet de reconnaître son propre
   * dossier ; « 43 030 € » seul ne se vérifie contre rien.
   */
  readonly nombres: {
    readonly recettes: number;
    readonly depenses: number;
    readonly echeances: number;
    readonly mouvements: number;
    readonly compte: number;
  };
}

export interface SoldeDetaille {
  readonly montant: Euros;
  readonly provenance: ProvenanceSolde;
  readonly parts: PartsSolde;
  /** Ce que le relevé dit des faits : couverture, absents, rentrées sans réponse. */
  readonly releve: LectureDuReleve;
}

/**
 * D'où vient le solde, avant même de le calculer.
 *
 * Séparée de `soldeDerive` pour se tester seule : la provenance est une
 * question de FAITS PRÉSENTS OU NON, indépendante de leur somme.
 *
 * `soldeInitialAu` gouverne tout : `null`, la fonction rend `sansDate` sans
 * même regarder les faits — voir `ProvenanceSolde['sansDate']` pour pourquoi
 * la question ne se pose pas avant d'avoir une date à laquelle la comparer.
 */
export function provenanceSolde(
  soldeInitialAu: DateISO | null,
  recettesEncaissees: readonly RecetteEncaissee[],
  depenses: readonly Depense[],
  echeances: readonly Echeance[],
  mouvements: readonly MouvementBancaire[],
  mouvementsDuCompte: readonly MouvementDuCompte[] = []
): ProvenanceSolde {
  if (soldeInitialAu === null) return 'sansDate';

  // Seuls les faits POSTÉRIEURS à la date du solde de départ comptent : ceux
  // d'avant ou du jour même sont déjà dans le montant saisi (voir
  // `soldeDerive`). Sans ce filtre, la provenance dirait « derive » pour une
  // recette d'hier qui n'a en réalité rien à dériver — mensonge d'autant plus
  // trompeur qu'il porterait sur la CONFIANCE affichée, pas sur un montant.
  const recettesPosterieures = recettesEncaissees.filter((r) => r.encaisseeLe > soldeInitialAu);
  const depensesPosterieures = depenses.some(
    (d) => d.payeeLe !== null && d.payeeLe > soldeInitialAu
  );
  const echeancesPosterieures = echeances.some(
    (e) => estPayee(e) && (e.payeeLe as DateISO) > soldeInitialAu
  );
  const compteApres = mouvementsDuCompte.some((m) => m.date > soldeInitialAu);
  const aDesFaits = recettesPosterieures.length > 0 || depensesPosterieures || echeancesPosterieures
    || compteApres;
  const aUnReleve = mouvements.length > 0;

  if (!aDesFaits && !aUnReleve) return 'saisi';

  const toutClasse = mouvements.every((m) => !estATraiter(m));
  if (aUnReleve && toutClasse) return 'rapproche';

  return 'derive';
}

/**
 * Le solde, dérivé du solde initial et de tous les faits qui l'ont fait
 * bouger depuis.
 *
 * `soldeInitial` reste le point de départ : le solde À LA DATE `soldeInitialAu`,
 * avant tout fait enregistré depuis (voir `Faits.soldeInitial`). Tout ce qui
 * suit est une somme de faits STRICTEMENT postérieurs à cette date — jamais
 * une seconde façon de calculer le même solde.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * SANS DATE, ON S'ABSTIENT DE DÉRIVER
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `soldeInitialAu` à `null` — un solde saisi avant que ce lot n'existe, ou
 * jamais redaté depuis — ne dit pas si une recette encaissée ou une dépense
 * payée est déjà comprise dans le montant. Les compter quand même reproduit
 * EXACTEMENT le bug que ce module corrige : un solde « aujourd'hui » de
 * 20 000 €, une recette de 10 000 € encaissée hier et donc déjà dans ces
 * 20 000 €, redonnerait 30 000 € — 10 000 € qui n'existent nulle part sur le
 * compte réel. Le calcul revient alors à celui d'avant la dérivation par les
 * faits : le solde initial, plus toutes les lignes du relevé (un relevé importé
 * reste toujours postérieur au solde de départ qu'il prolonge, daté ou non —
 * voir Config, « avant le premier mouvement importé »).
 */
export function soldeDerive(
  soldeInitial: Euros,
  soldeInitialAu: DateISO | null,
  recettesEncaissees: readonly RecetteEncaissee[],
  depenses: readonly Depense[],
  echeances: readonly Echeance[],
  mouvements: readonly MouvementBancaire[],
  mouvementsDuCompte: readonly MouvementDuCompte[] = [],
  regroupements: readonly Regroupement[] = [],
  /** Les absents lus sur le relevé ENTIER, quand on relit un mois passé : voir `faitsAu`. */
  absents: ReadonlySet<string> | null = null
): SoldeDetaille {
  /*
   * SANS DATE, L'ABSTENTION EST TOTALE : aucun fait ne compte, et toutes les
   * lignes comptent. Une première version écartait le mouvement rapproché
   * (« son fait le compte ») ET le fait (« sans date ») : plusieurs milliers
   * d'euros disparaissaient du jeu de démonstration, sans qu'un test bronche.
   *
   * Une opération IGNORÉE reste dehors dans les deux cas : 5 000 € virés sur un
   * livret et écartés par l'utilisateur donnaient deux soldes selon qu'une
   * date était saisie ou non. Voir `MouvementBancaire['ignoree']`.
   *
   * Une ligne d'avant le solde de départ y est déjà : dix euros versés à
   * l'ouverture du compte se comptaient une seconde fois.
   */
  const date = (id: string, le: DateISO, montant: number, compteId: string | null = null): FaitDate => ({ id, le, montant, compteId });
  const vus = lireLeReleve({
    depuis: soldeInitialAu, lignes: mouvements, regroupements,
    faits: soldeInitialAu === null ? [] : [
      ...recettesEncaissees.map((r) => date(r.id, r.encaisseeLe, r.montant + (r.tva ?? 0))),
      ...depenses.flatMap((d) => (d.payeeLe === null ? [] : [date(d.id, d.payeeLe, -d.montantTtc, d.compteId ?? null)])),
      ...echeances.flatMap((e) => (e.payeeLe === null ? [] : [date(e.id, e.payeeLe, -(e.montantPaye ?? e.montant))])),
      ...mouvementsDuCompte.map((m) => date(m.id, m.date, m.montant))
    ]
  }, absents);
  const mouvementsRetenus = vus.lignes;
  const partBanque = soldeBancaire(soldeInitial, mouvementsRetenus);

  // Sans date, aucun fait n'est retenu : voir l'en-tête de la fonction. Avec
  // une date, seuls ceux STRICTEMENT postérieurs le sont — le solde d'un soir
  // contient déjà la journée entière, y compris une recette encaissée ce
  // jour-là.
  const recettesRetenues = soldeInitialAu === null
    ? []
    : recettesEncaissees.filter((r) => r.encaisseeLe > soldeInitialAu && vus.compte(r.id));
  const depensesRetenues = soldeInitialAu === null
    ? []
    : depenses.filter((d) => d.payeeLe !== null && d.payeeLe > soldeInitialAu && vus.compte(d.id));
  const echeancesRetenues = soldeInitialAu === null
    ? []
    : echeances.filter((e) => estPayee(e) && (e.payeeLe as DateISO) > soldeInitialAu && vus.compte(e.id));

  // Les saisies du compte suivent la règle des faits, pas celle du relevé :
  // STRICTEMENT après la date du solde de départ, et aucune sans date (voir
  // `MouvementDuCompte`). Un frais daté d'avant est déjà dans le montant saisi.
  const compteRetenus = soldeInitialAu === null
    ? []
    : mouvementsDuCompte.filter((m) => m.date > soldeInitialAu && vus.compte(m.id));
  const partCompte = compteRetenus.reduce<number>((s, m) => s + m.montant, 0);

  // TTC : c'est ce que le client a versé sur le compte. Le hors-taxe seul
  // faisait manquer la TVA au solde, puis la retranchait une seconde fois au
  // reversement — 800 € calculés pour 1 000 € réels, sur une facture de
  // 1 000 € HT encaissée 1 200 €.
  const partRecettes = recettesRetenues.reduce<number>((s, r) => s + r.montant + (r.tva ?? 0), 0);
  const partDepenses = depensesRetenues.reduce<number>((s, d) => s + d.montantTtc, 0);
  const partEcheances = echeancesRetenues.reduce<number>(
    (s, e) => s + (e.montantPaye ?? e.montant), 0
  );

  return {
    montant: euros(partBanque + partRecettes - partDepenses - partEcheances + partCompte),
    provenance: provenanceSolde(
      soldeInitialAu, recettesEncaissees, depenses, echeances, mouvements, mouvementsDuCompte
    ),
    parts: {
      depart: soldeInitial,
      recettes: euros(partRecettes),
      depenses: euros(partDepenses),
      echeances: euros(partEcheances),
      compte: euros(partCompte),
      // Le net du relevé se déduit du brut plutôt que de se resommer : c'est
      // `soldeBancaire` qui fait l'addition, et la refaire ici en donnerait une
      // seconde version qui finirait par ne plus tomber d'accord avec elle.
      releve: euros(partBanque - soldeInitial),
      entrees: euros(mouvementsRetenus.reduce<number>((t, m) => t + Math.max(0, m.montant), 0)),
      sorties: euros(mouvementsRetenus.reduce<number>((t, m) => t - Math.min(0, m.montant), 0)),
      nombres: {
        recettes: recettesRetenues.length,
        depenses: depensesRetenues.length,
        echeances: echeancesRetenues.length,
        mouvements: mouvementsRetenus.length,
        compte: compteRetenus.length
      }
    },
    releve: vus
  };
}
