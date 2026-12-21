import { beforeEach, describe, expect, it } from 'vitest';
import { completerFaits, motifRefusExterieur } from './schema.migrations';
import { type Faits, faitsVides } from './schema';
import { caEncaisseAnnee, solde } from './selecteurs';
import { etatPilote } from './selecteurs.pilote';
import { remunerationDuMois } from './selecteurs.flux';
import { provenanceSoldeDe } from './selecteurs.reglages';
import { ajouterMouvementDuCompte, supprimerMouvementDuCompte } from './ecritures.compte';
import { useFaits } from './store';
import { dateISO, euros, mois } from '../domain/types';
import { montantSigne, type MouvementDuCompte } from '../domain/calculs/mouvementsCompte';
import { candidatsPour } from '../domain/calculs/banque';
import { ecrituresRapprochables } from './selecteurs.rapprochement';
import { suiviRapprochement } from './selecteurs.achats.suivi';
import { periodeCourante } from '../domain/calculs/periode';

const ANCRE = dateISO('2026-03-01');
const MAINTENANT = new Date('2026-06-10T12:00:00');

const mouvement = (m: Partial<MouvementDuCompte> & Pick<MouvementDuCompte, 'date'>): MouvementDuCompte => ({
  id: `m-${m.date}-${m.montant ?? 0}`, montant: euros(-12), nature: 'frais', libelle: 'Frais factices', ...m
});

const ancre = (extra: Partial<Faits> = {}): Faits => ({
  ...faitsVides(), soldeInitial: euros(5000), soldeInitialAu: ANCRE, ...extra
});

describe('migration 29 → 30 : le solde ne bouge pas', () => {
  it('un dossier du schéma 29, daté ou non, donne le même solde avant et après', () => {
    const recette = {
      id: 'r1', clientNom: 'Client factice', libelle: 'l', montant: euros(1000),
      emiseLe: dateISO('2026-04-01'), encaisseeLe: dateISO('2026-04-10'),
      modeReglement: 'virement', numero: '1'
    };
    for (const au of [ANCRE, null]) {
      const ancien = { ...faitsVides(), version: 29, soldeInitial: 5000, soldeInitialAu: au, recettes: [recette] } as Record<string, unknown>;
      delete ancien['mouvementsDuCompte'];
      const migre = completerFaits(ancien);
      expect(migre.mouvementsDuCompte).toEqual([]);
      expect(solde(migre)).toBe(solde({ ...(ancien as unknown as Faits), mouvementsDuCompte: [] }));
    }
  });

  it('un mouvement de relevé « rémunération » n’est pas converti : il ne compte qu’une fois', () => {
    const releve = { id: 'v', date: dateISO('2026-05-01'), libelle: 'VIR FACTICE', montant: euros(-800),
      rapprocheAvec: null, sansContrepartie: 'remuneration' as const, ignoree: false };
    const faits = ancre({ mouvementsBancaires: [releve] });
    expect(solde(faits)).toBe(4200);
    expect(completerFaits({ ...faits, version: 29 }).mouvementsDuCompte).toEqual([]);
  });
});

describe('les mouvements du compte bougent le solde, et lui seul', () => {
  it('un mouvement daté APRÈS la date du solde s’y ajoute ; un mouvement daté avant ou le jour même, non', () => {
    const faits = ancre({ mouvementsDuCompte: [
      mouvement({ date: dateISO('2026-04-05'), montant: euros(-12) }),
      mouvement({ date: ANCRE, montant: euros(-999) }),
      mouvement({ date: dateISO('2026-02-01'), montant: euros(-999) })
    ] });
    expect(solde(faits)).toBe(5000 - 12);
  });

  it('sans date de solde, rien ne s’ajoute : l’abstention est totale', () => {
    const faits = ancre({ soldeInitialAu: null, mouvementsDuCompte: [mouvement({ date: dateISO('2026-04-05') })] });
    expect(solde(faits)).toBe(5000);
  });

  it('un intérêt fait bouger le solde, pas l’encaissé, ni les provisions de cotisations', () => {
    const base = ancre();
    const avec: Faits = { ...base, mouvementsDuCompte: [
      mouvement({ date: dateISO('2026-04-05'), nature: 'interets', montant: euros(40), libelle: 'Intérêts factices' })
    ] };
    expect(solde(avec)).toBe(solde(base) + 40);
    expect(caEncaisseAnnee(avec, 2026)).toBe(caEncaisseAnnee(base, 2026));
    const a = etatPilote(base, base.echeances, MAINTENANT);
    const b = etatPilote(avec, avec.echeances, MAINTENANT);
    expect(b.provisionsParNature).toEqual(a.provisionsParNature);
    expect(b.tresorerie.provisions).toBe(a.tresorerie.provisions);
  });

  it('un mouvement saisi après la date change la provenance de « saisi » à « dérivé »', () => {
    expect(provenanceSoldeDe(ancre())).toBe('saisi');
    expect(provenanceSoldeDe(ancre({ mouvementsDuCompte: [mouvement({ date: dateISO('2026-04-05') })] }))).toBe('derive');
  });

  it('une saisie ne fait pas croire à un relevé importé', async () => {
    const { soldeEstSuivi } = await import('./selecteurs');
    expect(soldeEstSuivi(ancre({ mouvementsDuCompte: [mouvement({ date: dateISO('2026-04-05') })] }))).toBe(false);
  });
});

