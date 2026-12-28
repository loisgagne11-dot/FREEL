/**
 * Schéma des FAITS persistés.
 *
 * Seuls les faits sont stockés. Rien de dérivé : ni `dispo`, ni `versable`,
 * ni provisions, ni total de recettes. L'ancienne application stockait des
 * valeurs calculées à côté des faits qui les produisaient, ce qui garantit
 * qu'elles divergent tôt ou tard — c'est l'origine des trois totaux
 * différents pour les mêmes recettes relevés par l'audit.
 *
 * Le numéro de version est obligatoire et sert à la migration. Il ne
 * réutilise PAS le préfixe `freel_v50_` de l'ancienne version, ni la clé
 * `freel_app_version` qui déclenche un `location.reload()` dans le legacy.
 */

import type { ZoneFeries } from '../domain/calculs/calendrier';
import type { DateISO, Euros, Mois, Ratio, TypeActivite } from '../domain/types';
import type { Depense } from '../domain/calculs/depenses';
import type { CaisseRetraite, PeriodeBareme } from '../domain/bareme/urssaf';
import type { ModeReglement } from '../domain/calculs/livreRecettes';
import type { TvaEnDedans } from '../domain/calculs/tvaEnDedans';
import type { TvaNonDue } from '../domain/calculs/tvaNonDue';
import type { MouvementBancaire } from '../domain/calculs/banque';
import type { PeriodeDeclaree } from '../domain/calculs/declarations.declarees';
import type { AjustementJour, Ajustements, Rythme } from '../domain/calculs/planning';
import type { Echeance } from '../domain/calculs/provisions';
import type { FormuleDelai } from '../domain/calculs/delaiPaiement';
import type { PieceAFournir } from '../domain/calculs/pieces';
import type { MouvementDuCompte } from '../domain/calculs/mouvementsCompte';
import type { PeriodeOptionVl } from '../domain/calculs/optionVl';
import type { ModeEmission } from '../domain/calculs/emission';
import type { Lieu } from '../domain/calculs/planning';
import type { CommuneCfe } from '../domain/calculs/communeCfe';
import type { ProjetImmobilier } from '../domain/calculs/financement';
import type { DestinataireCra, EnvoiCra, SuiviCra } from '../domain/calculs/suiviCra';
import type { Compte } from '../domain/calculs/comptes';
import type { RegleClassement } from '../domain/calculs/banque.regles';
import type { Regroupement } from '../domain/calculs/banque.regroupements';
import type { DepenseRecurrente } from '../domain/calculs/depenses.prevues';

/**
 * La dépense est définie par le domaine, pas par le schéma.
 *
 * C'est le sens de la dépendance qui compte : les règles de TVA déductible
 * énoncent ce qu'une dépense doit porter (un identifiant de pièce, pas un
 * booléen ; une provenance, pas une supposition), et le stockage suit. Dans
 * l'autre sens, on stockerait une forme commode dont les règles devraient
 * ensuite s'accommoder.
 */
export type { Depense };
export type { AjustementJour, Ajustements, Rythme };
export type { PieceAFournir };

/*
 * 23 (lot 35) : le motif « impot » d'un mouvement bancaire. Une version
 * antérieure le lirait comme un « sans contrepartie » quelconque et
 * provisionnerait une seconde fois l'impôt déjà viré : elle doit REFUSER
 * ce dossier plutôt que d'en sous-estimer le versable.
 *
 * 24 (lot 31) : la facturation par client — `Mission.facturation` et
 * `Rythme.facturerA`. Une version antérieure les ignorerait et ferait une seule
 * facture au payeur de la mission pour des journées qu'un autre doit payer ;
 * puis, au premier renvoi, les effacerait. Elle doit refuser le dossier.
 *
 * 25 (lot 53) : la déclaration généralisée (`PeriodeDeclaree.nature`,
 * `.periode`), le lien d'un appel URSSAF à sa période (`Echeance.periode`),
 * les faits de TVA (`regimeTva`, `ca3Mensuelle`, `nomExploitant`) et les
 * pièces à fournir. Une version antérieure lirait une période déclarée sans
 * `mois` comme illisible, ou perdrait au premier renvoi les DES déposées, les
 * pièces et les liens — et chaque appel redeviendrait disputé entre deux
 * périodes. Elle doit refuser le dossier.
 *
 * 26 (lot 34-bis) : la caisse de retraite (`Entreprise.caisseRetraite`) et
 * l'histoire de l'option pour le versement libératoire
 * (`Entreprise.historiqueVl`). Une version antérieure calculerait les
 * cotisations d'un affilié Cipav au taux de la SSI, et recalculerait au
 * barème une année passée sous versement libératoire — puis, au premier
 * renvoi, effacerait les deux. Elle doit refuser le dossier.
 *
 * 27 (lot 48) : le carnet de commandes — `Mission.joursCommandes`,
 * `.preavisFinJours`, `.reconduction`, `.probabilite`. Une version antérieure
 * ne compterait pas le volume commandé, n'annoncerait pas une fin au préavis
 * choisi, prendrait l'échéance d'un contrat reconduit pour sa fin — puis, au
 * premier renvoi, effacerait les quatre. Elle doit refuser le dossier.
 *
 * 28 (lot 49, décision 24) : la part gardée au versement se fond dans la
 * réserve — `partGardeeAuVersement` disparaît, `Entreprise.partGardeeRetiree`
 * garde une fois le pourcentage d'avant pour le dire. Une version antérieure
 * relirait un dossier sans part comme « 0 % » et le renverrait avec : un
 * réglage retiré reviendrait d'un autre appareil. Elle doit refuser le dossier.
 *
 * 29 (demandé le 22/11) : les factures émises dans un autre logiciel —
 * `Entreprise.emissionFactures`, `Recette.emisePar`, `Recette.moisFacture`.
 * Une version antérieure proposerait de « revoir » une facture de Tiime sous
 * le document que FREEL reconstruirait, le numéro de Tiime en tête — un faux
 * —, et effacerait au premier renvoi le mois que chaque facture couvre. Elle
 * doit refuser le dossier.
 *
 * 31 (lot 37) : le lieu par défaut d'un client (`Client.lieuParDefaut`) et le
 * suivi des comptes rendus (`Faits.suiviCra`, trois dates par mois et
 * destinataire). Une version antérieure compterait « sans lieu » des journées
 * que le client situe d'avance, laisserait renvoyer un CRA déjà validé — puis,
 * au premier renvoi, effacerait le lieu et les trois dates. Elle doit refuser
 * le dossier.
 *
 * 32 (lot 39) : les comptes bancaires (`Faits.comptes`) et le compte que
 * portent une opération du relevé et une dépense (`compteId`). Une version
 * antérieure afficherait toutes les opérations comme d'un seul compte, ferait
 * doubler le solde d'une opération identique passée sur deux comptes — puis, au
 * premier renvoi, effacerait les comptes et l'attribution de chaque ligne. Elle
 * doit refuser le dossier.
 *
 * 33 (lot 40 ter) : le lien vers une facture rangée ailleurs
 * (`lienPiece`, sur une recette et une dépense). Une version antérieure ne
 * l'afficherait pas — puis, au premier renvoi, l'effacerait. Elle doit refuser
 * le dossier.
 *
 * 34 (lot 52 quater) : les jours de repos de l'année (`joursDeReposParAn`).
 * Une version antérieure compterait tous les jours non posés comme facturables
 * — un TJM plancher trop bas, un objectif de jours trop haut — puis, au premier
 * renvoi, effacerait le réglage. Elle doit refuser le dossier.
 *
 * 35 (lot fiscal) : pensions alimentaires versées, réductions et crédits
 * d'impôt (`pensionsAlimentaires`, `reductionsImpot`, `creditsImpot`). Une
 * version antérieure calculerait l'impôt sans eux — puis, au premier renvoi,
 * les effacerait. Elle doit refuser le dossier.
 *
 * 36 (lot 69 bis) : la TVA à ta charge (`Recette.tvaEnDedans`) et le lien d'un
 * paiement de TVA à son obligation (`Echeance.obligation`). Les éléments de
 * liste sont recopiés entiers, rien ne s'efface ; mais une version antérieure
 * compterait le reçu comme chiffre d'affaires, supposerait une seconde fois la
 * TVA en provision et rangerait le paiement au mois de sa date — une CA12 et
 * une déclaration URSSAF fausses, sans rien dire. Elle doit refuser le dossier.
 * Aucune migration : les deux champs sont facultatifs, et absents avant.
 *
 * 37 (lot 71) : la trace des corrections d'une facture d'un autre logiciel
 * (`Recette.corrections`). Une version antérieure recopierait l'élément
 * entier, mais un fichier relu par elle puis renvoyé n'aurait rien perdu
 * qu'à condition qu'elle ne réécrive jamais la recette — or « Corriger » la
 * réécrit, sans la trace. L'ancienne valeur se perdrait, sans rien dire, et
 * c'est précisément ce que ce champ existe pour empêcher. Elle doit refuser le
 * dossier. Aucune migration : le champ est facultatif, et absent avant.
 * Même schéma, même lot : la zone des jours fériés (`entreprise.zoneFeries`).
 * Une version antérieure compterait le Vendredi saint et le 26 décembre comme
 * facturables en Alsace-Moselle — puis, au premier renvoi, effacerait le
 * réglage.
 *
 * 38 (lot 73) : l'émission électronique (`plateformeAgreee.emetDepuis`), le
 * fait qui éteint le rappel du 01/09/2027. Une version antérieure le lirait
 * sans le voir, puis, au premier nom de plateforme retouché dans ses Réglages,
 * réécrirait la plateforme sans lui : le rappel reviendrait, sans rien dire.
 * Elle doit refuser le dossier. Aucune migration : le champ est facultatif, et
 * absent avant.
 *
 * 39 (lot 83) : un virement vers le compte personnel porte sa part d'impôt et
 * l'année qu'elle règle (`MouvementBancaire.impot`) ; le motif `impot`
 * disparaît, converti par `mouvementsDuSchema4`. Une version antérieure lirait
 * 3 000 € versés là où 600 paient l'impôt : elle garderait ces 600 € au dû et
 * les compterait pour toi, sans rien dire. Elle doit refuser le dossier.
 *
 * 40 (lot 84) : les règles de classement (`reglesClassement`), qui a classé une
 * ligne du relevé (`MouvementBancaire.classement`), et la catégorie « Repas ».
 * Une version antérieure refuserait déjà un repas venu d'un fichier, et
 * effacerait les règles au premier renvoi. Elle doit refuser le dossier.
 * Aucune migration : la liste est de premier niveau, comblée vide, et
 * `classement` est facultatif — absent avant, personne n'avait classé seul.
 *
 * 41 (lot 89) : un paiement URSSAF peut dire qu'il ne règle AUCUNE période
 * (`Echeance.obligation` à `urssaf-regularisation`), ce que `periode: null` ne
 * distinguait pas de « personne ne l'a dit ». Une version antérieure refuserait
 * cette valeur dans un fichier, en la disant illisible : elle doit refuser le
 * dossier pour sa version. Aucune migration : absente, la question se pose.
 *
 * 42 (lot 102) : les catégories « Billet de transport » et « Péage et parking »,
 * dont dépend la TVA récupérable. Une version antérieure refuserait la
 * dépense, ou compterait la TVA du billet : elle doit refuser le dossier.
 * Aucune migration : « Déplacement » reste, et l'écran pose la question.
 *
 * 43 (lot 95) : une facture dit les missions qu'elle couvre (`Recette.missionIds`).
 * Une version antérieure rééditerait un brouillon sans ce champ, et le filtre
 * par mission perdrait la facture. Aucune migration : le champ est facultatif,
 * absent il se retrouve d'après le client et le mois — voir `missionsParFacture`.
 *
 * 44 (lot 99) : le projet immobilier saisi dans « Emprunter »
 * (`projetImmobilier`). Une version antérieure le lirait sans le voir et
 * l'effacerait au premier renvoi. Elle doit refuser le dossier. Aucune
 * migration : le champ est facultatif, et absent avant.
 *
 * 45 (lot 107) : « la TVA n'était pas due » (`Recette.tvaNonDue`). Une version
 * antérieure ne lirait pas la réponse : elle provisionnerait la TVA d'une
 * facture qui n'en doit pas, et rouvrirait l'alerte. Elle doit refuser le
 * dossier. Aucune migration : le champ est facultatif, et absent avant.
 *
 * 46 (lot 108) : le client facturé dans la clé des comptes rendus
 * (`NoteCra.clientFacture`, `SuiviCra.clientFacture`), et qui en reçoit un
 * chaque mois (`envoisCra`). Une version antérieure chercherait les notes par
 * le seul client final, mêlerait celles de deux agences, et effacerait les
 * choix d'envoi au premier renvoi. Elle doit refuser le dossier. Migration :
 * `destinatairesDuSchema45`.
 *
 * 47 (lot 111) : plusieurs lignes du relevé pour une écriture, et l'inverse
 * (`regroupements`), et les dépenses qui reviennent (`depensesRecurrentes`,
 * `Depense.recurrenteId`). Une version antérieure lirait le lien d'une ligne
 * vers un regroupement comme une écriture disparue : ni la ligne ni l'échéance
 * qu'elle paie ne se retrouveraient, et le premier renvoi effacerait les deux
 * listes. Et `Depense.tauxSuppose` : elle récupérerait une TVA que personne n'a
 * lue sur une facture. Elle doit refuser le dossier. Aucune migration : deux
 * listes de premier niveau, vides avant, et des champs facultatifs.
 *
 * 48 (lot 115) : le taux et les bases de CFE que l'administration publie pour
 * la commune du siège (`communeCfe`). Une version antérieure l'effacerait au
 * premier renvoi, et la CFE estimée sortirait des provisions de l'autre
 * appareil. Elle doit refuser le dossier. Aucune migration : facultatif.
 *
 * 49 (lot 116) : les deux montants recopiés de l'avis d'impôt (`avisImpot`).
 * Une version antérieure les effacerait au premier renvoi, et l'erreur trouvée
 * ne se verrait plus. Elle doit refuser le dossier. Aucune migration : facultatif.
 *
 * 50 (lot 119) : un foyer fiscal par année (`foyerAnnee`, `foyersParAnnee`) et
 * l'impôt retenu à la source ; le plafond d'épargne retraite de l'avis
 * (`plafondsPer`) ; les séries qui ne sont pas des doublons. Une version antérieure n'en garderait qu'un, sans
 * année : l'impôt de 2025 se referait sur les revenus de 2026. Elle doit refuser
 * le dossier. Migration : `foyersDuSchema49`.
 *
 * 51 (lot 121) : ce que le démarrage guidé a laissé sans réponse
 * (`aRenseigner`), et les totaux d'un mois encaissés avant FREEL
 * (`Recette.reprise`). Une version antérieure lirait un total de mois comme une
 * facture sans numéro ni client, et le registre se dirait non conforme. Elle
 * doit refuser le dossier. Aucune migration : deux champs facultatifs, absents
 * d'un dossier commencé sans le démarrage.
 *
 * 52 (lot 123) : les écarts de paiement dits normaux (`ecartsNormaux`). Une
 * version antérieure les effacerait au premier renvoi, et l'alerte éteinte
 * sonnerait de nouveau. Elle doit refuser le dossier. Aucune migration : facultatif.
 *
 * 53 (lot 126) : le solde lu sur la banque (`soldeConstate`). Une version
 * antérieure l'effacerait, et calculerait un autre solde des mêmes faits. Elle
 * doit refuser le dossier. Aucune migration : facultatif.
 *
 * 54 (lot 135) : deux catégories d'achat, « Mutuelle » et « Frais bancaires ».
 * Une version antérieure ne les connaît pas et dirait le dossier illisible, au
 * lieu de demander sa mise à jour. Aucune migration : rien n'est reclassé.
 */
