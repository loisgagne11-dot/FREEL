import { describe, expect, it } from 'vitest';
import { dateISO, euros, mois } from '../domain/types';
import { type Faits, type Mission, faitsVides } from './schema';
import { moisEnChiffres } from './selecteurs.activite';
import { activiteDeLAnnee, capaciteDeLAnneeSuivante, joursDuMoisJusquA, joursVises } from './selecteurs.activite.annee';

/** Midi, heure locale : `dateDuJour` lit l'horloge du poste. */
const LE_10_JUIN = new Date('2026-06-10T12:00:00');

const mission = (id: string, debut: string, fin: string, statut: Mission['statut'] = 'active'): Mission => ({
  id, clientId: null, clientNom: `Client ${id}`, description: `Mission ${id}`, tjm: euros(500),
  debut: dateISO(debut), fin: dateISO(fin), statut,
  joursCommandes: null, preavisFinJours: null, reconduction: null, probabilite: null,
  entites: [{
    id: `${id}-co1`, nom: '', couleur: '', adresse: '', contact: '', email: '', telephone: '',
    rythmes: [{ du: dateISO(debut), au: dateISO(fin), parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 }, tjm: null }],
    ajustements: {}
  }]
});

const faits = (o: Partial<Faits> = {}): Faits => ({
  ...faitsVides(),
  entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2025-01-01') },
  ...o
});

describe('les jours visés', () => {
  const annee2026 = Array.from({ length: 12 }, (_, i) => mois(`2026-${String(i + 1).padStart(2, '0')}`));

  it('2026 : ouvrés moins cinq semaines', () => {
    const v = joursVises(faits(), annee2026);
    expect(v.repos).toBe(25);
    expect(v.vises).toBe(v.ouvres - 25);
  });

  /* Le double compte : 15 jours posés sur 25 de repos ne font pas 40 de moins. */
  it('les congés posés se décomptent du repos, ils ne s’y ajoutent pas', () => {
    const conges = Array.from({ length: 15 }, (_, i) => ({ date: dateISO(`2026-08-${String(3 + i + Math.floor(i / 5) * 2).padStart(2, '0')}`), quotite: 1 }));
    const v = joursVises(faits({ conges }), annee2026);
    expect(v.congesPoses).toBe(15);
    expect(v.vises).toBe(v.ouvres - 25);
  });

  it('au-delà du repos prévu, l’objectif baisse des congés en plus', () => {
    // Trente jours de semaine à partir du 1ᵉʳ juillet, le 14 juillet sauté (férié).
    const conges: { date: ReturnType<typeof dateISO>; quotite: number }[] = [];
    for (let d = new Date(Date.UTC(2026, 6, 1)); conges.length < 30; d.setUTCDate(d.getUTCDate() + 1)) {
      const iso = d.toISOString().slice(0, 10);
      if (d.getUTCDay() % 6 !== 0 && iso !== '2026-07-14' && iso !== '2026-08-15') conges.push({ date: dateISO(iso), quotite: 1 });
    }
    const v = joursVises(faits({ conges }), annee2026);
    expect(v.vises).toBe(v.ouvres - v.congesPoses);
    expect(v.congesPoses).toBe(30);
  });
});

describe('le mois courant, coupé à aujourd’hui', () => {
  const f = faits({ missions: [mission('a', '2026-01-01', '2026-12-31')] });

  /* La coupure est le seul calcul nouveau : sans elle, le 10 juin comptait les
     vingt-deux jours ouvrés de juin et les jours que le planning y prévoit. */
  it('au 10 juin : huit jours ouvrés, huit travaillés', () => {
    expect(joursDuMoisJusquA(f, mois('2026-06'), dateISO('2026-06-10'))).toEqual({ travailles: 8, ouvrables: 8 });
  });

  it('coupé au dernier jour, le mois retombe sur `moisEnChiffres`', () => {
    for (const m of ['2026-03', '2026-05', '2026-06'].map(mois)) {
      const c = moisEnChiffres(f, m);
      const fin = dateISO(`${m}-${new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 0)).getUTCDate()}`);
      expect(joursDuMoisJusquA(f, m, fin)).toEqual({ travailles: c.joursTravailles, ouvrables: c.joursOuvrables });
    }
  });
});

