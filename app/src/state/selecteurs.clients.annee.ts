/**
 * L'année de tous les clients réunis : ce que la page Clients ouvre (28/12).
 *
 * Elle s'ouvrait sur le premier client de la liste : pour savoir où en était
 * l'année, il fallait additionner les fiches. Rien n'est recompté ici. Le reçu
 * vient de `caEncaisseAnnee` et de `recettesEncaissees`, l'attente et le délai du
 * bilan de l'onglet Factures (`bilanDe`) : deux onglets d'une même page qui
 * diraient deux « à encaisser » ne se croiraient plus ni l'un ni l'autre.
 */
import { estAEncaisser, type FactureSuivie, montantsDeLaFacture } from '../domain/calculs/facturier';
import { bilanDe, dansLaListe, ecartDePaiement, horsTaxesDe } from '../domain/calculs/partiesDesFactures';
import { type DateISO, type Euros, type Mois, dateISO, euros } from '../domain/types';
import { joursEntre } from '../domain/dates';
import type { Faits, Recette } from './schema';
import { caEncaisseAnnee, dateDuJour, recettesEncaissees } from './selecteurs';
import { premierMoisConnu } from './selecteurs.debut';
import { etatDesFactures } from './selecteurs.factures';

export interface MoisDesClients {
  readonly mois: Mois;
  /** Reçu moins remboursé, HT : le chiffre d'affaires du mois. */
  readonly encaisse: Euros;
  /** Remboursé dans le mois, en positif. Le graphe seul ferait croire à un mois faible. */
  readonly rembourse: Euros;
  readonly attendu: Euros;
}

export interface PaiementAttendu {
  readonly recette: Recette;
  readonly echeanceLe: DateISO | null;
  /** Jours d'ici l'échéance ; négatif, en retard d'autant. */
  readonly dans: number | null;
}

export interface PaiementRecu {
  readonly recette: Recette;
  readonly le: DateISO;
  readonly montant: Euros;
  /** Voir `ecartDePaiement`. */
  readonly ecart: number | null;
}

export interface AnneeDesClients {
  readonly aujourdhui: DateISO;
  readonly encaisse: Euros;
  /** Factures payées dans l'année. */
  readonly nombre: number;
  /**
   * Par mois ENTIER, depuis le début de l'activité : le 15 décembre, diviser par
   * douze compterait un mois dont l'argent n'est pas encore arrivé.
   */
  readonly moyenne: { readonly montant: Euros; readonly du: Mois; readonly au: Mois } | null;
  readonly mois: readonly MoisDesClients[];
  readonly aEncaisser: Euros;
  /** `null` dès que la TVA d'une seule facture due est inconnue. */
  readonly aEncaisserTtc: Euros | null;
  readonly enRetard: Euros;
  readonly delai: number | null;
  /** Du plus en retard au plus lointain. */
  readonly attendus: readonly PaiementAttendu[];
  /** Du plus récent au plus ancien. */
  readonly recus: readonly PaiementRecu[];
}

export function anneeDesClients(faits: Faits, annee: number, maintenant: Date = new Date()): AnneeDesClients {
  const aujourdhui = dateDuJour(maintenant);
  const courant = aujourdhui.slice(0, 7) as Mois;
  const rangees = etatDesFactures(faits, maintenant).factures.filter((x) => dansLaListe(x, {
    granularite: 'annee', du: dateISO(`${annee}-01-01`), au: dateISO(`${annee}-12-31`), libelle: String(annee)
  }));
  const bilan = bilanDe(rangees);
  const suivies = rangees.map((x) => x.facture);
  const dues = suivies.filter(estAEncaisser)
    .sort((a, b) => (a.echeanceLe ?? '9').localeCompare(b.echeanceLe ?? '9'));
  const ttc = dues.map((f) => montantsDeLaFacture(f.recette).ttc);
  const entrees = recettesEncaissees(faits).filter((r) => r.encaisseeLe.startsWith(`${annee}-`));

  const mois = Array.from({ length: 12 }, (_, i) => `${annee}-${String(i + 1).padStart(2, '0')}` as Mois)
    .map((m): MoisDesClients => {
      const siennes = entrees.filter((r) => r.encaisseeLe.startsWith(m));
      return {
        mois: m,
        encaisse: somme(siennes.map((r) => r.montant)),
        rembourse: somme(siennes.filter((r) => r.montant < 0).map((r) => -r.montant)),
        attendu: somme(dues.filter((f) => moisAttendu(f, courant) === m).map((f) => horsTaxesDe(f.recette)))
      };
    });

  return {
    aujourdhui, mois,
    encaisse: caEncaisseAnnee(faits, annee),
    nombre: bilan.encaisse.nombre,
    moyenne: moyenneDe(mois, premierMoisConnu(faits), courant),
    aEncaisser: bilan.aEncaisser.total,
    aEncaisserTtc: ttc.includes(null) ? null : somme(ttc.map((m) => m ?? 0)),
    enRetard: bilan.enRetard.total,
    delai: bilan.delai,
    attendus: dues.map(({ recette, echeanceLe }) => ({
      recette, echeanceLe, dans: echeanceLe === null ? null : joursEntre(aujourdhui, echeanceLe)
    })),
    recus: suivies
      // Un remboursement n'est pas un paiement reçu ; la facture qu'il annule, si.
      // Un total repris d'avant FREEL n'a ni client ni échéance.
      .flatMap((f) => (f.recette.encaisseeLe === null || f.statut === 'annulation' || f.recette.reprise === true ? []
        : [{ recette: f.recette, le: f.recette.encaisseeLe, montant: horsTaxesDe(f.recette), ecart: ecartDePaiement(f) }]))
      .sort((a, b) => b.le.localeCompare(a.le))
  };
}

/** En retard, elle est attendue maintenant : la laisser à octobre dessinerait de l'argent à venir dans le passé. */
function moisAttendu({ echeanceLe }: FactureSuivie<Recette>, courant: Mois): string {
  const m = echeanceLe?.slice(0, 7) ?? courant;
  return m < courant ? courant : m;
}

function moyenneDe(mois: readonly MoisDesClients[], premier: Mois | null, courant: Mois): AnneeDesClients['moyenne'] {
  if (premier === null) return null;
  const entiers = mois.filter((m) => m.mois >= premier && m.mois < courant);
  const du = entiers[0]?.mois;
  const au = entiers.at(-1)?.mois;
  if (du === undefined || au === undefined) return null;
  return { montant: euros(somme(entiers.map((m) => m.encaisse)) / entiers.length), du, au };
}

/** Au centime : des dizaines d'additions laissent sinon une poussière que l'égalité des écrans voit. */
const somme = (l: readonly number[]): Euros => euros(Math.round(l.reduce((t, x) => t + x, 0) * 100) / 100);
