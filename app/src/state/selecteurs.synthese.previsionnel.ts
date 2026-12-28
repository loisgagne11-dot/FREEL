/**
 * Le prévisionnel d'« Emprunter » : la fin de l'année en cours, puis l'année
 * qui suit, mois par mois (planche `synthese-une-page.html`, validée le 22/12).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DES FAITS PRÉVUS, PAS UN SECOND CALCUL
 * ─────────────────────────────────────────────────────────────────────────
 *
 * On ne recalcule ni cotisation ni impôt : on écrit ce qui DEVRAIT arriver
 * — encaissements, dépenses, CFE — comme si c'était arrivé, et on donne ces
 * faits aux sélecteurs du bénéfice. L'année suivante se lit alors avec la règle
 * de l'année passée : fin de l'ACRE, taux de chaque mois, foyer, versement
 * libératoire. Un calcul de prévision à part aurait oublié l'un des quatre.
 *
 * Ces faits prévus ne sortent jamais d'ici autrement que par leurs résultats,
 * et rien n'en est enregistré (invariant 1).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DEUX SOURCES, SELON LE MOIS OÙ L'ON TRAVAILLE
 * ─────────────────────────────────────────────────────────────────────────
 *
 *  - jusqu'à décembre de l'année en cours : ce que la Trésorerie attend déjà,
 *    factures envoyées et planning, à l'échéance de chaque client ;
 *  - l'année suivante : le rythme de chaque mission, poursuivi jusqu'au
 *    31 décembre quand rien n'en annonce la fin, moins les congés théoriques de
 *    Réglages (`joursDeReposParAn`), un douzième par mois. C'est la règle du
 *    prévu de l'Analyse, demandée par le propriétaire le 22/12 : « une somme de
 *    jours de congés théorique […] soustraite dans la prévision ».
 *
 * Un contrat qui a une date de fin s'arrête à cette date : le prolonger
 * promettrait à la banque un revenu que personne n'a signé.
 */
import { plafondMicro } from '../domain/bareme/plafonds';
import { calendrierDuMois } from '../domain/calculs/activite';
import { joursDuMois, joursFeries } from '../domain/calculs/calendrier';
import { echeanceEnCours } from '../domain/calculs/carnetDeCommandes';
import type { Rythme } from '../domain/calculs/planning';
import { planifier } from '../domain/calculs/planification';
import { previsionDuMois } from '../domain/calculs/prevision';
import { type DateISO, type Euros, type Mois, type Resolution, euros, ratio } from '../domain/types';
import { type Faits, type Mission, zoneFeriesDe } from './schema';
import { caEncaisseAnnee, dateDuJour, moisCourant } from './selecteurs';
import { cfeEstimee } from './selecteurs.cfe';
import { congesPris } from './selecteurs.activite';
import { coutReelDeDepense, moisEntre } from './selecteurs.analyse';
import { depensesPrevues as depensesQuiViennent } from './selecteurs.depensesPrevues';
import { echeanceDuTravail, encaissementsAttendusDates } from './selecteurs.pipeline';

export interface Previsionnel {
  /** L'année prévue : celle qui suit l'année en cours. */
  readonly annee: number;
  /** Les faits de l'activité, complétés de ce qui devrait arriver jusqu'au 31 décembre de `annee`. */
  readonly faits: Faits;
  /** Une date du 31 décembre de `annee` : l'horloge avec laquelle lire `faits`. */
  readonly auTerme: Date;
  /** Les jours travaillés prévus sur l'année, congés déduits. */
  readonly jours: number;
  /** Les jours ouvrés de l'année, congés déduits. */
  readonly ouvres: number;
  readonly conges: number;
  /** Le rythme retenu pour chaque mission : les hypothèses que la banque lit sous le tableau. */
  readonly rythmes: readonly { readonly joursParSemaine: number; readonly tjm: Euros }[];
  /** Ce que ces jours valent, hors taxes : le produit, payé plus tard. */
  readonly produit: Euros;
  /** La part des encaissements prévus de l'année que le planning porte déjà. */
  readonly auCarnet: Euros;
  /** Ni avis de CFE ni estimation : elle n'est pas comptée. */
  readonly sansCfe: boolean;
}

const lendemain = (d: DateISO): DateISO => {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString().slice(0, 10) as DateISO;
};

/**
 * Les rythmes d'une mission jusqu'au 31 décembre `fin`. Le dernier se prolonge
 * quand la mission n'a pas de fin, ou qu'elle se reconduit ; un volume commandé
 * la borne, on n'invente pas les jours d'après.
 */
