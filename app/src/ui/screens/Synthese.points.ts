import { moisEtAnnee, pct } from './Synthese.mots';
import type { Exercice } from '../../state/selecteurs.synthese.exercices';
import type { SyntheseBanque } from '../../state/selecteurs.synthese.banque';
import type { Dossier } from './Synthese.projet';

/*
 * Ce qu'un banquier relève en lisant le dossier : ses points forts, ses points
 * de vigilance. Des règles, pas une opinion : chaque point part d'un nombre
 * que la page porte déjà. Les vigilances sont dites aussi — la banque les verra,
 * et un dossier qui les tait se fait poser la question.
 */

/** Une banque lit une dépendance dès la moitié du chiffre d'affaires chez un client. */
export const DEPENDANCE = 0.5;
/** Le délai légal par défaut entre professionnels (Code de commerce, art. L441-10). */
const DELAI_LEGAL_JOURS = 30;

export const exerciceEnCours = (s: SyntheseBanque): Exercice | undefined => s.exercices.find((e) => e.nature === 'en_cours');
export const dernierClos = (s: SyntheseBanque): Exercice | undefined => s.exercices.filter((e) => e.nature === 'clos').at(-1);
export const exercicePrevu = (s: SyntheseBanque): Exercice | undefined => s.exercices.find((e) => e.nature === 'previsionnel');

/** Le chiffre d'affaires moyen d'un exercice, sur ses mois entiers ; `null` sans mois entier. */
export function caMoyen(s: SyntheseBanque, e: Exercice): number | null {
  const mois = s.mois.filter((m) => m.mois.startsWith(String(e.annee)) && (e.nature === 'previsionnel' || !m.prevu));
  return mois.length === 0 ? null : mois.reduce((t, m) => t + m.chiffreDAffaires, 0) / mois.length;
}

/** Les exercices de douze mois, clos : ce qu'une banque appelle un exercice complet. */
export const exercicesComplets = (s: SyntheseBanque): number => s.exercices.filter((e) => e.nature === 'clos' && e.mois === 12).length;

export const endettement = (d: Dossier): number | null => d.financement?.projet?.endettement ?? null;

const tropEndette = (s: SyntheseBanque, d: Dossier): boolean => {
  const e = endettement(d);
  return e !== null && s.tauxEffort.statut !== 'refuse' && e > s.tauxEffort.valeur;
};

export function pointsForts(s: SyntheseBanque, d: Dossier): readonly string[] {
  const p: string[] = [];
  const avant = dernierClos(s);
  const enCours = exerciceEnCours(s);
  const [a, b] = [avant === undefined ? null : caMoyen(s, avant), enCours === undefined ? null : caMoyen(s, enCours)];
  // Par mois : une création en avril comparée à une année entière doublerait la croissance.
  if (a !== null && b !== null && a > 0 && b > a) p.push(`Chiffre d’affaires par mois : +${pct(b / a - 1)}`);
  if (exercicesComplets(s) >= 2) p.push(`${exercicesComplets(s)} exercices complets`);
  if (s.missions.some((m) => m.fin === null)) p.push('Contrat sans date de fin');
  if (s.clients.delaiMedian !== null && s.clients.delaiMedian <= DELAI_LEGAL_JOURS) p.push(`Clients payant en ${s.clients.delaiMedian} jours`);
  const e = endettement(d);
  if (e !== null && !tropEndette(s, d)) p.push(`Taux d’endettement de ${pct(e)}`);
  if (s.clients.premier !== null && s.clients.premier.part <= DEPENDANCE) p.push(`${s.clients.nombre} clients, aucun au-delà de la moitié`);
  return p;
}