describe('« déjà versé » lit les deux sources, une fois chacune', () => {
  it('un versement à soi saisi compte une fois ; frais et intérêts, jamais', () => {
    const faits = ancre({ mouvementsDuCompte: [
      mouvement({ date: dateISO('2026-05-03'), nature: 'versementASoi', montant: euros(-700) }),
      mouvement({ date: dateISO('2026-05-04'), nature: 'frais', montant: euros(-12) }),
      mouvement({ date: dateISO('2026-05-05'), nature: 'interets', montant: euros(9) })
    ] });
    expect(remunerationDuMois(faits, mois('2026-05'))).toBe(700);
  });

  it('s’additionne au relevé nommé « rémunération »', () => {
    const releve = { id: 'v', date: dateISO('2026-05-01'), libelle: 'VIR FACTICE', montant: euros(-800),
      rapprocheAvec: null, sansContrepartie: 'remuneration' as const, ignoree: false };
    const faits = ancre({ mouvementsBancaires: [releve], mouvementsDuCompte: [
      mouvement({ date: dateISO('2026-05-03'), nature: 'versementASoi', montant: euros(-700) })
    ] });
    expect(remunerationDuMois(faits, mois('2026-05'))).toBe(1500);
  });
});

describe('la saisie', () => {
  beforeEach(() => { useFaits.setState({ faits: ancre() }); });

  it('le sens vient de la nature : des frais tapés « 12 » baissent le solde', () => {
    expect(montantSigne('frais', 12)).toBe(-12);
    expect(montantSigne('versementASoi', 700)).toBe(-700);
    expect(montantSigne('interets', -40)).toBe(40);
    expect(montantSigne('autre', -5)).toBe(-5);
    ajouterMouvementDuCompte({ date: dateISO('2026-04-05'), montant: 12, nature: 'frais', libelle: ' Tenue de compte ' });
    const faits = useFaits.getState().faits;
    expect(faits.mouvementsDuCompte).toHaveLength(1);
    expect(faits.mouvementsDuCompte[0]).toMatchObject({ montant: -12, libelle: 'Tenue de compte' });
    expect(solde(faits)).toBe(4988);
  });

  it('un montant nul n’est pas un mouvement', () => {
    expect(ajouterMouvementDuCompte({ date: dateISO('2026-04-05'), montant: 0, nature: 'frais', libelle: '' })).toBeNull();
    expect(useFaits.getState().faits.mouvementsDuCompte).toHaveLength(0);
  });

  it('se supprime, et le solde revient', () => {
    const id = ajouterMouvementDuCompte({ date: dateISO('2026-04-05'), montant: 12, nature: 'frais', libelle: '' }) as string;
    supprimerMouvementDuCompte(id);
    expect(solde(useFaits.getState().faits)).toBe(5000);
  });
});

describe('ce qui vient d’ailleurs : la liste est hostile', () => {
  const avec = (m: unknown) => motifRefusExterieur({ ...ancre(), mouvementsDuCompte: [m] });
  const bon = { id: 'a', date: '2026-04-05', montant: -12, nature: 'frais', libelle: 'Frais factices' };

  it('accepte un mouvement lisible', () => { expect(avec(bon)).toBeNull(); });
  it('refuse une nature inconnue', () => { expect(avec({ ...bon, nature: 'cadeau' })).not.toBeNull(); });
  it('refuse une date illisible', () => { expect(avec({ ...bon, date: 'hier' })).not.toBeNull(); });
  it('refuse un montant qui n’est pas un nombre', () => {
    expect(avec({ ...bon, montant: '12' })).not.toBeNull();
    expect(avec({ ...bon, montant: null })).not.toBeNull();
  });
  it('refuse un montant démesuré', () => { expect(avec({ ...bon, montant: 1e15 })).not.toBeNull(); });
  it('refuse une entrée qui n’est pas un enregistrement', () => { expect(avec('x')).not.toBeNull(); });
  it('refuse une liste qui n’en est pas une', () => {
    expect(motifRefusExterieur({ ...ancre(), mouvementsDuCompte: {} })).not.toBeNull();
  });
});

