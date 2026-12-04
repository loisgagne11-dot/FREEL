import { describe, expect, it } from 'vitest';
import { type DateISO, type Resolution, dateISO, euros, mois } from '../types';
import type { Echeance } from './provisions';
import { voletConstate } from './provisions';
import {
  type EtatEtape, type Obligation, avanceSur, duSaisi, etape, etatEtape, fusionner, obligationsATraiter,
  paiementDesSaisies
} from './obligations';

const limite = (d: string): Resolution<DateISO> =>
  ({ statut: 'publie', valeur: dateISO(d), source: 'test', verifieLe: dateISO('2026-11-17') });
const inconnue: Resolution<DateISO> = { statut: 'refuse', motif: 'Indique ton nom.' };

const base = {
  limite: limite('2026-07-31'), mois: mois('2026-07'), ouverture: dateISO('2026-07-01'), faite: false
};

/**
 * L'ÉTAT D'UNE ÉTAPE : UNE RÈGLE, LUE PAR LA FRISE, LA LISTE, LE RAIL ET LE PILOTE.
 */
describe('état d’une étape', () => {
  it('est à venir avant l’ouverture, à faire ensuite, jusqu’au jour de la limite compris', () => {
    expect(etatEtape({ ...base, aujourdhui: dateISO('2026-06-30') })).toBe('a_venir');
    expect(etatEtape({ ...base, aujourdhui: dateISO('2026-07-01') })).toBe('a_faire');
    // Le jour même, on a la journée : la comparaison est stricte.
    expect(etatEtape({ ...base, aujourdhui: dateISO('2026-07-31') })).toBe('a_faire');
  });

  it('passe en retard le lendemain de la limite', () => {
    expect(etatEtape({ ...base, aujourdhui: dateISO('2026-08-01') })).toBe('en_retard');
  });

  it('est faite quand elle l’est, limite passée ou non', () => {
    expect(etatEtape({ ...base, faite: true, aujourdhui: dateISO('2026-09-01') })).toBe('fait');
  });

  /*
   * Un prélèvement que l'administration fait seule n'est pas une faute de
   * l'utilisateur : passé sa date sans paiement noté, il est À POINTER. Le dire
   * « en retard » ferait croire à une majoration qui n'existe pas.
   */
  it('ne dit jamais un prélèvement en retard : à venir, puis à pointer', () => {
    const prelevement = { ...base, prelevee: true };
    expect(etatEtape({ ...prelevement, aujourdhui: dateISO('2026-07-15') })).toBe('a_venir');
    expect(etatEtape({ ...prelevement, aujourdhui: dateISO('2026-08-15') })).toBe('a_pointer');
  });

  // Une limite qu'on ne connaît pas ne fait pas passer en retard : on s'abstient.
  it('reste à faire, jamais en retard, quand la limite manque', () => {
    expect(etatEtape({ ...base, limite: inconnue, aujourdhui: dateISO('2026-12-01') })).toBe('a_faire');
  });

  it('reste à faire, passée, une étape que rien ne sanctionne à date', () => {
    expect(etatEtape({ ...base, retardPossible: false, aujourdhui: dateISO('2026-12-01') })).toBe('a_faire');
  });

  /*
   * Une déclaration que l'application ne savait pas noter avant le schéma 25
   * n'est ni faite ni en retard : on ne sait pas. Sans cela, chaque compte qui
   * a de l'histoire voyait rougir ses déclarations de revenus passées.
   */
  it('ne suit pas une étape dont la limite précède le jour où on a su la noter', () => {
    const suivi = { ...base, suiviDepuis: dateISO('2026-11-17') };
    expect(etatEtape({ ...suivi, aujourdhui: dateISO('2026-12-01') })).toBe('non_suivi');
    expect(etatEtape({ ...suivi, limite: limite('2026-12-15'), aujourdhui: dateISO('2026-12-16') }))
      .toBe('en_retard');
  });

  // La démonstration est figée au 10 juin 2026 : une limite de juillet y est à
  // venir, pas « non suivie » — rien n'est passé, rien n'a manqué d'être noté.
  it('suit une étape dont la limite n’est pas encore passée au jour regardé', () => {
    const suivi = { ...base, suiviDepuis: dateISO('2026-11-17') };
    expect(etatEtape({ ...suivi, aujourdhui: dateISO('2026-06-10') })).toBe('a_venir');
    expect(etatEtape({ ...suivi, aujourdhui: dateISO('2026-07-31') })).toBe('a_faire');
  });
});