describe('l’activité de l’année', () => {
  it('les jours faits de la barre sont le numérateur du taux d’occupation', () => {
    const a = activiteDeLAnnee(faits({ missions: [mission('a', '2026-01-01', '2026-08-28')] }), LE_10_JUIN);
    expect(a.objectif.faits).toBe(a.occupation.travailles);
    expect(a.occupation.taux).toBe(1);
  });

  it('signés : après aujourd’hui, jusqu’à l’échéance, missions signées seulement', () => {
    const a = activiteDeLAnnee(faits({
      missions: [mission('a', '2026-06-01', '2026-06-30'), mission('p', '2026-06-01', '2026-12-31', 'prospect')]
    }), LE_10_JUIN);
    // Du 11 au 30 juin : 14 jours ouvrés.
    expect(a.objectif.signes).toBe(14);
    expect(a.objectif.aTrouver + a.objectif.horsDAtteinte).toBe(a.objectif.vises - a.objectif.faits - 14);
  });

  /* Un contrat reconduit au mois dont le rythme court jusqu'en décembre :
     seule la période en cours est signée — jusqu'au 30 juin, pas au-delà. */
  it('signés : s’arrêtent à l’échéance de la période en cours', () => {
    const base = mission('r', '2026-06-01', '2026-12-31');
    const m = { ...base, fin: dateISO('2026-06-30'), reconduction: { dureeMois: 1 } };
    const a = activiteDeLAnnee(faits({ missions: [m] }), LE_10_JUIN);
    expect(a.objectif.signes).toBe(14);
  });

  it('une première année ne vise que ses mois, repos au prorata', () => {
    const f = { ...faits(), entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2026-03-01') } };
    const a = activiteDeLAnnee(f, LE_10_JUIN);
    expect(a.objectif.depuis).toBe('2026-03');
    expect(a.objectif.repos).toBeCloseTo(25 * 10 / 12);
  });
});

/*
 * « À TROUVER » NE DÉPASSE PAS CE QUI RESTE À TRAVAILLER (audit du 19/12).
 * Le jeu d'essai affichait « À trouver 23,5 j » le 15 décembre, quand il
 * restait onze jours ouvrés dans l'année.
 */
describe('la capacité de l’année', () => {
  const LE_15_DECEMBRE = new Date('2026-12-15T12:00:00');
  // Du 16 au 31 décembre 2026 : 16, 17, 18, 21, 22, 23, 24, 28, 29, 30, 31 — le 25 est férié.
  const OUVRES_RESTANTS = 11;

  it('ne laisse pas « à trouver » plus de jours qu’il n’en reste à travailler', () => {
    const a = activiteDeLAnnee(faits({ missions: [mission('a', '2026-01-01', '2026-10-31')] }), LE_15_DECEMBRE);
    const o = a.objectif;
    expect(o.aTrouver).toBeLessThanOrEqual(OUVRES_RESTANTS);
    expect(o.horsDAtteinte).toBeGreaterThan(0);
    // Rien ne se perd dans le partage : fait + signé + à trouver + hors d'atteinte = capacité.
    expect(o.faits + o.signes + o.aTrouver + o.horsDAtteinte).toBeCloseTo(o.vises);
  });

  /* Le double compte : des congés pris sans être posés comptent comme le repos
     du réglage, pas une seconde fois comme jours perdus. */
  it('compte le passé non travaillé d’abord comme le repos du réglage', () => {
    // Travaillé jusqu'au 10 juillet, puis trois semaines sans rien poser ; vu le 31 juillet.
    const a = activiteDeLAnnee(faits({ missions: [mission('a', '2026-01-01', '2026-07-10')] }), new Date('2026-07-31T12:00:00'));
    const o = a.objectif;
    // Quinze jours ouvrés non travaillés, moins que les vingt-cinq de repos : rien n'est perdu.
    expect(o.horsDAtteinte).toBe(0);
    expect(o.aTrouver).toBeCloseTo(o.vises - o.faits);
  });

  it('en regardant l’année suivante, ne compte que le signé de cette année-là', () => {
    const c = capaciteDeLAnneeSuivante(faits({
      missions: [mission('a', '2026-12-01', '2027-01-31'), mission('p', '2027-01-01', '2027-12-31', 'prospect')]
    }), LE_15_DECEMBRE);
    expect(c.annee).toBe(2027);
    expect(c.faits).toBe(0);
    // Janvier 2027 : 21 jours ouvrés, le 1ᵉʳ férié. Le prospect ne signe rien.
    expect(c.signes).toBe(20);
    expect(c.horsDAtteinte).toBe(0);
    expect(c.aTrouver).toBeCloseTo(c.vises - 20);
  });
});
