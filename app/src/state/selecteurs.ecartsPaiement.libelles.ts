import type { DateISO } from '../domain/types';
import { nombreFr } from '../domain/nombres';
import { joursEntre } from '../domain/dates';
import type { Erreur } from './selecteurs.ecartsPaiement';

/**
 * Une erreur de paiement en toutes lettres : l'organisme, le mois, le montant,
 * ce qui était dû, ce qui est passé et quand, puis le geste.
 *
 * Le propriétaire a refusé la première version — « alerte pas assez spécifique
 * et explicite » : « 774 € d'écart à vérifier » ne disait ni sur quoi, ni dans
 * quel sens, ni quoi faire. À part du calcul, pour que le Pilote et la page
 * disent la même phrase.
 *
 * « Sans doute » reste partout où FREEL déduit : il n'a pas vu le compte URSSAF.
 */
export interface ErreurDite {
  /** Pour le Pilote : une ligne, puis une. */
  readonly titre: string;
  readonly bref: string;
  /** Le même titre, prudent, au-dessus de l'explication. */
  readonly entier: string;
  readonly lignes: readonly string[];
  readonly geste: string;
}

const ENTIER = nombreFr({ maximumFractionDigits: 0 });
export const enEuros = (n: number): string => `${ENTIER(Math.round(n))}\u00a0€`;

const jour = (d: DateISO, aujourdhui: DateISO): string => new Date(`${d}T00:00:00Z`)
  .toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC', ...(d.slice(0, 4) === aujourdhui.slice(0, 4) ? {} : { year: 'numeric' }) })
  .replace(/^1 /u, '1ᵉʳ ');

/** « 774 € le 31 août, puis 1 548 € le 2 octobre » */
function suite(e: Erreur, aujourdhui: DateISO): string {
  const l = e.paiements.map((p) => (p.montant < 0 ? `${enEuros(-p.montant)} remboursés le ${jour(p.date, aujourdhui)}` : `${enEuros(p.montant)} le ${jour(p.date, aujourdhui)}`));
  return l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')}, puis ${l.at(-1) ?? ''}`;
}

