import { ecrituresRattachees } from '../domain/calculs/banque.regroupements';
import type { DateISO, Euros, Mois } from '../domain/types';
import { euros } from '../domain/types';
import { joursEntre } from '../domain/dates';
import { type EcritureRapprochable, type MouvementBancaire, type PartImpot, echeanceDuDebit } from '../domain/calculs/banque';
import { estATraiter } from '../domain/calculs/banque.etat';
import type { MouvementDuCompte } from '../domain/calculs/mouvementsCompte';
import { partsDuVirement } from '../domain/calculs/banque.virement';
import type { Faits } from './schema';
import { ecrituresRapprochables } from './selecteurs.rapprochement';

/**
 * Le détail d'un mois de la carte « Rémunération : capacité et versé » (lot 70,
 * T2) : ce qui y est compté comme versé, ce qui reste à trancher au relevé, et
 * la garde contre le double comptage.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DEUX SOURCES ADDITIONNÉES, DONC UNE GARDE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `remunerationDuMois` et `soldeDerive` additionnent la saisie à la main
 * (`versementASoi`) et la ligne du relevé nommée « rémunération ». C'est juste
 * tant que l'utilisateur ne saisit pas ce que son relevé contient déjà — et
 * c'était une limite seulement écrite à l'écran. Le détail du mois est le
 * premier endroit où les deux gestes se côtoient : il doit l'empêcher, pas
 * seulement le dire.
 */

/**
 * Un relevé importé couvre-t-il ce mois ?
 *
 * Le mois est couvert s'il tombe entre le mois de la première et celui de la
 * dernière ligne importée, bornes comprises. Pas « une ligne dans le mois » :
 * un mois creux au milieu d'un relevé — aucun mouvement — est connu, et son
 * versé y vaut vraiment zéro. Les bornes sont prises au mois et non au jour :
 * un relevé qui commence le 15 couvre tout le mois aux yeux de cette garde, et
 * c'est voulu — refuser une saisie de trop coûte un clic au relevé, en
 * accepter une de trop compte le versement deux fois.
 *
 * Tous comptes confondus : un second compte importé sur une autre période
 * élargit la couverture. Le relevé ne dit pas de quel compte part un
 * versement à soi, et la garde ne prétend pas le deviner.
 */
export function releveCouvreLeMois(faits: Faits, m: Mois): boolean {
  let premier: string | null = null;
  let dernier: string | null = null;
  for (const mv of faits.mouvementsBancaires) {
    const mm = mv.date.slice(0, 7);
    if (premier === null || mm < premier) premier = mm;
    if (dernier === null || mm > dernier) dernier = mm;
  }
  return premier !== null && dernier !== null && m >= premier && m <= dernier;
}

/**
 * Le versé d'un mois est-il CONNU ?
 *
 * `remunerationDuMois` rend zéro pour un mois que rien ne couvre : ce zéro
 * n'est pas un constat. Un mois est connu si un relevé le couvre, ou si une
 * saisie à la main y porte un versement — l'utilisateur a dit ce mois-là.
 */
export function verseConnuAuMois(faits: Faits, m: Mois): boolean {
  return releveCouvreLeMois(faits, m)
    || faits.mouvementsDuCompte.some((mv) => mv.nature === 'versementASoi' && mv.date.startsWith(m));
}

export interface VersementCompte {
  readonly id: string;
  readonly date: DateISO;
  /** Ce qui est pour toi, positif : la part d'impôt du virement n'y est pas. */
  readonly montant: Euros;
  /** Ce que le virement comprend d'impôt, à dire à côté. */
  readonly impot: PartImpot | null;
  readonly origine: 'releve' | 'saisie';
  /** Tel qu'importé ou saisi : choisi par un tiers pour le relevé, rendu en texte. */
  readonly libelle: string;
}

/**
 * Les versements comptés sur un mois, avec leur origine.
 *
 * Les MÊMES filtres que `remunerationDuMois`, ligne à ligne : leur somme doit
 * rester égale au versé de la barre (un test le tient). Un détail qui
 * listerait autre chose que ce que la barre additionne ferait chercher une
 * différence qui n'existe pas.
 */
