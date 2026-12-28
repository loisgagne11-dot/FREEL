import type { MouvementBancaire } from '../domain/calculs/banque';
import { classeeSeule } from '../domain/calculs/banque.etat';
import { cleDeLibelle, regleDe } from '../domain/calculs/banque.regles';
import { regroupementDe } from '../domain/calculs/banque.regroupements';
import { BILLET, type CategorieDepense, MUTUELLE, RC_PRO, REPAS } from '../domain/calculs/depenses.categories';
import { type DepenseRecurrente, FENETRE_OCCURRENCE, type Rythme, occurrencesEntre } from '../domain/calculs/depenses.prevues';
import { decaler } from '../domain/calculs/calendrier';
import { joursEntre } from '../domain/dates';
import { type DateISO, type Ratio, euros, ratio } from '../domain/types';
import { identifiantDepense, rapprocher, rapprocherMouvement } from './ecritures.achats';
import { annulerClassement, appliquer } from './ecritures.classement';
import { encaisserRecette, encaissee } from './ecritures.recettes';
import { renseignerTvaPortee } from './ecritures.tvaACharge';
import { identifiantRecurrente, rangee } from './ecritures.recurrentes';
import { echeanceReglee, regroupee } from './ecritures.regroupements';
import { RESTE_REPRIS, dissoudre, resteReprisApres } from './liensDuReleve';
import type { Depense, Faits } from './schema';
import { fournisseurDepuisLibelle } from './selecteurs.achats.suivi';
import { releveJusquAu } from './selecteurs.attendus';
import { type Rangement, rangements } from './selecteurs.rangement';
import { ecrireFaits, useFaits } from './store';

/**
 * « Enregistrer » : ce que FREEL a rangé devient des faits, en une seule
 * écriture (décision 64). Les factures sont encaissées, les échéances payées,
 * les dépenses notées ; les lignes qui portent un doute ne bougent pas.
 */

const faitsCourants = (): Faits => useFaits.getState().faits;
type Issue = { readonly faits: Faits } | { readonly motif: string };

const surLaLigne = (faits: Faits, id: string, champs: Partial<MouvementBancaire>): Faits => ({
  ...faits, mouvementsBancaires: faits.mouvementsBancaires.map((m) => (m.id === id ? { ...m, ...champs } : m))
});

const SANS_TVA = /\b(?:assurances?|assur|assureur|mutuelle|prevoyance|rc pro)\b/;

/**
 * La TVA d'un achat que le relevé seul a fait connaître. Une assurance et une
 * mutuelle n'en portent pas (CGI, art. 261 C, 2°) : c'est dit. Le reste est un
 * ordre de grandeur — 10 % au restaurant, 20 % ailleurs —, marqué supposé : rien
 * ne s'en récupère avant que l'utilisateur l'ait lu sur la facture.
 */
export function tauxPresume(libelle: string, categorie: CategorieDepense | null): { readonly tauxTva: Ratio; readonly tauxSuppose?: true } {
  if (categorie === RC_PRO || categorie === MUTUELLE || SANS_TVA.test(cleDeLibelle(libelle) ?? '')) return { tauxTva: ratio(0) };
  return { tauxTva: ratio(categorie === REPAS || categorie === BILLET ? 0.1 : 0.2), tauxSuppose: true };
}

function depenseDepuis(faits: Faits, m: MouvementBancaire, categorie: CategorieDepense | null): Faits {
  const nom = fournisseurDepuisLibelle(m.libelle);
  const depense: Depense = {
    id: identifiantDepense(faits.depenses), libelle: categorie ?? nom, fournisseur: nom, provenance: 'france',
    montantTtc: euros(-m.montant), ...tauxPresume(m.libelle, categorie), payeeLe: m.date,
    // Sans pièce, et Achats la réclame : c'est elle qui rend la TVA récupérable.
    justificatifId: null, rapprochement: 'rapproche', compteId: m.compteId ?? null, categorie
  };
  return surLaLigne({ ...faits, depenses: [...faits.depenses, depense] }, m.id, {
    rapprocheAvec: depense.id, sansContrepartie: null, impot: null, ignoree: false, classement: 'seule'
  });
}

