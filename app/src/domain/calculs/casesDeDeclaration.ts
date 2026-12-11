import type { DateISO, Mois, Resolution } from '../types';
import type { DossierTva, PartTaux } from './dossierTva';
import { FIN_REGIME_SIMPLIFIE, declarationTvaDe } from './obligations.tva';

/**
 * Les cases d'une déclaration de TVA, une par une, avec d'où vient chaque
 * montant (lot 68, planche `design/direction/declarer.html`, décision 33).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE LIGNE PAR CASE DU FORMULAIRE, PAS UN TOTAL
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le dossier disait « TVA collectée », « TVA déductible », « à reverser » :
 * trois chiffres justes qu'aucune case du formulaire ne reçoit tels quels. Le
 * propriétaire devait encore savoir que la base va en 5A, l'autoliquidée en
 * AC puis en 20, et que les acomptes se retranchent en 30. Les numéros sont
 * lus sur le formulaire 3517-S-SD 2026, sa notice 2025 et la notice
 * 3310-CA3-SD 2026 — aucun de mémoire. Une case que la notice ne tranche pas
 * le dit (`doute`) au lieu d'être devinée.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * À L'EURO, CASE PAR CASE, ET LES TOTAUX SUR LES CASES ARRONDIES
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « Ne portez pas de centimes » (notice 3517) ; « les fractions d'euro
 * inférieures à 0,50 sont négligées, celles supérieures ou égales à 0,50 sont
 * comptées pour 1 » (notice 3310-CA3 2026, cadre B). Un total calculé sur les
 * montants exacts puis arrondi peut différer d'un euro de la somme des cases
 * que l'utilisateur recopie : 1 540,50 + 1 120,50 donne 2 661 exact, mais
 * 1 541 + 1 121 = 2 662 sur le formulaire. Le formulaire fait la somme de ses
 * propres cases : on fait de même.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE TVA INCONNUE REND INCONNU TOUT CE QUI EN DÉCOULE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Un encaissement reçu en régime de TVA sans TVA connue ne vaut pas zéro
 * (lot 67) : la case 5A ne se calcule pas, et 16 à 56 non plus, ni la base
 * des acomptes (57). Laisser 16 afficher la somme du connu ferait recopier un
 * total sous-évalué sur un formulaire officiel.
 */

export type SorteDeDeclaration = 'ca12' | 'ca3';

export interface CaseDeclaration {
  /** Le ou les numéros de case qui reçoivent ce montant : « 5A », « 33 · 54 · 56 ». */
  readonly cases: string;
  readonly libelle: string;
  /** En euros entiers. */
  readonly valeur: Resolution<number>;
  /** D'où vient le montant, en une phrase. */
  readonly rationnel: string;
  /**
   * Une réserve qui laisse le chiffre debout : la case est estimée, mais un
   * point reste à confirmer (◇ à l'écran). Distincte d'un refus, qui n'a pas
   * de chiffre.
   */
  readonly doute?: string;
  /** Les pièces que la ligne permet de déplier. */
  readonly pieces?: 'encaissements' | 'achats' | 'autoliquidations';
  readonly total?: boolean;
}

export interface GroupeDeCases {
  readonly titre: string;
  readonly cases: readonly CaseDeclaration[];
}

/** Un acompte du régime simplifié, tel que la CA12 le retranche en case 30. */
export interface AcompteVerse {
  readonly mois: 7 | 12;
  /**
   * L'acompte calculé (case 57 de N−1 × part), au centime. `null` quand la
   * base de N−1 ne se calcule pas.
   */
  readonly attendu: number | null;
  /** Ce qui a été réellement payé (`montantPaye ?? montant`), `null` s'il n'est pas payé. */
  readonly paye: number | null;
}