export const VERSION_SCHEMA = 54 as const;
/** Cinq semaines de cinq jours ouvrés : ce que le propriétaire prend (6/12). */
export const JOURS_DE_REPOS_PAR_DEFAUT = 25;
export const CLE_STOCKAGE = 'freel.faits.v1' as const;
/** Instantané pris avant la première écriture, pour pouvoir revenir en arrière. */
export const CLE_INSTANTANE_AVANT_MIGRATION = 'freel.instantane.avant-migration.v1' as const;
/** Copie de l'état local prise juste avant un remplacement complet — voir `garderInstantane`. */
export const CLE_AVANT_REMPLACEMENT = 'freel.avant-remplacement.v1' as const;

export interface Entreprise {
  readonly nom: string;
  /**
   * Le prénom de la personne, pour la saluer sur le Pilote — rien d'autre.
   *
   * Il ne figure sur aucun document : une facture porte le nom de
   * l'entreprise. Vide tant qu'il n'est pas saisi, et la salutation s'en passe
   * plutôt que de saluer l'entreprise (« Bonjour Atelier de démonstration »).
   * Jamais écrit dans le code : le dépôt est public.
   */
  readonly prenom: string;
  readonly siret: string;
  /** Début d'activité. Détermine notamment la période d'ACRE. */
  readonly debutActivite: DateISO | null;
  readonly typeActivite: TypeActivite;
  /**
   * La caisse de retraite (schéma 26). Sans objet hors BNC : voir
   * `baremeDeLaCaisse`. Défaut `ssi`, la caisse de droit commun — c'est aussi
   * ce que valait tout dossier d'avant, et l'ancienne application ne la
   * portait pas.
   */
  readonly caisseRetraite: CaisseRetraite;
  readonly acre: boolean;
  /**
   * Régime d'imposition. Discriminant EXCLUSIF (voir bareme/impot).
   *
   * La DERNIÈRE option choisie : celle qui vaut après la dernière période de
   * `historiqueVl` — au 1er janvier prochain, peut-être. Aucun calcul ne la lit
   * directement : ils passent par `vlAu`, qui dit l'option d'un mois.
   */
  readonly versementLiberatoire: boolean;
  /**
   * Ce que valait l'option AVANT (schéma 26) : des périodes closes, triées,
   * sans chevauchement. Vide, l'option du jour vaut depuis toujours — ce que
   * disait tout dossier d'avant. Voir `calculs/optionVl`.
   */
  readonly historiqueVl: readonly PeriodeOptionVl[];
  /** Mois d'assujettissement à la TVA, `null` si en franchise. */
  readonly tvaDepuis: Mois | null;
  readonly tvaIntracom: string;
  readonly iban: string;
  readonly bic: string;
  readonly adresse: string;
  readonly codePostal: string;
  readonly ville: string;
  readonly codeApe: string;
  readonly email: string;
  readonly telephone: string;
  readonly urssafPeriodicite: 'mensuel' | 'trimestriel';
  readonly onboardingFait: boolean;
  /**
   * La plateforme agréée choisie pour RECEVOIR les factures électroniques
   * (obligatoire pour toute entreprise depuis le 01/09/2026), et depuis quand
   * (schéma 22). `null` : non renseignée.
   *
   * Un fait, et non une case « c'est fait » : le rappel « réception
   * obligatoire » était un compte à rebours qui ne savait jamais si l'on était
   * prêt — il disait « en vigueur » un mois, puis se taisait, prêt ou pas.
   * Le nom est saisi par l'utilisateur, jamais proposé par le code : aucune
   * plateforme n'a à figurer dans un dépôt public.
   */
  readonly plateformeAgreee: {
    readonly nom: string;
    readonly depuis: DateISO | null;
    /**
     * Le jour où les factures sont parties par elle, au format électronique
     * (schéma 38). Obligatoire pour une micro-entreprise au 01/09/2027 : un
     * PDF envoyé par courriel ne vaut plus facture envers une entreprise
     * établie en France. Absent ou `null` : pas encore. Un fait, comme la
     * réception — le rappel s'éteint quand il est saisi.
     */
    readonly emetDepuis?: DateISO | null;
  } | null;
  /**
   * Option pour le paiement de la TVA d'après les débits (schéma 22).
   *
   * Un prestataire de services acquitte la TVA à l'encaissement, sauf option.
   * L'option change l'exigibilité, et elle se porte sur la facture : c'est
   * l'une des quatre mentions ajoutées par la réforme de la facturation
   * électronique. Sans objet en franchise en base.
   */
  readonly optionTvaDebits: boolean;
  /**
   * Le régime de TVA d'un redevable (schéma 25) : `simplifie` — une CA12
   * annuelle et deux acomptes — ou `reel_normal` — des CA3. Sans objet en
   * franchise en base.
   *
   * Un FAIT, parce que rien ne le déduit : le réel normal se choisit sur
   * option, et le simplifié est le régime de droit commun d'un micro-
   * entrepreneur qui devient redevable. Défaut `simplifie` pour cette raison.
   * Le régime simplifié est supprimé au 01/01/2027 (loi 2025-127, art. 38 ;
   * annonce DGFiP du 22/09/2026, relevée le 17/11/2026 :
   * https://www.impots.gouv.fr/actualite/le-regime-simplifie-dimposition-la-tva-est-supprime-compter-du-1er-janvier-2027) :
   * le fait garde ce qui valait avant, la règle datée dira ce qui vaut après.
   */
  readonly regimeTva: 'simplifie' | 'reel_normal';
  /**
   * L'option pour une CA3 MENSUELLE au réel normal (schéma 25). Sans option,
   * la CA3 est trimestrielle à partir de 2027 pour qui ne dépasse pas
   * 1 000 000 € (CGI 287, version au 01/01/2027 ; même page de la DGFiP) :
   * `false` par défaut, ce qui ne change rien tant qu'aucune option n'a été
   * prise.
   */
  readonly ca3Mensuelle: boolean;
  /**
   * Le nom de famille de l'exploitant, pour son INITIALE (schéma 25) : le jour
   * de dépôt d'une CA3 d'entreprise individuelle en dépend (CIBS A161-29 —
   * A à H, ou I à Z ; relevé le 17/11/2026 :
   * https://www.legifrance.gouv.fr/codes/id/LEGISCTA000049803706/).
   *
   * Vide par défaut, et il le reste tant qu'il n'est pas saisi : on le
   * demande, on ne le devine pas. Le nom de l'entreprise est souvent une
   * enseigne (« Atelier … ») dont l'initiale n'a rien à voir, et le prénom
   * n'est pas le nom. Jamais écrit dans le code : le dépôt est public.
   */
  readonly nomExploitant: string;
  /**
   * La part gardée à chaque versement que portait le dossier avant le schéma
   * 28, en pourcentage — `null` quand il n'y en avait pas, ou qu'elle a été
   * dite (décision 24).
   *
   * Un pourcentage du versable n'a pas d'équivalent en euros de réserve : il
   * valait 10 % de 7 527 € un jour, 10 % de 300 € le mois suivant. La
   * migration ne le convertit donc pas — elle le garde pour le DIRE une fois,
   * avec la réserve à relever pour qui gardait plus. Sans ce fait, « à te
   * verser » monterait de 10 % au premier chargement, sans un mot.
   */
  readonly partGardeeRetiree: number | null;
  /**
   * Avec quoi les factures s'émettent (schéma 29) : `freel`, qui rédige,
   * numérote et produit le document ; `externe`, un autre logiciel — Tiime ou
   * un autre —, dont FREEL enregistre les factures sans les produire.
   *
   * Défaut `freel` : c'est ce que faisait tout dossier d'avant. Le mode ne
   * réécrit aucune facture passée — chacune garde sa provenance
   * (`Recette.emisePar`) —, il dit seulement ce que l'écran propose : rédiger,
   * ou enregistrer ce qui a été émis ailleurs.
   */
  readonly emissionFactures: ModeEmission;
  /**
   * Les jours fériés qui s'appliquent (schéma 37) : `alsace_moselle` ajoute le
   * Vendredi saint et le 26 décembre, que le droit local y chôme. Absent : le
   * calendrier général — ce que faisait tout dossier d'avant.
   *
   * Le calendrier savait les deux depuis le début, aucun réglage ne le
   * choisissait : un indépendant de Strasbourg voyait ces deux jours comptés
   * facturables — au planning, au CRA, au TJM plancher. Lu seulement par
   * `zoneFeriesDe`.
   */
  readonly zoneFeries?: ZoneFeries;
}

