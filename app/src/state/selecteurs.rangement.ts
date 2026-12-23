import type { EcritureRapprochable, MouvementBancaire } from '../domain/calculs/banque';
import { AVANCE_ECHEANCE_JOURS, FENETRE_JOURS } from '../domain/calculs/banque';
import { sontDesInterets } from '../domain/calculs/banque.libelle';
import { estATraiter } from '../domain/calculs/banque.etat';
import { categorieDevinee, demandePour } from '../domain/calculs/banque.question';
import { cleDeLibelle, regleDe } from '../domain/calculs/banque.regles';
import { ecrituresRattachees, regroupementDe } from '../domain/calculs/banque.regroupements';
import { partImpotTient } from '../domain/calculs/banque.virement';
import { type CategorieDepense, REPAS } from '../domain/calculs/depenses.categories';
import { type DepenseRecurrente, type Rythme, estUneDesSiennes, recurrenteDuDebit, rythmeVu } from '../domain/calculs/depenses.prevues';
import type { Depense } from '../domain/calculs/depenses';
import { type NatureDette, exerciceDe } from '../domain/calculs/provisions';
import { joursEntre } from '../domain/dates';
import { type DateISO, euros } from '../domain/types';
import type { Faits } from './schema';
import { dateDuJour } from './selecteurs';
import { fournisseurDepuisLibelle } from './selecteurs.achats.suivi';
import { facturesAEncaisser } from './selecteurs.aEncaisser';
import { echeancesAttendues } from './selecteurs.attendus';
import { type PartageDuVirement, lecteurDeTvaAbsente, partageDuVirement } from './selecteurs.classement';
import { type PropositionGroupee, dettesDuLibelle, propositionsGroupees, versLAutreCompte } from './selecteurs.regroupements';
import { ecrituresRapprochables, recuDe } from './selecteurs.rapprochement';

/**
 * Les rubriques d'un relevé, celles que le propriétaire a nommées le 23/12 :
 * dépenses qui reviennent, URSSAF, impôt, TVA, CFE, rémunération, autres
 * dépenses — plus ce qu'elles laissaient de côté.
 */
export type Rubrique =
  | 'rentree' | 'remuneration' | 'urssaf' | 'impot' | 'tva' | 'cfe' | 'revient' | 'ponctuelle' | 'autre_compte' | 'banque' | 'interets' | 'hors';

/** Ce qui empêche de ranger une ligne sans demander. */
export type Doute =
  /** Deux clients doivent ce montant, et le libellé n'en nomme aucun. */
  | 'deux_clients'
  /** Un virement réglerait plusieurs factures d'un client que le libellé ne nomme pas. */
  | 'plusieurs_factures'
  | 'sans_facture'
  /** « PRLV DGFIP » : la TVA, l'impôt ou la CFE, aucun montant attendu ne tranche. */
  | 'quelle_dette'
  | 'sans_echeance'
  /** L'échéance attendue est d'un autre montant, et ce n'était pas une estimation. */
  | 'montant'
  /** Une échéance a ce montant, mais le libellé ne la nomme pas. */
  | 'echeance_en_face'
  | 'autre_compte'
  | 'montant_inhabituel'
  /** Ta facture n'a pas de TVA, et le client en a payé : 20 % de plus que son montant. */
  | 'tva_absente'
  /** Un virement vers ton compte personnel du montant habituel, plus un acompte d'impôt. */
  | 'part_impot'
  | 'rythme'
  | 'premiere_fois'
  /** L'utilisateur a repris un classement : FREEL ne repasse pas sur sa décision. */
  | 'reprise';

export interface Rangement {
  readonly mouvement: MouvementBancaire;
  /** `null` : rien à proposer. */
  readonly rubrique: Rubrique | null;
  /** Le nom dans la rubrique : « RC Pro », « Repas », « 2026-011 ». */
  readonly nom: string;
  /** Ce que la ligne règle ou confirme : factures, échéances, dépense déjà notée. */
  readonly ecritures: readonly EcritureRapprochable[];
  readonly categorie: CategorieDepense | null;
  /** Une dépense qui revient, que FREEL reconnaît sans qu'on la lui ait dite. */
  readonly rythme: Rythme | null;
  /** Une fois d'une dépense qui revient déjà connue. */
  readonly occurrence: { readonly id: string; readonly le: DateISO } | null;
  readonly groupe: PropositionGroupee | null;
  readonly partage: PartageDuVirement | null;
  readonly doute: Doute | null;
}