export function pointsDeVigilance(s: SyntheseBanque, d: Dossier): readonly string[] {
  const p: string[] = [];
  for (const o of s.retards) p.push(`${o.declaration?.etat === 'en_retard' ? 'Déclaration' : 'Paiement'} en retard : ${o.libelle}`);
  if (s.clients.enRetard > 0) p.push('Factures en retard de paiement');
  if (s.clients.premier !== null && s.clients.premier.part > DEPENDANCE) p.push(`${pct(s.clients.premier.part)} du chiffre d’affaires avec un client`);
  if (s.premierMois !== null && exercicesComplets(s) < 2) p.push('Moins de deux exercices complets');
  const plafond = anneeDuPlafond(s);
  if (plafond !== null) p.push(plafondEnMots(s, plafond));
  if (s.regime.perduEn !== null) p.push(`Sortie du régime micro au 1ᵉʳ janvier ${s.regime.perduEn}`);
  if (s.missions.length === 0) p.push('Aucune mission en cours');
  const e = endettement(d);
  if (e !== null && tropEndette(s, d)) p.push(`Taux d’endettement de ${pct(e)}`);
  return p;
}

/**
 * « Dépassé » ne se dit que de l'encaissé. Le dossier écrivait « Plafond micro
 * dépassé en 2026 » à 77 000 € encaissés pour 83 600 : la facture qui ferait
 * passer n'était pas payée, et une banque lisait un fait.
 */
export function plafondEnMots(s: SyntheseBanque, annee: number): string {
  const fait = s.regime.dejaDepasse && s.moisCourant.startsWith(String(annee));
  return fait ? `Plafond micro dépassé en ${annee}` : `Dépassement du plafond micro prévu en ${annee}`;
}

/** La première année au-dessus du plafond, en cours ou prévue. */
export function anneeDuPlafond(s: SyntheseBanque): number | null {
  const annee = Number(s.moisCourant.slice(0, 4));
  return s.regime.anneeEnCoursDepasse ? annee : s.regime.anneePrevueDepasse ? annee + 1 : null;
}

/* ---------- les pièces ---------- */

export interface GroupeDePieces { readonly titre: string; readonly pieces: readonly string[] }

/** Les pièces qu'une banque demande, limitées à ce que CE dossier appelle. */
export function piecesDe(s: SyntheseBanque, d: Dossier): readonly GroupeDePieces[] {
  const reels = s.exercices.filter((e) => e.nature !== 'previsionnel').map((e) => e.annee);
  const clos = s.exercices.filter((e) => e.nature === 'clos').map((e) => e.annee);
  const p = d.projet;
  return [
    { titre: 'Foyer', pieces: [
      'Pièces d’identité', 'Justificatif de domicile', 'Livret de famille ou Pacs',
      ...(p.loyer > 0 ? ['Quittances de loyer'] : []),
      ...(p.aDeux ? ['Bulletins de salaire, trois mois'] : [])
    ] },
    { titre: 'Activité', pieces: [
      ...clos.map((a) => `Avis d’imposition ${a + 1}, revenus ${a}`),
      ...(reels.length > 0 ? [`Attestations URSSAF ${reels.length > 1 ? `${reels[0]} à ${reels.at(-1)}` : reels[0]}`] : []),
      'Avis de situation SIRENE',
      ...(s.missions.length > 0 ? ['Contrat ou bon de commande en cours'] : []),
      'Assurance responsabilité civile professionnelle', 'Relevés bancaires pro, trois mois'
    ] },
    { titre: 'Projet', pieces: [
      'Compromis de vente', 'Diagnostic énergétique',
      ...(p.travaux > 0 ? ['Devis des travaux'] : []),
      ...(p.creditsEnCours > 0 ? ['Tableau d’amortissement du crédit'] : []),
      'Relevés personnels et d’épargne'
    ] }
  ];
}

/** « D'avril 2025 à novembre 2026, ÷ 20 mois ». */
export function phraseDuRevenu(d: Dossier): string | null {
  if (d.revenu.statut === 'refuse') return null;
  const r = d.revenu.valeur;
  const du = moisEtAnnee(r.du);
  return `Activité : revenu imposable, pas le bénéfice. ${/^[ao]/u.test(du) ? 'D’' : 'De '}${du} à ${moisEtAnnee(r.au)}, ÷ ${r.mois} mois.`;
}

export const nomDe = (s: SyntheseBanque): string => s.identite.nom ?? 'Entreprise individuelle';
