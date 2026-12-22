/**
 * Les exercices que lit une banque : trois années closes au plus, l'année en
 * cours au jour du dossier, et la suivante en prévisionnel.
 *
 * Tout vient d'ailleurs — le bénéfice de l'Analyse, les jours et l'occupation
 * d'Activité, l'abattement du barème — ; l'année prévue passe par les mêmes
 * sélecteurs, sur les faits de `previsionnelDe` (invariant 4).
 */
import { revenuApresAbattement } from '../domain/bareme/abattement';
import { decalerMois } from '../domain/calculs/periode';
import { previsionDuMois } from '../domain/calculs/prevision';
import { type Euros, type Mois, type Resolution, euros } from '../domain/types';
import type { Faits } from './schema';
import { dateDuJour, moisCourant, recettesEncaissees } from './selecteurs';
import { moisEnChiffres } from './selecteurs.activite';
import { joursDuMoisJusquA } from './selecteurs.activite.annee';
import {
  type BeneficeNet, type ParMois, beneficeNetEntre, moisEntre, resultatParMois, resultatParMoisEntier
} from './selecteurs.analyse';
import { planningsDuMois } from './selecteurs.prevision';
import type { Previsionnel } from './selecteurs.synthese.previsionnel';

export interface Exercice {
  readonly annee: number;
  readonly nature: 'clos' | 'en_cours' | 'previsionnel';
  /** L'exercice de la création, commencé après janvier. */
  readonly creation: boolean;
  /** Les mois d'activité comptés, celui en cours compris. */
  readonly mois: number;
  readonly resultat: Resolution<BeneficeNet>;
  /** Le même au mois, sur des mois entiers : la capacité de rémunération. */
  readonly parMois: Resolution<ParMois>;
  readonly imposable: Resolution<Euros>;
  readonly jours: number;
  readonly ouvres: number;
  /** `null` sans jour ouvré ; `null` aussi quand aucun jour n'est connu — 0 % se lirait comme une année sans travail. */
  readonly occupation: number | null;
  readonly tarifMoyen: Euros | null;
  /** Ce que les jours travaillés valent, à leur tarif : payé plus tard. */
  readonly produit: Euros;
}

export interface MoisDExercice {
  readonly mois: Mois;
  readonly prevu: boolean;
  readonly chiffreDAffaires: Euros;
  /** Après impôt, CFE et impôt répartis sur l'encaissé ; `null` quand il ne se calcule pas. */
  readonly net: Euros | null;
}

/** Une banque demande trois bilans : au-delà, l'historique ne change plus sa réponse. */
export const EXERCICES_CLOS = 3;

const tarif = (produit: number, jours: number): Euros | null => (jours > 0 ? euros(produit / jours) : null);

/** Les jours travaillés, ouvrés et leur valeur, d'une suite de mois jusqu'à aujourd'hui compris. */
function travailDe(faits: Faits, mois: readonly Mois[], maintenant: Date): Pick<Exercice, 'jours' | 'ouvres' | 'occupation' | 'tarifMoyen' | 'produit'> {
  const aujourdhui = dateDuJour(maintenant);
  const courant = moisCourant(maintenant);
  let jours = 0; let ouvres = 0; let produit = 0;
  for (const m of mois) {
    const c = moisEnChiffres(faits, m);
    if (m < courant) { jours += c.joursTravailles; ouvres += c.joursOuvrables; produit += c.realise; continue; }
    /* Le mois en cours se coupe à aujourd'hui : entier, il compterait des
       journées qui n'ont pas eu lieu dans un exercice dit « réalisé ». */
    const j = joursDuMoisJusquA(faits, m, aujourdhui);
    jours += j.travailles; ouvres += j.ouvrables;
    produit += c.source !== 'planning' ? c.realise : planningsDuMois(faits, m).reduce((t, p) => t
      + previsionDuMois(m, p.planning.filter((x) => x.date <= aujourdhui), p.entite.rythmes, p.mission.tjm).montantRetenu, 0);
  }
  return { jours, ouvres, produit: euros(produit), tarifMoyen: tarif(produit, jours), occupation: ouvres > 0 && jours > 0 ? jours / ouvres : null };
}