/** L'occurrence la plus proche de la ligne ; à défaut, le jour du débit. */
function occurrenceDe(r: DepenseRecurrente, m: MouvementBancaire): DateISO {
  return [...occurrencesEntre(r, decaler(m.date, -FENETRE_OCCURRENCE), decaler(m.date, FENETRE_OCCURRENCE))]
    .sort((a, b) => Math.abs(joursEntre(a, m.date)) - Math.abs(joursEntre(b, m.date)))[0] ?? m.date;
}

const JOURS_PAR_RYTHME: Readonly<Record<Rythme, number>> = { mois: 31, trimestre: 92, an: 366 };

/** Les mêmes lignes, mois après mois, font UNE dépense qui revient : elle naît de la série entière. */
function avecSerie(faits: Faits, serie: readonly Rangement[]): { readonly faits: Faits; readonly recurrente: DepenseRecurrente } | null {
  const lignes = serie.map((x) => x.mouvement).sort((a, b) => a.date.localeCompare(b.date));
  const premiere = lignes[0];
  const derniere = lignes.at(-1);
  const modele = serie.at(-1);
  if (premiere === undefined || derniere === undefined || modele === undefined) return null;
  const rythme = modele.rythme ?? 'mois';
  const cle = cleDeLibelle(derniere.libelle);
  /* Un abonnement arrêté en mai, retrouvé dans un relevé de décembre, ne
     s'attend plus : il aurait été « pas vu » tous les mois. */
  const fin = releveJusquAu(faits.mouvementsBancaires) ?? derniere.date;
  const finie = joursEntre(derniere.date, fin) > JOURS_PAR_RYTHME[rythme] + 15;
  const recurrente: DepenseRecurrente = {
    id: identifiantRecurrente(faits.depensesRecurrentes), libelle: modele.nom, fournisseur: fournisseurDepuisLibelle(derniere.libelle),
    montantTtc: euros(-derniere.montant), variable: lignes.some((m) => Math.abs(m.montant - derniere.montant) >= 0.005),
    rythme, depuis: premiere.date, jusquAu: finie ? derniere.date : null, categorie: modele.categorie,
    ...tauxPresume(derniere.libelle, modele.categorie), provenance: 'france', cle
  };
  return {
    recurrente,
    faits: {
      ...faits,
      // Deux façons de ranger la même ligne se départageraient par leur ordre.
      reglesClassement: faits.reglesClassement.filter((r) => r.cle !== cle),
      depensesRecurrentes: [...faits.depensesRecurrentes, recurrente]
    }
  };
}

/** Une ligne, ou toutes celles de son regroupement, écrites. Pur. */
function ecrite(faits: Faits, x: Rangement): Issue {
  const m = x.mouvement;
  const premiere = x.ecritures[0];
  if (x.groupe !== null) {
    let suite = faits;
    if (premiere?.nature === 'recette') {
      for (const e of x.ecritures) {
        const r = encaissee(suite, e.id, m.date, 'virement');
        if ('motif' in r) return r;
        suite = r.faits;
      }
    }
    return regroupee(suite, x.groupe.nature, x.groupe.lignes.map((l) => l.id), x.ecritures.map((e) => ({ id: e.id, montant: euros(Math.abs(e.montant)) })));
  }
  if (premiere !== undefined) {
    if (premiere.nature === 'echeance') {
      const r = echeanceReglee(faits, m.id, premiere.id);
      if ('motif' in r) return r;
      /* Notée payée au centime, prélevée à l'euro : c'est la banque qui sait ce
         qui est parti. Dix cotisations laissaient 80 centimes d'écart sans cause. */
      const e = r.faits.echeances.find((y) => y.id === premiere.id);
      const debite = euros(-m.montant);
      const juste = premiere.aPayer === true || e === undefined || (e.montantPaye ?? e.montant) === debite ? r.faits
        : { ...r.faits, echeances: r.faits.echeances.map((y) => (y.id === e.id ? { ...y, montantPaye: debite } : y)) };
      return { faits: surLaLigne(juste, m.id, { classement: premiere.aPayer === true ? 'seule_payee' : 'seule' }) };
    }
    const du = premiere.nature === 'recette' && premiere.aPayer === true ? encaissee(faits, premiere.id, m.date, 'virement') : { faits };
    if ('motif' in du) return du;
    const r = rapprocher(du.faits, m.id, premiere.id);
    return 'motif' in r ? r : { faits: surLaLigne(r.faits, m.id, { classement: premiere.nature === 'depense' ? 'seule_notee' : 'seule' }) };
  }
  if (x.occurrence !== null) {
    const { id, le } = x.occurrence;
    const r = faits.depensesRecurrentes.find((y) => y.id === id);
    if (r === undefined) return { motif: 'Cette dépense qui revient n’existe plus.' };
    const suite = rangee(faits, m, r, le, 'seule');
    return { faits: r.variable ? suite : {
      ...suite, depensesRecurrentes: suite.depensesRecurrentes.map((y) => (y.id === id ? { ...y, montantTtc: euros(-m.montant) } : y))
    } };
  }
  switch (x.rubrique) {
    case 'remuneration': return { faits: surLaLigne(faits, m.id, {
      sansContrepartie: 'remuneration', impot: x.partage === null ? null : { montant: euros(x.partage.impot), exercice: x.partage.exercice }, classement: 'seule'
    }) };
    case 'banque': case 'interets': return { faits: surLaLigne(faits, m.id, { sansContrepartie: 'autre', classement: 'seule' }) };
    case 'hors': return { faits: surLaLigne(faits, m.id, { ignoree: true, classement: 'seule' }) };
    case 'ponctuelle': {
      const regle = regleDe(m, faits.reglesClassement);
      return { faits: regle === null ? depenseDepuis(faits, m, x.categorie) : appliquer(faits, m, regle.suite, 'seule') };
    }
    default: return { motif: 'Dis ce que c’est.' };
  }
}