export interface CasesDeDeclaration {
  readonly sorte: SorteDeDeclaration;
  readonly groupes: readonly GroupeDeCases[];
  /** Ce qui se paie au dépôt : case 56 (CA12) ou 32 (CA3). */
  readonly aPayer: Resolution<number>;
  /**
   * Le même solde au centime, signé, mêmes filtres que les cases : c'est
   * l'argent que la Trésorerie met de côté, et le pied de l'obligation doit
   * tomber dessus au centime — la case arrondie s'en écarte de moins d'un euro
   * et faisait tomber le test du Pilote (dû = somme des obligations). Négatif :
   * un crédit, rien à payer.
   */
  readonly aPayerExact: Resolution<number>;
  /** Case 57 de la CA12 : la base des acomptes de l'année suivante. `null` pour une CA3. */
  readonly baseAcomptes: Resolution<number> | null;
}

/** Part de l'acompte de juillet et de décembre (CGI 287, 3). */
export const PART_ACOMPTE: Readonly<Record<7 | 12, number>> = { 7: 0.55, 12: 0.4 };

/** Sous 1 000 € de base, aucun acompte (CGI 287, 3) : 550 € en juillet, 400 € en décembre. */
const SEUIL_BASE_ACOMPTES = 1000;

/**
 * À l'euro le plus proche, 0,50 compté pour 1 (notice 3310-CA3 2026, cadre B).
 *
 * Le montant passe d'abord au centime : une somme flottante qui vaut
 * 1 540,4999999 au lieu de 1 540,50 tomberait sinon du mauvais côté.
 */
export function aLEuro(x: number): number {
  const centimes = Math.round(x * 100);
  return Math.sign(centimes) * Math.floor(Math.abs(centimes) / 100 + 0.5);
}

const TAUX_NORMAL = 0.2;

const pourcent = (taux: number): string => `${String(Math.round(taux * 1000) / 10).replace('.', ',')} %`;
const pluriel = (n: number, mot: string): string => `${n} ${mot}${n > 1 ? 's' : ''}`;
const eurosEntiers = (n: number): string => new Intl.NumberFormat('fr-FR').format(n).replace(/ /gu, ' ');

/**
 * Les cases d'une déclaration, à partir de son dossier.
 *
 * `refus` : le motif qui empêche la TVA collectée de se calculer (encaissement
 * en régime de TVA sans TVA connue), lu par `montantDuDossierTva`.
 * `acomptes` : ceux de l'année, pour la case 30 d'une CA12 ; vide pour une CA3.
 */