const imposableDe = (faits: Faits, r: Resolution<BeneficeNet>, annee: number): Resolution<Euros> =>
  (r.statut === 'refuse' ? r : revenuApresAbattement(r.valeur.composition.encaisse, `${annee}-12` as Mois, faits.entreprise.typeActivite));

export function exercicesDe(faits: Faits, premier: Mois, prevu: Resolution<Previsionnel>, maintenant: Date): readonly Exercice[] {
  const m0 = moisCourant(maintenant);
  const enCours = Number(m0.slice(0, 4));
  const liste: Exercice[] = [];
  for (let a = Math.max(Number(premier.slice(0, 4)), enCours - EXERCICES_CLOS); a <= enCours; a += 1) {
    const janvier = `${a}-01` as Mois;
    const du = premier > janvier ? premier : janvier;
    const au = a === enCours ? m0 : `${a}-12` as Mois;
    const resultat = beneficeNetEntre(faits, du, au, maintenant);
    liste.push({
      annee: a, nature: a === enCours ? 'en_cours' : 'clos', creation: du === premier && !premier.endsWith('-01'),
      mois: moisEntre(du, au).length, resultat,
      parMois: a === enCours ? resultatParMoisEntier(faits, du, maintenant) : resultatParMois(faits, du, au, maintenant),
      imposable: imposableDe(faits, resultat, a),
      ...travailDe(faits, moisEntre(du, au), maintenant)
    });
  }
  if (prevu.statut !== 'refuse') {
    const p = prevu.valeur;
    const du = `${p.annee}-01` as Mois;
    const au = `${p.annee}-12` as Mois;
    const resultat = beneficeNetEntre(p.faits, du, au, p.auTerme);
    liste.push({
      annee: p.annee, nature: 'previsionnel', creation: false, mois: 12, resultat,
      parMois: resultatParMois(p.faits, du, au, p.auTerme),
      imposable: imposableDe(p.faits, resultat, p.annee),
      jours: p.jours, ouvres: p.ouvres, occupation: p.ouvres > 0 ? p.jours / p.ouvres : null,
      produit: p.produit, tarifMoyen: tarif(p.produit, p.jours)
    });
  }
  return liste;
}

/**
 * Chaque mois, du premier exercice affiché à la fin du prévisionnel. Le mois en
 * cours est du côté prévu : son encaissé du 15 n'est pas celui du 31.
 */
export function moisDesExercices(
  faits: Faits, exercices: readonly Exercice[], premier: Mois, prevu: Resolution<Previsionnel>, maintenant: Date
): readonly MoisDExercice[] {
  const [tete] = exercices;
  if (tete === undefined) return [];
  const m0 = moisCourant(maintenant);
  const janvier = `${tete.annee}-01` as Mois;
  const du = premier > janvier ? premier : janvier;
  const p = prevu.statut === 'refuse' ? null : prevu.valeur;
  const lire = (m: Mois, source: Faits, date: Date): MoisDExercice => {
    const r = beneficeNetEntre(source, m, m, date, 'repartie');
    return {
      mois: m, prevu: m >= m0,
      chiffreDAffaires: euros(recettesEncaissees(source).filter((x) => x.encaisseeLe.startsWith(m)).reduce((t, x) => t + x.montant, 0)),
      net: r.statut === 'refuse' || r.valeur.composition.impot === null ? null : r.valeur.composition.benefice
    };
  };
  const dernierReel = decalerMois(m0, -1);
  return [
    ...(du > dernierReel ? [] : moisEntre(du, dernierReel).map((m) => lire(m, faits, maintenant))),
    ...(p === null ? [] : moisEntre(m0, `${p.annee}-12` as Mois).map((m) => lire(m, p.faits, p.auTerme)))
  ];
}