describe('« versé » est connu avec un relevé OU un versement saisi', () => {
  it('un versement à soi saisi suffit, sans relevé', async () => {
    const { versementsConnus } = await import('./selecteurs.flux');
    expect(versementsConnus(ancre())).toBe(false);
    expect(versementsConnus(ancre({ mouvementsDuCompte: [mouvement({ date: dateISO('2026-05-03'), nature: 'versementASoi' })] }))).toBe(true);
  });
  it('des frais saisis ne disent rien de ce qui a été versé', async () => {
    const { versementsConnus } = await import('./selecteurs.flux');
    expect(versementsConnus(ancre({ mouvementsDuCompte: [mouvement({ date: dateISO('2026-05-03'), nature: 'frais' })] }))).toBe(false);
  });
});

describe('le double compte relevé / saisie à la main se règle par rapprochement', () => {
  const fraisSaisis = mouvement({ id: 'saisie-1', date: dateISO('2026-04-05'), montant: euros(-12) });
  const ligne = (extra: Partial<Faits['mouvementsBancaires'][number]> = {}) => ({
    id: 'l1', date: dateISO('2026-04-06'), libelle: 'FRAIS FACTICES', montant: euros(-12),
    rapprocheAvec: null, sansContrepartie: null, ignoree: false, ...extra
  });

  it('la ligne du relevé propose la saisie de même montant signé, pas une autre de signe contraire', () => {
    const interets = mouvement({ id: 'saisie-2', date: dateISO('2026-04-06'), montant: euros(12), nature: 'interets' });
    const faits = ancre({ mouvementsDuCompte: [fraisSaisis, interets], mouvementsBancaires: [ligne()] });
    const ids = candidatsPour(faits.mouvementsBancaires[0]!, ecrituresRapprochables(faits)).map((c) => c.id);
    expect(ids).toEqual(['saisie-1']);
  });

  it('rapprochée à la saisie, la ligne ne s’ajoute pas : 12 € une seule fois', () => {
    const faits = ancre({
      mouvementsDuCompte: [fraisSaisis],
      mouvementsBancaires: [ligne({ rapprocheAvec: 'saisie-1' })]
    });
    expect(solde(faits)).toBe(5000 - 12);
  });

  it('supprimer la saisie libère la ligne : elle revient à traiter, sans « rapprochée à rien »', () => {
    useFaits.setState({ faits: ancre({
      mouvementsDuCompte: [fraisSaisis], mouvementsBancaires: [ligne({ rapprocheAvec: 'saisie-1' })]
    }) });
    supprimerMouvementDuCompte('saisie-1');
    expect(useFaits.getState().faits.mouvementsBancaires[0]!.rapprocheAvec).toBeNull();
  });

  it('« déjà versé » : un versement saisi et sa ligne rapprochée comptent une fois, pas deux', () => {
    const saisie = mouvement({ id: 'v-saisi', date: dateISO('2026-05-03'), nature: 'versementASoi', montant: euros(-800) });
    const rapprochee = ligne({ id: 'l2', date: dateISO('2026-05-04'), montant: euros(-800), rapprocheAvec: 'v-saisi' });
    expect(remunerationDuMois(ancre({ mouvementsDuCompte: [saisie], mouvementsBancaires: [rapprochee] }), mois('2026-05'))).toBe(800);
    // Sans rapprochement, la ligne classée « rémunération » double la saisie : c'est le piège.
    const doublee = { ...rapprochee, rapprocheAvec: null, sansContrepartie: 'remuneration' as const };
    expect(remunerationDuMois(ancre({ mouvementsDuCompte: [saisie], mouvementsBancaires: [doublee] }), mois('2026-05'))).toBe(1600);
  });

  it('le rapprochement survit au rechargement et à l’import (la référence n’est pas « pendante »)', () => {
    const faits = ancre({
      mouvementsDuCompte: [fraisSaisis], mouvementsBancaires: [ligne({ rapprocheAvec: 'saisie-1' })]
    });
    const recharge = completerFaits(JSON.parse(JSON.stringify(faits)) as Record<string, unknown>);
    expect(recharge.mouvementsBancaires[0]!.rapprocheAvec).toBe('saisie-1');
    expect(motifRefusExterieur(JSON.parse(JSON.stringify(faits)))).toBeNull();
  });

  it('le suivi du registre ne propose pas de « relier » une dépense à une saisie du compte', () => {
    const faits = ancre({ mouvementsDuCompte: [fraisSaisis], mouvementsBancaires: [ligne()] });
    const suivi = suiviRapprochement(faits, periodeCourante('tout'), MAINTENANT);
    expect(suivi.operations.map((o) => o.action.type)).toEqual(['creer']);
  });
});