/**
 * UN PRÉLÈVEMENT DÉCLARÉ EST EN COURS (demande du propriétaire, 29/11).
 *
 * « Quand j'ai un prélèvement que j'ai déclaré et qui n'est pas encore payé,
 * j'aimerais qu'il bascule dans une catégorie "en cours" et pas qu'il reste
 * dans "à faire" ». Déclarer l'URSSAF ou la TVA donne l'ordre de paiement :
 * le laisser « à faire » le comptait au titre, au rail et au Pilote jusqu'au
 * jour du débit, pour une démarche déjà faite.
 */
describe('un paiement dont la déclaration est faite', () => {
  const declare = { ...base, declarationFaite: true };

  it('est en cours jusqu’au jour du prélèvement compris, même avant son préavis', () => {
    expect(etatEtape({ ...declare, aujourdhui: dateISO('2026-06-20') })).toBe('en_cours');
    expect(etatEtape({ ...declare, aujourdhui: dateISO('2026-07-31') })).toBe('en_cours');
  });

  // Le lendemain, sans paiement noté : l'administration l'a fait, il reste à
  // le constater. Le dire « en retard » ferait croire à une majoration.
  it('est à pointer le lendemain, jamais en retard', () => {
    expect(etatEtape({ ...declare, aujourdhui: dateISO('2026-08-01') })).toBe('a_pointer');
    expect(etatEtape({ ...declare, aujourdhui: dateISO('2026-12-01') })).toBe('a_pointer');
  });

  it('est fait quand le paiement est noté', () => {
    expect(etatEtape({ ...declare, faite: true, aujourdhui: dateISO('2026-07-15') })).toBe('fait');
  });

  // Une CA3 sans nom n'a pas de jour : passé la fin de son mois, le débit est
  // passé à coup sûr ; avant, on ne prétend pas qu'il l'est.
  it('se pointe après la fin de son mois quand le jour manque', () => {
    expect(etatEtape({ ...declare, limite: inconnue, aujourdhui: dateISO('2026-07-31') })).toBe('en_cours');
    expect(etatEtape({ ...declare, limite: inconnue, aujourdhui: dateISO('2026-08-01') })).toBe('a_pointer');
  });

  // Une CA3 de 2025 marquée déposée après coup ne fait pas pointer un débit
  // que l'application ne savait pas noter : on ne sait pas.
  it('reste non suivi quand sa limite précède le jour où on a su la noter', () => {
    const ancien = { ...declare, suiviDepuis: dateISO('2026-11-17') };
    expect(etatEtape({ ...ancien, aujourdhui: dateISO('2026-12-01') })).toBe('non_suivi');
  });

  // L'impôt garde sa règle : aucune démarche ne précède son prélèvement.
  it('laisse le prélèvement d’impôt à venir, puis à pointer', () => {
    const impot = { ...base, prelevee: true };
    expect(etatEtape({ ...impot, aujourdhui: dateISO('2026-07-15') })).toBe('a_venir');
  });

  it('se lit sur des échéances saisies : en cours, puis à pointer — sans déclaration, à faire puis en retard', () => {
    const appel = [echeance({ id: 'appel', nature: 'urssaf', echeanceLe: dateISO('2026-07-31') })];
    expect(paiementDesSaisies(appel, dateISO('2026-07-20'), { declarationFaite: true }).etat).toBe('en_cours');
    expect(paiementDesSaisies(appel, dateISO('2026-08-01'), { declarationFaite: true }).etat).toBe('a_pointer');
    expect(paiementDesSaisies(appel, dateISO('2026-07-20')).etat).toBe('a_faire');
    expect(paiementDesSaisies(appel, dateISO('2026-08-01')).etat).toBe('en_retard');
  });
});

