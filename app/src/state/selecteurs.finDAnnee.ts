/**
 * « Avant le 31 décembre » — la liste de fin d'année (décision 40, lot 80,
 * planche `fin-d-annee.html`).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * QUATRE LIGNES, ET AUCUN CALCUL À ELLE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Chaque ligne LIT une règle qui existe déjà : l'état de la CFE est celui
 * d'Obligations, la marge sous le plafond celle de la Trésorerie, l'option pour
 * le versement libératoire celle du comparateur, le régime réel celle de
 * Simulateurs. Une seconde écriture d'une seule d'entre elles, et la carte
 * dirait en décembre autre chose que l'écran où elle renvoie.
 *
 * Écarté : le changement de périodicité URSSAF. L'Urssaf le dit possible avant
 * le 31 janvier, service-public avant le 31 octobre de l'année d'avant (relevé
 * le 21/12/2026) : tant que les deux se contredisent, aucune date ne s'écrit.
 *
 * Chargé à la demande, en décembre seulement.
 */
import type { DateISO, Euros, Mois, Resolution } from '../domain/types';
import { euros } from '../domain/types';
import { limiteOptionReel } from '../domain/bareme/optionReel';
import { type OptionVlOuverte, optionVlOuverte } from '../domain/bareme/plafondVl';
import { prochainChangementVl } from '../domain/calculs/optionVl.changement';
import { estPrevue } from '../domain/calculs/obligations';
import type { Faits } from './schema';
import { dateDuJour, debutTvaEffectif, vlAu } from './selecteurs';
import { foyerSaisi } from './selecteurs.foyer';
import type { EtatDuPer } from '../domain/calculs/plafondPer';
import { perDeLAnnee } from './selecteurs.per';
import { facturesAEncaisser } from './selecteurs.aEncaisser';
import { obligationsEntre } from './selecteurs.obligations';
import { seuilsDeLAnnee } from './selecteurs.tresorerie';

/**
 * `montant_manquant` : due, mais l'avis n'est pas saisi — elle ne peut être dite
 * ni payée ni à payer de tant.
 */
export type EtatDeLaCfe = 'payee' | 'a_payer' | 'en_retard' | 'montant_manquant' | 'pas_due';

export interface GroupeDeFactures {
  readonly nombre: number;
  /** Hors taxes : l'assiette du plafond, et celle de « N € HT à encaisser ». */
  readonly montant: Euros;
  /** Le client et l'échéance quand la facture est seule : une phrase la nomme. */
  readonly seule: { readonly client: string; readonly echeanceLe: DateISO } | null;
}

export interface FinDAnnee {
  readonly annee: number;
  readonly cfe: { readonly etat: EtatDeLaCfe; readonly payeeLe: DateISO | null };
  readonly factures: {
    /** Échues ou à échéance d'ici le 31 décembre : 2026 ou 2027, selon l'arrivée de l'argent. */
    readonly cetteAnnee: GroupeDeFactures | null;
    /** À échéance l'an prochain. */
    readonly anneeSuivante: GroupeDeFactures | null;
    /**
     * Ce qui reste sous le plafond de l'année, selon que `cetteAnnee` est
     * encaissé en décembre ou en janvier. Négatif : au-dessus. `null` sans
     * facture à départager, ou sans plafond publié pour l'année.
     */
    readonly marge: { readonly enDecembre: Euros; readonly enJanvier: Euros } | null;
  };
  /** Ce qui est noté dans Réglages › Foyer fiscal pour cette année ; `null` quand rien ne l'est. */
  readonly per: Euros | null;
  /** Le plafond recopié de l'avis, et ce qui se perd ; `null` tant qu'il ne l'est pas. */
  readonly plafondPer: EtatDuPer | null;
  readonly options: {
    /** Sous versement libératoire aujourd'hui. */
    readonly vl: boolean;
    /** Un changement déjà noté dans Réglages, et le mois où il prend effet. */
    readonly vlChange: { readonly le: Mois; readonly actif: boolean } | null;
    /** Ce qu'on peut encore demander, et jusqu'à quand. */
    readonly vlOuverte: OptionVlOuverte;
    /** Le dernier jour pour opter pour le réel au titre de cette année. */
    readonly reel: Resolution<DateISO>;
    /** En franchise : l'option pour la TVA reste ouverte. */
    readonly franchise: boolean;
  };
}

