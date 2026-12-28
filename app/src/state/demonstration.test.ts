import { describe, expect, it } from 'vitest';
import { dateISO, type DateISO } from '../domain/types';
import { estLeJeuDeDemonstration } from '../domain/calculs/demonstration';
import { verifierConformite } from '../domain/calculs/livreRecettes';
import { dossierDemonstration } from './demonstration';
import { type Faits, motifRefusFaits } from './schema';
import { aTraiter } from './selecteurs.aTraiter';
import { obligationsEntre } from './selecteurs.obligations';
import { etatPilote } from './selecteurs.pilote';
import { recettesEncaissees } from './selecteurs';

const PLAFOND_MICRO_BNC = 83_600;
const a9h = (j: string) => new Date(`${j}T09:00:00Z`);
const encaisse = (f: Faits, prefixe: string, au = '9999') => recettesEncaissees(f)
  .filter((r) => r.encaisseeLe.startsWith(prefixe) && r.encaisseeLe <= au).reduce((t, r) => t + r.montant, 0);
/** Deux ans, un jour de semaine et un quantième différents à chaque pas ; le 1ᵉʳ janvier et le 29 février compris. */
const jours: DateISO[] = [...Array.from({ length: 26 }, (_, k) =>
  new Date(Date.UTC(2026, 11, 28 + k * 29)).toISOString().slice(0, 10)), '2027-01-01', '2028-02-29', '2027-12-31'].map(dateISO);

/** Demande du 28/12 : « simple à comprendre ». Les totaux se refont de tête. */
describe('le mode démo', () => {
  it('100 000 € HT encaissés sur l’année, en dix factures de 10 000 €', () => {
    const f = dossierDemonstration(dateISO('2027-12-31'));
    expect(encaisse(f, '2027')).toBe(100_000);
    const payees = recettesEncaissees(f).filter((r) => r.encaisseeLe.startsWith('2027'));
    expect(payees.map((r) => r.montant)).toEqual(Array(10).fill(10_000));
    expect(encaisse(f, '2027', '2027-06-30')).toBe(60_000);
    expect(f.objectifCaAnnuel).toBe(100_000);
  });

  it.each(jours)('le %s : reconnu, valide, rien en retard, de quoi se verser', (jour) => {
    const f = dossierDemonstration(jour);
    expect(motifRefusFaits(f)).toBeNull();
    expect(estLeJeuDeDemonstration(f.entreprise)).toBe(true);
    const sujets = aTraiter(f, a9h(jour));
    // 100 000 € dépassent le plafond de 83 600 € : la démo doit le dire, et ne crier que cela.
    const auDessus = encaisse(f, jour.slice(0, 4)) > PLAFOND_MICRO_BNC;
    expect(sujets.filter((s) => s.gravite === 'retard').map((s) => s.id)).toEqual(auDessus ? ['plafond-micro'] : []);
    // Deux années de suite au-dessus feraient sortir du régime que la démo affiche.
    expect(encaisse(f, String(Number(jour.slice(0, 4)) - 1))).toBeLessThan(PLAFOND_MICRO_BNC);
    expect(sujets.filter((s) => s.id.startsWith('ecart-')).map((s) => s.id)).toEqual([]);
    const e = etatPilote(f, f.echeances, a9h(jour));
    expect(e.tresorerie.versable).toBeGreaterThan(0);
    expect(verifierConformite(f.recettes).map((x) => x.nature)).not.toContain('numero_manquant_dans_la_suite');
  });

  // Écrits à la main, les montants d'URSSAF du jeu d'avant ne correspondaient à aucune base.
  it('déclare et paie au montant que l’application calcule', () => {
    const jour = dateISO('2027-12-31');
    const f = dossierDemonstration(jour);
    const sansPaiement = obligationsEntre({ ...f, echeances: [], periodesDeclarees: [] }, dateISO('2026-01-01'), jour, jour);
    const payees = f.echeances.filter((x) => x.nature === 'urssaf' || x.nature === 'tva');
    expect(payees.length).toBeGreaterThan(20);
    for (const e of payees) {
      const o = sansPaiement.find((x) => `ech-${x.id}` === e.id);
      expect(o?.montant?.statut === 'refuse' ? null : o?.montant?.valeur).toBeCloseTo(e.montant, 2);
    }
  });
});
