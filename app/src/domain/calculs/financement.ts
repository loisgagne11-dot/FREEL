/**
 * Le financement d'un achat immobilier : ce que le projet coûte, ce qu'il faut
 * emprunter, et ce que la règle du taux d'effort en permet.
 *
 * La version banque ne connaissait qu'un apport et un taux : elle disait
 * combien emprunter au plus, jamais si LE projet passait. Un banquier part du
 * prix, ajoute les frais, retire l'apport, puis compare la mensualité aux
 * revenus du foyer — c'est l'ordre d'ici.
 */
import { type Euros, euros } from '../types';

export interface SaisiesDuProjet {
  /** `null` tant que le projet n'a pas de prix : la capacité se lit quand même. */
  readonly prix: number | null;
  /** En pour cent du prix. */
  readonly notairePourcent: number;
  readonly travaux: number;
  /** Garantie et frais de dossier. */
  readonly garantie: number;
  readonly apport: number;
  readonly dureeAnnees: number;
  /** Taux annuel, assurance comprise, en pour cent. */
  readonly tauxPourcent: number;
  readonly aDeux: boolean;
  /** Le revenu mensuel imposable du co-emprunteur ; ignoré quand on emprunte seul. */
  readonly autreRevenu: number;
  readonly creditsEnCours: number;
}

/**
 * Le projet immobilier et le foyer qui emprunte, tels que saisis dans
 * « Emprunter ». Enregistré depuis le schéma 44 (`Faits.projetImmobilier`).
 */
export interface ProjetImmobilier extends SaisiesDuProjet {
  /** Le revenu présenté : depuis le début de l'activité, ou le seul avis d'imposition reçu. */
  readonly lecture: 'depuis_le_debut' | 'avis';
  readonly loyer: number;
  /** Ce qu'il reste d'épargne une fois l'apport versé ; `null` : pas dit. */
  readonly epargne: number | null;
  /* En mots : le dossier les recopie, rien ne s'en calcule. Vides, ils n'y figurent pas. */
  readonly coEmprunteur: string;
  readonly experience: string;
  readonly preavis: string;
}

/** Ce qu'une saisie peut valoir au plus. L'écran y borne, la lecture d'un fichier refuse au-delà : les deux doivent s'accorder. */
export const PROJET_MONTANT_MAX = 100_000_000;
export const PROJET_MOTS_MAX = 60;

export interface Financement {
  readonly revenuActivite: Euros;
  readonly revenuAutre: Euros;
  readonly revenu: Euros;
  /** Le taux d'effort sur le revenu : toutes mensualités comprises. */
  readonly mensualiteMax: Euros;
  /** Ce qui reste pour un nouveau crédit ; jamais négatif. */
  readonly mensualitePossible: Euros;
  /** Le capital que cette mensualité rembourse. */
  readonly capacite: Euros;
  /** La capacité et l'apport : ce que le foyer peut payer, frais compris. */
  readonly budget: Euros;
  /** `null` sans prix saisi. */
  readonly projet: {
    readonly prix: Euros;
    readonly notaire: Euros;
    readonly coutTotal: Euros;
    readonly pret: Euros;
    readonly mensualite: Euros;
    /** (mensualité du projet + crédits en cours) ÷ revenu ; `null` sans revenu. */
    readonly endettement: number | null;
    readonly resteApresCredits: Euros;
  } | null;
}

/** Combien de fois la mensualité un capital vaut : (1 − (1 + i)⁻ⁿ) / i, et n à taux nul, où la formule diviserait par zéro. */
function facteur(tauxPourcent: number, dureeAnnees: number): number {
  const n = Math.round(dureeAnnees * 12);
  const i = tauxPourcent / 1200;
  if (n <= 0) return 0;
  return i === 0 ? n : (1 - (1 + i) ** -n) / i;
}

export const capitalEmpruntable = (mensualite: number, tauxPourcent: number, dureeAnnees: number): Euros =>
  euros(Math.max(0, mensualite) * facteur(tauxPourcent, dureeAnnees));

export function mensualiteDuPret(capital: number, tauxPourcent: number, dureeAnnees: number): Euros {
  const f = facteur(tauxPourcent, dureeAnnees);
  return euros(f === 0 ? 0 : Math.max(0, capital) / f);
}

export function financer(revenuActivite: number, tauxEffort: number, s: SaisiesDuProjet): Financement {
  const autre = s.aDeux ? s.autreRevenu : 0;
  const revenu = revenuActivite + autre;
  const max = revenu * tauxEffort;
  const possible = Math.max(0, max - s.creditsEnCours);
  const capacite = capitalEmpruntable(possible, s.tauxPourcent, s.dureeAnnees);
  const projet = s.prix === null || s.prix <= 0 ? null : ((prix: number) => {
    const notaire = prix * s.notairePourcent / 100;
    const coutTotal = prix + notaire + s.travaux + s.garantie;
    const pret = Math.max(0, coutTotal - s.apport);
    const mensualite = mensualiteDuPret(pret, s.tauxPourcent, s.dureeAnnees);
    const charges = mensualite + s.creditsEnCours;
    return {
      prix: euros(prix), notaire: euros(notaire), coutTotal: euros(coutTotal), pret: euros(pret), mensualite,
      endettement: revenu > 0 ? charges / revenu : null,
      resteApresCredits: euros(revenu - charges)
    };
  })(s.prix);
  return {
    revenuActivite: euros(revenuActivite), revenuAutre: euros(autre), revenu: euros(revenu),
    mensualiteMax: euros(max), mensualitePossible: euros(possible), capacite,
    budget: euros(capacite + s.apport), projet
  };
}