export const RUBRIQUE_DE: Readonly<Record<NatureDette, Rubrique>> = { urssaf: 'urssaf', cfp: 'urssaf', impot: 'impot', tva: 'tva', cfe: 'cfe' };

const FRAIS = /\b(?:frais|cotisation carte|commissions?|agios|tenue de compte)\b/;
/** « VIR SEPA … », « Outgoing transfer for … » : un virement émis, dit en français ou en anglais. */
const VIREMENT = /^(?:vir|virement|outgoing (?:sepa )?transfer)\b/;
const CARTE = /^(?:cb|carte|achat|paiement)\b/;
/** Des mots qui ne désignent aucun client en particulier. */
const MOTS_DE_SOCIETE = /^(?:sarl|eurl|sasu|societe|agence|groupe|conseil|france)$/;
/** Un achat, un encaissement ou un paiement noté se retrouve au relevé des semaines après sa date. */
const FENETRE_NOTEE = 45;
/** L'Urssaf et la DGFiP prélèvent à l'euro : 411,60 € notés passent en 412 € au relevé, cotisation par cotisation. */
const ARRONDI_PUBLIC = 2;
/** Une estimation cède devant le montant prélevé, tant que c'est encore elle : 1 100 € pour 1 112 €, pas 1 100 € pour 1 600 €. */
const ECART_D_ESTIMATION = 0.2;

const mots = (t: string): string => ` ${cleDeLibelle(t) ?? ''} `;
const memeMontant = (a: number, b: number): boolean => Math.abs(Math.abs(a) - Math.abs(b)) < 0.005;

/** « PRLV SEPA EXEMPLE MUTUELLE » se lit « Exemple Mutuelle » ; l'utilisateur la renomme. */
const nomDuLibelle = (libelle: string): string => fournisseurDepuisLibelle(libelle) || 'Sans libellé';

/** Le client est-il nommé dans le libellé ? Un mot de quatre lettres au moins : « SARL » n'en désigne aucun. */
function nomme(libelle: string, client: string): boolean {
  const l = mots(libelle);
  return (cleDeLibelle(client) ?? '').split(' ').some((m) => m.length >= 4 && !MOTS_DE_SOCIETE.test(m) && l.includes(` ${m} `));
}

/** La rubrique d'une dépense au registre, et son nom. */
export function rubriqueDeDepense(d: Depense, recurrentes: readonly DepenseRecurrente[]): { readonly rubrique: 'revient' | 'ponctuelle'; readonly nom: string } {
  const r = recurrentes.find((x) => estUneDesSiennes(d, x));
  return r !== undefined ? { rubrique: 'revient', nom: r.libelle } : { rubrique: 'ponctuelle', nom: d.libelle || d.fournisseur || 'Sans libellé' };
}

type Appris = Pick<Rangement, 'categorie'> & { readonly rubrique: 'ponctuelle' | 'banque' | 'hors' };

/**
 * Ce que les réponses passées disent du même libellé, la plus récente d'abord :
 * « une ligne se corrige, FREEL retient ». Le montant n'y entre pas — un
 * supermarché ne débite jamais deux fois la même somme.
 */
