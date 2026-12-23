/**
 * Ce qu'un libellé de banque dit à quelqu'un.
 *
 * Une banque en ligne écrit « Sepa Direct Debit transfer to X X (FR76…) » et
 * « Interest payment for payout collection 01234567-… » : l'écran les recopiait,
 * et la liste des dépenses qui reviennent se lisait comme un journal technique
 * (retour du propriétaire, 23/12).
 */
const IDENTIFIANT = /\b[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\b/giu;
/* Un IBAN a des chiffres de contrôle, puis onze signes au moins : « FR76 » seul
   ou un mot en capitales n'en est pas un. */
const COMPTE = /\(?\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){2,7}(?:\s?[A-Z0-9]{1,3})?\b\)?/gu;

/** Sans identifiant technique ni numéro de compte : ils changent, et ne nomment personne. */
export const sansIdentifiant = (libelle: string): string =>
  libelle.replace(IDENTIFIANT, ' ').replace(COMPTE, (x) => (/\d{6}/u.test(x) ? ' ' : x)).replace(/\(\s*\)/gu, ' ').replace(/\s+/gu, ' ').trim();

/** « ALLIANCE DEMO ALLIANCE DEMO » : la banque écrit le bénéficiaire, puis son compte, qui porte le même nom. */
export function sansRepetition(mots: readonly string[]): readonly string[] {
  for (let k = Math.floor(mots.length / 2); k >= 2; k -= 1) {
    const debut = mots.length - 2 * k;
    if (mots.slice(debut, debut + k).every((m, i) => m.toLowerCase() === mots[debut + k + i]?.toLowerCase())) return mots.slice(0, debut + k);
  }
  return mots;
}

const TOURNURES: readonly (readonly [RegExp, string])[] = [
  [/^interest payment\b.*$/iu, 'Intérêts'],
  [/^interest tax\b.*$/iu, 'Taxe sur les intérêts'],
  [/^incoming (?:sepa )?transfer from\s+/iu, 'Virement de '],
  [/^outgoing (?:sepa )?transfer (?:for|to)\s+/iu, 'Virement à '],
  [/^(?:sepa )?direct debit(?: transfer)?(?: to| from)?\s+/iu, 'Prélèvement ']
];

/**
 * Des intérêts servis par la banque, ou la retenue qu'elle fait dessus. Sans les
 * reconnaître, FREEL demandait chaque mois quelle facture ils réglaient. « Intérêts »
 * seul ne suffit pas : « intérêts de retard » vient d'un client, « intérêts
 * débiteurs » est un frais.
 */
export const sontDesInterets = (libelle: string, montant: number): boolean => {
  const net = libelle.normalize('NFD').replace(/[\u0300-\u036f]/gu, '');
  return montant > 0 ? /^interest payment\b|\binterets? (?:crediteurs?|bruts?|nets?)\b/iu.test(net) : /^interest tax\b/iu.test(net);
};

/** Le libellé tel qu'on l'affiche : en français, sans numéro de compte. Celui de la banque reste dans les faits. */
export function libelleLisible(libelle: string): string {
  const net = sansRepetition(sansIdentifiant(libelle).split(' ')).join(' ');
  const [forme, dit] = TOURNURES.find(([r]) => r.test(net)) ?? [];
  return forme === undefined || dit === undefined ? net : net.replace(forme, dit);
}