export interface Client {
  readonly id: string;
  readonly nom: string;
  readonly adresse: string;
  readonly siret: string;
  readonly email: string;
  /**
   * Les conditions de paiement habituelles de ce client.
   *
   * Une FORMULE et non un nombre de jours : « 30 jours fin de mois » ne
   * s'exprime pas en jours, et c'est pourtant la formule la plus répandue.
   * Voir `calculs/delaiPaiement`.
   *
   * Ce n'est qu'une valeur PROPOSÉE au moment de créer une facture. L'échéance
   * réelle se fige dans la recette, parce qu'elle est imprimée sur le document
   * envoyé — changer ceci ne réécrit pas le passé.
   */
  readonly delaiPaiement: FormuleDelai;
  /**
   * Code pays ISO à deux lettres. Vide ou `FR` pour un client français.
   *
   * Commande l'obligation de déclaration européenne de services : une
   * prestation vendue à un assujetti d'un autre État membre est déclarable
   * dès le premier euro, franchise en base comprise.
   */
  readonly pays: string;
  /** Numéro de TVA intracommunautaire du client. Obligatoire sur la DES. */
  readonly tvaIntracom: string;
  /**
   * Où ce client voit travailler, d'ordinaire. Les journées dont le lieu n'est
   * pas renseigné s'en complètent À LA LECTURE (`journeesDuMois`) : rien n'est
   * recopié dans le planning, et une journée au lieu explicite garde le sien.
   * Absent ou `null` : aucun défaut, les journées restent « sans lieu » — comportement
   * d'avant le schéma 31. Facultatif au type — comme `Ajustement.lieu` —, pour ne
   * pas obliger chaque constructeur de client à le dire ; la migration le pose
   * à `null` dans chaque élément.
   */
  readonly lieuParDefaut?: Lieu | null;
}

export interface Mission {
  readonly id: string;
  readonly clientId: string | null;
  /** Conservé tel quel quand le client n'a pas pu être rattaché par identifiant. */
  readonly clientNom: string;
  readonly description: string;
  readonly tjm: Euros;
  readonly debut: DateISO | null;
  readonly fin: DateISO | null;
  /**
   * `perdue` existe parce que l'ancienne application l'employait : une
   * mission perdue n'est ni active — son chiffre d'affaires prévisionnel ne
   * compte plus — ni terminée, puisqu'elle n'a rien produit.
   */
  readonly statut: 'active' | 'terminee' | 'prospect' | 'perdue';
  /**
   * Les clients opérationnels de la mission.
   *
   * ───────────────────────────────────────────────────────────────────────
   * QUI FACTURE N'EST PAS QUI OCCUPE LES JOURNÉES
   * ───────────────────────────────────────────────────────────────────────
   *
   * Une mission passée par une agence a DEUX clients de nature différente :
   * celui qui paie — `clientId`, l'agence, qui reçoit la facture — et ceux
   * chez qui on travaille réellement. « Mission via Intermédiaire Démo » peut couvrir
   * deux donneurs d'ordre finaux, chacun avec son rythme et son contact.
   *
   * Les confondre a une conséquence concrète : le CRA se remet au client
   * opérationnel, qui le signe. Un CRA qui mélange deux d'entre eux expose à
   * l'un le volume consacré à l'autre, et ne se fait signer par personne.
   *
   * ───────────────────────────────────────────────────────────────────────
   * IL Y EN A TOUJOURS AU MOINS UN
   * ───────────────────────────────────────────────────────────────────────
   *
   * Le cas courant — un seul client, qui paie et qui occupe — n'est pas une
   * exception mais le cas à une entrée. La liste ne peut donc pas être vide,
   * et l'interface ne montre le concept que lorsqu'il y en a plusieurs :
   * personne n'a à apprendre le mot « client opérationnel » pour saisir une
   * mission ordinaire.
   *
   * C'est ce qui évite la duplication de l'ancienne application, qui portait
   * un rythme sur la mission ET un rythme par entité, plus une table
   * `entiteByDay` pour arbitrer entre les deux. Trois sources pour une même
   * journée finissent toujours par se contredire.
   */
  readonly entites: readonly ClientOperationnel[];
  /**
   * Les conditions de paiement de CETTE mission, ou `null` pour celles du
   * client.
   *
   * Une mission passée par une agence et une vente directe au même nom n'ont
   * pas les mêmes conditions. Le délai du client reste le défaut ; celui-ci le
   * remplace quand il est renseigné.
   *
   * Facultatif comme les autres champs arrivés par migration : une mission
   * d'avant le schéma 13 n'en porte pas, et le comblement se fait à la lecture
   * plutôt qu'en réécrivant quarante jeux d'essai.
   */
  readonly delaiPaiement?: FormuleDelai | null;
  /**
   * La référence de commande du client — bon de commande, numéro d'achat
   * (schéma 22). Mention obligatoire quand le client en émet une : une facture
   * sans elle part souvent en rejet chez les services comptables des grands
   * comptes et des sociétés de portage, et le paiement attend. Reprise sur
   * chaque facture de la mission. Facultative, comme `delaiPaiement`.
   */
  readonly referenceCommande?: string | null;
  /**
   * Comment la mission se facture quand elle a plusieurs clients
   * opérationnels (schéma 24, décision 14).
   *
   * `commune` : une facture au payeur de la mission, une ligne par client
   * opérationnel — le cas de l'agence, qui reçoit tout. `par_client` : chaque
   * journée part au payeur de la plage qui la couvre (`Rythme.facturerA`), et
   * chaque client opérationnel a son brouillon.
   *
   * Absent vaut `commune`, et c'est voulu : c'est ce que l'application faisait
   * jusqu'ici. Un défaut à `par_client` couperait en deux, sans qu'un geste ait
   * été fait, la facture d'une agence qui en attend une.
   */
  readonly facturation?: 'commune' | 'par_client';
  /**
   * Le volume du bon de commande, en jours — demi-journées permises
   * (schéma 27). `null` : aucun volume n'est commandé, la mission court au
   * rythme du planning.
   *
   * Un FAIT, et non le total du planning : « 60 jours commandés » est ce que
   * le client a signé, le planning ce qu'on a prévu d'en faire. Les confondre
   * ferait disparaître l'écart qui compte — vingt jours commandés que plus
   * aucune semaine ne porte, et qu'on découvre à la fin de la mission.
   */
  readonly joursCommandes?: number | null;
  /**
   * Combien de jours avant la fin l'annoncer (schéma 27) ; `null` pour le
   * défaut, `PREAVIS_FIN_PAR_DEFAUT_JOURS` (`calculs/carnetDeCommandes`).
   * `null` et non 60 écrit sur chaque mission : changer le défaut un jour ne
   * doit pas demander de réécrire des dossiers.
   */
  readonly preavisFinJours?: number | null;
  /**
   * La reconduction tacite, par périodes de `dureeMois` (schéma 27). `fin`
   * reste l'échéance de la période EN COURS ; les suivantes se dérivent à la
   * lecture, jamais écrites — une échéance recopiée chaque trimestre finirait
   * par contredire celle d'où elle part.
   */
  readonly reconduction?: { readonly dureeMois: number } | null;
  /**
   * La probabilité d'un PROSPECT, de 0 à 100, facultative (schéma 27). Elle se
   * lit à côté de la mission et n'entre dans aucun total : un carnet pondéré
   * par des pourcentages saisis au jugé se lirait comme un carnet signé.
   */
  readonly probabilite?: number | null;
}

