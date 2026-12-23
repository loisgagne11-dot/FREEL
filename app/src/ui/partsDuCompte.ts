import { exerciceDe } from '../domain/calculs/provisions';
import type { Echeance } from '../domain/calculs/provisions';
import { type PeriodeUrssaf, periodeDuMois } from '../domain/calculs/declarations';
import { moisDeclares } from '../domain/calculs/declarations.declarees';
import type { DateISO, Mois } from '../domain/types';
import type { Faits } from '../state/schema';
import {
  dateDuJour, echeancesDues, recettesEncaissees, soldeDeTvaDe, tvaDesDepensesPayees, tvaDueNonPortee
} from '../state/selecteurs';
import { cfeAuDouzieme } from '../state/selecteurs.cfe';
import { detailDeLaDette } from '../state/selecteurs.dette';
import type { ClePart, MoisDuCompte } from '../state/selecteurs.moisParMois';
import { etatPilote } from '../state/selecteurs.pilote';
import { partsDuVirement } from '../domain/calculs/banque.virement';
import { dateLongue, moisLong } from './format';

/**
 * De quoi chaque part du compte est faite (lot 90) : ce qui la fait naître, ce
 * que tu as déjà payé, ce qui en reste.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LES LIGNES RETOMBENT SUR LE TOTAL, OU L'ÉCART SE NOMME
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Le total vient de la ventilation du dû, celle de l'anneau ; les lignes, de ce
 * que chaque calcul sait de lui-même. Quand elles n'y retombent pas — un crédit
 * de TVA que la provision ne compte pas, un acompte plus grand que l'impôt —,
 * la différence s'écrit : une soustraction qui ne tombe pas juste apprend à ne
 * plus croire les autres.
 */
export interface LigneDePart {
  readonly nom: string;
  readonly note?: string;
  readonly montant: number;
  readonly retard?: boolean;
  /** Une question à trancher, pas un fait : ses factures s'ouvrent. */
  readonly aVerifier?: boolean;
}

export interface PartDuCompte {
  readonly total: number;
  readonly calcul: readonly LigneDePart[];
  /** Ce qui est payé. `retire` : à soustraire du calcul ; sinon, déjà sorti du compte et rappelé. */
  readonly paye: { readonly retire: boolean; readonly lignes: readonly LigneDePart[] };
  /** Le geste qui fait avancer : la plus ancienne période close pas déclarée. */
  readonly aDeclarer: PeriodeUrssaf | null;
  readonly aPayer: readonly Echeance[];
}

const jourDit = (d: string, aujourdhui: DateISO): string =>
  (d.startsWith(aujourdhui.slice(0, 4)) ? dateLongue(d).replace(/ \d{4}$/u, '') : dateLongue(d));
const grand = (l: readonly LigneDePart[]): readonly LigneDePart[] =>
  [...l].filter((x) => Math.abs(x.montant) >= 0.5).sort((a, b) => Math.abs(b.montant) - Math.abs(a.montant));
const sommeDe = (l: readonly LigneDePart[]): number => l.reduce((t, x) => t + x.montant, 0);

/** Une part a-t-elle quelque chose en retard ? Lu sur le dû posé à ses dates. */
export const enRetard = (duDate: readonly { readonly nature: string; readonly le: DateISO; readonly montant: number }[], cle: ClePart, aujourdhui: DateISO): boolean =>
  duDate.some((s) => (s.nature === 'cfp' ? 'urssaf' : s.nature) === cle && s.le < aujourdhui && s.montant >= 0.5);

/**
 * La trésorerie nette : ce qui était gardé avant l'année, ce qu'elle a rapporté, ce que tu t'es versé.
 *
 * Le bénéfice de l'année est `benefice`, celui de l'Analyse : la somme des mois
 * répartit la CFE dès son avis saisi, l'Analyse la compte au mois où elle est
 * due. De l'avis au paiement, la ligne « le même que dans l'Analyse » en
 * différait de 214 €. L'écart se dit donc en écart de provisions. Une année
 * connue en partie garde la somme de ses mois, sans se réclamer de l'Analyse.
 */
export function compositionAToi(connus: readonly (MoisDuCompte | null)[], annee: number, benefice: number | null): readonly LigneDePart[] {
  const mois = connus.filter((m): m is MoisDuCompte => m !== null);
  const premier = mois[0];
  if (premier === undefined) return [];
  const total = (lire: (m: MoisDuCompte) => number): number => mois.reduce((t, m) => t + lire(m), 0);
  const desMois = total((m) => m.gagne);
  const deLAnalyse = premier.mois.endsWith('-01') ? benefice : null;
  const depuis = moisLong(premier.mois).toLowerCase().replace(/ \d{4}$/u, '');
  return grand([
    { nom: premier.mois.endsWith('-01') ? `Gardé avant ${annee}` : `Gardé avant ${depuis}`, montant: premier.avant },
    { nom: `Bénéfice après impôt depuis ${depuis}`, montant: deLAnalyse ?? desMois, ...(deLAnalyse === null ? {} : { note: 'le même que dans l’Analyse' }) },
    { nom: 'Versé sur ton compte perso', note: 'hors virements pour l’impôt', montant: -total((m) => m.verse) },
    { nom: 'Écarts de provisions', note: 'ce que les montants payés et les taux ont changé', montant: total((m) => m.ecart) + desMois - (deLAnalyse ?? desMois) }
  ]);
}