export function casesDeDeclaration(
  { sorte, dossier: d, refus, acomptes = [], verifieLe, depuis }: {
    readonly sorte: SorteDeDeclaration;
    readonly dossier: DossierTva;
    readonly refus: string | null;
    readonly acomptes?: readonly AcompteVerse[];
    readonly verifieLe: DateISO;
    readonly depuis: Mois;
  }
): CasesDeDeclaration {
  const estime = (valeur: number, source: string): Resolution<number> => ({ statut: 'hypothese', valeur, source, verifieLe, depuis });
  const refuse = (motif: string): Resolution<number> => ({ statut: 'refuse', motif });
  const ca12 = sorte === 'ca12';

  // ── TVA brute ────────────────────────────────────────────────────────
  // La base vient des pièces ventilées au taux, pas de `baseHt` : celle-ci
  // porte aussi les encaissements de la période de franchise de l'année du
  // passage, qui ne doivent rien.
  const parts = d.parTaux.filter((p) => p.taux > 0);
  const normal: PartTaux | undefined = parts.find((p) => p.taux === TAUX_NORMAL);
  const autres = parts.filter((p) => p.taux !== TAUX_NORMAL);
  const nbEnc = d.encaissements.filter((e) => e.tva !== null && (e.ventilation ?? []).some((p) => p.taux > 0)).length;
  const motifBrute = refus ?? (d.aVentiler.length > 0
    ? `${pluriel(d.aVentiler.length, 'encaissement')} mêle${d.aVentiler.length > 1 ? 'nt' : ''} plusieurs taux sans détail conservé (`
      + `${d.aVentiler.map((e) => e.numero || 'sans numéro').join(', ')}) : la base se répartit à la main, d’après le document.`
    : null);

  const baseNormale = aLEuro(normal?.base ?? 0);
  const taxeNormale = aLEuro(normal?.tva ?? 0);
  const autresArrondis = autres.map((p) => ({ taux: p.taux, base: aLEuro(p.base), taxe: aLEuro(p.tva) }));

  // Achats de services à un prestataire non établi en France, Union ou non :
  // notice 3310-CA3 2026, ligne A3, « articles 259-1° et 283-2 du CGI ».
  // Sur la CA12, seuls ceux payés en régime de TVA : en franchise, ils se
  // déclarent sur une CA3 à part. Sur une CA3, tous — c'est justement la CA3
  // du franchisé qui les porte, et les retirer y annonçait 0 € quand le pied
  // disait la TVA due. Seule la part payée en régime de TVA se déduit.
  const auto = d.autoliquidations.filter((a) => !ca12 || a.regime === 'assujetti');
  const autoBase = aLEuro(auto.reduce((s, a) => s + a.baseHt, 0));
  const autoTaxe = aLEuro(auto.reduce((s, a) => s + a.tvaDue, 0));
  const autoDeductibleExact = auto.filter((a) => a.regime === 'assujetti').reduce((s, a) => s + a.tvaDue, 0);
  const autoDeductible = aLEuro(autoDeductibleExact);
  const bruteExacte = parts.reduce((s, p) => s + p.tva, 0) + auto.reduce((s, a) => s + a.tvaDue, 0);
  const ecartExact = bruteExacte - d.deductible - autoDeductibleExact;
  const caseAuto = ca12 ? 'AC' : 'A3';

  const brute: CaseDeclaration[] = [];
  const phraseEncaisse = ca12
    ? `${pluriel(nbEnc, 'facture')} encaissée${nbEnc > 1 ? 's' : ''} sur l’année, en régime de TVA — la date d’encaissement, pas d’émission, pour des services.`
    : `${pluriel(nbEnc, 'facture')} encaissée${nbEnc > 1 ? 's' : ''} sur la période — la date d’encaissement, pas d’émission, pour des services.`;
  if (!ca12) {
    brute.push({
      cases: 'A1', libelle: 'Ventes et prestations de services — montant hors taxe',
      valeur: motifBrute === null
        ? estime(baseNormale + autresArrondis.reduce((s, p) => s + p.base, 0), 'tes encaissements de la période')
        : refuse(motifBrute),
      rationnel: phraseEncaisse, pieces: 'encaissements'
    });
  }
  const caseNormale = ca12 ? '5A' : '08';
  // Notice 3310-CA3 2026, lignes 08, 09 et 9B : « pour chaque taux, la base
  // hors TVA et l'impôt correspondant », sans dire si la taxe de A3 s'y
  // ajoute. On ne l'y met pas, et on le dit : première CA3 au printemps 2027.
  const douteA3 = !ca12 && autoTaxe > 0
    ? 'La notice ne dit pas si la base et la taxe de la ligne A3 s’ajoutent aussi ici : à confirmer avant ta première CA3.'
    : undefined;
  brute.push({
    cases: caseNormale, libelle: 'Taux normal 20 % — base hors taxe',
    valeur: motifBrute === null ? estime(baseNormale, 'tes encaissements') : refuse(motifBrute),
    rationnel: phraseEncaisse, pieces: 'encaissements',
    ...(douteA3 === undefined ? {} : { doute: douteA3 })
  });
  brute.push({
    cases: caseNormale, libelle: 'Taux normal 20 % — taxe due',
    // Le motif une fois, sur la base : répété mot pour mot, il noyait la page.
    valeur: motifBrute === null ? estime(taxeNormale, 'la TVA de tes factures') : refuse('Même raison que la base.'),
    rationnel: 'La TVA écrite sur ces factures.'
  });
  for (const p of autresArrondis) {
    // Une facture de prestation à un autre taux est rare chez un indépendant ;
    // les lignes qui la reçoivent n'ont pas été relues : chiffre donné, case non.
    brute.push({
      cases: '◇', libelle: `Taux ${pourcent(p.taux)} — base · taxe`,
      valeur: motifBrute === null ? estime(p.taxe, `base ${p.base}`) : refuse(motifBrute),
      rationnel: `Base ${eurosEntiers(p.base)} €, taxe ${eurosEntiers(p.taxe)} €.`,
      doute: 'La case de ce taux n’a pas été relue sur le formulaire : à reporter d’après sa notice.'
    });
  }
  if (auto.length > 0) {
    brute.push({
      cases: caseAuto, libelle: 'Services achetés à un prestataire non établi en France — base hors taxe',
      valeur: estime(autoBase, 'tes achats autoliquidés'),
      rationnel: `${pluriel(auto.length, 'achat')} payé${auto.length > 1 ? 's' : ''} à un fournisseur hors de France, Union ou non (autoliquidation, CGI 259-1° et 283-2).`,
      pieces: 'autoliquidations'
    });
    brute.push({
      cases: caseAuto, libelle: 'Services achetés à un prestataire non établi en France — taxe',
      valeur: estime(autoTaxe, 'tes achats autoliquidés'),
      rationnel: autoDeductible === autoTaxe
        ? 'Tu la dois à la place du prestataire ; la même taxe revient en déductible, case 20.'
        : 'Tu la dois à la place du prestataire ; payée pendant ta franchise, elle ne se déduit pas.'
    });
  }
  const totalBrute = taxeNormale + autresArrondis.reduce((s, p) => s + p.taxe, 0) + autoTaxe;
  const caseBrute = ca12 ? '16 · 19' : '16';
  brute.push({
    cases: caseBrute, libelle: ca12 ? 'Total de la taxe due · total de la TVA brute due' : 'Total de la TVA brute due',
    valeur: motifBrute === null ? estime(totalBrute, 'somme des cases') : refuse('Il dépend de la case ' + caseNormale + ', qui ne se calcule pas.'),
    rationnel: 'La somme des cases ci-dessus, telles qu’arrondies.', total: true
  });

  // ── TVA déductible ───────────────────────────────────────────────────
  const deductibleAchats = aLEuro(d.deductible);
  const case20 = deductibleAchats + autoDeductible;
  const deductible: CaseDeclaration[] = [
    {
      cases: '20', libelle: ca12 ? 'Déductions sur factures' : 'Autres biens et services',
      valeur: estime(case20, 'tes achats payés'),
      rationnel: `${eurosEntiers(deductibleAchats)} sur ${pluriel(d.achats.length, 'achat')} payé${d.achats.length > 1 ? 's' : ''}, facture conservée`
        + (autoDeductible > 0 ? ` · + ${eurosEntiers(autoDeductible)} autoliquidés (case ${caseAuto}).` : '.')
        // Les immobilisations ont leur ligne ; FREEL ne les distingue pas.
        // Dit dans la phrase, pas en ◇ : sinon la case serait en doute chez
        // tout le monde, et le signe ne distinguerait plus rien.
        + ' FREEL ne distingue pas les immobilisations (ordinateur, mobilier) : la TVA de l’une d’elles va sur sa propre ligne.',
      pieces: 'achats'
    },
    {
      cases: ca12 ? '22 · 26' : '23', libelle: ca12 ? 'Total · total de la TVA déductible' : 'Total de la TVA déductible',
      valeur: estime(case20, 'somme des cases'), rationnel: 'La case 20, seule déduction que FREEL connaisse.', total: true
    }
  ];

  // ── TVA nette ────────────────────────────────────────────────────────
  // « Ne jamais indiquer de sommes négatives » : une déduction plus forte que
  // la collecte est un crédit, qui va sur une autre case — pas un 28 négatif.
  const ecart = totalBrute - case20;
  const doute28 = ecart < 0
    ? `Crédit de TVA de ${eurosEntiers(-ecart)} € : il se reporte sur la case du crédit, pas ici ; rien à payer.`
    : undefined;
  const nette = (cases: string, libelle: string): CaseDeclaration => ({
    cases, libelle,
    valeur: motifBrute === null ? estime(Math.max(0, ecart), 'brute − déductible') : refuse('Elle dépend de la TVA brute, qui ne se calcule pas.'),
    rationnel: `TVA brute (${caseBrute.split(' · ').pop()}) − TVA déductible (${ca12 ? '26' : '23'}).`,
    ...(doute28 === undefined ? {} : { doute: doute28 })
  });

  if (!ca12) {
    const td = nette('TD', 'TVA due (16 − 23)');
    const aPayer = td.valeur;
    return {
      sorte, aPayer, baseAcomptes: null,
      aPayerExact: motifBrute === null ? estime(ecartExact, 'au centime') : refuse('La TVA brute ne se calcule pas.'),
      groupes: [
        { titre: 'TVA brute', cases: brute },
        { titre: 'TVA déductible', cases: deductible },
        {
          titre: 'TVA nette', cases: [
            td,
            { cases: '28', libelle: 'TVA nette due', valeur: aPayer, rationnel: 'La TVA due (TD) : FREEL ne connaît aucun crédit d’accise à imputer.' },
            { cases: '32', libelle: 'Total à payer', valeur: aPayer, rationnel: 'La case 28.', total: true }
          ]
        }
      ]
    };
  }

  const c28 = nette('28', 'TVA due (19 − 26)');

  // ── Acomptes (case 30) ───────────────────────────────────────────────
  const case30 = caseAcomptes(acomptes, estime, refuse);
  const solde = (): Resolution<number> => {
    if (c28.valeur.statut === 'refuse') return refuse('Il dépend de la case 28, qui ne se calcule pas.');
    if (case30.valeur.statut === 'refuse') return refuse('Il dépend des acomptes (case 30), qui ne se calculent pas.');
    return estime(Math.max(0, c28.valeur.valeur - case30.valeur.valeur), '28 − 30');
  };
  const c56 = solde();
  const excedent = c28.valeur.statut !== 'refuse' && case30.valeur.statut !== 'refuse'
    && case30.valeur.valeur > c28.valeur.valeur
    ? case30.valeur.valeur - c28.valeur.valeur : 0;
  const doute56 = [
    excedent > 0
      ? `Tes acomptes dépassent la TVA due de ${eurosEntiers(excedent)} € : c’est un excédent, qui se reporte sur la case du crédit ; rien à payer.`
      : null,
    case30.doute === undefined ? null : 'Il dépend de la case 30, à vérifier.'
  ].filter((x): x is string => x !== null).join(' ');

  // Case 57 : 16 − 22, « hors cessions et livraisons à soi-même » ; FREEL ne
  // connaît ni les unes ni les autres.
  const base57: Resolution<number> = motifBrute === null
    ? estime(Math.max(0, totalBrute - case20), '16 − 22')
    : refuse('Elle dépend de la TVA brute, qui ne se calcule pas.');

  return {
    sorte, aPayer: c56, baseAcomptes: base57,
    aPayerExact: c56.statut === 'refuse' ? c56 : estime(ecartExact - case30.exact, 'au centime'),
    groupes: [
      { titre: 'I — TVA brute', cases: brute },
      { titre: 'II — TVA déductible', cases: deductible },
      {
        titre: 'III — TVA nette et acomptes', cases: [
          c28,
          case30,
          {
            cases: '33 · 54 · 56', libelle: 'Solde dû · TVA nette due · total à payer', valeur: c56,
            rationnel: 'TVA due (28) − acomptes (30).', total: true,
            ...(doute56 === '' ? {} : { doute: doute56 })
          },
          {
            cases: '57', libelle: 'Base des acomptes de l’exercice suivant (16 − 22)', valeur: base57,
            rationnel: Number(depuis.slice(0, 4)) + 1 >= FIN_REGIME_SIMPLIFIE
              ? 'À remplir quand même ; aucun acompte ne suivra : le régime simplifié est supprimé au 1ᵉʳ janvier 2027.'
              : 'À remplir même sans acompte à suivre. Sous 1 000 €, aucun acompte l’année suivante.'
          }
        ]
      }
    ]
  };
}

