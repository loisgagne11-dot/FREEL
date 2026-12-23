import { type DateISO, type Euros, type Mois, euros } from '../domain/types';
import { syntheseHebdomadaire } from '../domain/calculs/cra';
import {
  type PeriodeUrssaf, periodeDuMois, periodesADeclarer
} from '../domain/calculs/declarations';
import { statutCra, suiviDe } from '../domain/calculs/suiviCra';
import { moisDeclares } from '../domain/calculs/declarations.declarees';
import { moisDe } from '../domain/types';
import type { BrouillonDeFacture } from '../domain/calculs/brouillon';
import { type DocumentPossible, documentsDuMois, journeesDuMois } from './selecteurs.cra';
import { brouillonEnregistrePour, brouillonsDeFacture } from './selecteurs.brouillon';
import { moisEnChiffres, planningDuMois } from './selecteurs.activite';
import { recettesEncaissees } from './selecteurs';
import type { Faits } from './schema';

/**
 * « Clôturer le mois » : quatre étapes, toutes DÉRIVÉES (lot 55, invariant 2).
 *
 * Le contre-exemple qui fixe la forme : une case « clôturé » qu'on coche. Elle
 * dirait vrai le jour où on la coche et faux dès qu'on corrige une journée ou
 * qu'on émet une facture — et rien ne la rappellerait. Ici, rien n'est stocké :
 * chaque étape se lit à ce que les journées, les factures et les déclarations
 * existantes disent, et se défait toute seule si l'on défait ce qu'elle lit.
 *
 * Les quatre étapes suivent l'ordre où le mois se ferme : on ne rend compte et
 * on ne facture que ce qu'on a vérifié ; on ne déclare que ce qu'on a encaissé.
 */
export type EtatEtape = 'fait' | 'a_faire' | 'a_venir' | 'en_retard';

export interface EtapeJournees {
  readonly etat: EtatEtape;
  readonly joursTravailles: number;
  readonly joursOuvrables: number;
  readonly joursDeConge: number;
  /** Les journées travaillées dont le lieu n'a jamais été dit : le CRA les range « non précisé ». */
  readonly sansLieu: number;
  /** Les jours qui portent plus d'une journée : le compte rendu facturerait trop. */
  readonly enTrop: readonly { readonly date: DateISO; readonly jours: number }[];
}

export interface EtapeComptesRendus {
  /**
   * « Fait » quand chaque destinataire attendu a REÇU le sien. L'étape se disait faite dès que
   * les journées étaient vérifiées : le document était prêt à partir, et le mois
   * s'annonçait bouclé avec un compte rendu que personne n'avait envoyé. Le
   * suivi des envois (lot 44) dit depuis ce qui est parti.
   */
  readonly etat: EtatEtape;
  /** Combien sont envoyés, validés ou archivés, sur `attendus`. */
  readonly envoyes: number;
  /**
   * Ceux qui en reçoivent un chaque mois (`recoitChaqueMois`) : l'agence, ses
   * clients finaux, ou les deux. Compter un document par client final aurait
   * laissé le mois ouvert pour un papier que personne ne demande.
   */
  readonly attendus: readonly DocumentPossible[];
}

export interface EtapeFactures {
  readonly etat: EtatEtape;
  /** Les brouillons que le planning appelle et que rien n'a encore émis. */
  readonly aEmettre: readonly BrouillonDeFacture[];
  /** Émises, mais d'un montant qui ne tombe plus sur le planning. */
  readonly enEcart: readonly BrouillonDeFacture[];
  readonly total: number;
  readonly montantAEmettre: Euros;
  /**
   * Parmi les clients à facturer, ceux qui ont déjà un brouillon ENREGISTRÉ
   * (une facture sans date d'émission). Le brouillon ne dit pas son mois : on
   * ne le rattache pas, on le signale — sans quoi « Préparer » envoyait en
   * créer un second pour le même client (second contrôle du lot 30).
   */
  readonly brouillonsEnregistres: readonly string[];
}

export interface EtapeDeclaration {
  readonly etat: EtatEtape;
  readonly periode: PeriodeUrssaf;
  readonly declaree: boolean;
  /** Ce qui a été ENCAISSÉ sur la période : c'est lui qui se déclare, pas ce qui est facturé. */
  readonly encaisse: Euros;
}