export function finDAnnee(faits: Faits, maintenant: Date = new Date()): FinDAnnee {
  const aujourdhui = dateDuJour(maintenant);
  const annee = Number(aujourdhui.slice(0, 4));
  const { historiqueVl, versementLiberatoire, debutActivite } = faits.entreprise;
  const courant = aujourdhui.slice(0, 7) as Mois;

  const factures = facturesAEncaisser(faits, aujourdhui);
  const dernierJour = `${annee}-12-31`;
  // Sans échéance connue, une facture est attendue dès maintenant : la règle de
  // `encaissementsAttendusDetailles`, dont la marge est tirée.
  const cetteAnnee = groupe(factures.filter((f) => (f.echeanceLe ?? aujourdhui) <= dernierJour), aujourdhui);
  const anneeSuivante = groupe(factures.filter((f) => (f.echeanceLe ?? aujourdhui) > dernierJour), aujourdhui);

  const perVerse = foyerSaisi(faits, annee).versementPerDeductible;
  return {
    annee,
    cfe: etatDeLaCfe(faits, annee, aujourdhui),
    factures: { cetteAnnee, anneeSuivante, marge: cetteAnnee === null ? null : marge(faits, maintenant, cetteAnnee.montant) },
    // 0 saisi et rien de saisi disent la même chose ici : aucun versement noté.
    per: perVerse === null || perVerse <= 0 ? null : perVerse,
    plafondPer: perDeLAnnee(faits, maintenant)?.etat ?? null,
    options: {
      vl: vlAu(faits, courant),
      vlChange: prochainChangementVl({ versementLiberatoire, historiqueVl }, courant),
      vlOuverte: optionVlOuverte(aujourdhui, debutActivite),
      reel: limiteOptionReel(annee),
      franchise: debutTvaEffectif(faits) === null
    }
  };
}

/**
 * La CFE de l'année, lue sur l'obligation que montrent « À faire » et
 * Obligations. Relire `faits.echeances` ici aurait ignoré la règle qui dit si
 * elle est due — l'année de création, ou sous le seuil de recettes —, et la
 * carte aurait réclamé un avis qui n'arrivera pas.
 */
function etatDeLaCfe(faits: Faits, annee: number, aujourdhui: DateISO): FinDAnnee['cfe'] {
  const o = obligationsEntre(faits, `${annee}-07-01` as DateISO, `${annee}-12-31` as DateISO, aujourdhui)
    // Depuis juillet : l'acompte de juin est une autre obligation, et les
    // déclarations (1447-C) n'ont pas d'étape de paiement.
    .find((x) => x.dossier === 'cfe' && x.paiement !== undefined);
  if (o?.paiement === undefined) return { etat: 'pas_due', payeeLe: null };
  if (o.paiement.etat === 'fait') return { etat: 'payee', payeeLe: o.paiement.faiteLe };
  if (estPrevue(o)) return { etat: 'montant_manquant', payeeLe: null };
  return { etat: o.paiement.etat === 'en_retard' ? 'en_retard' : 'a_payer', payeeLe: null };
}

/**
 * La marge prévue au 31 décembre est celle de la Trésorerie et de l'Analyse :
 * encaissé, factures à échéance et planning signé. Payées en janvier, ces
 * factures n'y sont plus.
 */
function marge(faits: Faits, maintenant: Date, enAttente: Euros): FinDAnnee['factures']['marge'] {
  const s = seuilsDeLAnnee(faits, maintenant);
  if (s.seuils.plafondMicro.statut === 'refuse') return null;
  const enDecembre = euros(s.seuils.plafondMicro.valeur - s.projete);
  return { enDecembre, enJanvier: euros(enDecembre + enAttente) };
}

function groupe(
  factures: ReturnType<typeof facturesAEncaisser>, aujourdhui: DateISO
): GroupeDeFactures | null {
  const premiere = factures[0];
  if (premiere === undefined) return null;
  const { clientNom, libelle } = premiere.recette;
  return {
    nombre: factures.length,
    montant: euros(factures.reduce((t, f) => t + f.recette.montant, 0)),
    seule: factures.length > 1 ? null
      : { client: clientNom !== '' ? clientNom : libelle, echeanceLe: premiere.echeanceLe ?? aujourdhui }
  };
}