/**
 * La case 30 : les acomptes de juillet et de décembre, payés ou restant dus.
 *
 * Sous 1 000 € de base, aucun acompte n'est dû (550 € attendus en juillet,
 * 400 € en décembre) : seul ce qui a été payé compte. Un paiement qui diffère
 * de l'acompte calculé peut mêler le solde de l'année précédente — un solde
 * de CA12 payé en juillet se range sur la même échéance : on garde l'acompte
 * calculé et on le dit, sans ventiler un paiement dont on ne sait rien
 * (lot 69).
 */
function caseAcomptes(
  acomptes: readonly AcompteVerse[],
  estime: (v: number, s: string) => Resolution<number>,
  refuse: (m: string) => Resolution<number>
): CaseDeclaration & { readonly exact: number } {
  const libelle = 'Acomptes payés et / ou restant dus';
  const mots: string[] = [];
  const doutes: string[] = [];
  let somme = 0;
  let inconnu: string | null = null;
  for (const a of [...acomptes].sort((x, y) => x.mois - y.mois)) {
    const nom = a.mois === 7 ? 'Juillet' : 'Décembre';
    const dispense = a.attendu !== null && a.attendu < SEUIL_BASE_ACOMPTES * PART_ACOMPTE[a.mois];
    if (a.paye !== null) {
      if (a.attendu !== null && !dispense && Math.abs(a.paye - a.attendu) >= 0.005) {
        somme += a.attendu;
        mots.push(`${nom} ${eurosEntiers(aLEuro(a.attendu))} (calculé)`);
        doutes.push(`Ton paiement de ${nom.toLowerCase()} était de ${eurosEntiers(aLEuro(a.paye))} € : s’il mêle le solde de l’année précédente, seule la part de l’acompte va ici.`);
      } else {
        somme += a.paye;
        mots.push(`${nom} ${eurosEntiers(aLEuro(a.paye))} (payé)`);
        // Sans base connue, rien ne dit que ce paiement n'est que l'acompte :
        // un solde de l'an passé payé en juillet s'y range aussi. C'est le cas
        // de l'année qui suit un passage à la TVA non chiffré (lot 67).
        if (a.attendu === null) {
          doutes.push(`L’acompte de ${nom.toLowerCase()} ne se calcule pas (TVA de l’année précédente inconnue) : rien ne dit que ton paiement de ${eurosEntiers(aLEuro(a.paye))} € n’est que l’acompte.`);
        }
      }
    } else if (dispense) {
      // Rien de dû, rien de payé.
    } else if (a.attendu === null) {
      inconnu = `L’acompte de ${nom.toLowerCase()} dépend de ta TVA de l’année précédente, qui ne se calcule pas.`;
    } else {
      somme += a.attendu;
      mots.push(`${nom} ${eurosEntiers(aLEuro(a.attendu))} (à payer)`);
    }
  }
  const rationnel = mots.length === 0 ? 'Aucun acompte dû ni payé cette année.'
    : `${mots.join(' + ')}. Coche les mois concernés en 58.`;
  return {
    exact: somme,
    cases: '30', libelle,
    valeur: inconnu === null ? estime(aLEuro(somme), 'tes acomptes') : refuse(inconnu),
    rationnel,
    ...(doutes.length === 0 ? {} : { doute: doutes.join(' ') })
  };
}