export function versementsDuMois(faits: Faits, m: Mois): readonly VersementCompte[] {
  const releve = faits.mouvementsBancaires
    .filter((mv) => mv.sansContrepartie === 'remuneration' && !mv.ignoree && mv.date.startsWith(m))
    .map((mv): VersementCompte => ({
      id: mv.id, date: mv.date, montant: partsDuVirement(mv).pourToi, origine: 'releve', libelle: mv.libelle,
      impot: mv.impot ?? null
    }));
  const saisies = faits.mouvementsDuCompte
    .filter((mv) => mv.nature === 'versementASoi' && mv.date.startsWith(m))
    .map((mv): VersementCompte => ({
      id: mv.id, date: mv.date, montant: euros(Math.abs(mv.montant)), origine: 'saisie', libelle: mv.libelle,
      impot: null
    }));
  return [...releve, ...saisies].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

export interface DebitATrancher {
  readonly mouvement: MouvementBancaire;
  /**
   * Le débit a exactement le montant d'une échéance ou d'une dépense pas
   * encore rapprochée : il est plus probablement celle-là qu'un versement.
   * Rien n'est décidé pour autant — il passe en dernier.
   */
  readonly ressembleA: 'echeance' | 'depense' | null;
  /** L'échéance en question : l'écran la propose avant de classer le débit autrement. */
  readonly echeance: EcritureRapprochable | null;
}

const MEME_MONTANT = (a: number, b: number): boolean => Math.abs(Math.abs(a) - Math.abs(b)) < 0.005;

/**
 * Les débits du relevé de ce mois sur lesquels personne n'a tranché.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * TOUS, ET RIEN DE DEVINÉ DU LIBELLÉ
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le propriétaire demandait « ce qui ressemble à un versement ». Trier sur le
 * libellé (« VIR », « PERSO ») aurait été faire confiance à un texte choisi par
 * un tiers — la banque, ou l'émetteur d'un prélèvement — et taire la ligne mal
 * libellée, qui est justement celle qu'on cherche. Tous les débits sont donc
 * listés ; seul le MONTANT, qui est un fait, les ordonne : celui qui vaut au
 * centime près une échéance ou une dépense ouverte (même règle que
 * `candidatsPour`) passe en dernier. Aucun n'est précoché.
 */
export function debitsATrancherDuMois(faits: Faits, m: Mois): readonly DebitATrancher[] {
  const rattachees = ecrituresRattachees(faits);
  const ecritures = ecrituresRapprochables(faits);
  const depenses = faits.depenses.filter((d) => !rattachees.has(d.id)).map((d) => d.montantTtc);
  return faits.mouvementsBancaires
    .filter((mv) => mv.montant < 0 && mv.date.startsWith(m) && estATraiter(mv))
    .map((mv): DebitATrancher => {
      const echeance = echeanceDuDebit(mv, ecritures);
      return {
        mouvement: mv,
        echeance,
        ressembleA: echeance !== null ? 'echeance'
          : depenses.some((x) => MEME_MONTANT(x, mv.montant)) ? 'depense' : null
      };
    })
    .sort((a, b) => (Number(a.ressembleA !== null) - Number(b.ressembleA !== null))
      || (a.mouvement.date < b.mouvement.date ? -1 : a.mouvement.date > b.mouvement.date ? 1 : 0));
}

/**
 * Fenêtre du doublon, en jours : un versement saisi « le 30 » à la main et
 * débité le 2 au relevé est le même. Plus étroite que la fenêtre du
 * rapprochement (sept jours, `FENETRE_JOURS`) : celle-ci ne fait que proposer un
 * candidat ; ici, on propose de SUPPRIMER une saisie, et deux versements de
 * même montant à une semaine d'écart peuvent être deux versements.
 */
export const FENETRE_DOUBLON_JOURS = 5;

/**
 * Une saisie à la main que la ligne du relevé compterait une seconde fois si
 * on la marquait « versement à moi » : même montant au centime, à cinq jours
 * au plus — de part et d'autre d'un changement de mois compris. La plus
 * proche en date d'abord.
 */
export function saisieEnDoublon(faits: Faits, mouvementId: string): MouvementDuCompte | null {
  const ligne = faits.mouvementsBancaires.find((mv) => mv.id === mouvementId);
  if (ligne === undefined) return null;
  const ecart = (s: MouvementDuCompte): number => Math.abs(joursEntre(s.date, ligne.date));
  return faits.mouvementsDuCompte
    .filter((s) => s.nature === 'versementASoi' && MEME_MONTANT(s.montant, ligne.montant)
      && ecart(s) <= FENETRE_DOUBLON_JOURS)
    .sort((a, b) => ecart(a) - ecart(b))[0] ?? null;
}