function apprisDuReleve(faits: Faits): ReadonlyMap<string, Appris> {
  const depenses = new Map(faits.depenses.map((d) => [d.id, d]));
  const appris = new Map<string, Appris>();
  for (const m of [...faits.mouvementsBancaires].sort((a, b) => a.date.localeCompare(b.date))) {
    const cle = estATraiter(m) ? null : cleDeLibelle(m.libelle);
    if (cle === null || regroupementDe(m, faits.regroupements) !== null) continue;
    const sens = `${m.montant < 0 ? '-' : '+'}${cle}`;
    const d = m.rapprocheAvec === null ? undefined : depenses.get(m.rapprocheAvec);
    if (d !== undefined && rubriqueDeDepense(d, faits.depensesRecurrentes).rubrique === 'ponctuelle') appris.set(sens, { rubrique: 'ponctuelle', categorie: d.categorie ?? null });
    else if (m.ignoree) appris.set(sens, { rubrique: 'hors', categorie: null });
    else if (m.sansContrepartie === 'autre') appris.set(sens, { rubrique: 'banque', categorie: null });
    else appris.delete(sens);
  }
  return appris;
}

/**
 * L'impôt noté payé, que le relevé n'a pas vu partir : il l'a été depuis le
 * compte personnel, avec l'argent d'un virement — le dernier d'avant qui le
 * couvre. Compté en plus du virement, le même acompte sortait deux fois du
 * solde. Un acompte par virement : une part ne porte qu'une année de revenus.
 */
function impotsVires(faits: Faits, attente: readonly MouvementBancaire[], versMoi: (m: MouvementBancaire) => boolean): ReadonlyMap<string, PartageDuVirement> {
  const parts = new Map<string, PartageDuVirement>();
  const dates = faits.mouvementsBancaires.map((m) => m.date).sort();
  const [du, au] = [dates[0], dates.at(-1)];
  if (du === undefined || au === undefined) return parts;
  const reglees = ecrituresRattachees(faits);
  const virements = attente.filter(versMoi).sort((a, b) => b.date.localeCompare(a.date));
  const payes = faits.echeances.flatMap((e) => {
    const montant = e.montantPaye ?? e.montant;
    const le = e.payeeLe;
    return e.nature !== 'impot' || le === null || le < du || le > au || reglees.has(e.id) || !(montant > 0)
      // Une ligne de ce montant attend, elle : c'est ce compte-ci qui a payé.
      || attente.some((m) => m.montant < 0 && Math.abs(m.montant + montant) <= ARRONDI_PUBLIC && Math.abs(joursEntre(m.date, le)) <= FENETRE_JOURS)
      ? [] : [{ le, montant, exercice: exerciceDe(e) }];
  }).sort((a, b) => a.le.localeCompare(b.le));
  for (const p of payes) {
    const m = virements.find((x) => !parts.has(x.id) && x.date <= p.le && joursEntre(x.date, p.le) <= FENETRE_NOTEE
      && partImpotTient(x, { montant: p.montant, exercice: p.exercice }));
    if (m !== undefined) parts.set(m.id, { pourToi: euros(Math.round((-m.montant - p.montant) * 100) / 100), impot: euros(p.montant), exercice: p.exercice, le: p.le });
  }
  return parts;
}

/**
 * Toutes les lignes en attente, rangées dans l'ordre des dates.
 *
 * « Je sais quelle est la première facture et son montant, je regarde depuis le
 * début » (propriétaire, 23/12) : la première facture due va au premier virement
 * de son montant, le premier trimestre dû au premier prélèvement de l'Urssaf, et
 * chaque écriture ne sert qu'une fois.
 *
 * Rien n'est écrit ici : « Enregistrer » le fait, d'un geste, parce qu'encaisser
 * une facture écrit au livre des recettes, qui ne s'efface pas. Ce que FREEL ne
 * sait pas trancher porte un `doute`, et lui seul se demande.
 */