export interface ClotureDuMois {
  readonly mois: Mois;
  readonly journees: EtapeJournees;
  readonly comptesRendus: EtapeComptesRendus;
  readonly factures: EtapeFactures;
  readonly declaration: EtapeDeclaration;
  /** Étapes faites, sur quatre. */
  readonly faites: number;
}

export function clotureDuMois(faits: Faits, m: Mois, aujourdhui: string): ClotureDuMois {
  const chiffres = moisEnChiffres(faits, m);
  const jours = journeesDuMois(faits, m);
  const synthese = syntheseHebdomadaire(m, jours);
  const sansLieu = synthese.parClient.reduce((s, v) => s + v.nonPrecise, 0);

  /* « Vérifiées » : des journées, et chacune dit où elle s'est passée. Un mois
     sans aucune journée n'est pas vérifié, il est vide — « à faire », pas
     « fait » : le CRA d'un mois sans planning ne dirait rien au client. */
  const enTrop = planningDuMois(faits, m).jours
    // La tolérance de `moisEnChiffres` : 0,5 + 0,5 peut dépasser 1 d'un rien.
    .filter((j) => j.retenu > 1.01)
    .map((j) => ({ date: j.date, jours: j.retenu }));
  const journeesFaites = chiffres.joursTravailles > 0 && sansLieu === 0 && enTrop.length === 0;
  const journeesEtape: EtapeJournees = {
    etat: journeesFaites ? 'fait' : 'a_faire',
    joursTravailles: chiffres.joursTravailles,
    joursOuvrables: chiffres.joursOuvrables,
    joursDeConge: chiffres.joursDeConge,
    sansLieu,
    enTrop
  };

  const attendus = documentsDuMois(faits, m).filter((d) => d.chaqueMois);
  const envoyes = attendus.filter((d) => statutCra(suiviDe(faits.suiviCra, m, d)) !== 'a_envoyer').length;
  const comptesRendus: EtapeComptesRendus = {
    // Personne n'en demande : rien à faire. Un mois sans journée, lui, est vide.
    etat: jours.length > 0 && envoyes === attendus.length ? 'fait' : 'a_faire',
    envoyes,
    attendus
  };

  const brouillons = brouillonsDeFacture(faits, m);
  const aEmettre = brouillons.filter((b) => b.dejaEmise === null);
  const enEcart = brouillons.filter((b) => b.dejaEmise !== null && b.ecart !== null && b.ecart.montant !== 0);
  const factures: EtapeFactures = {
    // Rien à facturer ne laisse pas l'étape ouverte : il n'y a rien à faire.
    etat: aEmettre.length === 0 && enEcart.length === 0 ? 'fait' : 'a_faire',
    aEmettre,
    enEcart,
    total: brouillons.length,
    montantAEmettre: euros(aEmettre.reduce((s, b) => s + b.total, 0)),
    // La règle du facturier (`brouillonEnregistrePour`), et non une seconde :
    // la clôture comparait le nom exact, le facturier la clé du nom et le mois.
    brouillonsEnregistres: aEmettre
      .map((b) => b.clientNom)
      .filter((nom) => brouillonEnregistrePour(faits, m, nom) !== null)
  };

  const periodicite = faits.entreprise.urssafPeriodicite;
  const debut = faits.entreprise.debutActivite;
  const declarees = moisDeclares(faits.periodesDeclarees, faits.echeances);
  const toutes = periodesADeclarer(
    recettesEncaissees(faits), periodicite, declarees, aujourdhui,
    debut === null ? null : moisDe(debut)
  );
  const connue = toutes.find((p) => p.mois.includes(m));
  const periode: PeriodeUrssaf = connue ?? periodeDuMois(m, periodicite, aujourdhui);
  const declaree = connue?.declaree ?? periode.mois.every((x) => declarees.includes(x));
  const encaisse = connue?.encaisse ?? euros(0);
  // Une période pas encore close ne se déclare pas : « à venir », pas « à faire ».
  const etatDeclaration: EtatEtape = declaree
    ? 'fait'
    : !periode.close
      ? 'a_venir'
      : aujourdhui > periode.limite ? 'en_retard' : 'a_faire';
  const declaration: EtapeDeclaration = { etat: etatDeclaration, periode, declaree, encaisse };

  const faites = [journeesEtape, comptesRendus, factures, declaration]
    .filter((e) => e.etat === 'fait').length;

  return { mois: m, journees: journeesEtape, comptesRendus, factures, declaration, faites };
}
