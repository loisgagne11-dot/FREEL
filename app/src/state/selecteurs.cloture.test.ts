import { describe, expect, it } from 'vitest';
import { dateISO, euros, mois } from '../domain/types';
import { type Faits, type Mission, faitsVides } from './schema';
import { clotureDuMois } from './selecteurs.cloture';
import { journeesDuMois } from './selecteurs.cra';
import { deuxAgences } from '../test/deuxAgences';

/*
 * « CLÔTURER LE MOIS » SE DÉRIVE, ET SE DÉFAIT TOUT SEUL (lot 55, invariant 2).
 *
 * Le contre-exemple : une case « clôturé » qu'on coche. Corriger une journée
 * ensuite la laisserait cochée. Ici chaque test défait ce que l'étape lit et
 * regarde l'étape se rouvrir.
 */
const JUILLET = mois('2026-07');
/** Un jour de semaine de juillet 2026 sans le 14 (férié) : 22 journées. */
const joursOuvres = (): string[] => {
  const out: string[] = [];
  for (let j = 1; j <= 31; j++) {
    const d = new Date(Date.UTC(2026, 6, j));
    if (d.getUTCDay() === 0 || d.getUTCDay() === 6 || j === 14) continue;
    out.push(`2026-07-${String(j).padStart(2, '0')}`);
  }
  return out;
};

const mission = (avecLieu: boolean): Mission => ({
  id: 'm1', clientId: null, clientNom: 'Client France', description: 'Mission A',
  tjm: euros(500), debut: dateISO('2026-06-01'), fin: dateISO('2026-12-31'), statut: 'active',
  entites: [{
    id: 'm1-co', nom: 'Client France', couleur: '', adresse: '', contact: '', email: '', telephone: '',
    rythmes: [{
      du: dateISO('2026-06-01'), au: dateISO('2026-12-31'),
      parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 }, tjm: euros(500)
    }],
    ajustements: avecLieu
      ? Object.fromEntries(joursOuvres().map((d) => [d, { quotite: 1, lieu: 'teletravail' as const }]))
      : {}
  }]
});

const faits = (avecLieu: boolean, reste: Partial<Faits> = {}): Faits =>
  ({ ...faitsVides(), missions: [mission(avecLieu)], ...reste });

const AUJOURDHUI = '2026-08-10';

describe('les journées et les comptes rendus', () => {
  it('ne sont « faits » que si chaque journée dit où elle s’est passée', () => {
    const sans = clotureDuMois(faits(false), JUILLET, AUJOURDHUI);
    expect(sans.journees.sansLieu).toBe(22);
    expect(sans.journees.etat).toBe('a_faire');
    expect(sans.comptesRendus.etat).toBe('a_faire');

    const avec = clotureDuMois(faits(true), JUILLET, AUJOURDHUI);
    expect(avec.journees.sansLieu).toBe(0);
    expect(avec.journees.etat).toBe('fait');
    /* Des lieux tous dits ne font pas un compte rendu envoyé : l'étape se
       cochait toute seule, et la page annonçait « fait » d'un document que le
       client n'avait jamais reçu. */
    expect(avec.comptesRendus.etat).toBe('a_faire');
    expect(avec.comptesRendus.envoyes).toBe(0);
    expect(avec.comptesRendus.attendus.map((v) => [v.nom, v.jours])).toEqual([['Client France', 22]]);
  });

  it('le compte rendu est fait une fois parti chez le client', () => {
    const c = clotureDuMois(faits(true, {
      suiviCra: [{ mois: JUILLET, clientFacture: 'Client France', destinataire: 'Client France', envoyeLe: dateISO('2026-08-01'), valideLe: null, archiveLe: null }]
    }), JUILLET, AUJOURDHUI);
    expect(c.comptesRendus.envoyes).toBe(1);
    expect(c.comptesRendus.etat).toBe('fait');
  });

  /* L'agence demande tout, réuni : réclamer en plus un document par client
     final laisserait l'étape ouverte pour des papiers que personne n'attend. */
  it('n’attend que les documents envoyés chaque mois', () => {
    const f = deuxAgences({
      envoisCra: [
        { clientFacture: 'Agence Démo', destinataire: '', chaqueMois: true },
        { clientFacture: 'Agence Démo', destinataire: 'Client Final Démo', chaqueMois: false },
        { clientFacture: 'Agence Démo', destinataire: 'Studio Exemple', chaqueMois: false }
      ]
    });
    expect(clotureDuMois(f, mois('2026-06'), AUJOURDHUI).comptesRendus.attendus.map((d) => d.nom))
      .toEqual(['Agence Démo', 'Studio Exemple', 'Société Démo']);
  });

  /** 23 j sur 21 ouvrés : deux missions ont rempli le même jour, et rien ne le disait. */
  it('réclame les jours qui portent plus d’une journée', () => {
    const f = faits(true);
    const double = { ...f, missions: [mission(true), { ...mission(false), id: 'm2', entites: mission(false).entites.map((e) => ({ ...e, id: 'm2-co', rythmes: [], ajustements: { '2026-07-02': { quotite: 1, lieu: 'sur_site' as const } } })) }] };
    const c = clotureDuMois(double, JUILLET, AUJOURDHUI);
    expect(c.journees.sansLieu).toBe(0);
    expect(c.journees.enTrop).toEqual([{ date: '2026-07-02', jours: 2 }]);
    expect(c.journees.etat).toBe('a_faire');
  });

  it('un mois sans aucune journée n’est pas vérifié : il est vide', () => {
    const c = clotureDuMois(faits(true), mois('2027-03'), AUJOURDHUI);
    expect(c.journees.joursTravailles).toBe(0);
    expect(c.journees.etat).toBe('a_faire');
  });
});