/**
 * Un client opérationnel : là où les journées se passent.
 *
 * Il porte son propre RYTHME, et ses propres AJUSTEMENTS. C'est ce qui permet
 * « lundi-mardi chez l'un, mercredi-jeudi chez l'autre » sans avoir à décider,
 * jour par jour, à qui appartient la journée : chacun a les siens.
 */
export interface ClientOperationnel {
  readonly id: string;
  readonly nom: string;
  /**
   * Teinte du planning, en hexadécimal.
   *
   * Elle ne sert qu'à distinguer deux entités d'un coup d'œil dans la grille.
   * Vide, l'interface en attribue une par rang — une couleur oubliée à la
   * saisie ne doit pas produire deux blocs identiques.
   */
  readonly couleur: string;
  readonly adresse: string;
  readonly contact: string;
  readonly email: string;
  readonly telephone: string;
  /**
   * Le rythme de travail, par plages de dates.
   *
   * C'est LE fait qui remplit le planning : « lundi à jeudi pleins, vendredi
   * à mi-temps ». On le déclare une fois, le planning se remplit tout seul,
   * et on ne corrige ensuite que ce qui s'est passé autrement.
   *
   * Plusieurs plages parce qu'un rythme change en cours de mission — passer
   * à quatre jours en septembre ne doit pas réécrire l'été.
   */
  readonly rythmes: readonly Rythme[];
  /**
   * Ce qui a réellement été travaillé, quand cela diffère du rythme.
   *
   * Une table date → quotité. Un ajustement l'emporte TOUJOURS sur le rythme,
   * y compris à zéro : sans cela, effacer une journée serait impossible, le
   * rythme la remettrait à chaque calcul, et le CRA facturerait un jour qui
   * n'a pas eu lieu.
   */
  readonly ajustements: Ajustements;
}

/**
 * Une recette, au sens du livre des recettes.
 *
 * `encaisseeLe` et `modeReglement` sont OBLIGATOIRES au passage en encaissé :
 * ce sont des mentions du livre des recettes, et l'ancienne application ne
 * les portait pas — ce qui rendait son registre non conforme.
 */
export interface Recette {
  readonly id: string;
  readonly clientNom: string;
  readonly libelle: string;
  readonly montant: Euros;
  readonly emiseLe: DateISO | null;
  readonly encaisseeLe: DateISO | null;
  readonly modeReglement: ModeReglement | null;
  readonly numero: string;
  /**
   * Identifiant de l'écriture que celle-ci annule.
   *
   * Le livre des recettes se tient en AJOUT SEUL : une recette encaissée ne se
   * modifie pas et ne se supprime pas, elle s'annule par une écriture inverse
   * qui laisse la trace de la correction. Un registre qu'on peut réécrire ne
   * prouve rien — et c'est précisément ce qu'un contrôle vérifie.
   */
  readonly annuleEcriture?: string | null;
  /**
   * Date à laquelle la facture a été ENVOYÉE au client.
   *
   * ───────────────────────────────────────────────────────────────────────
   * ÉMISE N'EST PAS ENVOYÉE
   * ───────────────────────────────────────────────────────────────────────
   *
   * Le document peut exister, porter son numéro et sa date, et dormir dans un
   * dossier. C'est même le cas le plus fréquent en fin de mois : on établit
   * les factures d'un coup, on les envoie ensuite.
   *
   * Les confondre coûte deux choses. On relance un client qui n'a jamais reçu
   * la facture — la pire des relances. Et on ne sait pas répondre à « je ne
   * l'ai jamais reçue », qui est la réponse la plus courante à une relance.
   *
   * `null` tant qu'elle n'est pas partie. Une DATE et non un booléen, pour la
   * même raison que partout ailleurs ici : un statut qu'aucune date ne prouve
   * ne prouve rien.
   */
  readonly envoyeeLe?: DateISO | null;
  /**
   * TVA portée par le document, en euros.
   *
   * ───────────────────────────────────────────────────────────────────────
   * UN FAIT DU DOCUMENT, PAS UNE DÉRIVATION
   * ───────────────────────────────────────────────────────────────────────
   *
   * `montant` est le HT — l'assiette du chiffre d'affaires en micro, celle que
   * l'URSSAF réclame. La TVA était calculée à l'émission puis JETÉE, et elle
   * ne se recalcule pas : les lignes de la facture ne sont pas conservées, et
   * une facture peut porter plusieurs taux — 20 %, 10 %, 5,5 %.
   *
   * La supposer à 20 % pour remplir une déclaration serait exactement le
   * chiffre faux qu'on ne veut pas voir partir sur un formulaire officiel.
   *
   * `null` a deux sens qui ne se confondent pas et que le dossier de
   * déclaration distingue : une facture émise EN FRANCHISE ne porte pas de TVA
   * — c'est zéro, et c'est juste ; une facture d'avant le schéma 9 en portait
   * peut-être une, et on ne la connaît pas. La seconde doit être signalée, pas
   * comptée pour zéro.
   */
  readonly tvaCollectee?: Euros | null;
  /**
   * La TVA prise en dedans du prix reçu (lot 69 bis, `calculs/tvaEnDedans`) :
   * le geste « TVA à ta charge » sur une prestation d'après le passage
   * encaissée sans TVA. Le montant et le document ne bougent pas ; le
   * hors-taxes et la TVA se dérivent (`partsDe`). Schéma 36 : voir
   * `VERSION_SCHEMA`.
   */
  readonly tvaEnDedans?: TvaEnDedans | null;
  /** Pourquoi cette facture ne doit pas la TVA (lot 107, `calculs/tvaNonDue`). */
  readonly tvaNonDue?: TvaNonDue | null;
  /**
   * Le total d'un mois encaissé avant FREEL (schéma 51), saisi au démarrage :
   * ni une facture, ni un client. Le chiffre d'affaires, les plafonds et l'impôt
   * le comptent ; le registre ne lui réclame ni numéro ni mode de règlement, qui
   * sont dans le registre d'avant.
   */
  readonly reprise?: boolean;
  /** Recette globalisée en fin de journée, sans identité de client. */
  readonly globalisee?: boolean;
  /**
   * La référence de commande imprimée sur CETTE facture (schéma 22).
   *
   * Figée à l'émission, comme l'échéance : corriger la référence de la mission
   * ne doit pas réécrire un document que le client a déjà reçu. Facultative :
   * une facture d'avant le schéma 22 n'en portait pas.
   */
  readonly referenceCommande?: string | null;
  /**
   * Les dates auxquelles cette facture a été relancée.
   *
   * ───────────────────────────────────────────────────────────────────────
   * UNE LISTE, PAS UN COMPTEUR NI UN BOOLÉEN
   * ───────────────────────────────────────────────────────────────────────
   *
   * « Je l'ai relancé quand ? » et « combien de fois ? » sont deux questions,
   * et la première est celle qu'on se pose au téléphone. Un compteur répond à
   * la seconde et perd la première ; un booléen perd les deux.
   *
   * Les dates commandent aussi le TON : le premier message est un rappel, le
   * deuxième est ferme, le troisième une mise en demeure. Sans la trace, on
   * réécrit indéfiniment le même rappel courtois — ou on met en demeure
   * quelqu'un qu'on n'a jamais prévenu.
   */
  readonly relancesLe?: readonly DateISO[];
  /**
   * La date à laquelle la facture est due — celle IMPRIMÉE sur le document.
   *
   * ───────────────────────────────────────────────────────────────────────
   * UN FAIT, PAS UNE DÉRIVÉE
   * ───────────────────────────────────────────────────────────────────────
   *
   * Elle se calculait à la lecture, en ajoutant le délai du client à la date
   * d'émission. Changer les conditions d'un client réécrivait donc
   * rétroactivement l'échéance de toutes ses factures déjà parties : « cette
   * facture était-elle en retard ? » changeait de réponse, et le compteur de
   * retards avec.
   *
   * Or le client, lui, a un papier avec une date dessus. C'est cette date-là
   * qui fait foi, et elle ne bouge plus une fois la facture émise.
   *
   * `null` sur une facture sans date d'émission : rien n'est encore dû.
   */
  readonly echeanceLe?: DateISO | null;
  /**
   * Identifiant du justificatif conservé pour cette recette, ou `null` s'il
   * manque. `undefined` sur une recette d'avant le schéma 16 — voir
   * `recettesDuSchema15` dans `schema.migrations.ts`, qui le comble à `null`.
   *
   * ─────────────────────────────────────────────────────────────────────────
   * UNE FACTURE ÉMISE ICI N'EN A PAS BESOIN — UNE FACTURE VENUE D'AILLEURS, SI
   * ─────────────────────────────────────────────────────────────────────────
   *
   * Une facture établie PAR l'application se reconstruit entièrement depuis
   * les faits — mission, client, montant, numéro — et n'a besoin d'aucun
   * fichier pour exister. Ce champ sert aux factures établies AILLEURS (devis
   * réglé de la main à la main, export d'un autre outil) et à celles reprises
   * de l'ancienne version, qui n'existaient dans son registre que par un
   * booléen `piece: true` sans aucune valeur probante. Comme
   * `Depense.justificatifId` : un identifiant de fichier réellement conservé,
   * jamais un booléen qui ne permettrait pas de retrouver la pièce.
   */
  readonly justificatifId?: string | null;
  /** Où retrouver la facture, rangée ailleurs (schéma 33) : un repère, pas une pièce — voir `lienPiece.ts`. */
  readonly lienPiece?: string | null;
  /**
   * Les lignes du document émis, telles que le client les a reçues.
   *
   * ───────────────────────────────────────────────────────────────────────
   * LE DÉTAIL D'UNE FACTURE NE SE RECONSTRUIT PAS
   * ───────────────────────────────────────────────────────────────────────
   *
   * Jusqu'au schéma 19, une facture émise ne gardait que son total HT, sa TVA
   * et ses désignations mises bout à bout. « Revoir la facture » la rétablissait
   * en une seule ligne au prix du total — un document qui porte le numéro de
   * l'original sans lui ressembler —, et la refusait quand elle mêlait deux
   * taux de TVA. Diviser le total par les jours pour retrouver « 18 j × 430 € »
   * donne un prix arrondi dont le produit ne retombe pas sur le total : le
   * détail ne se devine pas, il se garde.
   *
   * `null` quand il n'est pas conservé : une facture d'avant le schéma 20, une
   * recette saisie sans document, une écriture d'annulation. `null` n'est pas
   * une liste vide — une facture a au moins une ligne.
   */
  readonly lignes?: readonly LigneConservee[] | null;
  /**
   * Le logiciel qui a produit le document (schéma 29). Absent vaut `freel` :
   * c'est ce qu'était toute facture d'avant — voir `emiseParFreel`.
   *
   * Un fait de la facture, et non le mode du jour : une facture de Tiime reste
   * une facture de Tiime le jour où l'on revient à FREEL. Rééditer la première
   * produirait un document que le client n'a jamais reçu, sous un numéro qui
   * n'est pas de FREEL.
   */
  readonly emisePar?: ModeEmission;
  /**
   * Le mois de prestation que la facture couvre (schéma 29), ou `null` quand
   * on ne le sait pas — toute facture d'avant.
   *
   * La facture d'août s'émet souvent début septembre : lue à sa date
   * d'émission, elle couvrirait septembre, et août resterait « à facturer »
   * alors qu'il l'est. Faute de ce fait, la date d'émission reste le repli —
   * voir `moisFactureDe`.
   */
  readonly moisFacture?: Mois | null;
  /**
   * Les missions que la facture couvre (schéma 43), dites au moment où elle
   * naît d'une ligne du planning. Absent sur toute facture d'avant, et sur une
   * facture rédigée sans partir du planning.
   *
   * Le client et le mois ne suffisent pas à le retrouver : deux missions du
   * même client le même mois se reconnaissaient toutes deux dans la facture
   * de l'une, et le filtre « par mission » montrait la même dans les deux.
   */
  readonly missionIds?: readonly string[] | null;
  /**
   * Les corrections reçues, la plus ancienne d'abord (schéma 37) : la date, et
   * les SEULES valeurs qui ont changé, telles qu'elles étaient. Les nouvelles
   * sont la recette elle-même.
   *
   * « Corriger » remplaçait l'ancienne valeur sans trace : un numéro, un mois
   * ou un montant recopiés de travers devenaient introuvables une fois
   * corrigés — et c'est justement ce qu'on cherche quand le relevé de
   * l'autre logiciel ne colle plus. Seul `corrigerFacture` l'écrit.
   */
  readonly corrections?: readonly CorrectionDeFacture[];
}