/* ─────────────────────────────────────────────────────────────────────────
   La période que montre le panneau des lignes
   ───────────────────────────────────────────────────────────────────────── */

/**
 * Une période de déclaration : l'année d'une CA12, le mois ou le trimestre
 * d'une CA3.
 *
 * Le panneau ouvrait toujours le trimestre écoulé, d'un pas de trois mois :
 * pour une déclaration annuelle, il montrait un quart de la CA12, et rien ne
 * le disait (planche du lot 68, légende B).
 */
export interface PeriodeTva {
  readonly sorte: SorteDeDeclaration;
  readonly debut: Mois;
  readonly pas: 1 | 3 | 12;
}

interface RegimeTva { readonly regimeTva: 'simplifie' | 'reel_normal'; readonly ca3Mensuelle: boolean }

const versMois = (annee: number, m: number): Mois => {
  const a = annee + Math.floor((m - 1) / 12);
  const mm = (((m - 1) % 12) + 12) % 12 + 1;
  return `${a}-${String(mm).padStart(2, '0')}` as Mois;
};

/** La période qui contient le mois `m`, selon la déclaration de son année. */
export function periodeTvaDuMois(m: Mois, r: RegimeTva): PeriodeTva {
  const annee = Number(m.slice(0, 4));
  const sorte = declarationTvaDe(annee, r.regimeTva, r.ca3Mensuelle);
  if (sorte === 'ca12') return { sorte: 'ca12', debut: versMois(annee, 1), pas: 12 };
  if (sorte === 'ca3_mensuelle') return { sorte: 'ca3', debut: m, pas: 1 };
  const t = Math.floor((Number(m.slice(5, 7)) - 1) / 3);
  return { sorte: 'ca3', debut: versMois(annee, t * 3 + 1), pas: 3 };
}