export function rangements(faits: Faits, maintenant: Date = new Date()): readonly Rangement[] {
  const attente = faits.mouvementsBancaires.filter(estATraiter);
  if (attente.length === 0) return [];
  const ecritures = ecrituresRapprochables(faits).filter((e) => !e.dejaRapprochee);
  const attendues = echeancesAttendues(faits, maintenant);
  const groupes = new Map(propositionsGroupees(faits, maintenant).flatMap((g) => g.lignes.map((l) => [l.id, g] as const)));
  const depenseDe = new Map(faits.depenses.map((d) => [d.id, d]));
  const categories = new Map(faits.depenses.map((d) => [d.id, d.categorie ?? null]));
  const natureDe = new Map(faits.echeances.map((e) => [e.id, e.nature]));
  const recetteDe = new Map(faits.recettes.map((r) => [r.id, r]));
  const natureDuCompte = new Map(faits.mouvementsDuCompte.map((m) => [m.id, m.nature]));
  const appris = apprisDuReleve(faits);
  const parCle = new Map<string, MouvementBancaire[]>();
  for (const m of faits.mouvementsBancaires) {
    const cle = cleDeLibelle(m.libelle);
    if (cle !== null) { const l = parCle.get(cle); if (l === undefined) parCle.set(cle, [m]); else l.push(m); }
  }
  const numero = (id: string, sinon: string): string => recetteDe.get(id)?.numero || sinon;
  const rentrees: readonly EcritureRapprochable[] = [
    ...facturesAEncaisser(faits, dateDuJour(maintenant)).map(({ recette: r }): EcritureRapprochable => ({
      id: r.id, libelle: r.numero || r.libelle || r.clientNom, montant: recuDe(r), date: r.emiseLe, nature: 'recette', dejaRapprochee: false, aPayer: true
    })),
    ...ecritures.filter((e) => e.nature === 'recette').map((e) => ({ ...e, libelle: numero(e.id, e.libelle) }))
  ].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  type Due = EcritureRapprochable & { readonly dette: NatureDette; readonly montantConnu?: boolean; readonly estimee?: boolean };
  const saisies = new Set(attendues.map((a) => a.id));
  const dues: readonly Due[] = [
    ...attendues.filter((e) => e.reglable),
    ...ecritures.filter((e) => e.nature === 'echeance' && !saisies.has(e.id)).map((e): Due => ({ ...e, dette: natureDe.get(e.id) ?? 'impot' }))
  ].sort((a, b) => (a.date ?? '').localeCompare(b.date ?? ''));
  const notees = ecritures.filter((e) => e.nature === 'depense' || e.nature === 'compte');
  const moi = [faits.entreprise.prenom, faits.entreprise.nom].filter((x) => x.trim().length >= 3);
  const prises = new Set<string>();
  const libre = (e: { readonly id: string }): boolean => !prises.has(e.id);
  const ecartDe = (e: EcritureRapprochable, m: MouvementBancaire): number => (e.date === null ? Infinity : Math.abs(joursEntre(e.date, m.date)));
  const pres = (e: EcritureRapprochable, m: MouvementBancaire, jours: number): boolean => ecartDe(e, m) <= jours;
  /** Un paiement déjà noté va à SA ligne : la plus proche de sa date, pas la première venue de ce montant. */
  const saLigne = (e: EcritureRapprochable, m: MouvementBancaire): boolean =>
    !attente.some((x) => x.id !== m.id && Math.abs(x.montant - m.montant) < 0.005 && ecartDe(e, x) < ecartDe(e, m));
  /**
   * Ce qui est déjà noté payé passe devant ce qui reste dû. Un virement noté
   * le jour même sur la facture de mars allait à celle d'avril, du même montant
   * et toujours due : « Marquer payée » aurait encaissé une facture impayée.
   */
  const dejaNote = (e: EcritureRapprochable): boolean => e.aPayer !== true;
  const payable = (e: Due, m: MouvementBancaire): boolean => e.date !== null && joursEntre(m.date, e.date) <= AVANCE_ECHEANCE_JOURS
    && (e.aPayer === true || pres(e, m, FENETRE_NOTEE));

  const versMoi = (m: MouvementBancaire): boolean => {
    const cle = cleDeLibelle(m.libelle) ?? '';
    return m.montant < 0 && (demandePour(m, parCle.get(cle) ?? [m], categories, faits.regroupements).question === 'perso'
      || (VIREMENT.test(cle) && moi.length > 0 && moi.every((n) => mots(m.libelle).includes(mots(n).trimEnd() + ' ')) && !versLAutreCompte(faits, m)));
  };
  const tvaAbsenteDe = lecteurDeTvaAbsente(faits);
  const vires = impotsVires(faits, attente, versMoi);

  const ranger = (m: MouvementBancaire): Rangement => {
    const r = (rubrique: Rubrique | null, nom: string, plus: Partial<Rangement> = {}): Rangement => {
      const reprise = m.classement === 'annulee' || plus.groupe?.lignes.some((l) => l.classement === 'annulee') === true;
      const doute = reprise ? 'reprise' as const : plus.doute ?? null;
      const x: Rangement = { mouvement: m, rubrique, nom, ecritures: [], categorie: null, rythme: null, occurrence: null, groupe: null, partage: null, ...plus, doute };
      /* Un doute ne réserve rien : deux virements mal expliqués prenaient la CFE
         au prélèvement qui la nommait. */
      if (doute === null) {
        for (const e of x.ecritures) prises.add(e.id);
        if (x.occurrence !== null) prises.add(`${x.occurrence.id}|${x.occurrence.le}`);
      }
      return x;
    };
    const g = groupes.get(m.id) ?? null;
    const cle = cleDeLibelle(m.libelle) ?? '';
    const connu = appris.get(`${m.montant < 0 ? '-' : '+'}${cle}`);

    /* 1. L'argent qui rentre, et l'avoir qu'on rembourse : la première facture due de ce montant. */
    const memes = rentrees.filter((e) => libre(e) && Math.abs(e.montant - m.montant) < 0.005
      && (dejaNote(e) ? pres(e, m, FENETRE_NOTEE) && saLigne(e, m) : (e.date ?? '') <= m.date))
      .sort((a, b) => Number(dejaNote(b)) - Number(dejaNote(a)) || (dejaNote(a) ? ecartDe(a, m) - ecartDe(b, m) : 0));
    if (memes.length > 0) {
      const clientDe = (e: EcritureRapprochable): string => recetteDe.get(e.id)?.clientNom ?? '';
      const siennes = memes.filter((e) => nomme(m.libelle, clientDe(e)));
      const premiere = siennes[0] ?? memes[0];
      if (premiere !== undefined) {
        /* Noté encaissé le même jour, ou presque : la date tranche autant que le nom. */
        const datee = dejaNote(premiere) && pres(premiere, m, FENETRE_JOURS);
        return r('rentree', premiere.libelle, { ecritures: [premiere], doute: !datee && siennes.length === 0 && new Set(memes.map(clientDe)).size > 1 ? 'deux_clients' : null });
      }
    }
    const notee = notees.find((e) => libre(e) && e.horsBanque !== true && Math.abs((e.nature === 'depense' ? -e.montant : e.montant) - m.montant) < 0.005
      && pres(e, m, e.nature === 'depense' ? FENETRE_NOTEE : FENETRE_JOURS));
    if (notee?.nature === 'compte') {
      const nature = natureDuCompte.get(notee.id);
      return r(nature === 'versementASoi' ? 'remuneration' : nature === 'interets' ? 'interets' : 'banque', notee.libelle, { ecritures: [notee] });
    }
    // Le compte rapporte, l'activité non : ni facture à chercher, ni chiffre d'affaires. Une réponse déjà donnée l'emporte.
    if (sontDesInterets(m.libelle, m.montant) && (connu === undefined || connu.rubrique === 'banque')) return r('interets', nomDuLibelle(m.libelle));
    if (m.montant > 0) {
      if (g !== null && g.exacte) {
        const nommees = g.ecritures.some((e) => nomme(m.libelle, recetteDe.get(e.id)?.clientNom ?? ''));
        return r('rentree', g.ecritures.map((e) => e.libelle).join(', '), { ecritures: g.ecritures, groupe: g, doute: nommees ? null : 'plusieurs_factures' });
      }
      if (connu !== undefined && connu.rubrique !== 'ponctuelle') return r(connu.rubrique, nomDuLibelle(m.libelle));
      return r(null, nomDuLibelle(m.libelle), { doute: tvaAbsenteDe(m) === null ? 'sans_facture' : 'tva_absente' });
    }

    /* 2. Un prélèvement public : le libellé nomme l'impôt, la première échéance due le règle. */
    const dettes = dettesDuLibelle(m.libelle);
    if (dettes !== null) {
      if (g !== null && g.exacte && g.ecritures.every(libre)) {
        const d = g.ecritures.map((e) => ('dette' in e ? e.dette as NatureDette : natureDe.get(e.id) ?? 'impot'));
        return r(RUBRIQUE_DE[d[0] ?? 'impot'], g.ecritures.map((e) => e.libelle).join(', '), { ecritures: g.ecritures, groupe: g });
      }
      const siennes = dues.filter((e) => libre(e) && dettes.has(e.dette) && payable(e, m));
      /* Déjà notée payée ces jours-ci, à l'arrondi près : dix prélèvements de
         l'Urssaf se redemandaient pour quelques centimes, et l'un d'eux réglait
         la période suivante, pas encore déclarée. */
      const payee = siennes.filter((x) => dejaNote(x) && pres(x, m, FENETRE_JOURS) && Math.abs(x.montant + m.montant) <= ARRONDI_PUBLIC)
        .sort((a, b) => Math.abs(a.montant + m.montant) - Math.abs(b.montant + m.montant) || ecartDe(a, m) - ecartDe(b, m))[0];
      if (payee !== undefined) return r(RUBRIQUE_DE[payee.dette], payee.libelle, { ecritures: [payee] });
      const exactes = siennes.filter((e) => memeMontant(e.montant, m.montant));
      const precis = dettes.size <= 2;
      const e = exactes[0] ?? (precis ? siennes.find((x) => x.aPayer === true) : undefined);
      const nommee = precis ? RUBRIQUE_DE[[...dettes][0] ?? 'impot'] : null;
      if (e === undefined) return r(nommee, nomDuLibelle(m.libelle), { doute: nommee === null ? 'quelle_dette' : 'sans_echeance' });
      if (new Set(exactes.map((x) => x.dette)).size > 1) return r(null, nomDuLibelle(m.libelle), { doute: 'quelle_dette' });
      /* Une estimation cède devant le montant prélevé ; un montant saisi depuis un
         avis, non : au-delà de l'arrondi, l'écart se demande. */
      const tient = exactes.length > 0 || (e.estimee === true && Math.abs(e.montant + m.montant) <= e.montant * ECART_D_ESTIMATION) || Math.abs(e.montant + m.montant) <= Math.max(2, e.montant * 0.02);
      return r(RUBRIQUE_DE[e.dette], e.libelle, { ecritures: [e], doute: tient ? null : 'montant' });
    }

    /* 3. L'autre compte professionnel, et ce qu'il a payé. */
    if (g !== null && g.nature === 'autre_compte') {
      return r('autre_compte', 'Vers ton autre compte pro', {
        ecritures: g.ecritures, groupe: g, doute: g.exacte && versLAutreCompte(faits, m) && g.ecritures.every(libre) ? null : 'autre_compte'
      });
    }

    /* 4. Ce qui est déjà noté : un achat, réglé d'un coup ou en plusieurs fois. */
    if (notee !== undefined) {
      const d = depenseDe.get(notee.id);
      const dite = d === undefined ? null : rubriqueDeDepense(d, faits.depensesRecurrentes);
      return r(dite?.rubrique ?? 'ponctuelle', dite?.nom ?? notee.libelle, { ecritures: [notee], categorie: categories.get(notee.id) ?? null });
    }
    if (g !== null && g.exacte && g.ecritures.every(libre)) return r('ponctuelle', g.ecritures[0]?.libelle ?? '', { ecritures: g.ecritures, groupe: g });

    /* 5. Une dépense qui revient, dite par l'utilisateur. */
    const connue = recurrenteDuDebit(m, faits.depensesRecurrentes, faits.depenses);
    if (connue !== null && libre({ id: `${connue.recurrente.id}|${connue.occurrenceLe}` })) {
      const { recurrente: rec, occurrenceLe } = connue;
      const tient = connue.sure || Math.abs(rec.montantTtc + m.montant) <= rec.montantTtc * 0.2;
      return r('revient', rec.libelle, { categorie: rec.categorie, rythme: rec.rythme, occurrence: { id: rec.id, le: occurrenceLe }, doute: tient ? null : 'montant_inhabituel' });
    }

    /* Une échéance a ce montant sans être nommée : la classer ailleurs la
       compterait deux fois. Un paiement par carte n'en règle aucune. */
    const enFace = CARTE.test(cle) ? undefined : dues.find((e) => libre(e) && memeMontant(e.montant, m.montant) && e.montant > 0 && e.estimee !== true
      && payable(e, m) && (e.aPayer === true || pres(e, m, FENETRE_JOURS)));

    /* Déjà notée payée, au centime et ces jours-ci : deux signes, comme à l'import. */
    if (enFace !== undefined && dejaNote(enFace)) return r(RUBRIQUE_DE[enFace.dette], enFace.libelle, { ecritures: [enFace] });

    /* 6. Ce qu'on se verse. */
    const demande = demandePour(m, parCle.get(cle) ?? [m], categories, faits.regroupements);
    if (versMoi(m)) {
      const vire = vires.get(m.id);
      if (vire !== undefined && enFace === undefined) return r('remuneration', 'Versé sur ton compte perso', { partage: vire });
      const partage = partageDuVirement(m, faits, attendues);
      return r('remuneration', 'Versé sur ton compte perso', { partage, doute: enFace !== undefined ? 'echeance_en_face' : partage !== null ? 'part_impot' : null });
    }
    if (enFace !== undefined) return r(RUBRIQUE_DE[enFace.dette], enFace.libelle, { ecritures: [enFace], doute: 'echeance_en_face' });

    /* 7. Ce que l'utilisateur a déjà répondu, puis ce que le libellé dit. */
    const regle = regleDe(m, faits.reglesClassement);
    if (regle !== null) {
      return regle.suite.type === 'depense' ? r('ponctuelle', regle.suite.libelle, { categorie: regle.suite.categorie })
        : r(regle.suite.type === 'autre' ? 'banque' : 'hors', nomDuLibelle(m.libelle));
    }
    if (connu !== undefined) return r(connu.rubrique, connu.categorie ?? nomDuLibelle(m.libelle), { categorie: connu.categorie });
    if (FRAIS.test(cle)) return r('banque', 'Frais de banque');
    const repas = demande.question === 'repas';
    const categorie = repas ? REPAS : categorieDevinee(m.libelle);
    const soeurs = (parCle.get(cle) ?? []).filter((x) => x.id !== m.id);
    const rythme = repas ? null : rythmeVu(m, soeurs);
    if (rythme !== null && soeurs.some((x) => Math.abs(x.montant - m.montant) <= Math.abs(m.montant) * 0.1)) {
      return r('revient', nomDuLibelle(m.libelle), { categorie, rythme });
    }
    if (demande.question === 'assurance') return r('revient', nomDuLibelle(m.libelle), { doute: 'rythme' });
    if (repas || CARTE.test(cle) || categorie !== null) return r('ponctuelle', categorie ?? nomDuLibelle(m.libelle), { categorie });
    return r(null, nomDuLibelle(m.libelle), { doute: 'premiere_fois' });
  };

  /* Les prélèvements qui nomment leur impôt d'abord : un virement du même
     montant, daté de la veille, leur prenait l'échéance. */
  const faites = new Map<string, Rangement>();
  const parDate = [...attente].sort((a, b) => a.date.localeCompare(b.date));
  const publique = (m: MouvementBancaire): boolean => m.montant < 0 && dettesDuLibelle(m.libelle) !== null;
  for (const m of [...parDate.filter(publique), ...parDate.filter((x) => !publique(x))]) {
    const g = groupes.get(m.id);
    /* Une réponse pour toutes les lignes d'une proposition : la première rangée
       décide, sinon la seconde trouvait ses échéances déjà prises. */
    const soeur = g?.lignes.map((l) => faites.get(l.id)).find((x) => x?.groupe === g);
    faites.set(m.id, soeur === undefined ? ranger(m) : { ...soeur, mouvement: m, });
  }
  return parDate.flatMap((m) => faites.get(m.id) ?? []);
}