/** Ce qu'une correction a remplacé, champ par champ. */
export interface CorrectionDeFacture {
  readonly le: DateISO;
  readonly avant: Partial<Pick<Recette,
    'numero' | 'emiseLe' | 'echeanceLe' | 'clientNom' | 'moisFacture' | 'montant' | 'tvaCollectee'>>;
}

/** Une ligne de facture conservée : ce que le document imprimait. */
export interface LigneConservee {
  readonly designation: string;
  readonly quantite: number;
  readonly prixUnitaireHt: Euros;
  readonly tauxTva: Ratio;
}

/**
 * Un jour de congé, avec sa quotité.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LA DEMI-JOURNÉE N'EST PAS UN RAFFINEMENT
 * ─────────────────────────────────────────────────────────────────────────
 *
 * L'ancienne application la gère depuis longtemps — un congé y est écrit
 * `'2026-08-14'` ou `'2026-08-14_half'`. La première version de ce schéma ne
 * portait qu'une liste de dates : elle comptait donc une demi-journée comme
 * une journée entière, gonflant le solde de congés et faussant l'occupation
 * du mois dans le même mouvement.
 */
/**
 * La phrase de tâches accomplies d'une semaine, sur un compte rendu d'activité.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE SEUL FAIT DU CRA QUI SE SAISISSE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Tout le reste du document se DÉRIVE du planning : les jours, leur
 * répartition entre télétravail et présence sur site, les totaux. « Ce que
 * j'ai fait cette semaine-là » ne se déduit d'aucun fait enregistré — ni du
 * rythme, ni de la description de la mission, qui vaut pour toute sa durée.
 * Ne pas l'enregistrer obligerait à le retaper à chaque réédition, ce qui est
 * exactement la ressaisie que ce générateur existe pour supprimer.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LA CLÉ EST LE LUNDI, PAS LE RANG DE LA SEMAINE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « Semaine 2 » se déplace : elle dépend du mois, et du jour où celui-ci
 * commence. Un lundi en date ISO ne bouge pas, et la note reste attachée à la
 * semaine qu'elle décrit même si le découpage du document change.
 */
export interface NoteCra extends DestinataireCra {
  /** Le lundi de la semaine décrite, en date ISO. */
  readonly semaine: DateISO;
  /*
   * Le destinataire porte des NOMS, pas des identifiants : c'est le nom qui est
   * imprimé sur le document. Une note s'écrit pour un client final ; le
   * document réuni de l'agence la relit, il n'en a pas à lui — la retaper deux
   * fois finirait par faire signer deux récits d'une même semaine. Les deux
   * noms vides : une phrase du récapitulatif d'avant le schéma 46.
   */
  readonly texte: string;
}

export interface Conge {
  readonly date: DateISO;
  /** 1 pour une journée, 0,5 pour une demi-journée. */
  readonly quotite: number;
}

export interface SoldeConstate { readonly le: DateISO; readonly montant: Euros }

