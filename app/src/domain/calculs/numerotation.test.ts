import { describe, expect, it } from 'vitest';
import { dateISO, mois } from '../types';
import { formeDeLaSuite, lireNumero, prochainNumero, type RecetteNumerotee } from './numerotation';
import { seCorrigeIci } from './emission';

const r = (numero: string, emiseLe = '2026-07-01', p: Partial<RecetteNumerotee> = {}): RecetteNumerotee =>
  ({ numero, emiseLe: dateISO(emiseLe), ...p });
const AOUT = { emiseLe: dateISO('2026-09-02'), moisFacture: mois('2026-08') };
const valeur = (x: ReturnType<typeof prochainNumero>): string | null => (x.statut === 'refuse' ? null : x.valeur);

describe('la suite reprise de l’ancienne version', () => {
  /*
   * LE CONTRE-EXEMPLE. Le livre repris finit à …-000042 : FREEL repartait à
   * « 2026-001 », une seconde suite à côté de la première.
   */
  it('continue au rang suivant, daté du dernier jour du mois facturé', () => {
    const livre = [r('2026-06-30-000041', '2026-07-01'), r('2026-07-31-000042', '2026-08-02')];
    expect(valeur(prochainNumero(livre, AOUT))).toBe('2026-08-31-000043');
  });

  it('sans mois facturé, date le numéro du jour d’émission', () => {
    const livre = [r('2026-06-30-000041'), r('2026-07-31-000042', '2026-08-02')];
    expect(valeur(prochainNumero(livre, { emiseLe: dateISO('2026-09-02') }))).toBe('2026-09-02-000043');
  });

  it('ne revient pas à 1 au 1er janvier', () => {
    const livre = [r('2026-11-30-000049', '2026-12-01'), r('2026-12-31-000050', '2027-01-02')];
    expect(valeur(prochainNumero(livre, { emiseLe: dateISO('2027-02-01'), moisFacture: mois('2027-01') })))
      .toBe('2027-01-31-000051');
    expect(valeur(prochainNumero([r('2026-007', '2026-12-01'), r('2026-008', '2026-12-20')], { emiseLe: dateISO('2027-01-05') })))
      .toBe('2027-009');
  });

  it('garde le préfixe et la largeur observés', () => {
    const livre = [r('F-2026-0041'), r('F-2026-0042', '2026-08-01')];
    expect(valeur(prochainNumero(livre, AOUT))).toBe('F-2026-0043');
  });
});