export function rythmesPoursuivis(m: Mission, rythmes: readonly Rythme[], fin: DateISO, aujourdhui: DateISO): readonly Rythme[] {
  const limite = m.reconduction == null ? echeanceEnCours(m, aujourdhui) : null;
  const borne = limite !== null && limite < fin ? limite : fin;
  const bornes = rythmes.filter((r) => r.du <= borne).map((r) => (r.au > borne ? { ...r, au: borne } : r));
  const dernier = [...bornes].sort((a, b) => (a.au < b.au ? 1 : -1))[0];
  if (dernier === undefined || m.joursCommandes != null || dernier.au >= borne || dernier.au < aujourdhui) return bornes;
  return [...bornes, { ...dernier, du: lendemain(dernier.au), au: borne }];
}

export function previsionnelDe(faits: Faits, maintenant: Date = new Date()): Resolution<Previsionnel> {
  const aujourdhui = dateDuJour(maintenant);
  const m0 = moisCourant(maintenant);
  const enCours = Number(m0.slice(0, 4));
  const annee = enCours + 1;
  const debut = `${annee}-01-01` as DateISO;
  const fin = `${annee}-12-31` as DateISO;
  const mois = moisEntre(`${annee}-01` as Mois, `${annee}-12` as Mois);
  const reste = moisEntre(m0, `${enCours}-12` as Mois);

  /* Le planning de l'année en cours s'arrête au 31 décembre : le travail de
     janvier est l'affaire du rythme, plus bas. Laissé ici, il se compterait
     deux fois. Les encaissements, eux, débordent sur l'année suivante. */
  const coupes: Faits = {
    ...faits,
    missions: faits.missions.map((m) => ({
      ...m,
      entites: m.entites.map((e) => ({
        ...e,
        rythmes: e.rythmes.filter((r) => r.du < debut).map((r) => (r.au >= debut ? { ...r, au: `${enCours}-12-31` as DateISO } : r)),
        ajustements: Object.fromEntries(Object.entries(e.ajustements).filter(([d]) => d < debut))
      }))
    }))
  };
  const horizon = moisEntre(m0, `${annee}-12` as Mois);
  const attendus = new Map<Mois, number>();
  const ajouter = (m: Mois, v: number): void => { attendus.set(m, (attendus.get(m) ?? 0) + v); };
  for (const e of encaissementsAttendusDates(coupes, horizon, maintenant)) ajouter(e.le.slice(0, 7) as Mois, e.montant);

  // Les congés posés consomment le nombre de Réglages ; au-delà, ce sont eux qui comptent.
  const poses = congesPris(faits).filter((c) => c.date.startsWith(String(annee))).reduce((t, c) => t + c.quotite, 0);
  const conges = Math.max(faits.joursDeReposParAn, poses);
  const zone = zoneFeriesDe(faits);
  const feries = new Set<string>(joursFeries(annee, zone));
  const formules = new Map(faits.clients.map((c) => [c.nom, c.delaiPaiement]));
  let jours = 0;
  let produit = 0;
  let ouvres = 0;
  for (const m of mois) {
    const ouvresDuMois = calendrierDuMois(m, [], zone).filter((j) => j.nature === 'ouvrable').length;
    ouvres += ouvresDuMois;
    const part = ouvresDuMois === 0 ? 0 : Math.max(0, 1 - conges / 12 / ouvresDuMois);
    for (const mission of faits.missions) {
      if (mission.statut !== 'active') continue;
      /* Le 28, pas le 31 : trente jours après le 31 janvier tombent en mars, et
         février restait vide quand mars comptait double. */
      const paye = echeanceDuTravail(`${m}-28` as DateISO, mission, formules).slice(0, 7) as Mois;
      for (const entite of mission.entites) {
        const rythmes = rythmesPoursuivis(mission, entite.rythmes, fin, aujourdhui);
        const p = previsionDuMois(m, planifier(joursDuMois(m), { rythmes, ajustements: {}, feries, conges: {} }), rythmes, mission.tjm);
        jours += p.joursPrevus * part;
        produit += p.montantPrevu * part;
        if (p.montantPrevu > 0 && paye.startsWith(String(annee))) ajouter(paye, p.montantPrevu * part);
      }
    }
  }
  /* Le dernier rythme de chaque mission : celui qu'on prolonge. Un tarif d'avant
     janvier, déjà remplacé, n'est pas une hypothèse de l'année prévue. */
  const retenus = faits.missions.filter((m) => m.statut === 'active').flatMap((m) => m.entites.flatMap((e) => {
    const [dernier] = rythmesPoursuivis(m, e.rythmes, fin, aujourdhui).filter((r) => r.au >= debut).sort((a, b) => (a.au < b.au ? 1 : -1));
    if (dernier === undefined) return [];
    return [{ joursParSemaine: Object.values(dernier.parJour).reduce<number>((t, q) => t + q, 0), tjm: dernier.tjm ?? m.tjm }];
  }));
  const encaisse = mois.reduce((t, m) => t + (attendus.get(m) ?? 0), 0);
  if (encaisse <= 0) {
    return { statut: 'refuse', motif: `Aucune mission en cours ni facture attendue en ${annee} : pas de prévisionnel.` };
  }
  /* Deux années de suite au-dessus du plafond, et le micro s'arrête au
     1ᵉʳ janvier : un prévisionnel à l'abattement forfaitaire serait faux. */
  const projete = caEncaisseAnnee(faits, enCours) + reste.reduce((t, m) => t + (attendus.get(m) ?? 0), 0);
  const depasse = (a: number, ca: number): boolean => {
    const p = plafondMicro(`${a}-01` as Mois, faits.entreprise.typeActivite, faits.entreprise.debutActivite, annee);
    return p.statut !== 'refuse' && ca > p.valeur;
  };
  if (depasse(enCours, projete) && depasse(enCours - 1, caEncaisseAnnee(faits, enCours - 1))) {
    return { statut: 'refuse', motif: `Plafond du régime micro dépassé deux années de suite : ${annee} ne se calcule plus au régime micro.` };
  }

  /* Ce que le planning porte déjà de l'année suivante, lu dans la Trésorerie :
     la part du prévisionnel qui ne dépend d'aucune poursuite. */
  const auCarnet = encaissementsAttendusDates(faits, horizon, maintenant)
    .filter((e) => e.source === 'planning' && e.le.startsWith(String(annee))).reduce((t, e) => t + e.montant, 0);

  const cout = (d: Faits['depenses'][number]): number => coutReelDeDepense(faits, d).cout;
  const prevues = depensesQuiViennent(faits, m0, cout);
  const depense = (m: Mois, montant: number): Faits['depenses'][number] => ({
    id: `prevu-${m}`, libelle: 'Dépenses prévues', provenance: 'france', montantTtc: euros(montant), tauxTva: ratio(0), fournisseur: '',
    payeeLe: `${m}-15` as DateISO, justificatifId: null, rapprochement: 'en_attente', compteId: null, categorie: null
  });
  const depensesPrevues = prevues.mensuelles === null ? [] : horizon.map((m) => depense(m, prevues.duMois(m)));

  const avis = faits.echeances.filter((e) => e.nature === 'cfe').sort((a, b) => (a.echeanceLe < b.echeanceLe ? 1 : -1))[0];
  /* Le dernier avis connu ; sans aucun avis, ce que la commune du siège publie. */
  const estimee = avis === undefined ? cfeEstimee(faits, annee) : null;
  const cfePrevue: Faits['echeances'] = estimee !== null
    ? [{ id: 'prevu-cfe', nature: 'cfe', montant: estimee.total, echeanceLe: `${annee}-12-15` as DateISO, payeeLe: null, montantPaye: null }]
    : avis === undefined || avis.echeanceLe.startsWith(String(annee)) ? [] : [{
      ...avis, id: 'prevu-cfe', echeanceLe: `${annee}-12-15` as DateISO
    }];

  return {
    statut: 'hypothese',
    source: `missions poursuivies au rythme du planning, ${conges} jours de congés, derniers barèmes connus`,
    verifieLe: aujourdhui,
    depuis: m0,
    valeur: {
      annee,
      auTerme: new Date(annee, 11, 31, 12),
      jours,
      ouvres: Math.max(0, ouvres - conges),
      conges,
      rythmes: retenus,
      produit: euros(produit),
      auCarnet: euros(Math.min(auCarnet, encaisse)),
      sansCfe: avis === undefined && estimee === null,
      faits: {
        ...faits,
        /* Sans missions ni factures en attente : ce qu'elles annoncent est déjà
           écrit en encaissements, et la provision d'impôt les recompterait. */
        missions: [],
        recettes: [
          ...faits.recettes.filter((r) => r.encaisseeLe !== null),
          ...[...attendus].filter(([, v]) => v > 0).map(([m, v]) => ({
            id: `prevu-${m}`, clientNom: '', libelle: 'Encaissement prévu', montant: euros(v), tvaCollectee: euros(0),
            emiseLe: null, encaisseeLe: `${m}-15` as DateISO, modeReglement: null, numero: ''
          }))
        ],
        depenses: [...faits.depenses, ...depensesPrevues],
        echeances: [...faits.echeances, ...cfePrevue]
      }
    }
  };
}
