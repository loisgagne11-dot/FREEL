import { moisDeLaPeriode } from '../domain/calculs/declarations';
import { type DateISO, type Euros, type Mois, dateISO, euros } from '../domain/types';
import { avecAppelUrssaf } from './ecritures.echeances';
import type { ARenseigner, Faits, Recette } from './schema';
import { dossierVide } from './dossierVide';
import { ecrituresRattachees } from '../domain/calculs/banque.regroupements';
import { regroupee } from './ecritures.regroupements';
import { montantDeclaration } from './selecteurs.obligations';
import { TOUT_A_RENSEIGNER, creditsLibres, idDeReprise, periodesCloses } from './selecteurs.demarrage';
import { ecrireFaits, useFaits } from './store';

/**
 * Les écritures du démarrage guidé (lot 121). Chaque étape s'écrit en une fois,
 * dès « Continuer » : fermer au milieu ne perd que l'étape ouverte.
 */

const faitsCourants = (): Faits => useFaits.getState().faits;

/** Tout reste à renseigner — sur un dossier vide seulement : en ouvrir un en cours lui ferait tout redemander. */
export function commencerLeDemarrage(): void {
  const f = faitsCourants();
  if (f.aRenseigner !== undefined || !dossierVide(f)) return;
  ecrireFaits({ ...f, aRenseigner: TOUT_A_RENSEIGNER });
}

/** Ces questions ont leur réponse. */
export function marquerRenseigne(...choses: readonly ARenseigner[]): void {
  const f = faitsCourants();
  if (f.aRenseigner === undefined || !choses.some((c) => f.aRenseigner?.includes(c))) return;
  ecrireFaits({ ...f, aRenseigner: f.aRenseigner.filter((c) => !choses.includes(c)) });
}

/** « Je ne sais pas » : la question reste ouverte, sur le Pilote. */
export function laisserOuverte(chose: ARenseigner): void {
  const f = faitsCourants();
  if (f.aRenseigner?.includes(chose) === true) return;
  ecrireFaits({ ...f, aRenseigner: [...(f.aRenseigner ?? []), chose] });
}

/** « Ne plus me le rappeler ». Tout reste modifiable dans Réglages. */
export function neRienRappeler(): void {
  ecrireFaits({ ...faitsCourants(), aRenseigner: [] });
}

export interface TotalDuMois {
  readonly mois: Mois;
  /** `null` ou zéro : rien d'encaissé, aucune écriture. */
  readonly horsTaxes: Euros | null;
  /** `null` : le mois porte de la TVA, et on ne sait pas combien. */
  readonly tva: Euros | null;
}

/**
 * Le jour où un total est réputé encaissé : le dernier du mois, sans dépasser
 * aujourd'hui — ni la date du solde si elle tombe dans le mois.
 *
 * Contre-exemple : solde relevé le 10 décembre, total de décembre saisi le 23.
 * Daté du 23, il se rajoutait au solde qui le contenait déjà.
 */
function jourDuTotal(m: Mois, soldeAu: DateISO | null, aujourdhui: DateISO): DateISO {
  const [a, mm] = m.split('-').map(Number) as [number, number];
  const fin = `${m}-${String(new Date(Date.UTC(a, mm, 0)).getUTCDate()).padStart(2, '0')}`;
  const borne = soldeAu !== null && soldeAu.slice(0, 7) === m && soldeAu < aujourdhui ? soldeAu : aujourdhui;
  return dateISO(fin < borne ? fin : borne);
}

export interface AnneeReprise {
  readonly totaux: readonly TotalDuMois[];
  readonly solde: { readonly montant: Euros; readonly au: DateISO } | null;
  /**
   * La dernière période déclarée à l'URSSAF ; `null` : aucune ; absente : pas de réponse, rien n'est marqué.
   */
  readonly derniereDeclaree?: string | null;
}