describe('les factures du mois', () => {
  it('restent « à émettre » tant que rien n’est émis, au montant du planning', () => {
    const c = clotureDuMois(faits(true), JUILLET, AUJOURDHUI);
    expect(c.factures.etat).toBe('a_faire');
    expect(c.factures.aEmettre).toHaveLength(1);
    expect(c.factures.montantAEmettre).toBe(11_000);
  });

  /*
   * La clôture et le facturier disent la même chose d'un brouillon enregistré
   * (`brouillonEnregistrePour`) : la clôture comparait le nom exact, et
   * ignorait le mois qu'un brouillon repris de la facture du mois porte.
   */
  it('signale un brouillon enregistré du payeur, sans majuscule près, sauf s’il porte un autre mois', () => {
    const brouillon = (moisFacture: string | null) => ({
      id: 'b1', clientNom: 'client france', libelle: 'À finir', montant: euros(900), emiseLe: null,
      encaisseeLe: null, modeReglement: null, numero: '', moisFacture
    }) as unknown as Faits['recettes'][number];
    expect(clotureDuMois(faits(true, { recettes: [brouillon(null)] }), JUILLET, AUJOURDHUI).factures.brouillonsEnregistres)
      .toEqual(['Client France']);
    expect(clotureDuMois(faits(true, { recettes: [brouillon('2026-06')] }), JUILLET, AUJOURDHUI).factures.brouillonsEnregistres)
      .toEqual([]);
  });

  it('sans mission, il n’y a rien à facturer : l’étape est faite, pas bloquante', () => {
    const c = clotureDuMois(faitsVides(), JUILLET, AUJOURDHUI);
    expect(c.factures.total).toBe(0);
    expect(c.factures.etat).toBe('fait');
  });
});

describe('la déclaration', () => {
  it('mensuel : juillet se déclare avant le 31 août, et n’est « à déclarer » qu’une fois la période close', () => {
    const f = faits(true, { entreprise: { ...faitsVides().entreprise, urssafPeriodicite: 'mensuel' } });
    const ferme = clotureDuMois(f, JUILLET, AUJOURDHUI);
    expect(ferme.declaration.etat).toBe('a_faire');
    expect(ferme.declaration.periode.limite <= '2026-08-31').toBe(true);

    // En cours de juillet, la période n'est pas close : « à venir », pas « à faire ».
    const enCours = clotureDuMois(f, JUILLET, '2026-07-10');
    expect(enCours.declaration.etat).toBe('a_venir');
  });

  it('passée la limite, elle est en retard', () => {
    const f = faits(true, { entreprise: { ...faitsVides().entreprise, urssafPeriodicite: 'mensuel' } });
    expect(clotureDuMois(f, JUILLET, '2026-10-15').declaration.etat).toBe('en_retard');
  });

  it('le bilan compte les étapes faites, sur quatre', () => {
    const c = clotureDuMois(faits(true), JUILLET, AUJOURDHUI);
    // journées : faites ; compte rendu à envoyer, factures à émettre et déclaration : non.
    expect(c.faites).toBe(1);
  });
});

/*
 * LE LIEU PAR DÉFAUT DU CLIENT COMPLÈTE UNE JOURNÉE SANS LIEU — À LA LECTURE.
 *
 * Contre-exemple : le recopier dans les ajustements. Changer le défaut ne
 * toucherait plus les journées déjà « complétées », et l'utilisateur ne saurait
 * plus lesquelles il avait situées lui-même.
 */
describe('le lieu par défaut du client', () => {
  const client = (lieuParDefaut: 'teletravail' | 'sur_site' | null) =>
    ({ id: 'c1', nom: 'Client France', adresse: '', siret: '', email: '', delaiPaiement: 'net_30' as const,
       pays: 'FR', tvaIntracom: '', lieuParDefaut });

  it('ôte les journées « sans lieu » de la clôture et du compte rendu, par le même chemin', () => {
    const f = faits(false, { clients: [client('sur_site')] });
    expect(clotureDuMois(f, JUILLET, AUJOURDHUI).journees.sansLieu).toBe(0);
  });

  it('sans défaut, le comportement d’avant : 22 journées sans lieu', () => {
    expect(clotureDuMois(faits(false, { clients: [client(null)] }), JUILLET, AUJOURDHUI).journees.sansLieu).toBe(22);
  });

  it('ne l’applique JAMAIS quand la journée porte déjà un lieu', () => {
    const f = faits(true, { clients: [client('sur_site')] });
    const synthese = journeesDuMois(f, JUILLET);
    expect(synthese.length).toBeGreaterThan(0);
    expect(synthese.every((j) => j.lieu === 'teletravail')).toBe(true);
  });
});