export function direErreur(e: Erreur, aujourdhui: DateISO): ErreurDite {
  const m = enEuros(e.montant);
  // Une erreur de l'an passé nomme son année : « juillet » seul se lirait de cette année.
  const quand = e.nom === null ? '' : `, ${e.nom}${e.annee === Number(aujourdhui.slice(0, 4)) ? '' : ` ${e.annee}`}`;
  const urssaf = `URSSAF${quand}\u00a0:`;
  const impot = `Impôt ${e.annee}\u00a0:`;
  const dus = `${enEuros(e.du)} dus, ${enEuros(e.paye)} prélevés`;
  switch (e.nature) {
    case 'trop':
      return {
        titre: `${urssaf} ${m} payés en trop`, bref: dus, entier: `${urssaf} ${m} payés en trop, sans doute`,
        lignes: e.paiements.length > 1 ? [`${dus}.`, `${suite(e, aujourdhui)}.`]
          : [`${enEuros(e.du)} dus, ${suite(e, aujourdhui)}.`,
            ...(e.cause === 'majoration' ? ['Payé après la limite\u00a0: une majoration de retard l’explique sans doute.'] : [])],
        geste: 'Demander le remboursement'
      };
    case 'incomplet':
      return {
        titre: `${urssaf} il manque ${m}`, bref: dus, entier: `${urssaf} il manque ${m}`,
        lignes: [`${enEuros(e.du)} dus, ${suite(e, aujourdhui)}.`,
          e.cause === 'cfp' ? 'C’est exactement ta contribution à la formation (CFP), absente du montant payé.'
            : `Il manque ${enEuros(e.manqueHT ?? 0)} HT encaissés dans ta déclaration, sans doute.`],
        geste: e.cause === 'cfp' ? 'Vérifier le montant' : 'Corriger la déclaration'
      };
    case 'pas_paye': {
      const retard = e.limite === null ? 0 : joursEntre(e.limite, aujourdhui);
      return {
        titre: `${urssaf} ${m} pas payés`, bref: `${retard} jour${retard > 1 ? 's' : ''} de retard`, entier: `${urssaf} ${m} pas payés`,
        lignes: [`À payer avant le ${jour(e.limite ?? e.date, aujourdhui)}, ${retard} jour${retard > 1 ? 's' : ''} de retard.`,
          'Aucun prélèvement de ce montant dans FREEL ni sur ton relevé.'],
        geste: 'Déclarer et payer'
      };
    }
    case 'sans_mois':
      return {
        titre: `URSSAF\u00a0: ${m} prélevés le ${jour(e.date, aujourdhui)}`, bref: 'aucun de tes mois ne donne ce montant',
        entier: `URSSAF\u00a0: ${m} prélevés le ${jour(e.date, aujourdhui)}, pour quel mois\u00a0?`,
        lignes: ['Aucun de tes mois encaissés ne donne ce montant.', 'Compare avec tes déclarations sur le site de l’URSSAF.'], geste: 'Choisir le mois'
      };
    case 'avis_5hy': {
      const dejaPreleves = e.paiements.reduce((t, p) => t + p.montant, 0);
      return {
        titre: `${impot} ${m} réclamés en trop`, entier: `${impot} ${m} réclamés en trop, sans doute`,
        bref: e.du > 0 ? `${enEuros(e.paye)} sur ton avis, ${enEuros(e.du)} calculés` : `${enEuros(e.paye)} sur ton avis`,
        lignes: [
          'Ce sont des prélèvements sociaux, que tu as déjà payés à l’URSSAF.',
          ...(e.du > 0 ? [`Ton avis réclame ${enEuros(e.paye)}, FREEL en calcule ${enEuros(e.du)}.${dejaPreleves > 0 ? ` ${enEuros(dejaPreleves)} sont déjà prélevés.` : ''}`] : []),
          'Cause probable\u00a0: la case 5HY, remplie par erreur.'
        ],
        geste: 'Préparer la réclamation'
      };
    }
    case 'avis_impot':
      return {
        titre: `${impot} ${m} de plus que prévu`, bref: `${enEuros(e.paye)} sur ton avis, ${enEuros(e.du)} calculés`,
        entier: `${impot} ton avis réclame ${m} de plus que prévu`,
        lignes: [`Ton avis réclame ${enEuros(e.paye)}, FREEL en calcule ${enEuros(e.du)}.`, 'Un revenu ou un versement PER manque peut-être dans ton foyer fiscal.'],
        geste: 'Vérifier ton foyer'
      };
    case 'preleve':
      return {
        titre: `${impot} ${m} prélevés en trop`, bref: `${enEuros(e.paye)} prélevés, ${enEuros(e.du)} prévus`,
        entier: `${impot} ${m} prélevés en trop, sans doute`,
        lignes: [`${enEuros(e.paye)} prélevés à ce jour, ${enEuros(e.du)} prévus.`, 'Recopie les deux montants de ton avis\u00a0: FREEL te dira d’où vient l’écart.'],
        geste: 'Recopier mon avis'
      };
  }
}

/** À coller dans la messagerie de l'URSSAF : il part chez elle, il vouvoie. */
export function demandeDeRemboursement(e: Erreur, aujourdhui: DateISO): string {
  const periode = e.nom === null ? '' : ` pour ${/^\d/u.test(e.nom) ? 'le ' : ''}${e.nom} ${e.annee}`;
  return [
    'Bonjour,',
    `Je pense avoir payé ${enEuros(e.montant)} de trop${periode}. ${enEuros(e.du)} étaient dus, d’après mes recettes encaissées. Vous avez prélevé ${suite(e, aujourdhui)}.`,
    'Pouvez-vous vérifier mon compte et me rembourser cette somme, ou la déduire de ma prochaine échéance\u00a0?',
    'Cordialement'
  ].join('\n\n');
}