export interface Faits {
  readonly version: typeof VERSION_SCHEMA;
  readonly entreprise: Entreprise;
  readonly clients: readonly Client[];
  readonly missions: readonly Mission[];
  readonly recettes: readonly Recette[];
  readonly depenses: readonly Depense[];
  /**
   * Jours posés en congé, en dates pleines.
   *
   * L'ancienne application les stockait par mois (`{ '2025-08': [1, 2, 3] }`),
   * ce qui obligeait à reconstruire une date à chaque lecture et rendait
   * impossible une plage à cheval sur deux mois. Une liste de dates se trie,
   * se compare et se déduplique sans conversion.
   */
  readonly conges: readonly Conge[];
  /**
   * Les phrases de tâches accomplies des comptes rendus d'activité.
   *
   * Une liste plate plutôt qu'un dictionnaire imbriqué par mois puis par
   * client : c'est ce qui permet de la filtrer, de la trier et de la
   * dédupliquer sans conversion — le même arbitrage que pour `conges`, dont
   * l'ancienne application faisait un `{ '2025-08': [1, 2, 3] }` qu'il fallait
   * reconstruire à chaque lecture.
   */
  readonly notesCra: readonly NoteCra[];
  /** Envoyé / validé / archivé, par dates. Le statut se dérive : `statutCra`. */
  readonly suiviCra: readonly SuiviCra[];
  /** Qui reçoit un compte rendu chaque mois. Absent : la règle de `recoitChaqueMois`. */
  readonly envoisCra: readonly EnvoiCra[];
  /**
   * Les opérations du compte, importées depuis un relevé.
   *
   * `banqueReliee` a disparu du schéma quand ce champ est apparu : il était
   * devenu DÉRIVABLE — un relevé est disponible si et seulement s'il y a des
   * mouvements. Le conserver aurait enfreint l'invariant « aucune valeur
   * dérivée n'est stockée », et ouvert la possibilité qu'un booléen à `true`
   * coexiste avec une liste vide.
   */
  readonly mouvementsBancaires: readonly MouvementBancaire[];
  /**
   * Les mouvements du compte saisis à la main — frais, intérêts, versements à
   * soi (schéma 30). Ils ne touchent que le solde : voir `MouvementDuCompte`.
   */
  readonly mouvementsDuCompte: readonly MouvementDuCompte[];
  /**
   * Les comptes bancaires de l'utilisateur (schéma 32) : un identifiant, un
   * libellé. Les opérations et les dépenses les désignent par identifiant,
   * jamais par nom. Liste vide : aucun compte déclaré, rien n'est attribué.
   */
  readonly comptes: readonly Compte[];
  /** Ce que tes réponses au relevé disent des lignes suivantes (schéma 40) : voir `banque.regles`. */
  readonly reglesClassement: readonly RegleClassement[];
  /** Plusieurs lignes du relevé pour une écriture, ou l'inverse (schéma 47) : voir `banque.regroupements`. */
  readonly regroupements: readonly Regroupement[];
  /** Les dépenses qui reviennent, dites par l'utilisateur (schéma 47) : voir `depenses.prevues`. */
  readonly depensesRecurrentes: readonly DepenseRecurrente[];
  /**
   * Périodes de barème URSSAF saisies par l'utilisateur.
   *
   * Elles s'ajoutent à celles livrées avec le code, sans les remplacer : les
   * taux officiels changent et l'application ne peut pas être redéployée à
   * chaque publication. Sans cette porte d'entrée, un taux périmé resterait
   * appliqué indéfiniment — ou l'alerte de fraîcheur bloquerait les
   * déclarations sans que personne puisse la lever.
   */
  readonly periodesUrssafAjoutees: readonly PeriodeBareme[];
  readonly soldeInitial: Euros;
  /**
   * La date à laquelle `soldeInitial` était vrai, ou `null` tant qu'elle n'est
   * pas connue.
   *
   * ───────────────────────────────────────────────────────────────────────
   * UN SOLDE SANS DATE NE SE COMBINE PAS AUX FAITS
   * ───────────────────────────────────────────────────────────────────────
   *
   * `soldeInitial` a longtemps été traité comme un point de départ auquel les
   * faits enregistrés depuis (recettes encaissées, dépenses payées, échéances
   * réglées) pouvaient s'ajouter sans risque. C'était faux dès que l'écran
   * Config le décrivait comme « le solde du compte aujourd'hui » : ce montant
   * contient DÉJÀ tous les encaissements et paiements passés. Y rajouter une
   * recette encaissée hier compte le même euro deux fois — dans le sens le
   * plus dangereux, un solde plus haut qu'il ne l'est réellement.
   *
   * Une date résout l'ambiguïté : seuls les faits postérieurs à elle sont
   * ajoutés (voir `domain/calculs/solde.ts`). Sans date, l'application ne
   * peut pas savoir ce qui est déjà dans le montant saisi et s'abstient donc
   * de dériver quoi que ce soit — voir `ProvenanceSolde['sansDate']`.
   *
   * `null` par défaut, y compris pour tout compte migré depuis un schéma
   * antérieur : personne n'a jamais dit à quelle date son solde était vrai,
   * et l'inventer serait fabriquer une date qui n'a pas été vérifiée.
   */
  readonly soldeInitialAu: DateISO | null;
  /**
   * Matelas de sécurité, montant absolu. Source unique (D4).
   *
   * Le fait garde son nom ; l'écran, lui, l'appelle « réserve » depuis le
   * lot 51 (« seuil de sécurité » avant), comme la direction visuelle. Renommer le champ aurait obligé à une migration pour un
   * gain nul — et aurait fait passer le vocabulaire de l'interface dans le
   * stockage, où il n'a rien à faire.
   *
   * Depuis le schéma 28, elle porte seule la prudence : la part gardée à
   * chaque versement s'y est fondue (décision 24). Deux réglages faisaient
   * deux « à te verser » sous le même nom, qui ne tombaient d'accord qu'à 0 %.
   */
  readonly reserve: Euros;
  readonly besoinMensuel: Euros;
  /**
   * Les jours ouvrés de repos que l'on se donne sur une année (schéma 34),
   * 25 par défaut — cinq semaines.
   *
   * Les congés POSÉS s'en décomptent, ils ne s'y ajoutent pas : l'année visée
   * retire `max(repos, congés posés)`, jamais la somme. Sans ce réglage, le TJM
   * plancher comptait tous les jours non posés comme facturables : en juin,
   * avant d'avoir posé l'été, il sortait d'un dixième trop bas. Stocké en jours
   * ouvrés ; « 5 semaines » n'est qu'une façon de le dire à l'écran.
   */
  readonly joursDeReposParAn: number;
  /**
   * L'objectif de chiffre d'affaires encaissé sur l'année civile, ou `null`.
   *
   * ───────────────────────────────────────────────────────────────────────
   * POURQUOI `null` ET NON ZÉRO
   * ───────────────────────────────────────────────────────────────────────
   *
   * « Je ne me suis pas fixé d'objectif » et « mon objectif est de zéro euro »
   * sont deux états différents, et l'écran ne doit pas les confondre : le
   * premier n'affiche rien, le second afficherait un objectif atteint à
   * l'infini dès le premier euro. Zéro comme valeur par défaut aurait aussi
   * fait diviser par zéro tout ce qui rapporte le réalisé à l'objectif.
   *
   * ───────────────────────────────────────────────────────────────────────
   * SUR L'ENCAISSÉ
   * ───────────────────────────────────────────────────────────────────────
   *
   * Le reste de l'application compte en encaissé — plafonds, TVA, impôt,
   * cotisations. Poser l'objectif sur le facturé aurait fabriqué un troisième
   * référentiel, et un objectif « atteint » que le compte n'aurait jamais vu
   * passer.
   */
  readonly objectifCaAnnuel: Euros | null;
  /**
   * Les mois dont la déclaration a été faite, chacun avec sa date (schéma 21 ;
   * une liste de mois nus jusque-là). Opère la bascule entre volets de
   * provisions. Voir `PeriodeDeclaree` pour ce que vaut une date `null`.
   */
  readonly periodesDeclarees: readonly PeriodeDeclaree[];
  /**
   * Les échéances émises : appels de cotisations, avis d'impôt, CFE.
   *
   * ───────────────────────────────────────────────────────────────────────
   * CE FAIT MANQUAIT, ET SON ABSENCE FAUSSAIT TOUT VERS LE HAUT
   * ───────────────────────────────────────────────────────────────────────
   *
   * Les provisions se tiennent en deux volets (D3). Le premier — ce que
   * l'URSSAF ou le fisc ont DÉJÀ appelé — se calculait sur une liste vide,
   * parce qu'aucun écran ne pouvait en créer une. Il valait donc zéro en
   * permanence, et le flux du mois n'avait aucune sortie.
   *
   * L'erreur allait dans le sens dangereux : moins de provisions, donc plus
   * de disponible, donc plus de versable. L'application invitait à se verser
   * de l'argent qui était déjà dû.
   *
   * Une échéance est un FAIT, pas une projection : elle existe parce qu'un
   * appel est arrivé. C'est ce qui la distingue du volet 2, qui estime une
   * dette pas encore appelée.
   */
  readonly echeances: readonly Echeance[];
  /** Conservé brut : la structure de l'ancienne configuration d'IR est reprise sans interprétation. */
  readonly configImpotBrute: Readonly<Record<string, unknown>>;
  /**
   * Nombre de parts du quotient familial, ou `null` tant que rien n'est saisi.
   *
   * ───────────────────────────────────────────────────────────────────────
   * `null` N'EST PAS 1, ET NE LE DEVIENDRA PAS
   * ───────────────────────────────────────────────────────────────────────
   *
   * « Je n'ai pas renseigné mes parts » et « je suis seul, donc une part »
   * sont deux états différents. Poser 1 par défaut ferait afficher une
   * provision d'impôt d'apparence complète à quelqu'un qui a trois parts —
   * et le barème progressif appliqué à un quotient trois fois trop petit
   * surestime l'impôt du simple au double. Le second état se DÉCLARE ; le
   * premier fait refuser le calcul, ce qui est visible.
   */
  readonly partsFiscales: number | null;
  /**
   * Revenus imposables du foyer HORS micro-entreprise, pour l'année.
   *
   * Ils déterminent la tranche marginale dans laquelle le résultat du micro
   * vient s'empiler. Les ignorer sous-estime l'impôt — le sens dangereux.
   * `null` quand rien n'est saisi : le calcul retient alors zéro, mais le
   * DIT, au lieu de présenter le résultat comme complet.
   */
  readonly autresRevenusFoyer: Euros | null;
  /** Versements sur un plan d'épargne retraite, déductibles du revenu global. */
  readonly versementPerDeductible: Euros | null;
  /**
   * Marié ou pacsé, soumis à imposition commune (`true`), seul (`false`), ou
   * `null` tant que rien n'est saisi.
   *
   * Il fixe le plafond de la décote et, depuis le lot fiscal, les parts de
   * base du plafonnement du quotient familial (1 seul, 2 en couple). Les parts ne le disent
   * pas — un parent isolé en a deux, comme un couple sans enfant — et le
   * deviner ferait appliquer la décote d'un couple à qui n'en est pas un.
   */
  readonly impositionCommune: boolean | null;
  /**
   * Les pensions alimentaires versées, en montant annuel (schéma 35),
   * déductibles du revenu global (CGI 156 II, 2°) dans la limite que l'avis
   * applique — l'application ne recopie pas les plafonds.
   *
   * `null` : pas renseigné. Au barème, un des sept faits obligatoires : zéro
   * est une réponse, vide n'en est pas une (planche du tour 2, (c)).
   */
  readonly pensionsAlimentaires: Euros | null;
  /**
   * Les réductions d'impôt de l'année (dons, investissements…), en montant
   * annuel repris de l'avis : elles ne descendent pas l'impôt sous zéro.
   * Un montant plutôt qu'une dépense par catégorie (décision du 6/12) : juste
   * à l'euro près, sans recopier le code des impôts.
   */
  readonly reductionsImpot: Euros | null;
  /** Les crédits d'impôt de l'année (emploi à domicile, garde d'enfant…) : remboursables. */
  readonly creditsImpot: Euros | null;
  /**
   * L'année des sept réponses ci-dessus et d'`impotRetenu` (schéma 50). Absente :
   * rien n'a été daté, elles valent pour toutes. Les autres années sont dans
   * `foyersParAnnee`. Un seul lecteur, `selecteurs.foyer.ts`.
   */
  readonly foyerAnnee?: number;
  /** L'impôt déjà retenu à la source sur les autres revenus du foyer. */
  readonly impotRetenu?: Euros | null;
  readonly foyersParAnnee?: readonly FoyerDeLAnnee[];
  /** Les séries de dépenses identiques dont l'utilisateur a dit « ce ne sont pas des doublons » (schéma 50). */
  readonly pasDesDoublons?: readonly string[];
  /** Le plafond d'épargne retraite recopié de chaque avis (schéma 50), une entrée par année de versement. */
  readonly plafondsPer?: readonly PlafondPer[];
  /**
   * Les pièces que les clients demandent : attestation de vigilance,
   * assurance, avis SIRENE (schéma 25). Leur état — à jour, à renouveler —
   * se dérive des dates, jamais stocké. Voir `PieceAFournir`.
   */
  readonly pieces: readonly PieceAFournir[];
  /**
   * Le projet immobilier saisi dans Synthèse › Emprunter (schéma 44).
   *
   * Seul ce que l'utilisateur a CHANGÉ est écrit : la durée, le taux ou
   * l'autre revenu du foyer qu'il n'a pas touchés suivent la règle, le barème
   * et ses Réglages. Écrits en entier, un taux de départ de décembre 2026
   * resterait dans un dossier imprimé deux ans plus tard. Absent : rien saisi.
   */
  readonly projetImmobilier?: Partial<ProjetImmobilier>;
  /**
   * Ce que l'administration publie pour la commune du siège (schéma 48) : un
   * relevé public, pas un calcul — la CFE estimée, elle, se dérive toujours.
   *
   * Lu dans les fichiers servis avec l'application, il n'existait que sur
   * l'écran Simulateurs : FREEL y annonçait une CFE que le compte ne mettait
   * pas de côté. L'adresse qui l'a trouvée l'accompagne : un siège qui
   * déménage ne garde pas le taux de l'ancienne commune.
   */
  readonly communeCfe?: CommuneDuSiege;
  /** Ce que disent les avis d'impôt reçus (schéma 49), un par année de revenus : des montants recopiés, rien de calculé. */
  readonly avisImpot?: readonly AvisImpot[];
  /** « C'est normal », dit d'une erreur de paiement probable (schéma 52) : l'alerte se tait, à ce montant seulement. */
  readonly ecartsNormaux?: readonly EcartNormal[];
  /** Le solde que la banque affiche au soir de `le`, recopié (schéma 53) : le seul chiffre qui dise si un relevé manque. Signé. */
  readonly soldeConstate?: SoldeConstate | null;
  /**
   * Ce que le démarrage guidé a laissé sans réponse (schéma 51) : une étape
   * passée, un « je ne sais pas ».
   *
   * Un fait et non une déduction : un versement libératoire à « non » peut être
   * une réponse ou un « je ne sais pas », et rien d'autre dans le dossier ne les
   * distingue. Absent : dossier d'avant le démarrage, à qui l'on ne demande rien.
   */
  readonly aRenseigner?: readonly ARenseigner[];
}