/**
 * L'AVANCE SE COMPTE CONTRE LA LIMITE REPORTÉE.
 *
 * « Déclarée deux jours avant la limite » : la limite que l'administration
 * applique, report compris. Une date de déclaration inconnue ne donne pas
 * zéro jour d'avance : elle n'en donne aucun.
 */
describe('avance sur la limite', () => {
  it('compte les jours d’avance, positivement, et le retard négativement', () => {
    expect(avanceSur(dateISO('2026-04-28'), limite('2026-04-30'))).toBe(2);
    expect(avanceSur(dateISO('2026-06-03'), limite('2026-06-01'))).toBe(-2);
  });

  it('se tait quand le jour de la déclaration n’est pas connu, ou la limite', () => {
    expect(avanceSur(null, limite('2026-04-30'))).toBeNull();
    expect(avanceSur(dateISO('2026-04-28'), inconnue)).toBeNull();
  });

  it('se porte sur l’étape', () => {
    const e = etape({ ...base, faite: true, faiteLe: dateISO('2026-07-29'), aujourdhui: dateISO('2026-08-10') });
    expect(e.avance).toBe(2);
  });
});

const echeance = (m: Partial<Echeance> & Pick<Echeance, 'id'>): Echeance => ({
  nature: 'cfe', montant: euros(296), echeanceLe: dateISO('2026-12-15'), payeeLe: null, montantPaye: null, ...m
});

const prevue = (id: string, m: Partial<Obligation> = {}): Obligation => ({
  id, nature: 'cfe', dossier: 'cfe', libelle: id, detail: '', periode: '2026',
  paiement: etape({ ...base, limite: limite('2026-12-15'), mois: mois('2026-12'), faiteLe: null,
    aujourdhui: dateISO('2026-11-17'), ouverture: dateISO('2026-11-15') }),
  montant: null, saisies: [], ...m
});

/**
 * UNE OBLIGATION N'APPARAÎT QU'UNE FOIS.
 *
 * La CFE prévue au 15 décembre et l'avis saisi, la TVA autoliquidée calculée
 * et son paiement saisi : sans clé de fusion, chacune se lisait deux fois.
 */
describe('fusion du prévu et du saisi', () => {
  const reunir = (p: Obligation, s: readonly Echeance[]): Obligation =>
    ({ ...p, saisies: s, paiement: paiementDesSaisies(s, dateISO('2026-11-17')) });
  const seule = (e: Echeance): Obligation => prevue(`saisie-${e.id}`, { saisies: [e] });

  it('rattache une saisie à l’obligation prévue de même clé, sans la dédoubler', () => {
    const toutes = fusionner(
      [{ cle: 'cfe:2026', obligation: prevue('cfe-paiement-2026') }],
      [echeance({ id: 'avis' })],
      (e) => `cfe:${e.echeanceLe.slice(0, 4)}`, reunir, seule
    );
    expect(toutes.map((o) => o.id)).toEqual(['cfe-paiement-2026']);
    expect(toutes[0]?.saisies.map((e) => e.id)).toEqual(['avis']);
  });

  it('fait une obligation à part d’une saisie que rien de prévu ne porte', () => {
    const toutes = fusionner(
      [{ cle: 'cfe:2026', obligation: prevue('cfe-paiement-2026') }],
      [echeance({ id: 'regularisation', nature: 'urssaf' })],
      () => null, reunir, seule
    );
    expect(toutes.map((o) => o.id)).toEqual(['cfe-paiement-2026', 'saisie-regularisation']);
  });
});