export interface Enregistre {
  /** Combien de lignes ont quitté l'attente. */
  readonly lignes: number;
  readonly factures: number;
  readonly echeances: number;
  readonly refus: readonly string[];
}

/** Le dossier, une fois rangé ce qui est sûr. Pur : `ids` restreint à ces lignes — « Marquer payée », au Pilote. */
export function rangementEnregistre(faits: Faits, lus: readonly Rangement[], ids?: ReadonlySet<string>): Enregistre & { readonly faits: Faits } {
  const surs = lus.filter((x) => x.doute === null && (ids === undefined || ids.has(x.mouvement.id)
    || x.groupe?.lignes.some((l) => ids.has(l.id)) === true));
  let suite = faits;
  let lignes = 0;
  const refus: string[] = [];
  const nouvelle = (x: Rangement): boolean => x.rubrique === 'revient' && x.occurrence === null && x.ecritures.length === 0;
  const series = new Map<string, Rangement[]>();
  for (const x of surs.filter(nouvelle)) {
    const cle = cleDeLibelle(x.mouvement.libelle) ?? x.mouvement.id;
    series.set(cle, [...(series.get(cle) ?? []), x]);
  }
  for (const serie of series.values()) {
    const nee = avecSerie(suite, serie);
    if (nee === null) continue;
    suite = nee.faits;
    for (const x of serie) { suite = rangee(suite, x.mouvement, nee.recurrente, occurrenceDe(nee.recurrente, x.mouvement), 'seule'); lignes += 1; }
  }
  const traitees = new Set<string>();
  for (const x of surs) {
    if (nouvelle(x) || traitees.has(x.mouvement.id)) continue;
    const r = ecrite(suite, x);
    if ('motif' in r) { refus.push(r.motif); continue; }
    suite = r.faits;
    const siennes = x.groupe?.lignes ?? [x.mouvement];
    for (const l of siennes) traitees.add(l.id);
    lignes += siennes.length;
  }
  const encaissees = (f: Faits): number => f.recettes.filter((r) => r.encaisseeLe !== null).length;
  const payees = (f: Faits): number => f.echeances.filter((e) => e.payeeLe !== null).length;
  return { faits: suite, lignes, factures: encaissees(suite) - encaissees(faits), echeances: payees(suite) - payees(faits), refus };
}

/** « Enregistrer ». Relu sur les faits du moment : l'écran peut dater d'une réponse d'avant. */
export function enregistrerLesRangees(ids?: ReadonlySet<string>): Enregistre {
  const actuel = faitsCourants();
  const { faits, ...bilan } = rangementEnregistre(actuel, rangements(actuel), ids);
  if (bilan.lignes > 0) ecrireFaits(faits);
  return bilan;
}