/** Les cinq étapes du démarrage, puis les deux questions qui se posent à part. */
export type ARenseigner = 'entreprise' | 'regime' | 'mission' | 'annee' | 'foyer' | 'vl' | 'iban';

/**
 * « Plafond épargne retraite » d'un avis d'impôt : ce qui se verse en `annee`.
 * Le total et ce qui reste se calculent (`selecteurs.per.ts`), ils ne se stockent pas.
 */
export interface PlafondPer {
  readonly annee: number;
  /** « Plafond calculé sur les revenus de » l'année d'avant. */
  readonly deLAnnee: Euros | null;
  readonly nonUtilises: readonly { readonly annee: number; readonly montant: Euros }[];
}

/** Les réponses d'une année de revenus. `null` : pas renseigné, jamais zéro. */
export interface FoyerDeLAnnee {
  readonly annee: number;
  readonly partsFiscales: number | null;
  readonly impositionCommune: boolean | null;
  readonly autresRevenusFoyer: Euros | null;
  readonly impotRetenu: Euros | null;
  readonly versementPerDeductible: Euros | null;
  readonly pensionsAlimentaires: Euros | null;
  readonly reductionsImpot: Euros | null;
  readonly creditsImpot: Euros | null;
}

export interface EcartNormal {
  /** La clé de l'erreur (`selecteurs.ecartsPaiement`) : « urssaf-2026-07 », « impot-2025 ». */
  readonly cle: string;
  /** L'écart accepté. Il change, l'alerte revient : 774 € admis ne valent pas pour 2 300. */
  readonly montant: Euros;
}

export interface AvisImpot {
  /** L'année des revenus, pas celle de l'avis. */
  readonly annee: number;
  readonly impot: Euros;
  readonly prelevementsSociaux: Euros;
}

export interface CommuneDuSiege {
  readonly codePostal: string;
  readonly ville: string;
  readonly commune: CommuneCfe;
}

export function entrepriseVide(): Entreprise {
  return {
    nom: '', prenom: '', siret: '', debutActivite: null, typeActivite: 'BNC', caisseRetraite: 'ssi', acre: false,
    versementLiberatoire: false, historiqueVl: [], tvaDepuis: null, tvaIntracom: '', iban: '',
    bic: '', adresse: '', codePostal: '', ville: '', codeApe: '', email: '',
    telephone: '', urssafPeriodicite: 'mensuel', onboardingFait: false,
    plateformeAgreee: null, optionTvaDebits: false,
    regimeTva: 'simplifie', ca3Mensuelle: false, nomExploitant: '', partGardeeRetiree: null,
    emissionFactures: 'freel'
  };
}

export function faitsVides(): Faits {
  return {
    version: VERSION_SCHEMA,
    entreprise: entrepriseVide(),
    clients: [], missions: [], recettes: [], depenses: [], conges: [], notesCra: [], suiviCra: [], envoisCra: [],
    mouvementsBancaires: [], mouvementsDuCompte: [], comptes: [], reglesClassement: [], regroupements: [], depensesRecurrentes: [], periodesUrssafAjoutees: [],
    soldeInitial: 0 as Euros, soldeInitialAu: null, reserve: 0 as Euros, besoinMensuel: 0 as Euros,
    joursDeReposParAn: JOURS_DE_REPOS_PAR_DEFAUT, objectifCaAnnuel: null,
    periodesDeclarees: [], echeances: [], configImpotBrute: {},
    partsFiscales: null, autresRevenusFoyer: null, versementPerDeductible: null,
    impositionCommune: null, pensionsAlimentaires: null, reductionsImpot: null, creditsImpot: null, pieces: []
  };
}

/**
 * Motif de refus d'un bloc de faits, ou `null` s'il est exploitable.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI VALIDER CE QU'ON A SOI-MÊME ÉCRIT
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Tant que les faits ne venaient que de `localStorage`, un `JSON.parse(...) as
 * Faits` passait : l'application relisait ce qu'elle avait écrit. Dès qu'ils
 * arrivent d'un compte distant, ce n'est plus vrai. Le bloc peut avoir été
 * écrit par une AUTRE version de l'application, sur un autre appareil.
 *
 * Un transtypage laisserait alors entrer un `recettes` qui n'est pas un
 * tableau, et l'erreur n'apparaîtrait qu'à l'affichage, loin de sa cause,
 * après avoir écrasé l'état local. On refuse à l'entrée.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE VERSION PLUS RÉCENTE EST REFUSÉE, PAS RABOTÉE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Si le compte porte un schéma postérieur à celui que ce code connaît, le
 * charger reviendrait à ignorer les champs inconnus — puis à les EFFACER au
 * premier renvoi. Une version ancienne de l'application détruirait ainsi le
 * travail fait sur une plus récente. Elle s'arrête donc.
 *
 * Ce qui est vérifié : la FORME de premier niveau, et que chaque élément d'une
 * liste est bien un enregistrement — voir `motifRefusElements`. Pas la valeur
 * de chaque champ : le prétendre serait mentir sur la portée du contrôle.
 */
export function motifRefusFaits(brut: unknown): string | null {
  if (typeof brut !== 'object' || brut === null || Array.isArray(brut)) {
    return 'Le bloc de faits n’est pas un objet.';
  }
  const o = brut as Record<string, unknown>;

  const version = o['version'];
  if (typeof version !== 'number' || !Number.isInteger(version)) {
    return 'Le bloc de faits ne porte pas de numéro de schéma.';
  }
  if (version > VERSION_SCHEMA) {
    return `Ce compte a été enregistré par une version plus récente de `
      + `l’application (schéma ${version}, connu ici : ${VERSION_SCHEMA}). `
      + `Le charger effacerait ce que cette version-ci ne sait pas lire. `
      + `Mets à jour l’application avant de continuer.`;
  }

  // `echeances` manquait à cette liste : un `echeances: {}` passait, puis
  // faisait tomber l'échéancier au premier `filter`.
  const listes = [
    'clients', 'missions', 'recettes', 'depenses', 'conges', 'notesCra', 'suiviCra', 'envoisCra',
    'mouvementsBancaires', 'mouvementsDuCompte', 'comptes', 'reglesClassement', 'regroupements', 'depensesRecurrentes', 'periodesUrssafAjoutees', 'periodesDeclarees', 'echeances', 'pieces'
  ] as const;
  for (const cle of listes) {
    if (cle in o && !Array.isArray(o[cle])) return `Le champ « ${cle} » devrait être une liste.`;
  }
  const motifElements = motifRefusElements(o, version);
  if (motifElements !== null) return motifElements;

  const nombres = ['soldeInitial', 'reserve', 'besoinMensuel'] as const;
  for (const cle of nombres) {
    const v = o[cle];
    if (cle in o && (typeof v !== 'number' || !Number.isFinite(v))) {
      return `Le champ « ${cle} » devrait être un montant.`;
    }
  }

  // `soldeInitialAu` a le droit d'être absent (compte d'avant le schéma 15)
  // ou `null` (jamais daté) — c'est le comportement d'ABSTENTION que le lot
  // installe, pas une erreur à réparer. Seule une valeur présente qui n'est
  // ni `null` ni une date `AAAA-MM-JJ` est refusée : elle ferait entrer une
  // comparaison de dates fausse dans `soldeDerive`, silencieusement.
  const soldeAu = o['soldeInitialAu'];
  if ('soldeInitialAu' in o && soldeAu !== null
    && (typeof soldeAu !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(soldeAu))) {
    return 'Le champ « soldeInitialAu » devrait être une date, être nul, ou être absent.';
  }

  // L'objectif est le premier montant qui a le droit d'être absent. Le ranger
  // avec les autres l'aurait rendu obligatoire, et un compte d'avant le schéma
  // 10 aurait été refusé pour n'avoir pas fixé d'objectif.
  const objectif = o['objectifCaAnnuel'];
  if ('objectifCaAnnuel' in o && objectif !== null
    && (typeof objectif !== 'number' || !Number.isFinite(objectif))) {
    return 'Le champ « objectifCaAnnuel » devrait être un montant ou être absent.';
  }

  // Les trois faits du foyer fiscal ont le droit d'être absents — aucun compte
  // d'avant le schéma 12 ne les porte — et le droit d'être `null`, qui veut
  // dire « pas renseigné » et non « zéro ». Seule une valeur présente mais qui
  // n'est pas un nombre fini est refusée : elle ferait entrer un `NaN` dans le
  // barème progressif, dont le résultat est un montant d'impôt sans forme.
  // Les trois du schéma 35 suivent la même règle : absents (dossier plus
  // ancien) ou `null` veulent dire « pas renseigné », jamais zéro.
  for (const cle of [
    'partsFiscales', 'autresRevenusFoyer', 'versementPerDeductible', 'pensionsAlimentaires', 'reductionsImpot', 'creditsImpot'
  ] as const) {
    const v = o[cle];
    if (cle in o && v !== null && (typeof v !== 'number' || !Number.isFinite(v))) {
      return `Le champ « ${cle} » devrait être un nombre, être nul, ou être absent.`;
    }
  }
  // Absent : un dossier d'avant le schéma 34, comblé à 25 par la migration.
  // Négatif ou au-delà d'une année ouvrée ferait viser des jours négatifs.
  const repos = o['joursDeReposParAn'];
  if ('joursDeReposParAn' in o
    && (typeof repos !== 'number' || !Number.isFinite(repos) || repos < 0 || repos > 261)) {
    return 'Le champ « joursDeReposParAn » devrait être un nombre de jours entre 0 et 261, ou être absent.';
  }
  const commune = o['impositionCommune'];
  if ('impositionCommune' in o && commune !== null && typeof commune !== 'boolean') {
    return 'Le champ « impositionCommune » devrait être vrai, faux, nul, ou être absent.';
  }

  const entreprise = o['entreprise'];
  if ('entreprise' in o
    && (typeof entreprise !== 'object' || entreprise === null || Array.isArray(entreprise))) {
    return 'Le champ « entreprise » devrait être un objet.';
  }

  /* Schéma 22. Une plateforme qui n'est pas un objet lisible ferait lever
     l'écran Réglages et le rappel « réception obligatoire » à chaque
     ouverture : un fichier hostile n'a pas à pouvoir rendre l'application
     inutilisable. Absente ou nulle : non renseignée. */
  if (estEnregistrement(entreprise)) {
    const plateforme = entreprise['plateformeAgreee'];
    const dateOuRien = (v: unknown): boolean =>
      v === null || v === undefined || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v));
    if (plateforme !== undefined && plateforme !== null && (!estEnregistrement(plateforme)
      || typeof plateforme['nom'] !== 'string'
      || !dateOuRien(plateforme['depuis']) || !dateOuRien(plateforme['emetDepuis']))) {
      return 'Le champ « entreprise.plateformeAgreee » devrait porter un nom et une date, ou être nul.';
    }
    const debits = entreprise['optionTvaDebits'];
    if (debits !== undefined && typeof debits !== 'boolean') {
      return 'Le champ « entreprise.optionTvaDebits » devrait être vrai ou faux.';
    }
  }

  return null;
}