/**
 * La période qu'on déclare depuis les registres : la CA12 de l'année en
 * cours tant que le régime simplifié vaut, sinon la CA3 écoulée — celle du
 * mois ou du trimestre précédent, qui peut être la CA12 de l'année d'avant.
 */
export function periodeTvaParDefaut(aujourdhui: DateISO, r: RegimeTva): PeriodeTva {
  const m = aujourdhui.slice(0, 7) as Mois;
  const courante = periodeTvaDuMois(m, r);
  if (courante.sorte === 'ca12') return courante;
  return periodeTvaDuMois(versMois(Number(courante.debut.slice(0, 4)), Number(courante.debut.slice(5, 7)) - 1), r);
}

/** La période voisine, du même pas tant que la déclaration ne change pas de sorte. */
export function decalerPeriodeTva(p: PeriodeTva, sens: 1 | -1, r: RegimeTva): PeriodeTva {
  const annee = Number(p.debut.slice(0, 4));
  const m = Number(p.debut.slice(5, 7));
  return periodeTvaDuMois(sens === 1 ? versMois(annee, m + p.pas) : versMois(annee, m - 1), r);
}

export function bornesPeriodeTva(p: PeriodeTva): { readonly du: DateISO; readonly au: DateISO } {
  const fin = versMois(Number(p.debut.slice(0, 4)), Number(p.debut.slice(5, 7)) + p.pas - 1);
  const dernier = new Date(Date.UTC(Number(fin.slice(0, 4)), Number(fin.slice(5, 7)), 0)).getUTCDate();
  return { du: `${p.debut}-01` as DateISO, au: `${fin}-${String(dernier).padStart(2, '0')}` as DateISO };
}

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export function libellePeriodeTva(p: PeriodeTva): string {
  const annee = p.debut.slice(0, 4);
  const m = Number(p.debut.slice(5, 7));
  if (p.pas === 12) return `CA12 ${annee}`;
  if (p.pas === 3) return `T${Math.floor((m - 1) / 3) + 1} ${annee}`;
  return `${MOIS[m - 1] ?? ''} ${annee}`;
}