/** Le virement prouve la TVA que la facture ne portait pas : elle s'y ajoute, et la ligne la règle. Rend le refus, ou `null`. */
export function encaisserAvecSaTva(mouvementId: string, recetteId: string): string | null {
  const avant = faitsCourants();
  const m = avant.mouvementsBancaires.find((x) => x.id === mouvementId);
  if (m === undefined) return 'Cette ligne n’est plus au relevé.';
  const motif = renseignerTvaPortee(recetteId)
    ?? (avant.recettes.find((r) => r.id === recetteId)?.encaisseeLe == null ? encaisserRecette(recetteId, m.date, 'virement') : null)
    ?? rapprocherMouvement(mouvementId, recetteId);
  // Une étape refusée n'en laisse pas une à moitié faite : la TVA ajoutée seule serait due sans son virement.
  if (motif !== null) ecrireFaits(avant);
  return motif;
}

/**
 * Après un import : ce qui est sûr se rapproche sans qu'on le demande. « ya pas
 * de rapprochement automatique qui se font » (propriétaire, 23/12) — cent lignes
 * reconnues attendaient un clic, et le solde comptait encore ce qu'elles avaient dépensé.
 *
 * Sauf une facture encore due : l'encaisser l'inscrit au livre des recettes, qui
 * ne s'efface pas. Elle reste proposée, d'un clic, au Pilote.
 */
export function rapprocherLesSures(): number {
  const lus = rangements(faitsCourants());
  const ids = lus.filter((x) => x.doute === null && !x.ecritures.some((e) => e.nature === 'recette' && e.aPayer === true)).map((x) => x.mouvement.id);
  return ids.length === 0 ? 0 : enregistrerLesRangees(new Set(ids)).lignes;
}

/** « Autre dépense », d'un clic : l'achat se note depuis la ligne, sa facture s'ajoute après. */
export function noterAutreDepense(mouvementId: string, categorie: CategorieDepense | null): void {
  const actuel = faitsCourants();
  const m = actuel.mouvementsBancaires.find((x) => x.id === mouvementId);
  if (m === undefined || !(m.montant < 0)) return;
  ecrireFaits(depenseDepuis(actuel, m, categorie));
}

/**
 * Change la catégorie d'achats déjà notés. Leur nom et leur TVA suivent tant qu'ils
 * venaient d'elle : un déjeuner noté « Matériel » d'un mauvais clic gardait 20 %.
 */
export function classerDepenses(ids: ReadonlySet<string>, categorie: CategorieDepense | null): void {
  const actuel = faitsCourants();
  ecrireFaits({ ...actuel, depenses: actuel.depenses.map((d) => {
    if (!ids.has(d.id)) return d;
    const { tauxSuppose, ...reste } = d;
    const libelle = d.libelle === (d.categorie ?? d.fournisseur) ? categorie ?? d.fournisseur : d.libelle;
    return { ...reste, ...(tauxSuppose === true ? tauxPresume(d.fournisseur, categorie) : {}), libelle, categorie };
  }) });
}

/**
 * Reprend une ligne réglée, quelle que soit la façon dont elle l'a été : elle se
 * redemande. Marquée reprise, sinon FREEL l'aurait aussitôt rangée au même
 * endroit, et « Défaire » n'aurait rien défait. Rend le motif du refus, ou `null`.
 */
export function reprendreLesLignes(ids: readonly string[]): string | null {
  for (const id of ids) {
    const actuel = faitsCourants();
    const m = actuel.mouvementsBancaires.find((x) => x.id === id);
    if (m === undefined) continue;
    if (classeeSeule(m)) { annulerClassement(id); continue; }
    const g = regroupementDe(m, actuel.regroupements);
    if (g !== null) {
      if (resteReprisApres(actuel, g.id)) return RESTE_REPRIS;
      const membres = new Set(actuel.mouvementsBancaires.filter((x) => x.rapprocheAvec === g.id).map((x) => x.id));
      const defait = dissoudre(actuel, g.id, true);
      ecrireFaits({ ...defait, mouvementsBancaires: defait.mouvementsBancaires.map((x) => (membres.has(x.id) ? { ...x, classement: 'annulee' } : x)) });
      continue;
    }
    const r = rapprocher(actuel, id, null);
    if ('motif' in r) return r.motif;
    ecrireFaits(surLaLigne(r.faits, id, { classement: 'annulee' }));
  }
  return null;
}