/** Une provision, ligne à ligne. */
export function compositionDeLaProvision(faits: Faits, cle: ClePart, maintenant: Date = new Date()): PartDuCompte {
  const aujourdhui = dateDuJour(maintenant);
  const annee = maintenant.getFullYear();
  const etat = etatPilote(faits, faits.echeances, maintenant);
  const v = etat.provisionsParNature;
  const total = cle === 'urssaf' ? v.urssaf + v.cfp : v[cle];
  const deLaPart = echeancesDues(faits, maintenant).filter((e) => (e.nature === 'cfp' ? 'urssaf' : e.nature) === cle);
  const aPayer = deLaPart.filter((e) => e.payeeLe === null).sort((a, b) => a.echeanceLe.localeCompare(b.echeanceLe));
  const payees = deLaPart.filter((e) => e.payeeLe?.startsWith(String(annee)) === true);
  const appels: readonly LigneDePart[] = aPayer.map((e) => ({
    nom: nomDeLEcheance(e, faits), montant: e.montant, retard: e.echeanceLe < aujourdhui,
    note: `${e.echeanceLe < aujourdhui ? 'limite ' : 'à payer le '}${jourDit(e.echeanceLe, aujourdhui)}`
  }));
  const reglee = (e: Echeance): LigneDePart => ({
    nom: nomDeLEcheance(e, faits), note: jourDit(e.payeeLe ?? e.echeanceLe, aujourdhui), montant: e.montantPaye ?? e.montant
  });

  let calcul: LigneDePart[] = [...appels];
  let retire: readonly LigneDePart[] = [];
  let aDeclarer: PeriodeUrssaf | null = null;
  let ecart = 'Écart de calcul';
  const ajouterPeriodes = (nature: 'urssaf' | 'cfp' | 'impot'): Map<string, { p: PeriodeUrssaf; montant: number }> => {
    const parPeriode = new Map<string, { p: PeriodeUrssaf; montant: number }>();
    for (const l of detailDeLaDette(faits, nature, maintenant).annees.flatMap((a) => a.lignes)) {
      if (l.statut !== 'a_declarer') continue;
      const p = periodeDuMois(l.mois, faits.entreprise.urssafPeriodicite, aujourdhui);
      const deja = parPeriode.get(p.id);
      parPeriode.set(p.id, { p, montant: (deja?.montant ?? 0) + l.montant });
    }
    return parPeriode;
  };

  if (cle === 'urssaf') {
    const urssaf = ajouterPeriodes('urssaf');
    const cfp = ajouterPeriodes('cfp');
    const periodes = [...new Set([...urssaf.keys(), ...cfp.keys()])]
      .map((id) => ({ p: (urssaf.get(id) ?? cfp.get(id))?.p as PeriodeUrssaf, montant: (urssaf.get(id)?.montant ?? 0) + (cfp.get(id)?.montant ?? 0) }));
    calcul.push(...periodes.map(({ p, montant }) => ({
      nom: capitale(p.libelle), montant, retard: p.close && p.limite < aujourdhui,
      note: p.close && p.limite < aujourdhui ? `limite ${jourDit(p.limite, aujourdhui)}` : `à déclarer pour le ${jourDit(p.limite, aujourdhui)}`
    })));
    const declares = new Set(moisDeclares(faits.periodesDeclarees, faits.echeances));
    aDeclarer = periodes.map((x) => x.p).filter((p) => p.close && p.mois.some((m) => !declares.has(m)))
      .sort((a, b) => a.limite.localeCompare(b.limite))[0] ?? null;
  }

  if (cle === 'impot') {
    // Sous le versement libératoire, l'impôt part avec chaque déclaration.
    const avecUrssaf = [...ajouterPeriodes('impot').values()];
    calcul.push(...avecUrssaf.map(({ p, montant }) => ({ nom: capitale(p.libelle), note: 'versement libératoire, payé avec l’URSSAF', montant })));
    const ir = etat.provisionImpotRevenu;
    if (ir !== null && ir.statut !== 'refuse') {
      const p = ir.valeur;
      calcul = calcul.filter((l) => !appels.includes(l));
      calcul.push({
        nom: `Impôt ${p.annee} sur ce qui est déjà encaissé`,
        note: `${Math.round(p.partEncaissee * 100)} % de l’année estimée`,
        montant: p.impotAnneeProjetee * p.partEncaissee
      });
      // Un acompte appelé reste à payer : il est dans l'impôt de l'année, il ne s'y ajoute pas.
      const autres = aPayer.filter((e) => exerciceDe(e) !== p.annee);
      calcul.push(...appels.filter((_, i) => autres.includes(aPayer[i] as Echeance)));
      const acomptes = deLaPart.filter((e) => exerciceDe(e) === p.annee && e.payeeLe !== null).map(reglee);
      const vires = faits.mouvementsBancaires.filter((m) => m.impot?.exercice === p.annee && partsDuVirement(m).impot > 0)
        .map((m) => ({ nom: 'Viré à ton compte perso pour l’impôt', note: jourDit(m.date, aujourdhui), montant: partsDuVirement(m).impot }));
      retire = [...acomptes, ...vires];
      ecart = 'Payé en plus de l’impôt calculé';
    }
    const solde = etat.soldeImpotPrecedent;
    if (solde !== null && solde.statut !== 'refuse') {
      calcul.push({ nom: `Solde de l’impôt ${solde.valeur.annee}`, note: `estimé, prélevé à l’automne ${solde.valeur.annee + 1}`, montant: solde.valeur.resteAProvisionner });
    }
  }

  if (cle === 'tva') {
    const collectee = recettesEncaissees(faits).reduce((t, r) => t + (r.tva ?? 0), 0);
    const { deductible, autoliquidee } = tvaDesDepensesPayees(faits);
    const declaree = deLaPart.reduce((t, e) => t + (e.montantPaye ?? e.montant), 0);
    // Le solde d'une seule source : ce qui reste, une fois le reste nommé, est la TVA supposée.
    const aTaCharge = soldeDeTvaDe(faits) - collectee - autoliquidee + deductible + declaree;
    const due = tvaDueNonPortee(faits);
    const sansTva = faits.recettes.filter((r) => r.encaisseeLe !== null && due(r)).length;
    calcul = [
      { nom: 'TVA facturée et encaissée', montant: collectee },
      { nom: `TVA de ${sansTva} facture${sansTva > 1 ? 's' : ''} payée${sansTva > 1 ? 's' : ''} sans TVA`, note: 'elle est à ta charge', aVerifier: true, montant: aTaCharge },
      { nom: 'TVA d’achats hors de France', note: 'tu la dois à la place du vendeur', montant: autoliquidee },
      { nom: 'TVA récupérée sur tes achats', montant: -deductible }
    ];
    retire = deLaPart.filter((e) => e.payeeLe !== null).map(reglee);
    ecart = 'Crédit de TVA, pas compté ici';
  }

  if (cle === 'cfe') {
    const d = cfeAuDouzieme(faits, maintenant);
    if (d !== null) calcul.push({ nom: d.commune === null ? `${d.douziemes}/12 de l’avis ${annee - 1}` : `${d.douziemes}/12 de la CFE ${annee}, d’après ${d.commune}`, note: `estimation, à payer le ${jourDit(d.le, aujourdhui)}`, montant: d.montant });
  }

  const lignes = grand(calcul);
  const payes = grand(retire.length > 0 ? retire : payees.map(reglee));
  const reste = total - sommeDe(lignes) + (retire.length > 0 ? sommeDe(payes) : 0);
  return {
    total,
    calcul: Math.abs(reste) >= 1 ? [...lignes, { nom: ecart, montant: reste }] : lignes,
    paye: { retire: retire.length > 0, lignes: payes },
    aDeclarer, aPayer
  };
}

const capitale = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** « Deuxième trimestre 2026 », « Acompte de novembre », « Avis 2026 » : ce que l'échéance règle. */
function nomDeLEcheance(e: Echeance, faits: Faits): string {
  const mois = moisLong(e.echeanceLe.slice(0, 7) as Mois).toLowerCase();
  if (e.nature === 'cfe') return `Avis ${e.echeanceLe.slice(0, 4)}`;
  const de = /^[aeiouy]/u.test(mois) ? 'd’' : 'de ';
  if (e.nature === 'impot') return `Prélèvement ${de}${mois}`;
  const periode = 'periode' in e && typeof e.periode === 'string' ? e.periode : null;
  if (periode !== null && e.nature === 'urssaf') {
    const m = (/^\d{4}-\d{2}$/u.test(periode) ? periode : `${periode.slice(0, 4)}-${String(Number(periode.slice(-1)) * 3).padStart(2, '0')}`) as Mois;
    return capitale(periodeDuMois(m, faits.entreprise.urssafPeriodicite, e.echeanceLe).libelle);
  }
  return `${e.nature === 'tva' ? 'Déclaration' : 'Cotisation'} ${de}${mois}`;
}