const estEnregistrement = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Position lisible d'un élément fautif : on compte à partir de 1. */
const illisible = (cle: string, i: number): string =>
  `Le champ « ${cle} » contient un élément illisible (n° ${i + 1}). `
  + `Ce fichier ou ce compte est abîmé : rien n’a été chargé.`;

/**
 * Chaque élément de liste est un enregistrement.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UN BLOC ABÎMÉ NE DOIT PAS ENTRER, PARCE QU'IL NE RESSORT PLUS
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le contrôle de premier niveau laissait passer `"depenses": [null]`. Le bloc
 * était accepté, ENREGISTRÉ, puis Pilote, Argent, Activité et Achats levaient
 * « Cannot read properties of null » : écran blanc, et le même écran blanc à
 * chaque ouverture, puisque le bloc était déjà persisté. Seul un vidage
 * manuel du stockage en sortait — en effaçant tout.
 *
 * Les listes d'enregistrements le sont à toutes les versions. Deux exceptions
 * de forme : `periodesDeclarees` a été une liste de mois (des chaînes)
 * jusqu'au schéma 20 — la migration les convertit, il ne faut donc pas les
 * refuser avant elle ; au schéma courant, chaque élément porte sa nature et sa
 * période —, et `conges` a été une liste de dates nues jusqu'au schéma 1 — la
 * migration les convertit, il ne faut donc pas les refuser avant elle.
 *
 * Les listes IMBRIQUÉES des missions ne sont contrôlées qu'au schéma courant :
 * c'est le seul cas où rien ne les reconstruit (`completerFaitsCourants` ne
 * descend pas), alors que la migration réécrit les entités des schémas
 * antérieurs de toute façon.
 *
 * La VALEUR des champs du schéma 25 — nature connue, période à la bonne
 * forme, pièce lisible — se contrôle à l'entrée de ce qui vient d'ailleurs
 * (`schema.exterieur`), pas ici : ce module est lu à chaque ouverture, et un
 * dossier local ne contient que ce que l'application a écrit.
 */
function motifRefusElements(o: Record<string, unknown>, version: number): string | null {
  const enregistrements = [
    'clients', 'missions', 'recettes', 'depenses', 'notesCra', 'suiviCra', 'envoisCra',
    'mouvementsBancaires', 'mouvementsDuCompte', 'comptes', 'reglesClassement', 'regroupements', 'depensesRecurrentes', 'periodesUrssafAjoutees', 'echeances', 'pieces'
  ] as const;
  for (const cle of enregistrements) {
    const liste = o[cle];
    if (!Array.isArray(liste)) continue;
    const i = liste.findIndex((e) => !estEnregistrement(e));
    if (i !== -1) return illisible(cle, i);
  }

  const conges = o['conges'];
  if (Array.isArray(conges)) {
    const i = conges.findIndex((c) => typeof c !== 'string' && !estEnregistrement(c));
    if (i !== -1) return illisible('conges', i);
  }
  const declarees = o['periodesDeclarees'];
  if (Array.isArray(declarees)) {
    /* Au schéma courant, plus rien ne reconstruit la liste : un mois nu, ou
       une période d'avant le schéma 25 (`mois` sans `nature`), y passerait
       pour une période dont la nature vaut `undefined`, que la règle ne
       retrouverait jamais — la période redeviendrait « à déclarer » et sa
       dette, provisionnée une seconde fois, sans un mot. */
    const lisible = (m: unknown): boolean => (version === VERSION_SCHEMA
      ? estEnregistrement(m) && typeof m['nature'] === 'string' && typeof m['periode'] === 'string'
      : typeof m === 'string' || estEnregistrement(m));
    const i = declarees.findIndex((m) => !lisible(m));
    if (i !== -1) return illisible('periodesDeclarees', i);
  }

  if (version !== VERSION_SCHEMA) return null;
  /* Les lignes d'une facture : une liste dans un élément de liste, que rien ne
     reconstruit au schéma courant. Une ligne sans prix numérique ferait lever
     la réédition — et le facturier avec elle — à chaque ouverture. */
  const recettes = o['recettes'];
  if (Array.isArray(recettes)) {
    const i = (recettes as Record<string, unknown>[]).findIndex((r) => !lignesLisibles(r['lignes']));
    if (i !== -1) return illisible('recettes', i);
  }
  if (!Array.isArray(o['missions'])) return null;
  for (const [i, m] of (o['missions'] as Record<string, unknown>[]).entries()) {
    const entites = m['entites'];
    /* Schéma 24. Un mode inconnu se lirait « commune » par défaut et ferait
       une facture au payeur de la mission pour des journées qu'un autre doit
       payer ; un payeur qui n'est pas un nom ne se retrouverait dans aucun
       carnet, et le brouillon partirait sans destinataire. Une plage sans
       bornes lisibles ne couvre aucun jour : ses journées disparaîtraient du
       planning, du CRA et de la facture sans un mot. */
    const facturation = m['facturation'];
    const entitesLisibles = Array.isArray(entites)
      && (facturation === undefined || facturation === 'commune' || facturation === 'par_client')
      && entites.every((e) =>
        estEnregistrement(e)
        && Array.isArray(e['rythmes']) && e['rythmes'].every((r) => estEnregistrement(r)
          && typeof r['du'] === 'string' && typeof r['au'] === 'string'
          && (r['facturerA'] == null || typeof r['facturerA'] === 'string'))
        && estEnregistrement(e['ajustements']));
    if (!entitesLisibles) return illisible('missions', i);
  }
  return null;
}

/** Absentes, nulles, ou une liste de lignes dont chaque champ a son type. */
function lignesLisibles(lignes: unknown): boolean {
  if (lignes === undefined || lignes === null) return true;
  return Array.isArray(lignes) && lignes.every((l) =>
    estEnregistrement(l)
    && typeof l['designation'] === 'string'
    && Number.isFinite(l['quantite'])
    && Number.isFinite(l['prixUnitaireHt'])
    && Number.isFinite(l['tauxTva']));
}

/**
 * Fusionne les défauts d'un bloc DÉJÀ au schéma courant, sans exécuter aucune
 * migration.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI CETTE FONCTION EXISTE À CÔTÉ DE `completerFaits`
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `completerFaits` — dans `schema.migrations.ts` — convertit les schémas
 * antérieurs : congés en simples chaînes, ajustements en nombres nus, TVA
 * jamais posée. Ce code ne sert qu'UNE FOIS dans la vie d'un compte, au
 * passage d'une version à la suivante, et jamais à qui a déjà le schéma
 * courant — la majorité des ouvertures. Il pesait pourtant dans le paquet de
 * PREMIER RENDU, téléchargé par tout le monde à chaque démarrage pour ne
 * jamais s'exécuter chez la plupart.
 *
 * Cette fonction-ci fait le strict nécessaire pour le cas majoritaire — un
 * dossier déjà à `VERSION_SCHEMA` — sans importer le module de migrations :
 * elle comble les champs de PREMIER NIVEAU absents (une écriture interrompue,
 * un stockage édité à la main) exactement comme le fait `completerFaits`,
 * mais ne descend PAS dans les listes. Un compte déjà au schéma courant n'a,
 * par construction, plus de congé écrit en chaîne nue ni d'ajustement en
 * nombre nu : ces formes n'existent qu'à des schémas que `VERSION_SCHEMA` a
 * dépassés depuis longtemps.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * CE N'EST PAS UNE ABSENCE DE GARDE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un bloc corrompu ou partiel — un stockage tronqué par un quota dépassé en
 * cours d'écriture, une entreprise à moitié remplie — reste rattrapé : c'est
 * exactement ce que fait la fusion de surface `{ ...faitsVides(), ...brut }`,
 * complétée par le même comblement de `entreprise` que `completerFaits`. Ce
 * qui manque ici, c'est uniquement la conversion des formats de schémas
 * révolus — pas la protection contre les données absentes.
 *
 * À n'appeler qu'après `motifRefusFaits`, qui seul autorise l'entrée, et
 * seulement quand la version du bloc est ÉGALE à `VERSION_SCHEMA` — voir
 * `infra/migration.ts` (`migrer`), seul appelant légitime.
 */
export function completerFaitsCourants(brut: Record<string, unknown>): Faits {
  const entreprise = (typeof brut['entreprise'] === 'object' && brut['entreprise'] !== null)
    ? brut['entreprise'] as Partial<Entreprise>
    : {};
  return {
    ...faitsVides(),
    ...brut,
    version: VERSION_SCHEMA,
    entreprise: { ...entrepriseVide(), ...entreprise }
  } as Faits;
}

/** La zone des jours fériés : le seul lecteur du réglage. Absent, le calendrier général. */
export const zoneFeriesDe = (faits: { readonly entreprise: Entreprise }): ZoneFeries =>
  faits.entreprise.zoneFeries ?? 'general';