describe('la forme, déduite du livre', () => {
  it('livre vide : la forme de FREEL, publiée', () => {
    expect(prochainNumero([], { emiseLe: dateISO('2027-01-05') })).toMatchObject({ statut: 'publie', valeur: '2027-001' });
  });

  it('un seul numéro : une hypothèse ; deux qui s’accordent : publiée', () => {
    expect(formeDeLaSuite([r('2026-07-31-000042')], dateISO('2026-09-01')).statut).toBe('hypothese');
    expect(formeDeLaSuite([r('2026-06-30-000041'), r('2026-07-31-000042')], dateISO('2026-09-01')).statut).toBe('publie');
  });

  it('suit la forme la plus récente, et n’en compte que les rangs', () => {
    const livre = [r('2025-090', '2025-12-01'), r('2026-07-31-000042', '2026-08-02'), r('2026-06-30-000041', '2026-07-01')];
    expect(valeur(prochainNumero(livre, AOUT))).toBe('2026-08-31-000043');
  });

  /*
   * LE CONTRE-EXEMPLE. La dernière facture vient de Tiime sous une forme
   * inconnue : chercher la plus récente parmi les seules lisibles faisait
   * continuer, sans rien dire, la suite de l'ancienne version.
   */
  it('refuse quand la DERNIÈRE facture ne se lit pas, même si d’anciennes se lisent', () => {
    const livre = [
      r('2026-06-30-000041', '2026-07-01'), r('2026-07-31-000042', '2026-08-02'),
      { ...r('FA-2026/12', '2026-09-01'), emisePar: 'externe' as const }
    ];
    const suivant = prochainNumero(livre, AOUT);
    expect(suivant.statut).toBe('refuse');
    expect(suivant.statut === 'refuse' && suivant.motif).toMatch(/FA-2026\/12/u);
  });

  it('refuse quand aucun numéro du livre ne se lit, au lieu d’ouvrir une seconde suite', () => {
    expect(prochainNumero([r('FA-2026/99')], AOUT).statut).toBe('refuse');
    expect(lireNumero('FA-2026/99')).toBeNull();
  });

  /*
   * LE CONTRE-EXEMPLE (décision du propriétaire, 5/12). Il émet dans Tiime ;
   * FREEL tenait ces numéros à part et repartait de la suite de l'ancienne
   * version : deux numérotations chez un même client.
   */
  it('continue la dernière facture d’un autre logiciel ; les annulations n’avancent pas la suite', () => {
    const livre = [
      r('2026-06-30-000041', '2026-07-01'), r('2026-07-31-000042', '2026-08-02'),
      { ...r('F-2026-0011', '2026-08-20'), emisePar: 'externe' as const },
      { ...r('F-2026-0012', '2026-09-01'), emisePar: 'externe' as const },
      r('F-2026-0012', '2026-09-03', { annuleEcriture: 'x' })
    ];
    expect(valeur(prochainNumero(livre, { emiseLe: dateISO('2026-10-01'), moisFacture: mois('2026-09') }))).toBe('F-2026-0013');
  });

  /*
   * Lot 73 : l'avoir émis par FREEL a son rang. L'écarter de la suite rendait
   * son numéro à la facture suivante — deux pièces sous un même numéro.
   */
  it('compte le rang d’un avoir qui porte son numéro, pas celui d’un avoir qui recopie', () => {
    const facture = r('2026-001', '2026-07-01', { id: 'a' });
    const avoir = r('2026-002', '2026-09-30', { id: 'a-annulation', annuleEcriture: 'a' });
    const ancien = r('2026-001', '2026-07-01', { id: 'a-annulation', annuleEcriture: 'a' });
    expect(valeur(prochainNumero([facture, avoir], { emiseLe: dateISO('2026-10-01') }))).toBe('2026-003');
    expect(valeur(prochainNumero([facture, ancien], { emiseLe: dateISO('2026-10-01') }))).toBe('2026-002');
  });
});

describe('une facture produite par FREEL ne se corrige pas, même dans la forme reprise', () => {
  /*
   * LE CONTRE-EXEMPLE. Depuis que FREEL continue `AAAA-MM-JJ-NNNNNN`, sa
   * facture ressemble à une reprise : la forme seule la laissait corriger, et
   * son numéro, libéré, revenait à la facture suivante.
   */
  it('lignes conservées : pas de correction ; reprise sans lignes : correction', () => {
    const lignes = [{ designation: 'Prestation' }];
    expect(seCorrigeIci({ numero: '2026-08-31-000043', emisePar: 'freel', lignes })).toBe(false);
    expect(seCorrigeIci({ numero: '2026-07-31-000042', emisePar: 'freel', lignes: null })).toBe(true);
    expect(seCorrigeIci({ numero: '2026-007', emisePar: 'freel' })).toBe(false);
  });
});

describe('la remise à 1, constatée et non supposée', () => {
  /*
   * LE CONTRE-EXEMPLE. FREEL repartait à `AAAA-001` chaque année jusqu'au
   * lot 41 : rendue continue en plein exercice, la suite « 2025-004 »,
   * « 2026-001 » sautait à « 2026-005 ».
   */
  it('un livre qui repart à 1 garde sa suite annuelle', () => {
    const livre = [r('2025-004', '2025-12-01'), r('2026-001', '2026-01-05')];
    expect(valeur(prochainNumero(livre, { emiseLe: dateISO('2026-02-02') }))).toBe('2026-002');
    expect(valeur(prochainNumero(livre, { emiseLe: dateISO('2027-01-04') }))).toBe('2027-001');
  });
});
