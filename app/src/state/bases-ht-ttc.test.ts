import { beforeEach, describe, expect, it } from 'vitest';
import { dateISO, euros } from '../domain/types';
import { suivre } from '../domain/calculs/facturier';
import { totaliser } from '../domain/calculs/livreRecettes';
import { recouvrementDe } from '../domain/calculs/recouvrement';
import { type Faits, type Recette, faitsVides } from './schema';
import { useFaits } from './store';
import { fixerTvaACharge, renseignerTvaPortee } from './ecritures.tvaACharge';
import { caEncaisseAnnee, encaissementsRecus, soldeDeTvaDe } from './selecteurs';
import { plafondDeLAnnee, seuilsDeLAnnee } from './selecteurs.tresorerie';
import { vueClients } from './selecteurs.clients';
import { lignesDeMission } from './selecteurs.activite';

/* Valeurs fictives : 5 000 € par mois de janvier à septembre 2026, le passage
   à la TVA en septembre, puis 12 000 € encaissés en octobre. */
const LE = new Date('2026-12-15T09:00:00Z');
const r = (id: string, le: string, montant: number, o: Partial<Recette> = {}): Recette => ({
  id, clientNom: 'Client démo', libelle: 'Prestation', montant: euros(montant),
  emiseLe: dateISO(le), encaisseeLe: dateISO(le), modeReglement: 'virement', numero: `F-${id}`, ...o
});
const faits = (tvaCollectee: number | null): Faits => ({
  ...faitsVides(),
  entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2025-01-01') },
  missions: [{
    id: 'mi', clientNom: 'Client démo', libelle: 'Mission', tjm: euros(500), statut: 'terminee',
    debut: dateISO('2026-01-01'), fin: dateISO('2026-10-31'), clientFinal: null, entites: [], rythme: null, ajustements: {}, conges: []
  } as unknown as Faits['missions'][number]],
  recettes: [
    ...Array.from({ length: 9 }, (_, i) => r(`m${i + 1}`, `2026-0${i + 1}-10`, 5000)),
    r('oct', '2026-10-05', 12_000, { tvaCollectee: tvaCollectee === null ? null : euros(tvaCollectee) })
  ]
});
const lus = (): Faits => useFaits.getState().faits;

describe('une TVA à ta charge : partout le même chiffre d’affaires, hors taxes', () => {
  beforeEach(() => {
    useFaits.setState({ faits: faits(0) });
    expect(fixerTvaACharge('oct', dateISO('2026-10-20'))).toBeNull();
  });

  it('le plafond micro se compte hors TVA, les seuils de TVA au montant reçu', () => {
    const s = seuilsDeLAnnee(lus(), LE);
    const encaisse = Object.fromEntries(s.lignes.map((l) => [l.nom, l.encaisse]));
    expect(encaisse).toEqual({ plafond: 55_000, franchise: 57_000, majore: 57_000 });
    expect(encaisse.plafond).toBe(caEncaisseAnnee(lus(), 2026));
    const p = plafondDeLAnnee(lus(), LE);
    expect(p.statut === 'refuse' ? null : p.valeur.projete).toBe(55_000);
  });

  it('l’encaissé d’un client et le facturé d’une mission sont ceux de la page Factures', () => {
    const vue = vueClients(lus(), 2026, LE);
    expect([...vue.actifs, ...vue.autres].reduce((t, v) => t + v.encaisse, 0)).toBe(55_000);
    expect(lignesDeMission(lus())[0]).toMatchObject({ facture: 55_000, encaisse: 55_000 });
  });

  it('le livre des recettes et le recouvrement aussi', () => {
    expect(totaliser(lus().recettes).total).toBe(55_000);
    const suivies = suivre(lus().recettes, (_, le) => le, dateISO('2026-12-15'));
    expect(recouvrementDe(suivies)).toMatchObject({ facture: 55_000, encaisse: 55_000 });
  });
});

describe('la facture portait sa TVA, et FREEL ne la connaissait pas', () => {
  it('la TVA s’ajoute, le chiffre d’affaires ne bouge pas', () => {
    useFaits.setState({ faits: faits(null) });
    // Sans réponse, la provision suppose 2 000 € pris DANS les 12 000 €.
    const avant = soldeDeTvaDe(lus());
    expect(renseignerTvaPortee('oct')).toBeNull();
    expect(caEncaisseAnnee(lus(), 2026)).toBe(57_000);
    expect(Math.round(soldeDeTvaDe(lus()) - avant)).toBe(400);
    expect(encaissementsRecus(lus())).toHaveLength(10);
  });

  it('se refuse quand la TVA est connue, zéro compris', () => {
    useFaits.setState({ faits: faits(0) });
    expect(renseignerTvaPortee('oct')).toMatch(/déjà connue/u);
    useFaits.setState({ faits: faits(null) });
    expect(renseignerTvaPortee('m1')).toMatch(/n’en doit pas/u);
  });
});
