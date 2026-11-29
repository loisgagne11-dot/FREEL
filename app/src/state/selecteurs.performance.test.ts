import { describe, expect, it } from 'vitest';
import { valeurPubliee } from '../test/resolution';
import { dateISO, euros } from '../domain/types';
import { type Faits, type Recette, faitsVides } from './schema';
import { capaciteParMois } from './selecteurs.performance';

/*
 * Le résultat projeté, le reste à encaisser et la composition d'un mois sont
 * partis avec la carte « CA facturé vs encaissé » (lot 50, décision 27) : leurs
 * règles — cotisations au taux de chaque mois, pipeline sans prospect — sont
 * tenues par celles du bénéfice projeté (`selecteurs.analyse.test`). Reste ici
 * la capacité de versement de la vue Année.
 */


function faits(modifications: Partial<Faits> = {}): Faits {
  return { ...faitsVides(), ...modifications };
}

/**
 * Une entreprise dont l'ACRE s'éteint au 1er juillet 2026.
 *
 * Début d'activité en juillet 2025, ACRE de quatre trimestres : les mois de
 * janvier à juin 2026 sont à demi-taux (12,8 % en BNC), ceux de juillet à
 * décembre au taux plein (25,6 %).
 */
function entrepriseSousAcre(): Faits['entreprise'] {
  return {
    ...faitsVides().entreprise,
    typeActivite: 'BNC',
    acre: true,
    debutActivite: dateISO('2025-07-01')
  };
}

let compteur = 0;
function recette(o: Partial<Recette> = {}): Recette {
  compteur += 1;
  return {
    id: `r${compteur}`,
    clientNom: 'Client d’essai',
    libelle: 'Prestation',
    montant: euros(10_000),
    emiseLe: dateISO('2026-03-31'),
    encaisseeLe: null,
    modeReglement: null,
    numero: `2026-${String(compteur).padStart(3, '0')}`,
    ...o
  };
}

const LE_15_DECEMBRE = new Date('2026-12-15T10:00:00Z');

/* ─────────────────────────────────────────────────────────────────────────
   Capacité de versement
   ───────────────────────────────────────────────────────────────────────── */

describe('capacité de versement par mois', () => {
  const f = faits({
    entreprise: entrepriseSousAcre(),
    recettes: [
      recette({ encaisseeLe: dateISO('2026-03-20'), emiseLe: dateISO('2026-02-28') }),
      recette({ encaisseeLe: dateISO('2026-10-20'), emiseLe: dateISO('2026-09-30') })
    ],
    mouvementsBancaires: [{
      id: 'mv1', date: dateISO('2026-03-25'), libelle: 'Virement perso',
      montant: euros(-2500), sansContrepartie: 'remuneration', ignoree: false, rapprocheAvec: null
    }]
  });
  const parMois = capaciteParMois(f, LE_15_DECEMBRE);
  const capacite = (n: number) => parMois[n - 1];

  /**
   * L'ACRE S'ÉTEINT EN COURS D'ANNÉE, ET LA BARRE DE MARS N'EST PAS CELLE
   * D'OCTOBRE.
   *
   * Un taux unique aurait donné deux barres identiques pour deux mois qui ne
   * coûtent pas la même chose — et si c'est le demi-taux qui l'emporte, la
   * barre d'octobre inviterait à se verser 1 280 € de trop.
   */
  it('applique à chaque mois le taux de ce mois-là', () => {
    const mars = capacite(3);
    const octobre = capacite(10);
    expect(mars?.statut).toBe('publie');
    expect(octobre?.statut).toBe('publie');
    // CFP comprise : 12,8 % + 0,2 % contre 25,6 % + 0,2 %.
    expect(valeurPubliee(mars).charges).toBe(1300);
    expect(valeurPubliee(octobre).charges).toBe(2580);
  });

  it('porte le versé constaté d’un mois passé', () => {
    const mars = valeurPubliee(capacite(3));
    expect(mars.nature).toBe('constate');
    expect(mars.verse).toBe(2500);
  });

  /**
   * UN MOIS À VENIR N'A AUCUN VERSÉ.
   *
   * Le hachuré ne dit rien d'autre. Si cette règle sautait, l'écran
   * dessinerait un plein dans une barre projetée.
   */
  it('ne fabrique aucun versé sur un mois à venir', () => {
    // Octobre doit ATTENDRE quelque chose : sans cela il s'abstient (lot R),
    // et ce test ne vérifiait plus rien depuis — la garde le faisait sortir
    // avant sa première assertion. Une facture émise en juin, d'échéance
    // octobre, lui donne un encaissement attendu.
    const avecAttendu = faits({
      ...f,
      recettes: [...f.recettes, recette({
        emiseLe: dateISO('2026-06-10'), encaisseeLe: null, echeanceLe: dateISO('2026-10-15')
      })]
    });
    const parMoisEnJuin = capaciteParMois(avecAttendu, new Date('2026-06-15T10:00:00Z'));
    const octobre = valeurPubliee(parMoisEnJuin[9]);
    expect(octobre.nature).toBe('projete');
    expect(octobre.verse).toBeNull();
  });

  it('s’abstient sur un mois dont le barème ne couvre pas la période', () => {
    const ancien = faits({ recettes: [recette({ encaisseeLe: dateISO('2023-05-20') })] });
    const parMois2023 = capaciteParMois(ancien, new Date('2023-06-15T10:00:00Z'));
    expect(parMois2023[4]?.statut).toBe('refuse');
    // Le mois reste dans la liste : le retirer décalerait les onze autres.
    expect(parMois2023).toHaveLength(12);
  });

  it('rend une capacité nulle sur un mois sans encaissement ni dépense', () => {
    const fevrier = valeurPubliee(capacite(2));
    expect(fevrier.encaisse).toBe(0);
    expect(fevrier.capacite).toBe(0);
  });
});

