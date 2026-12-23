import type { ComparaisonAvis } from '../state/selecteurs.avisImpot';
import { eur } from './format';

/**
 * La réclamation à coller dans la messagerie d'impots.gouv.fr. Elle parle pour
 * l'utilisateur : « je », et rien que FREEL ne sache. L'attestation fiscale de
 * l'URSSAF est la preuve que ces recettes y ont déjà été soumises.
 */
export function reclamationAvis(c: ComparaisonAvis, recettes: number, caseRecettes: string): string {
  const { erreur, annee } = c;
  if (erreur === null) return '';
  const somme = eur(erreur.cout);
  return [
    `Je conteste ${somme} de prélèvements sociaux sur mon avis d’impôt sur les revenus de ${annee}.`,
    `J’ai rempli par erreur la case 5HY de ma déclaration 2042-C-PRO (${eur(erreur.benefice)}). Ce montant est mon bénéfice de micro-entrepreneur après abattement, déjà déclaré en ${caseRecettes} (${eur(recettes)}).`,
    'Ces recettes relèvent du régime micro-social : elles ont été soumises aux cotisations et contributions sociales auprès de l’URSSAF, comme le montre l’attestation fiscale jointe. La case 5HY devait donc rester vide.',
    `Je demande le dégrèvement de ${somme}, le sursis de paiement sur cette somme (article L. 277 du livre des procédures fiscales), le remboursement de ce que j’ai versé en trop et la révision de mes acomptes.`
  ].join('\n\n');
}