/** L'année déjà commencée : totaux par mois, solde du compte, périodes déjà déclarées. En une écriture. */
export function reprendreLAnnee({ totaux, solde, derniereDeclaree }: AnneeReprise, aujourdhui: DateISO): void {
  let f = faitsCourants();
  if (solde !== null) f = { ...f, soldeInitial: solde.montant, soldeInitialAu: solde.au };
  // Un mois déjà relié au relevé ne se réécrit pas : ses lignes désigneraient un total qui n'est plus le leur.
  const relies = ecrituresRattachees(f);
  const aEcrire = totaux.filter((t) => !relies.has(idDeReprise(t.mois)));
  const repris = new Set(aEcrire.map((t) => idDeReprise(t.mois)));
  const nouvelles = aEcrire.flatMap((t): readonly Recette[] => {
    if (t.horsTaxes === null || t.horsTaxes <= 0) return [];
    const jour = jourDuTotal(t.mois, f.soldeInitialAu, aujourdhui);
    return [{
      id: idDeReprise(t.mois), reprise: true, emisePar: 'externe', clientNom: 'Encaissé avant FREEL', libelle: 'Total du mois',
      montant: euros(t.horsTaxes), tvaCollectee: t.tva, emiseLe: jour, encaisseeLe: jour, echeanceLe: jour, moisFacture: t.mois,
      modeReglement: null, numero: ''
    }];
  });
  f = { ...f, recettes: [...f.recettes.filter((r) => !repris.has(r.id)), ...nouvelles] };
  for (const r of nouvelles) f = relieAuReleve(f, r);
  if (derniereDeclaree !== undefined) f = avecDeclarationsDAvant(f, derniereDeclaree, aujourdhui);
  ecrireFaits({ ...f, aRenseigner: (f.aRenseigner ?? []).filter((c) => c !== 'annee') });
}

/**
 * Un total égal, au centime, à ce que le relevé a reçu dans le mois : ce sont
 * ces lignes. Laissées libres, chacune redemandait « c'est quoi ? », et y
 * répondre par une facture comptait l'argent deux fois.
 */
function relieAuReleve(f: Faits, r: Recette): Faits {
  const lignes = creditsLibres(f, r.moisFacture as Mois);
  if (lignes.length === 0) return f;
  const liee = regroupee(f, 'direct', lignes.map((m) => m.id), [{ id: r.id }]);
  return 'motif' in liee ? f : liee.faits;
}

/**
 * Les périodes jusqu'à `derniere` sont déclarées, à une date que personne n'a
 * dite (`null`) ; les suivantes restent à déclarer.
 *
 * Une déclaration n'éteint pas la dette : tant que la date limite n'est pas
 * passée, le prélèvement est à venir, et la période sort des provisions. Elle
 * reçoit alors son appel, sinon ses cotisations se liraient comme de l'argent à
 * soi. Une limite passée est réputée payée : le solde du jour en tient compte.
 */
function avecDeclarationsDAvant(f: Faits, derniere: string | null, aujourdhui: DateISO): Faits {
  const closes = periodesCloses(f, aujourdhui);
  // Une réponse corrigée remplace la précédente ; une déclaration datée, faite dans FREEL, ne se touche pas.
  const anciennes = new Set<string>(closes.flatMap((p) => p.mois));
  const periodesDeclarees = f.periodesDeclarees
    .filter((d) => !(d.nature === 'urssaf' && d.declareeLe === null && anciennes.has(d.periode)));
  let faits: Faits = { ...f, periodesDeclarees };
  if (derniere === null) return faits;
  for (const p of closes.filter((x) => x.id <= derniere)) {
    const mois = moisDeLaPeriode(p.id, f.entreprise.urssafPeriodicite);
    if (mois.every((m) => faits.periodesDeclarees.some((d) => d.nature === 'urssaf' && d.periode === m))) continue;
    const du = p.limite >= aujourdhui ? montantDeclaration(faits, mois) : null;
    faits = avecAppelUrssaf(faits, p, null, du === null || du.statut === 'refuse' ? euros(0) : du.valeur).faits;
  }
  return faits;
}