/**
 * UNE OBLIGATION PRÉVUE N'ENTRE JAMAIS DANS LE DÛ.
 *
 * Le volet 2 des provisions et la provision d'impôt portent déjà ce qu'elle
 * annonce : une période URSSAF non déclarée y est estimée sur les
 * encaissements, le solde d'impôt aussi. L'additionner au dû compterait deux
 * fois la même somme — et ferait baisser d'autant « à te verser ».
 */
describe('le dû des obligations', () => {
  it('ne compte que les échéances saisies et non payées — le volet 1, au centime', () => {
    const saisies = [echeance({ id: 'a' }), echeance({ id: 'b', payeeLe: dateISO('2026-12-10') })];
    const obligations: Obligation[] = [
      prevue('cfe-paiement-2026', { saisies }),
      // Une période URSSAF à déclarer, estimée à 1 970 € : prévue, hors du dû.
      prevue('urssaf-2026-T3', {
        nature: 'urssaf', dossier: 'urssaf',
        montant: { statut: 'publie', valeur: euros(1970), source: 'calcul', verifieLe: dateISO('2026-11-17') }
      })
    ];
    expect(duSaisi(obligations)).toBe(voletConstate(saisies));
    expect(duSaisi(obligations)).toBe(296);
  });
});

/**
 * CE QUI EST À TRAITER : LE TITRE D'OBLIGATIONS ET LE RAIL LE COMPTENT.
 */
describe('obligations à traiter', () => {
  const avec = (etat: EtatEtape, m: Partial<Obligation> = {}) =>
    prevue(`o-${etat}`, {
      paiement: { limite: limite('2026-12-15'), mois: mois('2026-12'), ouverture: dateISO('2026-11-15'), faiteLe: null, etat, avance: null }, ...m
    });

  // « En cours » n'y est pas : une déclaration faite dont on attend le débit
  // comptée au titre et au rail ferait chercher un geste qui n'existe pas.
  it('retient ce qui est à faire ou en retard, et rien d’autre — ni ce qui est en cours', () => {
    const etats: readonly EtatEtape[] = ['a_faire', 'en_retard', 'a_venir', 'en_cours', 'fait', 'a_pointer', 'non_suivi'];
    const toutes = etats.map((e) => avec(e));
    expect(obligationsATraiter(toutes, dateISO('2026-11-17')).map((o) => o.id)).toEqual(['o-a_faire', 'o-en_retard']);
  });

  // Le montant d'un appel en cours n'est pas parti : il reste dans le dû
  // jusqu'à ce que son paiement soit noté. Le sortir à la déclaration aurait
  // fait monter « à te verser » de l'appel entier, avant le débit.
  it('garde au dû l’appel en cours, que le compteur ne compte pas', () => {
    const appel = echeance({ id: 'appel', nature: 'urssaf', montant: euros(774), echeanceLe: dateISO('2026-12-15') });
    const enCours = avec('en_cours', { saisies: [appel] });
    expect(obligationsATraiter([enCours], dateISO('2026-11-17'))).toEqual([]);
    expect(duSaisi([enCours])).toBe(774);
  });

  // Au-delà de deux ans, une DES omise relève d'une régularisation avec les
  // douanes, pas d'un rappel quotidien.
  it('laisse les DES de plus de deux ans à la régularisation', () => {
    const { paiement: _, ...sansPaiement } = avec('en_retard');
    // Le 17/11/2026, le panneau DES regarde d'octobre 2026 à novembre 2024.
    const des = (id: string, periode: string, limiteLe: string): Obligation => ({
      ...sansPaiement, id, dossier: 'des', periode,
      declaration: { limite: limite(limiteLe), mois: mois(limiteLe.slice(0, 7)), ouverture: dateISO(`${limiteLe.slice(0, 7)}-01`), faiteLe: null, etat: 'en_retard', avance: null }
    });
    const toutes = [des('2024-10', '2024-10', '2024-11-15'), des('2024-11', '2024-11', '2024-12-13'),
      des('2026-02', '2026-02', '2026-03-12')];
    expect(obligationsATraiter(toutes, dateISO('2026-11-17')).map((o) => o.id)).toEqual(['2024-11', '2026-02']);
  });
});
