import { deuxAgences } from '../test/deuxAgences';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dateISO } from '../domain/types';
import { planifier } from '../domain/calculs/planning';
import { VERSION_SCHEMA, entrepriseVide, faitsVides, motifRefusFaits } from './schema';
import { completerFaits, motifRefusExterieur } from './schema.migrations';

/**
 * Validation d'un bloc de faits.
 *
 * Ces contrôles n'avaient pas lieu d'être tant que les faits ne venaient que
 * du navigateur : l'application relisait ce qu'elle avait écrit. Ils
 * deviennent nécessaires dès qu'un bloc arrive d'un compte distant, donc
 * potentiellement d'une AUTRE version de l'application.
 */

describe('acceptation d’un bloc de faits', () => {
  it('accepte ce que l’application produit elle-même', () => {
    expect(motifRefusFaits(faitsVides())).toBeNull();
  });

  it('refuse ce qui n’est pas un objet', () => {
    expect(motifRefusFaits(null)).not.toBeNull();
    expect(motifRefusFaits('des faits')).not.toBeNull();
    expect(motifRefusFaits([])).not.toBeNull();
  });

  it('refuse un bloc sans numéro de schéma', () => {
    const { version: _version, ...sansVersion } = faitsVides();
    expect(motifRefusFaits(sansVersion)).toMatch(/numéro de schéma/i);
  });

  /**
   * Le point dur. Une version ancienne de l'application qui charge un bloc
   * récent en ignore les champs inconnus — puis les EFFACE au premier renvoi
   * sur le compte. Elle détruirait le travail fait sur une version plus
   * récente, depuis un autre appareil, sans que rien ne l'annonce.
   */
  it('refuse un schéma plus récent que celui qu’il sait lire', () => {
    const motif = motifRefusFaits({ ...faitsVides(), version: VERSION_SCHEMA + 1 });
    expect(motif).toMatch(/plus récente/i);
    expect(motif).toContain(String(VERSION_SCHEMA + 1));
  });

  // Un schéma antérieur est légitime : il lui manque les champs ajoutés depuis.
  it('accepte un schéma antérieur', () => {
    expect(motifRefusFaits({ version: 0, clients: [] })).toBeNull();
  });

  it('refuse une liste qui n’en est pas une', () => {
    expect(motifRefusFaits({ ...faitsVides(), recettes: {} })).toMatch(/recettes/);
    expect(motifRefusFaits({ ...faitsVides(), depenses: 'aucune' })).toMatch(/depenses/);
  });

  it('refuse un montant qui n’est pas un nombre fini', () => {
    expect(motifRefusFaits({ ...faitsVides(), reserve: '1000' })).toMatch(/reserve/);
    expect(motifRefusFaits({ ...faitsVides(), soldeInitial: Number.NaN })).toMatch(/soldeInitial/);
  });

  it('refuse une entreprise qui n’est pas un objet', () => {
    expect(motifRefusFaits({ ...faitsVides(), entreprise: 'Moi' })).toMatch(/entreprise/);
  });
});

/**
 * UN BLOC ABÎMÉ ACCEPTÉ NE RESSORT PLUS.
 *
 * Si ces règles sautaient, une sauvegarde portant `"depenses": [null]` serait
 * acceptée, enregistrée, puis ferait tomber Pilote, Argent, Activité et Achats
 * — à chaque ouverture, puisque le bloc est déjà persisté. On ne s'en sortait
 * qu'en vidant le stockage, c'est-à-dire en perdant tout.
 */
describe('refus d’un élément de liste illisible', () => {
  it('refuse un élément nul, nombre ou liste dans une liste d’enregistrements', () => {
    expect(motifRefusFaits({ ...faitsVides(), depenses: [null] })).toMatch(/depenses.*n° 1/);
    expect(motifRefusFaits({ ...faitsVides(), recettes: [{}, 42] })).toMatch(/recettes.*n° 2/);
    expect(motifRefusFaits({ ...faitsVides(), clients: [[]] })).toMatch(/clients/);
  });

  // L'échéancier faisait `faits.echeances.filter` sur un objet : `echeances`
  // n'était pas dans la liste des champs contrôlés.
  it('refuse des échéances qui ne sont pas une liste', () => {
    expect(motifRefusFaits({ ...faitsVides(), echeances: {} })).toMatch(/echeances/);
    expect(motifRefusFaits({ ...faitsVides(), echeances: [null] })).toMatch(/echeances/);
  });

  it('refuse un mois déclaré qui n’est pas une chaîne', () => {
    expect(motifRefusFaits({ ...faitsVides(), periodesDeclarees: [202601] }))
      .toMatch(/periodesDeclarees/);
  });

  it('refuse, au schéma courant, une mission sans entités lisibles', () => {
    const mission = { id: 'm1', clientNom: 'Client démo' };
    expect(motifRefusFaits({ ...faitsVides(), missions: [mission] })).toMatch(/missions/);
    const entiteSansRythmes = { id: 'e1', nom: 'Démo', ajustements: {} };
    expect(motifRefusFaits({ ...faitsVides(), missions: [{ ...mission, entites: [entiteSansRythmes] }] }))
      .toMatch(/missions/);
  });

  // La migration convertit ces formes : les refuser avant elle rejetterait
  // des comptes parfaitement récupérables.
  it('laisse passer les formes anciennes que la migration convertit', () => {
    expect(motifRefusFaits({ version: 1, conges: ['2025-03-03'] })).toBeNull();
    expect(motifRefusFaits({ version: 1, missions: [{ id: 'm1', clientNom: 'Client démo' }] }))
      .toBeNull();
  });

  it('accepte le jeu de démonstration livré', () => {
    const demo: unknown = JSON.parse(readFileSync('public/jeu-de-demonstration.json', 'utf8'));
    expect(motifRefusFaits(demo)).toBeNull();
  });
});

describe('complétion d’un bloc accepté', () => {
  it('comble les listes absentes plutôt que de les laisser indéfinies', () => {
    const faits = completerFaits({ version: 0 });
    expect(faits.clients).toEqual([]);
    expect(faits.recettes).toEqual([]);
    expect(faits.mouvementsBancaires).toEqual([]);
    expect(faits.entreprise).toEqual(entrepriseVide());
  });

  it('conserve ce que le bloc porte', () => {
    const faits = completerFaits({
      version: VERSION_SCHEMA,
      clients: [{ id: 'c1', nom: 'Client de démonstration' }],
      reserve: 3000
    });
    expect(faits.clients).toHaveLength(1);
    expect(faits.reserve).toBe(3000);
  });

  // Les champs manquants viennent d'être comblés : le bloc n'est plus à
  // l'ancien format, et le renvoyer sous son ancien numéro le ferait migrer
  // une seconde fois au prochain chargement.
  it('porte le numéro de schéma de ce code après complétion', () => {
    expect(completerFaits({ version: 0 }).version).toBe(VERSION_SCHEMA);
  });

  it('complète une entreprise partielle sans perdre ses champs', () => {
    const faits = completerFaits({ version: 0, entreprise: { nom: 'Entreprise de démo' } });
    expect(faits.entreprise.nom).toBe('Entreprise de démo');
    expect(faits.entreprise.typeActivite).toBe('BNC');
    expect(faits.entreprise.onboardingFait).toBe(false);
  });
});

/**
 * Migration du schéma 1 vers le schéma 2.
 *
 * Le schéma 1 portait `conges: ['2026-08-10', …]` — de simples chaînes. Tout
 * bloc déjà enregistré, sur le poste comme sur le compte distant, est à ce
 * format. Le laisser passer donnerait des congés dont `date` vaut `undefined`
 * : le calendrier n'afficherait plus rien, le décompte tomberait à zéro, et
 * rien ne le signalerait. Une migration de schéma qu'on oublie ne lève pas
 * d'erreur — elle vide les données en silence.
 */
describe('congés d’un bloc au schéma 1', () => {
  it('convertit les dates nues en journées entières', () => {
    const faits = completerFaits({ version: 1, conges: ['2026-08-10', '2026-08-11'] });
    expect(faits.conges).toEqual([
      { date: '2026-08-10', quotite: 1 },
      { date: '2026-08-11', quotite: 1 }
    ]);
  });

  it('conserve les quotités d’un bloc déjà au schéma 2', () => {
    const faits = completerFaits({
      version: 2, conges: [{ date: '2026-08-10', quotite: 0.5 }]
    });
    expect(faits.conges).toEqual([{ date: '2026-08-10', quotite: 0.5 }]);
  });

  // Une entrée sans date n'est pas un congé : la garder produirait une case
  // de calendrier qui ne correspond à aucun jour.
  it('écarte une entrée sans date exploitable', () => {
    const faits = completerFaits({ version: 2, conges: [{ quotite: 1 }, 42, null] });
    expect(faits.conges).toEqual([]);
  });

  it('retombe sur la journée entière quand la quotité est illisible', () => {
    const faits = completerFaits({
      version: 2, conges: [{ date: '2026-08-10', quotite: 'moitié' }]
    });
    expect(faits.conges).toEqual([{ date: '2026-08-10', quotite: 1 }]);
  });
});

/**
 * Les champs ajoutés À L'INTÉRIEUR des missions au schéma 2.
 *
 * Bug constaté dans un vrai navigateur : `completerFaits` fusionnait les
 * défauts au premier niveau seulement. Une liste `missions` présente écrasait
 * le défaut en bloc, donc `rythmes` restait `undefined`, le planning lisait sa
 * longueur, et l'écran Activité tombait entièrement — pour tout compte
 * enregistré avant le schéma 2, c'est-à-dire tous.
 */
describe('missions d’un bloc au schéma 1', () => {
  const missionV1 = {
    id: 'm1', clientId: null, clientNom: 'Client', description: 'Mission',
    tjm: 500, debut: '2026-01-01', fin: '2026-12-31', statut: 'active'
  };

  it('donne un rythme et des ajustements vides plutôt qu’absents', () => {
    const faits = completerFaits({ version: 1, missions: [missionV1] });
    expect(faits.missions[0]?.entites[0]?.rythmes).toEqual([]);
    expect(faits.missions[0]?.entites[0]?.ajustements).toEqual({});
  });

  it('n’écrase pas un rythme déjà déclaré', () => {
    const faits = completerFaits({
      version: 2,
      missions: [{
        ...missionV1,
        rythmes: [{ debut: '2026-01-01', fin: null, jours: { 1: 1, 2: 1 } }],
        ajustements: { '2026-03-04': 0 }
      }]
    });
    expect(faits.missions[0]?.entites[0]?.rythmes).toHaveLength(1);
    // Zéro est un ajustement légitime — c'est ainsi qu'on retire une journée.
    expect(faits.missions[0]?.entites[0]?.ajustements)
      .toEqual({ '2026-03-04': { quotite: 0 } });
  });

  it('écarte une entrée qui n’est pas un objet', () => {
    const faits = completerFaits({ version: 1, missions: [null, 42, missionV1] });
    expect(faits.missions).toHaveLength(1);
  });

  // Le champ absent de bout en bout : `missions` lui-même peut manquer.
  it('accepte un bloc sans missions du tout', () => {
    expect(completerFaits({ version: 1 }).missions).toEqual([]);
  });
});

/**
 * `sansContrepartie` passe du booléen au motif (schéma 4 → 5).
 *
 * LE PIÈGE : le champ valait `true` ou `false`. Sans conversion, un `false`
 * enregistré hier serait lu comme « différent de null », donc comme un
 * mouvement DÉJÀ classé — tous les mouvements à traiter disparaîtraient de la
 * file, sans que rien ne le signale.
 *
 * Troisième champ imbriqué à migrer, après les congés et les rythmes. La règle
 * est acquise : une migration descend jusqu'où les champs ont bougé.
 */
describe('mouvements bancaires d’un bloc au schéma 4', () => {
  const mv = (sansContrepartie: unknown) => ({
    id: 'mv1', date: '2026-08-05', libelle: 'PRLV', montant: -120,
    rapprocheAvec: null, sansContrepartie
  });

  it('rend un mouvement non classé à la file « à traiter »', () => {
    const faits = completerFaits({ version: 4, mouvementsBancaires: [mv(false)] });
    expect(faits.mouvementsBancaires[0]?.sansContrepartie).toBeNull();
  });

  /**
   * Un `true` d'hier ne disait pas POURQUOI. Il devient « autre » : le
   * requalifier en rémunération inventerait une information que l'ancien
   * format n'a jamais portée.
   */
  it('convertit un ancien « vrai » en motif « autre »', () => {
    const faits = completerFaits({ version: 4, mouvementsBancaires: [mv(true)] });
    expect(faits.mouvementsBancaires[0]?.sansContrepartie).toBe('autre');
  });

  it('conserve un motif déjà au schéma 5', () => {
    const faits = completerFaits({ version: 5, mouvementsBancaires: [mv('remuneration')] });
    expect(faits.mouvementsBancaires[0]?.sansContrepartie).toBe('remuneration');
  });

  it('écarte une valeur illisible plutôt que de la garder', () => {
    const faits = completerFaits({ version: 5, mouvementsBancaires: [mv('salaire')] });
    expect(faits.mouvementsBancaires[0]?.sansContrepartie).toBeNull();
  });
});

/**
 * `payee` devient une DATE de paiement (schéma 5 → 6).
 *
 * Quatrième champ imbriqué à migrer, après les congés, les rythmes et le motif
 * des mouvements. La règle est acquise et se vérifie à chaque fois : une
 * migration descend jusqu'où les champs ont bougé.
 */
describe('échéances d’un bloc au schéma 5', () => {
  const ech = (p: Record<string, unknown>) => ({
    id: 'e1', nature: 'urssaf', montant: 2400, echeanceLe: '2026-07-31', ...p
  });

  /**
   * Retenir la date d'échéance n'est pas une invention pour les seules données
   * qui existent : elles viennent toutes de la reprise des mouvements
   * « Charge », où la date d'échéance a été posée à partir de la date du
   * mouvement — c'est-à-dire du paiement.
   */
  it('convertit un « payée » en date, celle de l’échéance', () => {
    const faits = completerFaits({ version: 5, echeances: [ech({ payee: true })] });
    expect(faits.echeances[0]?.payeeLe).toBe('2026-07-31');
  });

  it('laisse une échéance non payée sans date', () => {
    const faits = completerFaits({ version: 5, echeances: [ech({ payee: false })] });
    expect(faits.echeances[0]?.payeeLe).toBeNull();
  });

  it('comble le montant payé absent', () => {
    const faits = completerFaits({ version: 5, echeances: [ech({ payee: false })] });
    expect(faits.echeances[0]?.montantPaye).toBeNull();
  });

  it('conserve une échéance déjà au schéma 6', () => {
    const faits = completerFaits({
      version: 6,
      echeances: [ech({ payeeLe: '2026-08-05', montantPaye: 2512.4 })]
    });
    expect(faits.echeances[0]?.payeeLe).toBe('2026-08-05');
    expect(faits.echeances[0]?.montantPaye).toBe(2512.4);
  });

  // Une échéance payée dont la date d'échéance est illisible ne peut pas
  // recevoir de date de paiement : mieux vaut « à payer » qu'une date fausse.
  it('n’invente pas de date quand l’échéance n’en a pas', () => {
    const faits = completerFaits({
      version: 5, echeances: [{ id: 'e1', nature: 'urssaf', montant: 2400, payee: true }]
    });
    expect(faits.echeances[0]?.payeeLe).toBeNull();
  });
});

/**
 * v7 → v8 : LES RECETTES PORTENT LEUR DATE D'ENVOI.
 *
 * Émise n'est pas envoyée : le document peut exister, porter son numéro, et
 * dormir dans un dossier. Le champ est nouveau, donc absent partout — et la
 * règle du projet s'applique une fois de plus : une migration descend jusqu'où
 * les champs ont bougé, ce que la fusion de surface de `completerFaits` ne fait
 * pas.
 */
describe('recettes d’un bloc au schéma 7', () => {
  const recette = (o: Record<string, unknown> = {}) => ({
    id: 'r1', clientNom: 'C', libelle: 'l', montant: 1000,
    emiseLe: '2026-06-01', encaisseeLe: null, modeReglement: null,
    numero: '2026-001', ...o
  });

  /**
   * LE POINT QUI COMPTE. `undefined` deviendrait « pas encore envoyée » par
   * accident. On pose `null` explicitement : cela dit la même chose, mais le
   * dit — et une facture d'avant le schéma 8 n'a effectivement aucune date
   * d'envoi enregistrée, quoi qu'il se soit passé dans la vraie vie.
   */
  it('pose null plutôt que de laisser le champ absent', () => {
    const f = completerFaits({ version: 7, recettes: [recette()] });
    expect(f.recettes[0]).toHaveProperty('envoyeeLe');
    expect(f.recettes[0]?.envoyeeLe).toBeNull();
  });

  it('conserve une date d’envoi déjà présente', () => {
    const f = completerFaits({
      version: 8, recettes: [recette({ envoyeeLe: '2026-06-03' })]
    });
    expect(f.recettes[0]?.envoyeeLe).toBe('2026-06-03');
  });

  /** Une valeur d'un autre type ne doit pas circuler comme une date. */
  it('refuse une date d’envoi qui n’en est pas une', () => {
    const f = completerFaits({ version: 8, recettes: [recette({ envoyeeLe: 42 })] });
    expect(f.recettes[0]?.envoyeeLe).toBeNull();
  });

  /** Le champ des relances, arrivé au schéma 7, ne doit pas régresser. */
  it('comble aussi les relances, sans les perdre', () => {
    const f = completerFaits({
      version: 7, recettes: [recette({ relancesLe: ['2026-07-01'] }), recette({ id: 'r2' })]
    });
    expect(f.recettes[0]?.relancesLe).toEqual(['2026-07-01']);
    expect(f.recettes[1]?.relancesLe).toEqual([]);
  });

  /** Le bloc ressort au numéro de schéma de CE code. */
  it('porte la version courante après complétion', () => {
    expect(completerFaits({ version: 7, recettes: [recette()] }).version).toBe(VERSION_SCHEMA);
  });

  /**
   * v8 → v9 : LA TVA DU DOCUMENT.
   *
   * `null` reste `null` et ne devient PAS zéro. Une facture d'avant le schéma 9
   * portait peut-être de la TVA ; la compter pour zéro sous-évaluerait une
   * déclaration — le sens dangereux de l'erreur, celui qui produit un rappel.
   */
  it('laisse la TVA inconnue à null, jamais à zéro', () => {
    const f = completerFaits({ version: 8, recettes: [recette()] });
    expect(f.recettes[0]).toHaveProperty('tvaCollectee');
    expect(f.recettes[0]?.tvaCollectee).toBeNull();
    expect(f.recettes[0]?.tvaCollectee).not.toBe(0);
  });

  it('conserve une TVA déjà enregistrée, y compris à zéro', () => {
    const avec = completerFaits({ version: 9, recettes: [recette({ tvaCollectee: 1000 })] });
    expect(avec.recettes[0]?.tvaCollectee).toBe(1000);

    // Zéro est une valeur JUSTE : une facture émise en franchise ne porte pas
    // de TVA, et ce n'est pas la même chose qu'une TVA inconnue.
    const franchise = completerFaits({ version: 9, recettes: [recette({ tvaCollectee: 0 })] });
    expect(franchise.recettes[0]?.tvaCollectee).toBe(0);
  });
});

/**
 * v27 → v28 : LA PART GARDÉE SE FOND DANS LA RÉSERVE (décision 24).
 *
 * Le champ de premier niveau `partGardeeAuVersement` (schémas 11 à 27) quitte
 * le dossier. Il n'est PAS converti en réserve — un pourcentage du versable
 * n'a pas d'équivalent en euros — mais gardé, en pourcentage, sur
 * l'entreprise, pour que la Trésorerie le dise une fois.
 */
describe('schéma 27 → 28 : la part gardée se fond dans la réserve', () => {
  /*
   * Si ce test sautait, « à te verser » monterait de 10 % au premier
   * chargement chez qui gardait une marge, sans qu'aucune phrase ne le dise :
   * il croirait la garder encore.
   */
  it('une part de 10 % quitte le dossier et reste dite, en pourcentage, sur l’entreprise', () => {
    const f = completerFaits({ version: 27, reserve: 3000, partGardeeAuVersement: 0.1 });
    // Le schéma courant, et non « 28 » : la migration mène au bout de la
    // chaîne, quel que soit le nombre de marches qui suivent.
    expect(f.version).toBe(VERSION_SCHEMA);
    expect(f).not.toHaveProperty('partGardeeAuVersement');
    expect(f.entreprise.partGardeeRetiree).toBe(10);
    // Pas convertie : la réserve est celle que l'utilisateur avait réglée.
    expect(f.reserve).toBe(3000);
  });

  /* Rien n'était gardé : rien n'est à dire, et le bandeau ne s'affiche pas. */
  it('une part de 0 % ne laisse rien à dire', () => {
    const f = completerFaits({ version: 27, partGardeeAuVersement: 0 });
    expect(f).not.toHaveProperty('partGardeeAuVersement');
    expect(f.entreprise.partGardeeRetiree).toBeNull();
  });

  it('un dossier sans part — d’avant le schéma 11 — ne laisse rien à dire, et pas `undefined`', () => {
    const f = completerFaits({ version: 10, reserve: 3000 });
    expect(f.entreprise.partGardeeRetiree).toBeNull();
    expect(faitsVides().entreprise.partGardeeRetiree).toBeNull();
  });

  /* Le curseur s'arrêtait à 80 % : une part au-delà de 1, ou qui n'est pas un
     nombre, vient d'un fichier abîmé, et ne se raconte pas. */
  it('une part illisible ne se raconte pas', () => {
    for (const part of [1.5, -0.1, '0,3', Number.NaN]) {
      expect(completerFaits({ version: 27, partGardeeAuVersement: part }).entreprise.partGardeeRetiree).toBeNull();
    }
  });

  it('un pourcentage à dire venu d’ailleurs est contrôlé', () => {
    const avec = (partGardeeRetiree: unknown) =>
      motifRefusExterieur({ ...faitsVides(), entreprise: { ...entrepriseVide(), partGardeeRetiree } });
    expect(avec(null)).toBeNull();
    expect(avec(10)).toBeNull();
    expect(avec(4000)).toMatch(/partGardeeRetiree/);
    expect(avec('10 %')).toMatch(/partGardeeRetiree/);
  });

});

/**
 * v28 → v29 : LES FACTURES ÉMISES AILLEURS (demandé le 22/11).
 *
 * Le mode d'émission est un champ du profil, comblé par `entrepriseVide()`.
 * La provenance et le mois couvert vivent DANS chaque recette : la fusion de
 * surface ne les atteint pas, et la migration descend jusqu'à elles.
 */
describe('schéma 28 → 29 : les factures émises dans un autre logiciel', () => {
  /*
   * Si ce test sautait, un dossier repris s'ouvrirait avec un mode
   * `undefined` : ni « FREEL » ni « un autre logiciel », l'interrupteur
   * n'aurait aucune position cochée, et le facturier ne saurait pas s'il doit
   * proposer de rédiger ou d'enregistrer.
   */
  it('un dossier au schéma 28 émet avec FREEL — ce qu’il faisait —, et non `undefined`', () => {
    const f = completerFaits({ version: 28, entreprise: { nom: 'Atelier de démonstration' } });
    expect(f.version).toBe(VERSION_SCHEMA);
    expect(f.entreprise.emissionFactures).toBe('freel');
    expect(faitsVides().entreprise.emissionFactures).toBe('freel');
  });

  /*
   * La migration DESCEND dans la liste des recettes. Sans elle, chaque
   * recette reprise porterait `undefined` : le jour où un lecteur écrirait
   * `moisFacture === null` pour reconnaître une facture sans mois dit, toutes
   * les factures d'avant passeraient pour des factures d'un mois inconnu
   * nommé `undefined`.
   */
  it('chaque recette reprise est de FREEL, sans mois couvert dit — pas celui de son émission recopié', () => {
    const f = completerFaits({ version: 28, recettes: [
      { id: 'r1', clientNom: 'Client démo', libelle: 'Prestation', montant: 1000, emiseLe: '2026-09-02',
        encaisseeLe: null, modeReglement: null, numero: '2026-001' }
    ] });
    expect(f.recettes[0]).toMatchObject({ emisePar: 'freel', moisFacture: null });
  });

  it('garde une provenance et un mois déjà dits, et écarte ce qui n’en a pas la forme', () => {
    const recette = (emisePar: unknown, moisFacture: unknown) => ({
      id: 'r1', clientNom: 'Client démo', libelle: 'Prestation', montant: 1000, emiseLe: '2026-09-02',
      encaisseeLe: null, modeReglement: null, numero: 'F-0001', emisePar, moisFacture
    });
    const gardee = completerFaits({ version: 29, recettes: [recette('externe', '2026-08')] });
    expect(gardee.recettes[0]).toMatchObject({ emisePar: 'externe', moisFacture: '2026-08' });
    const ecartee = completerFaits({ version: 29, recettes: [recette('tiime', '2026-13')] });
    expect(ecartee.recettes[0]).toMatchObject({ emisePar: 'freel', moisFacture: null });
  });

  it('un mode, une provenance ou un mois venus d’ailleurs sont contrôlés', () => {
    const avecMode = (emissionFactures: unknown) =>
      motifRefusExterieur({ ...faitsVides(), entreprise: { ...entrepriseVide(), emissionFactures } });
    expect(avecMode('externe')).toBeNull();
    expect(avecMode('tiime')).toMatch(/emissionFactures/);
    const avecRecette = (champs: Record<string, unknown>) => motifRefusExterieur({ ...faitsVides(), recettes: [{
      id: 'r1', clientNom: 'Client démo', libelle: 'Prestation', montant: 1000, emiseLe: '2026-09-02',
      encaisseeLe: null, modeReglement: null, numero: 'F-0001', ...champs
    }] });
    expect(avecRecette({ emisePar: 'externe', moisFacture: '2026-08' })).toBeNull();
    expect(avecRecette({ emisePar: 'externe', moisFacture: null })).toBeNull();
    expect(avecRecette({ emisePar: 'ailleurs' })).toMatch(/recette n° 1/);
    expect(avecRecette({ moisFacture: '08/2026' })).toMatch(/recette n° 1/);
  });

  /* Une version 32 qui chargerait un dossier 33 en effacerait ce qu'elle ne sait pas lire. */
  it('refuse un dossier au schéma postérieur', () => {
    expect(motifRefusFaits({ ...faitsVides(), version: VERSION_SCHEMA + 1 })).toMatch(/schéma [345][0-9]/);
  });
});

/**
 * v14 → v15 : LA DATE DU SOLDE DE DÉPART.
 *
 * Champ de premier niveau comme la part gardée ci-dessus : la fusion de
 * surface suffit à le combler. Le test qui compte est celui du défaut — s'il
 * devenait une date devinée plutôt que `null`, l'application recommencerait à
 * dériver sur un solde dont elle ignore ce qu'il contient déjà, exactement le
 * bug que ce lot corrige.
 */
describe('schéma 14 → 15 : la date du solde de départ', () => {
  it('comble un compte antérieur à `null`, jamais à une date devinée', () => {
    const f = completerFaits({ version: 14, soldeInitial: 20000 });
    expect(f).toHaveProperty('soldeInitialAu');
    expect(f.soldeInitialAu).toBeNull();
  });

  it('conserve une date déjà posée', () => {
    expect(completerFaits({ version: 15, soldeInitialAu: '2026-08-01' }).soldeInitialAu)
      .toBe('2026-08-01');
  });

  it('refuse une valeur qui n’a pas la forme d’une date', () => {
    expect(motifRefusFaits({ ...faitsVides(), soldeInitialAu: 'hier' }))
      .toMatch(/soldeInitialAu/);
    expect(motifRefusFaits({ ...faitsVides(), soldeInitialAu: 20260801 }))
      .toMatch(/soldeInitialAu/);
  });

  // Aucun compte d'avant le schéma 15 ne la porte : la refuser pour absence
  // rejetterait tous les comptes existants.
  it('accepte son absence', () => {
    expect(motifRefusFaits({ version: 14, soldeInitial: 20000 })).toBeNull();
  });

  // `null` est la valeur normale d'un solde jamais daté, pas une erreur.
  it('accepte `null`', () => {
    expect(motifRefusFaits({ ...faitsVides(), soldeInitialAu: null })).toBeNull();
  });
});

/**
 * v11 → v12 : LES TROIS FAITS DU FOYER FISCAL.
 *
 * Le cas est différent des deux précédents, et c'est ce qui rend ces tests
 * nécessaires : les champs sont bien de premier niveau, mais leur VALEUR dort
 * ailleurs — dans `configImpotBrute`, l'objet indexé par année que la reprise
 * du legacy avait conservé sans jamais l'interpréter. La fusion de surface
 * comblerait donc `null` alors que la donnée existe, et l'utilisateur devrait
 * retaper ce qu'il avait déjà saisi.
 */
describe('schéma 11 → 12 : le foyer fiscal', () => {
  it('reprend parts, autres revenus et PER de l’ancienne configuration d’impôt', () => {
    const f = completerFaits({
      version: 11,
      configImpotBrute: { '2025': { parts: 2.5, autresRevenus: 12000, perAnnuel: 3000 } }
    });
    expect(f.partsFiscales).toBe(2.5);
    expect(f.autresRevenusFoyer).toBe(12000);
    expect(f.versementPerDeductible).toBe(3000);
  });

  // L'ancienne structure était indexée PAR ANNÉE. Prendre la première venue
  // ressusciterait une situation de foyer périmée — un divorce, une naissance,
  // et le quotient familial change de valeur.
  it('retient l’année la plus récente quand l’ancienne configuration en porte plusieurs', () => {
    const f = completerFaits({
      version: 11,
      configImpotBrute: {
        '2024': { parts: 1, autresRevenus: 0, perAnnuel: 0 },
        '2026': { parts: 3, autresRevenus: 500, perAnnuel: 0 }
      }
    });
    expect(f.partsFiscales).toBe(3);
    expect(f.autresRevenusFoyer).toBe(500);
  });

  /**
   * `null` N'EST PAS 1.
   *
   * Si ce test sautait et qu'un défaut à une part s'installait, la provision
   * d'impôt s'afficherait comme un résultat complet à quelqu'un qui n'a jamais
   * dit combien il a de parts — et le barème progressif appliqué à un quotient
   * trop petit surestime l'impôt du simple au double.
   */
  it('laisse les trois faits vides quand rien n’est repris', () => {
    const f = completerFaits({ version: 11 });
    expect(f.partsFiscales).toBeNull();
    expect(f.autresRevenusFoyer).toBeNull();
    expect(f.versementPerDeductible).toBeNull();
    expect(faitsVides().partsFiscales).toBeNull();
  });

  // Un zéro de l'ancienne application a été SAISI : le transformer en « non
  // renseigné » ferait refuser un calcul que la donnée permettait.
  it('conserve un zéro repris, qui n’est pas une absence', () => {
    const f = completerFaits({
      version: 11,
      configImpotBrute: { '2025': { parts: 1, autresRevenus: 0, perAnnuel: 0 } }
    });
    expect(f.autresRevenusFoyer).toBe(0);
    expect(f.versementPerDeductible).toBe(0);
  });

  it('ne réécrit pas une valeur déjà corrigée depuis l’écran Config', () => {
    const f = completerFaits({
      version: 12,
      partsFiscales: 2,
      configImpotBrute: { '2025': { parts: 1 } }
    });
    expect(f.partsFiscales).toBe(2);
  });

  it('accepte l’absence des trois champs et refuse une valeur qui n’est pas un nombre', () => {
    expect(motifRefusFaits({ version: 11, reserve: 3000 })).toBeNull();
    expect(motifRefusFaits({ ...faitsVides(), partsFiscales: '2' }))
      .toMatch(/partsFiscales/);
    expect(motifRefusFaits({ ...faitsVides(), autresRevenusFoyer: Number.NaN }))
      .toMatch(/autresRevenusFoyer/);
    expect(motifRefusFaits({ ...faitsVides(), versementPerDeductible: null })).toBeNull();
  });
});

/**
 * L'ÉCHÉANCE CESSE DE SE RECALCULER, ET C'EST TOUT L'OBJET DU SCHÉMA 13.
 *
 * Elle se dérivait à la lecture, en ajoutant le délai du client à la date
 * d'émission. Changer les conditions d'un client réécrivait donc
 * rétroactivement l'échéance de toutes ses factures déjà parties : « cette
 * facture était-elle en retard ? » changeait de réponse, et le compteur de
 * retards avec.
 */
describe('schéma 12 → 13 : conditions de paiement et échéance', () => {
  const bloc = (modifications: Record<string, unknown> = {}) => completerFaits({
    version: 12,
    clients: [{ id: 'c1', nom: 'Client A', delaiPaiementJours: 45 }],
    recettes: [{
      id: 'r1', clientNom: 'Client A', libelle: 'Prestation', montant: 1000,
      emiseLe: '2026-06-12', encaisseeLe: null, modeReglement: null, numero: '2026-001'
    }],
    missions: [{ id: 'm1', clientNom: 'Client A', entites: [] }],
    ...modifications
  });

  /**
   * L'ancien nombre de jours devient une formule « nets », jamais « fin de
   * mois » : c'est exactement ce que le code calculait. Le traduire autrement
   * aurait décalé de plusieurs semaines l'échéance de factures déjà émises,
   * sous couvert de les corriger.
   */
  it('traduit le délai en jours vers une formule « nets »', () => {
    expect(bloc().clients[0]?.delaiPaiement).toBe('net_45');
  });

  it('fige l’échéance de chaque facture déjà émise', () => {
    // 12 juin + 45 jours nets = 27 juillet.
    expect(bloc().recettes[0]?.echeanceLe).toBe('2026-07-27');
  });

  /**
   * Le fait figé l'emporte : une facture qui porte déjà son échéance ne la
   * voit pas recalculée, même si les conditions du client ont changé depuis.
   */
  it('ne touche pas à une échéance déjà portée par la recette', () => {
    const avec = completerFaits({
      version: 13,
      clients: [{ id: 'c1', nom: 'Client A', delaiPaiement: 'reception' }],
      recettes: [{
        id: 'r1', clientNom: 'Client A', libelle: 'P', montant: 1000,
        emiseLe: '2026-06-12', encaisseeLe: null, modeReglement: null,
        numero: '2026-001', echeanceLe: '2026-07-31'
      }]
    });
    expect(avec.recettes[0]?.echeanceLe).toBe('2026-07-31');
  });

  /** Rien n'est encore dû sur un brouillon : pas de date inventée. */
  it('laisse sans échéance une recette non émise', () => {
    const sansEmission = bloc({
      recettes: [{
        id: 'r1', clientNom: 'Client A', libelle: 'P', montant: 1000,
        emiseLe: null, encaisseeLe: null, modeReglement: null, numero: ''
      }]
    });
    expect(sansEmission.recettes[0]?.echeanceLe).toBeNull();
  });

  /**
   * Un bloc venu d'un compte distant peut porter n'importe quoi. `new
   * Date('n importe quoi').toISOString()` LÈVE, et la migration s'exécute au
   * chargement : l'exception emportait l'écran entier, avec pour seule trace
   * un « Invalid time value » sans rapport apparent avec une facture.
   */
  it('ne lève pas sur une date d’émission mal formée', () => {
    const abime = bloc({
      recettes: [{
        id: 'r1', clientNom: 'Client A', libelle: 'P', montant: 1000,
        emiseLe: 'pas une date', encaisseeLe: null, modeReglement: null, numero: ''
      }]
    });
    expect(abime.recettes[0]?.echeanceLe).toBeNull();
  });

  /**
   * Une mission d'avant le schéma 13 n'a pas ses propres conditions : elle
   * hérite de son client, ce qui est le comportement d'alors.
   *
   * Le champ reste ABSENT plutôt que posé à `null` : il est facultatif, et le
   * seul lecteur — la projection — le normalise déjà. Le parcourir au
   * chargement aurait coûté un balayage de la liste à tous les utilisateurs
   * pour une valeur qu'aucun n'a encore saisie.
   */
  it('laisse la mission hériter du client', () => {
    expect(bloc().missions[0]?.delaiPaiement ?? null).toBeNull();
  });

  it('propose « 30 jours fin de mois » à un client sans délai connu', () => {
    const sansDelai = bloc({ clients: [{ id: 'c1', nom: 'Client A' }] });
    expect(sansDelai.clients[0]?.delaiPaiement).toBe('fdm_30');
  });
});

/**
 * L'AJUSTEMENT PASSE DU NOMBRE AU FAIT DE JOURNÉE (SCHÉMA 13 → 14).
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI CE BLOC EXISTE, ET PAS SEULEMENT UNE ASSERTION DE FORME
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `ajustements` valait `Record<date, number>` ; il vaut désormais
 * `Record<date, { quotite, creneaux?, lieu? }>`. Un bloc non converti ne
 * PLANTE PAS : `planifier` lit `pose.quotite` sur un nombre, trouve
 * `undefined`, et la journée retombe sur le prévu du rythme. Le CRA d'un mois
 * entier change en silence — ni erreur, ni écran vide, juste des journées qui
 * redeviennent théoriques. C'est pourquoi le dernier test d'ici ne regarde pas
 * la forme du champ mais ce que le PLANNING en fait : c'est là que le dégât se
 * produirait.
 */
describe('ajustements du schéma 13 au schéma 14', () => {
  /** Un bloc d'avant le schéma 14, avec ses ajustements en nombres nus. */
  const brut = (ajustements: unknown) => ({
    version: 13,
    missions: [{
      id: 'm1', clientId: null, clientNom: 'Client', description: 'Mission',
      tjm: 500, debut: '2026-01-01', fin: null, statut: 'active',
      entites: [{
        id: 'm1-co1', nom: 'Client', couleur: '', adresse: '', contact: '',
        email: '', telephone: '',
        rythmes: [{
          du: '2026-01-01', au: '2026-12-31',
          parJour: { lun: 1, mar: 1, mer: 1, jeu: 1, ven: 1 }, tjm: 500
        }],
        ajustements
      }]
    }]
  });

  const pose = (ajustements: unknown) =>
    completerFaits(brut(ajustements)).missions[0]?.entites[0]?.ajustements ?? {};

  /**
   * LE PIÈGE DE L'INVARIANT N°5, ET IL EST ICI.
   *
   * `entitesDuSchema3` étale le client opérationnel tel quel avant de le
   * compléter. L'étalement recopie `ajustements` — donc des NOMBRES — et une
   * fusion de surface ne les convertit pas : le champ EXISTE, donc il passe, et
   * il passe faux. La conversion doit descendre APRÈS l'étalement, jusque dans
   * l'élément de liste où le champ a bougé.
   */
  it('convertit les ajustements portés par un client opérationnel', () => {
    expect(pose({ '2026-09-14': 0, '2026-09-15': 0.5 })).toEqual({
      '2026-09-14': { quotite: 0 },
      '2026-09-15': { quotite: 0.5 }
    });
  });

  /**
   * L'autre branche : jusqu'au schéma 3, c'est la MISSION qui portait ses
   * ajustements. Les deux chemins mènent au même champ, et corriger l'un sans
   * l'autre laisse la moitié des comptes non convertis.
   */
  it('convertit aussi les ajustements portés par la mission elle-même', () => {
    const faits = completerFaits({
      version: 2,
      missions: [{
        id: 'm1', clientId: null, clientNom: 'Client', description: 'Mission',
        tjm: 500, debut: '2026-01-01', fin: null, statut: 'active',
        ajustements: { '2026-09-14': 0.5 }
      }]
    });
    expect(faits.missions[0]?.entites[0]?.ajustements)
      .toEqual({ '2026-09-14': { quotite: 0.5 } });
  });

  /**
   * NI CRÉNEAU NI LIEU : ON NE LES INVENTE PAS.
   *
   * Une journée d'avant ce schéma ne dit pas si elle a été travaillée le matin,
   * et une quotité de 0,5 ne permet pas de le déduire. Poser « matin » par
   * défaut remplirait le plan de charge de demi-journées que personne n'a
   * saisies — et elles seraient indiscernables des vraies.
   */
  it('n’invente ni créneau ni lieu sur une journée qui n’en dit rien', () => {
    const converti = pose({ '2026-09-15': 0.5 })['2026-09-15'];
    expect(converti?.creneaux).toBeUndefined();
    expect(converti?.lieu).toBeUndefined();
  });

  /** Un bloc déjà au schéma 14 traverse sans être reconverti. */
  it('laisse passer un ajustement déjà au nouveau format', () => {
    expect(pose({ '2026-09-15': { quotite: 0.5, creneaux: ['matin'], lieu: 'sur_site' } }))
      .toEqual({ '2026-09-15': { quotite: 0.5, creneaux: ['matin'], lieu: 'sur_site' } });
  });

  /**
   * Un bloc distant mal formé ne doit pas faire tomber le planning : une entrée
   * sans quotité lisible est ÉCARTÉE plutôt que gardée à `undefined`, ce qui
   * ferait exactement le dégât décrit en tête de bloc.
   */
  it('écarte une entrée dont la quotité n’est pas lisible', () => {
    expect(pose({ '2026-09-14': { lieu: 'sur_site' }, '2026-09-15': 'oui' })).toEqual({});
  });

  /**
   * LA PREUVE PAR LE PLANNING.
   *
   * Le seul test qui échouerait vraiment si la conversion était retirée : la
   * journée du 14 est ajustée à zéro, et sans conversion `planifier` lirait
   * `quotite` sur le nombre `0`, trouverait `undefined`, et rendrait le 1 du
   * rythme. Une assertion de forme, elle, resterait verte tant que le champ
   * existe.
   */
  it('rend une journée effacée, et non le jour du rythme', () => {
    const entite = completerFaits(brut({ '2026-09-14': 0 })).missions[0]?.entites[0];
    const [jour] = planifier([dateISO('2026-09-14')], {
      rythmes: entite?.rythmes ?? [],
      ajustements: entite?.ajustements ?? {},
      feries: new Set<string>(),
      conges: {}
    });
    expect(jour?.prevu).toBe(1);
    expect(jour?.retenu).toBe(0);
    expect(jour?.ajuste).toBe(true);
  });
});

/* ─────────────────────────────────────────────────────────────────────────
   Le jeu de démonstration est un document du schéma COURANT
   ───────────────────────────────────────────────────────────────────────── */

/**
 * POURQUOI CE TEST EXISTE.
 *
 * Le jeu de démonstration se déclarait schéma 13 alors que le schéma courant
 * était 16. Rien ne cassait : `completerFaits` comblait les champs manquants
 * au chargement. Mais l'un d'eux — `soldeInitialAu` — ne PEUT PAS se combler,
 * et c'est délibéré : aucune date n'est devinable pour un solde de départ (voir
 * la migration v14 → v15). Il était donc comblé à `null`, l'application
 * s'abstenait de dériver, et la démonstration ignorait en silence ses sept
 * recettes et ses neuf dépenses. Toutes les captures montraient un solde faux,
 * et il a fallu que le panneau de composition (lot J3) le dise en toutes
 * lettres pour que quelqu'un le voie.
 *
 * Le test tient la propriété qui l'empêche de recommencer : le jeu doit être
 * un document COMPLET du schéma courant, pas un document ancien qu'une
 * migration rattrape. Toute migration future le fera donc échouer, ce qui est
 * exactement le moment où il faut regarder ce qu'elle ne peut pas deviner.
 */
/**
 * v16 → v17 : LES PHRASES DE TÂCHES DU CRA.
 *
 * Champ de premier niveau et LISTE : la fusion de surface suffit — mais c'est
 * une lecture du code, et la règle du projet veut une preuve. Sans ces tests,
 * un compte de schéma 16 arriverait avec `notesCra` à `undefined`, et le
 * premier `faits.notesCra.filter(...)` du générateur lèverait au chargement,
 * loin de sa cause.
 */
describe('schéma 16 → 17 : les phrases de tâches du CRA', () => {
  it('comble un compte de schéma 16 avec une liste vide, et non `undefined`', () => {
    const f = completerFaits({ version: 16, soldeInitial: 0 });
    expect(f.notesCra).toEqual([]);
    expect(f.notesCra).not.toBeUndefined();
  });

  it('conserve les notes déjà enregistrées', () => {
    const note = { semaine: '2026-06-01', clientFacture: 'Client A', destinataire: 'Client A', texte: 'Recette' };
    expect(completerFaits({ version: 17, notesCra: [note] }).notesCra).toEqual([note]);
  });

  // Aucun compte d'avant le schéma 17 ne porte la clé : la refuser pour
  // absence rejetterait tous les comptes existants.
  it('accepte son absence', () => {
    expect(motifRefusFaits({ version: 16, soldeInitial: 0 })).toBeNull();
  });

  it('refuse une valeur qui n’est pas une liste', () => {
    expect(motifRefusFaits({ ...faitsVides(), notesCra: { '2026-06-01': 'Recette' } }))
      .toMatch(/notesCra/);
  });
});

/* Une note rangée sous le seul client final ne se retrouverait plus : le
   document la chercherait sous son agence. */
describe('schéma 45 → 46 : à qui s’adresse un compte rendu', () => {
  const v45 = (reste: Record<string, unknown>) => {
    const { envoisCra: _absent, ...avant } = deuxAgences();
    return { ...avant, version: 45, ...reste };
  };
  const note = (destinataire: string) => ({ semaine: '2026-06-01', destinataire, texte: 'Recette' });

  it('range chaque note sous l’agence de son client final, sous les deux quand il y en a deux', () => {
    const f = completerFaits(v45({ notesCra: [note('Client Final Démo'), note('Studio Exemple'), note('Société Démo'), note('Parti'), note('')] }));
    expect(f.notesCra.map((n) => [n.clientFacture, n.destinataire])).toEqual([
      ['Agence Démo', 'Client Final Démo'],
      ['Agence Démo', 'Studio Exemple'], ['Régie Démo', 'Studio Exemple'],
      ['Société Démo', 'Société Démo'], ['Parti', 'Parti'], ['', '']
    ]);
    expect(f.notesCra.every((n) => n.texte === 'Recette')).toBe(true);
    expect(f.envoisCra).toEqual([]);
  });

  it('garde les dates d’un compte rendu déjà envoyé', () => {
    const f = completerFaits(v45({ suiviCra: [{ mois: '2026-06', destinataire: 'Client Final Démo', envoyeLe: '2026-07-01', valideLe: null, archiveLe: null }] }));
    expect(f.suiviCra).toEqual([{ mois: '2026-06', clientFacture: 'Agence Démo', destinataire: 'Client Final Démo', envoyeLe: '2026-07-01', valideLe: null, archiveLe: null }]);
  });

  it('refuse un choix d’envoi illisible', () => {
    const envoi = { clientFacture: 'A', destinataire: '', chaqueMois: true };
    expect(motifRefusExterieur({ ...faitsVides(), envoisCra: [envoi] })).toBeNull();
    expect(motifRefusExterieur({ ...faitsVides(), envoisCra: [{ ...envoi, chaqueMois: 'oui' }] })).not.toBeNull();
    expect(motifRefusExterieur({ ...faitsVides(), notesCra: [{ semaine: '2026-06-01', destinataire: 'A', texte: '' }] })).not.toBeNull();
  });
});

describe('le jeu de démonstration', () => {
  const brutDemo = JSON.parse(
    readFileSync(new URL('../../public/jeu-de-demonstration.json', import.meta.url), 'utf8')
  ) as Record<string, unknown>;

  it('se déclare au schéma courant', () => {
    expect(brutDemo['version']).toBe(VERSION_SCHEMA);
  });

  /** Rien à combler : `completerFaits` doit le rendre à l'identique. */
  it('ne laisse aucun champ à combler par une migration', () => {
    expect(JSON.parse(JSON.stringify(completerFaits(brutDemo)))).toEqual(brutDemo);
  });

  /**
   * LE CHAMP QUI NE SE DEVINE PAS, ET DONT TOUT LE RESTE DÉPEND.
   *
   * Sans date, `soldeDerive` s'abstient : le solde affiché n'est plus que le
   * montant saisi et les mouvements du relevé, et quatre mois de faits
   * n'atteignent jamais le compte. Une date la veille du premier fait est ce
   * que la migration d'un vrai dossier pose elle-même (`veilleDuPremierFait`).
   */
  it('date son solde de départ avant son premier fait', () => {
    expect(brutDemo['soldeInitialAu']).toBe('2026-03-30');
  });
});

/**
 * v17 → v18 : la situation du foyer, pour la décote. Comblée à `null` — et
 * jamais à `false`, qui dirait « seul » d'un foyer dont on ne sait rien.
 */
describe('schéma 17 → 18 : la situation du foyer', () => {
  it('un compte de schéma 17 reçoit une imposition commune nulle, et non `undefined`', () => {
    const f = completerFaits({ version: 17, soldeInitial: 0 });
    expect(f.impositionCommune).toBeNull();
  });

  it('accepte son absence, vrai, faux ou nul', () => {
    expect(motifRefusFaits({ version: 17, soldeInitial: 0 })).toBeNull();
    for (const v of [true, false, null]) {
      expect(motifRefusFaits({ ...faitsVides(), impositionCommune: v })).toBeNull();
    }
  });

  it('refuse une valeur qui n’est pas un booléen', () => {
    expect(motifRefusFaits({ ...faitsVides(), impositionCommune: 'marié' }))
      .toMatch(/impositionCommune/);
  });
});

/**
 * v18 → v19 : le prénom, pour la salutation. Comblé à la chaîne vide : un
 * `undefined` s'afficherait « Bonjour undefined ».
 */
describe('schéma 18 → 19 : le prénom', () => {
  it('un compte de schéma 18 reçoit un prénom vide, et non `undefined`', () => {
    const f = completerFaits({ version: 18, entreprise: { nom: 'Atelier' } });
    expect(f.entreprise.prenom).toBe('');
    expect(f.entreprise.nom).toBe('Atelier');
  });
});


/**
 * LES LIGNES D'UNE FACTURE (schéma 20).
 *
 * Un champ apparu dans un ÉLÉMENT de liste : la fusion de surface ne
 * l'atteint pas. Une recette de schéma 19 doit en ressortir avec `null` —
 * « détail non conservé » —, jamais `undefined`, jamais une ligne fabriquée
 * depuis son total.
 */
describe('schéma 19 → 20 : les lignes des factures', () => {
  const recette19 = {
    id: 'r1', clientNom: 'Client démo', libelle: 'Mission', montant: 1000,
    emiseLe: '2026-05-02', encaisseeLe: null, modeReglement: null, numero: '2026-001'
  };

  it('une recette de schéma 19 reçoit des lignes nulles, et non `undefined`', () => {
    const f = completerFaits({ version: 19, recettes: [recette19] });
    expect(f.recettes[0]).toHaveProperty('lignes', null);
  });

  it('accepte au schéma courant des lignes lisibles, et les garde', () => {
    const ligne = { designation: 'Atelier', quantite: 3, prixUnitaireHt: 480, tauxTva: 0 };
    const bloc = { ...faitsVides(), recettes: [{ ...recette19, lignes: [ligne] }] };
    expect(motifRefusFaits(bloc)).toBeNull();
  });

  /** Un prix qui n'est pas un nombre ferait lever la réédition — et le facturier — à chaque ouverture. */
  it('refuse au schéma courant une ligne illisible', () => {
    const bloc = {
      ...faitsVides(),
      recettes: [{ ...recette19, lignes: [{ designation: 'Atelier', quantite: 3, prixUnitaireHt: '480', tauxTva: 0 }] }]
    };
    expect(motifRefusFaits(bloc)).toMatch(/recettes/);
  });
});

/**
 * LA DATE DE DÉCLARATION ET L'OPÉRATION IGNORÉE (schéma 21).
 *
 * Deux champs apparus dans des ÉLÉMENTS de liste. Une période cochée avant le
 * schéma 21 ressort avec une date `null` — inconnue —, jamais avec la date
 * limite ni le jour de la migration : une date inventée ne se distinguerait
 * plus d'une vraie, et un retard réel se lirait « à l'heure ». Un mouvement
 * bancaire ressort `ignoree: false` : le geste n'existait pas.
 */
describe('schéma 20 → 21 : la déclaration datée, l’opération ignorée', () => {
  /* Le mois nu traverse aussi le schéma 25 : il en sort déclaration URSSAF. */
  it('une période déclarée de schéma 20 devient une période à date inconnue', () => {
    const f = completerFaits({ version: 20, periodesDeclarees: ['2026-05', '2026-04'] });
    expect(f.periodesDeclarees).toEqual([
      { nature: 'urssaf', periode: '2026-04', declareeLe: null },
      { nature: 'urssaf', periode: '2026-05', declareeLe: null }
    ]);
  });

  /** Un mois présent deux fois serait compté déclaré deux fois — et une fois annulé, encore déclaré. */
  it('un mois en double ne fait qu’une période, et garde la date connue', () => {
    const f = completerFaits({
      version: 20,
      periodesDeclarees: ['2026-05', { mois: '2026-05', declareeLe: '2026-06-12' }]
    });
    expect(f.periodesDeclarees).toEqual([{ nature: 'urssaf', periode: '2026-05', declareeLe: '2026-06-12' }]);
  });

  it('un mouvement de schéma 20 reçoit `ignoree: false`, et non `undefined`', () => {
    const mvt = {
      id: 'm1', date: '2026-05-02', libelle: 'VIR DEMO', montant: -50,
      rapprocheAvec: null, sansContrepartie: null
    };
    const f = completerFaits({ version: 20, mouvementsBancaires: [mvt] });
    expect(f.mouvementsBancaires[0]).toHaveProperty('ignoree', false);
  });

  /** Plus rien ne convertit au schéma courant : un mois nu y serait une période sans mois. */
  it('refuse au schéma courant une période déclarée réduite à un mois nu', () => {
    expect(motifRefusFaits({ ...faitsVides(), periodesDeclarees: ['2026-05'] }))
      .toMatch(/periodesDeclarees/);
    expect(motifRefusFaits({
      ...faitsVides(), periodesDeclarees: [{ nature: 'urssaf', periode: '2026-05', declareeLe: null }]
    })).toBeNull();
  });
});

/**
 * LA PLATEFORME AGRÉÉE ET L'OPTION DÉBITS (schéma 22).
 *
 * Deux champs du profil, comblés à la lecture : `null` — non renseignée — et
 * `false` — pas d'option. Un fichier hostile n'a pas à pouvoir faire lever les
 * Réglages avec une plateforme qui n'est pas un objet.
 */
describe('schéma 21 → 22 : plateforme agréée, option débits', () => {
  it('un compte de schéma 21 reçoit une plateforme nulle et pas d’option', () => {
    const f = completerFaits({ version: 21, entreprise: { nom: 'Atelier' } });
    expect(f.entreprise.plateformeAgreee).toBeNull();
    expect(f.entreprise.optionTvaDebits).toBe(false);
  });

  it('accepte une plateforme lisible, refuse une plateforme illisible', () => {
    const avec = (plateformeAgreee: unknown, optionTvaDebits: unknown = false) =>
      motifRefusFaits({ ...faitsVides(), entreprise: { ...entrepriseVide(), plateformeAgreee, optionTvaDebits } });
    expect(avec({ nom: 'Plateforme démo', depuis: '2026-09-01' })).toBeNull();
    expect(avec(null)).toBeNull();
    expect(avec('Plateforme démo')).toMatch(/plateformeAgreee/);
    expect(avec({ nom: 'Plateforme démo', depuis: 'hier' })).toMatch(/plateformeAgreee/);
    expect(avec(null, 'oui')).toMatch(/optionTvaDebits/);
  });

  /* Schéma 38 (lot 73) : l'émission électronique. Une date illisible ferait
     dire « faite » à une obligation que rien ne date. */
  it('accepte le jour de l’émission électronique, ou son absence ; refuse une date illisible', () => {
    const avec = (emetDepuis: unknown) =>
      motifRefusFaits({ ...faitsVides(), entreprise: { ...entrepriseVide(), plateformeAgreee: { nom: 'Plateforme démo', depuis: null, emetDepuis } } });
    expect(avec('2027-08-20')).toBeNull();
    expect(avec(null)).toBeNull();
    expect(avec(undefined)).toBeNull();
    expect(avec('en septembre')).toMatch(/plateformeAgreee/);
  });
});

/** Schéma 23 : le motif « impot ». Une version antérieure le lirait comme un « autre » et provisionnerait l'impôt deux fois. */
describe('schéma 22 → 23 : le motif « mis de côté pour l’impôt »', () => {
  it('un compte de schéma 39 reçoit une liste de règles vide, et non `undefined` (schéma 40)', () => {
    const { reglesClassement: _absente, ...avant } = faitsVides();
    expect(completerFaits({ ...avant, version: 39 }).reglesClassement).toEqual([]);
  });

  it('un motif « impot » devient une part d’impôt entière, à l’année de sa date (schéma 39)', () => {
    const mv = { id: 'm1', date: '2026-05-02', libelle: 'VIR DEMO', montant: -50, rapprocheAvec: null, sansContrepartie: 'impot' };
    expect(completerFaits({ version: 20, mouvementsBancaires: [mv] }).mouvementsBancaires[0])
      .toMatchObject({ sansContrepartie: 'remuneration', impot: { montant: 50, exercice: 2026 } });
  });

  it('un dossier d’un schéma postérieur est refusé', () => {
    expect(motifRefusFaits({ ...faitsVides(), version: VERSION_SCHEMA + 1 })).not.toBeNull();
    // 53 depuis le solde lu sur la banque (lot 126) ; 52 depuis les écarts de paiement dits normaux (lot 123) ; 51 depuis le démarrage guidé (lot 121) ; 50 depuis le foyer par année (lot 119) ; 49 depuis les avis d’impôt (lot 116) ; 48 depuis la commune du siège (lot 115) ; 47 depuis les regroupements du relevé et les dépenses qui reviennent (lot 111) ; 46 depuis les destinataires des comptes rendus (lot 108) ; 45 depuis « TVA non due » (lot 107) ; 44 depuis le projet immobilier enregistré (lot 99) ; 43 depuis les missions d’une facture (lot 95) ; 42 depuis le billet de transport (lot 102) ; 41 depuis la régularisation dite d’un paiement URSSAF (lot 89) ; 40 depuis les règles de classement (lot 84) ; 39 depuis la part d’impôt d’un virement (lot 83) ; 38 depuis l’émission électronique (lot 73) ; 37 depuis la trace des corrections d’une facture (lot 71) ; 36 depuis la TVA à ta charge et le lien des paiements de TVA (lot 69 bis) ; 35 depuis pensions, réductions et crédits d'impôt (lot fiscal) ; 34 depuis les jours de repos de l'année (lot 52 quater) ; 33 depuis le lien vers une facture rangée ailleurs (lot 40 ter) ; 32, les comptes bancaires (lot 39) ; 31, le lieu par défaut du client et le suivi des CRA (lot 37). L'attente
    // suit le numéro, elle ne le fige pas — ce test dit qu'un saut se voit.
    expect(VERSION_SCHEMA).toBe(54);
  });

  /* Un dossier 34 n'a ni pensions, ni réductions, ni crédits : « pas renseigné », jamais zéro. */
  it('schéma 34 → 35 : pensions, réductions et crédits comblés à « non renseigné »', () => {
    const f = completerFaits({ version: 34 });
    expect([f.pensionsAlimentaires, f.reductionsImpot, f.creditsImpot]).toEqual([null, null, null]);
    expect(motifRefusFaits({ ...faitsVides(), creditsImpot: 'beaucoup' })).toMatch(/creditsImpot/);
    expect(motifRefusFaits({ ...faitsVides(), reductionsImpot: 500 })).toBeNull();
  });

  /* Un dossier 33 n'a pas de repos : comblé à cinq semaines, jamais à zéro —
     zéro ferait viser chaque jour ouvré de l'année et baisser le TJM plancher. */
  it('schéma 33 → 34 : les jours de repos se comblent à 25', () => {
    expect(completerFaits({ version: 33 }).joursDeReposParAn).toBe(25);
    expect(completerFaits({ version: 33, joursDeReposParAn: 30 }).joursDeReposParAn).toBe(30);
    expect(motifRefusFaits({ ...faitsVides(), joursDeReposParAn: -1 })).toMatch(/joursDeReposParAn/);
    expect(motifRefusFaits({ ...faitsVides(), joursDeReposParAn: 'cinq' })).toMatch(/joursDeReposParAn/);
    expect(motifRefusFaits({ ...faitsVides(), joursDeReposParAn: 30 })).toBeNull();
  });
});

/**
 * Schéma 24 (lot 31, décision 14) : la facturation par client.
 *
 * `facturerA` vit dans une PLAGE, dans un client opérationnel, dans une
 * mission : trois listes sous la surface. Une migration qui s'arrêterait à la
 * mission laisserait `undefined` là où le brouillon par payeur lit `null` — le
 * piège de l'invariant n° 5, rencontré déjà sur les ajustements et les congés.
 */
describe('schéma 23 → 24 : la facturation par client', () => {
  const missionDuSchema23 = () => ({
    id: 'mis-fictive', clientId: null, clientNom: 'Agence fictive', description: 'Mission',
    tjm: 400, debut: '2026-01-01', fin: '2026-12-31', statut: 'active',
    entites: [{
      id: 'co-1', nom: 'Client final fictif', couleur: '', adresse: '', contact: '',
      email: '', telephone: '', ajustements: {},
      rythmes: [
        { du: '2026-01-01', au: '2026-06-30', parJour: { lun: 1 }, tjm: null },
        { du: '2026-07-01', au: '2026-12-31', parJour: { mar: 1 }, tjm: null }
      ]
    }]
  });

  it('descend jusque dans chaque plage, et y pose le payeur de la mission', () => {
    const faits = completerFaits({ version: 23, missions: [missionDuSchema23()] });
    const [mission] = faits.missions;
    expect(mission?.facturation).toBe('commune');
    expect(mission?.entites[0]?.rythmes.map((r) => r.facturerA)).toEqual([null, null]);
    expect(faits.version).toBe(VERSION_SCHEMA);
  });

  it('garde un payeur et un mode déjà posés', () => {
    const m = missionDuSchema23();
    const avecPayeur = {
      ...m, facturation: 'par_client',
      entites: [{ ...m.entites[0], rythmes: [{ ...m.entites[0]!.rythmes[0], facturerA: 'Client direct fictif' }] }]
    };
    const [mission] = completerFaits({ version: 24, missions: [avecPayeur] }).missions;
    expect(mission?.facturation).toBe('par_client');
    expect(mission?.entites[0]?.rythmes[0]?.facturerA).toBe('Client direct fictif');
  });

  it('refuse, au schéma courant, un mode de facturation inconnu', () => {
    const m = { ...missionDuSchema23(), facturation: 'au_hasard' };
    expect(motifRefusFaits({ ...faitsVides(), missions: [m] })).toMatch(/missions/);
  });

  it('refuse, au schéma courant, un payeur qui n’est pas un nom', () => {
    const m = missionDuSchema23();
    const payeurNombre = {
      ...m, entites: [{ ...m.entites[0], rythmes: [{ ...m.entites[0]!.rythmes[0], facturerA: 42 }] }]
    };
    expect(motifRefusFaits({ ...faitsVides(), missions: [payeurNombre] })).toMatch(/missions/);
  });

  it('refuse, au schéma courant, une plage sans bornes lisibles', () => {
    const m = missionDuSchema23();
    const sansFin = {
      ...m, entites: [{ ...m.entites[0], rythmes: [{ ...m.entites[0]!.rythmes[0], au: null }] }]
    };
    expect(motifRefusFaits({ ...faitsVides(), missions: [sansFin] })).toMatch(/missions/);
  });

  it('accepte au schéma courant un mode et un payeur absents, nuls ou nommés', () => {
    const m = missionDuSchema23();
    expect(motifRefusFaits({ ...faitsVides(), missions: [m] })).toBeNull();
    const nomme = {
      ...m, facturation: 'par_client',
      entites: [{ ...m.entites[0], rythmes: [{ ...m.entites[0]!.rythmes[0], facturerA: null }, { ...m.entites[0]!.rythmes[1], facturerA: 'Client direct fictif' }] }]
    };
    expect(motifRefusFaits({ ...faitsVides(), missions: [nomme] })).toBeNull();
  });

});

/**
 * Schéma 25 (lot 53) : la déclaration généralisée, le lien d'un appel à sa
 * période, les faits de TVA, les pièces à fournir.
 *
 * La période déclarée et le lien vivent dans des ÉLÉMENTS de liste : la
 * fusion de surface les laisserait passer faux. Et le lien doit redonner
 * EXACTEMENT ce que l'ancienne règle montrait — sinon un « payée le » affiché
 * hier disparaît à la mise à jour, sans un mot.
 */
describe('schéma 24 → 25 : déclarations, appels liés, TVA, pièces', () => {
  const appel = (id: string, echeanceLe: string, autres: Record<string, unknown> = {}) => ({
    id, nature: 'urssaf', montant: 900, echeanceLe, payeeLe: null, montantPaye: null, ...autres
  });
  const trimestriel = { nom: 'Atelier', urssafPeriodicite: 'trimestriel' };

  it('une période déclarée de schéma 24 devient une déclaration URSSAF, au mois, sa date gardée', () => {
    const f = completerFaits({
      version: 24, periodesDeclarees: [{ mois: '2026-05', declareeLe: '2026-06-28' }, { mois: '2026-04', declareeLe: null }]
    });
    expect(f.periodesDeclarees).toEqual([
      { nature: 'urssaf', periode: '2026-04', declareeLe: null },
      { nature: 'urssaf', periode: '2026-05', declareeLe: '2026-06-28' }
    ]);
  });

  /* Une nature qu'aucune version n'écrit ne serait jamais relue : elle ne
     ferait que voyager d'un appareil à l'autre. */
  it('écarte une nature inconnue, et ne garde qu’une fois une déclaration en double', () => {
    const f = completerFaits({
      version: 24,
      periodesDeclarees: [
        { nature: 'tva_imaginaire', periode: '2026-05', declareeLe: null },
        { nature: 'des', periode: '2026-05', declareeLe: null },
        { nature: 'des', periode: '2026-05', declareeLe: '2026-06-10' }
      ]
    });
    expect(f.periodesDeclarees).toEqual([{ nature: 'des', periode: '2026-05', declareeLe: '2026-06-10' }]);
  });

  /**
   * L'ancienne règle, appliquée une fois et écrite. Le T4 2026 se déclarait
   * jusqu'au dimanche 31 janvier 2027 : reportée au jour ouvré, sa limite
   * passe en février, et un rapprochement par le mois aurait laissé l'appel
   * du 31 janvier sans période. Le lien, lui, ne bouge pas.
   */
  it('rattache chaque appel URSSAF à la période que l’ancienne règle lui donnait', () => {
    const t = completerFaits({
      version: 24, entreprise: trimestriel,
      echeances: [appel('t4', '2027-01-31'), appel('t1', '2026-04-30'), appel('mai', '2026-05-05')]
    }).echeances;
    expect(t.map((e) => e.periode)).toEqual(['2026-T4', '2026-T1', null]);
    const m = completerFaits({ version: 24, echeances: [appel('juin', '2026-06-01'), appel('jan', '2027-01-15')] }).echeances;
    expect(m.map((e) => e.periode)).toEqual(['2026-05', '2026-12']);
  });

  /* `null` est un choix — un appel saisi à la main, qui ne règle aucune
     période. Le relire ne doit pas le rattacher par l'ancienne règle. */
  it('ne rattache pas de nouveau un appel déjà lié, ni un appel volontairement sans période', () => {
    const f = completerFaits({
      version: 25, entreprise: trimestriel,
      echeances: [appel('lie', '2026-07-31', { periode: '2026-T1' }), appel('libre', '2026-07-31', { periode: null })]
    });
    expect(f.echeances.map((e) => e.periode)).toEqual(['2026-T1', null]);
  });

  it('ne donne aucune période à une échéance d’une autre nature', () => {
    const f = completerFaits({ version: 24, echeances: [{ ...appel('cfe', '2026-12-15'), nature: 'cfe' }] });
    expect(f.echeances[0]).not.toHaveProperty('periode');
  });

  /* Le nom de l'exploitant n'est pas deviné depuis l'enseigne : vide, il se
     demande. Le régime simplifié est celui d'un micro-entrepreneur qui
     devient redevable ; un réel normal ne se suppose pas. */
  it('un compte de schéma 24 reçoit le régime simplifié, aucune option, un nom vide, aucune pièce', () => {
    const f = completerFaits({ version: 24, entreprise: { nom: 'Atelier de démonstration' } });
    expect(f.entreprise).toMatchObject({ regimeTva: 'simplifie', ca3Mensuelle: false, nomExploitant: '' });
    expect(f.pieces).toEqual([]);
  });

  it('refuse, au schéma courant, une période déclarée d’avant le schéma 25', () => {
    expect(motifRefusFaits({ ...faitsVides(), periodesDeclarees: [{ mois: '2026-05', declareeLe: null }] }))
      .toMatch(/periodesDeclarees/);
  });

  it('refuse, au schéma courant, une pièce qui n’est pas un enregistrement', () => {
    expect(motifRefusFaits({ ...faitsVides(), pieces: ['vigilance'] })).toMatch(/pieces/);
    expect(motifRefusFaits({ ...faitsVides(), pieces: {} })).toMatch(/pieces/);
  });
});

/**
 * v25 → v26 : la caisse de retraite et l'histoire de l'option VL. La caisse
 * est comblée à `ssi`, ce que valait tout dossier d'avant : un `undefined`
 * ferait servir à un affilié SSI le barème d'aucune caisse — et l'application
 * refuserait chaque cotisation.
 */
describe('schéma 25 → 26 : la caisse de retraite, l’histoire de l’option VL', () => {
  it('un compte de schéma 25 reçoit la caisse SSI, et non `undefined`', () => {
    const f = completerFaits({ version: 25, entreprise: { nom: 'Atelier de démonstration', typeActivite: 'BNC' } });
    expect(f.version).toBe(VERSION_SCHEMA);
    expect(f.entreprise.caisseRetraite).toBe('ssi');
  });

  /* L'histoire de l'option : vide, l'option du jour vaut depuis toujours —
     ce que disait le booléen seul. Un `undefined` ferait lever chaque écran
     qui calcule un impôt. */
  it('un compte de schéma 25 reçoit une histoire de l’option vide, son option intacte', () => {
    const f = completerFaits({ version: 25, entreprise: { versementLiberatoire: true } });
    expect(f.entreprise.historiqueVl).toEqual([]);
    expect(f.entreprise.versementLiberatoire).toBe(true);
  });

  it('garde la Cipav d’un compte qui l’a choisie', () => {
    const f = completerFaits({ ...faitsVides(), entreprise: { ...faitsVides().entreprise, caisseRetraite: 'cipav' } });
    expect(f.entreprise.caisseRetraite).toBe('cipav');
  });

  /** Une version qui chargerait un dossier plus récent en effacerait ce qu'elle ne sait pas lire.
      Il disait « 28 » au schéma 27 ; le numéro suit la version (lots 48, 49). */
  it('refuse un dossier d’un schéma postérieur', () => {
    expect(motifRefusFaits({ ...faitsVides(), version: VERSION_SCHEMA + 1 })).toMatch(new RegExp(`schéma ${VERSION_SCHEMA + 1}`));
  });
});

/**
 * v26 → v27 : le carnet de commandes. Quatre champs DANS chaque mission — la
 * fusion de surface ne les atteint pas. Laissés `undefined`, ils se liraient
 * « absents » par chance, jusqu'au jour où quelqu'un écrirait
 * `joursCommandes === null` pour reconnaître une mission sans volume : chaque
 * mission migrée deviendrait alors une commande de `undefined` jours.
 */
describe('schéma 26 → 27 : le carnet de commandes, dans chaque mission', () => {
  const missionDuSchema26 = (id: string) => ({
    id, clientId: null, clientNom: 'Client Démo', description: 'Mission', tjm: 500,
    debut: '2026-01-05', fin: '2026-06-30', statut: 'active', facturation: 'commune',
    entites: [{ id: `${id}-co1`, nom: '', couleur: '', adresse: '', contact: '', email: '', telephone: '', rythmes: [], ajustements: {} }]
  });

  it('la migration descend dans la liste : chaque mission reçoit les quatre champs à `null`', () => {
    const f = completerFaits({ version: 26, missions: [missionDuSchema26('m1'), missionDuSchema26('m2')] });
    expect(f.version).toBe(VERSION_SCHEMA);
    for (const m of f.missions) {
      expect(m).toMatchObject({ joursCommandes: null, preavisFinJours: null, reconduction: null, probabilite: null });
    }
  });

  /* Un zéro dirait autre chose que l'absence : zéro jour commandé solderait
     la mission, un préavis de zéro n'annoncerait jamais sa fin. */
  it('garde un volume, un préavis, une reconduction et une probabilité déjà saisis — demi-journée comprise', () => {
    const f = completerFaits({ version: 26, missions: [{
      ...missionDuSchema26('m1'), joursCommandes: 12.5, preavisFinJours: 30,
      reconduction: { dureeMois: 3 }, probabilite: 40
    }] });
    expect(f.missions[0]).toMatchObject({
      joursCommandes: 12.5, preavisFinJours: 30, reconduction: { dureeMois: 3 }, probabilite: 40
    });
  });

  it('ramène à l’absence une valeur hors de forme, jamais à un nombre deviné', () => {
    const f = completerFaits({ version: 26, missions: [{
      ...missionDuSchema26('m1'), joursCommandes: 'soixante', preavisFinJours: -5,
      reconduction: { dureeMois: 0 }, probabilite: null
    }] });
    expect(f.missions[0]).toMatchObject({
      joursCommandes: null, preavisFinJours: null, reconduction: null, probabilite: null
    });
  });
});

describe('schéma 30 → 31 : le lieu par défaut du client, le suivi des comptes rendus', () => {
  const clientDuSchema30 = (id: string, extra: Record<string, unknown> = {}) => ({
    id, nom: `Client ${id}`, adresse: '', siret: '', email: '', delaiPaiement: 'net_30',
    pays: 'FR', tvaIntracom: '', ...extra
  });

  it('la migration descend dans la liste : chaque client reçoit `lieuParDefaut: null`', () => {
    const f = completerFaits({ version: 30, clients: [clientDuSchema30('a'), clientDuSchema30('b')] });
    expect(f.version).toBe(VERSION_SCHEMA);
    expect(f.clients).toHaveLength(2);
    for (const c of f.clients) expect(c.lieuParDefaut).toBeNull();
    expect(f.suiviCra).toEqual([]);
  });

  it('garde un lieu déjà posé, et ramène un lieu illisible à l’absence — jamais à un lieu deviné', () => {
    const f = completerFaits({
      version: 30,
      clients: [clientDuSchema30('a', { lieuParDefaut: 'sur_site' }), clientDuSchema30('b', { lieuParDefaut: 'bureau' })]
    });
    expect(f.clients.map((c) => c.lieuParDefaut)).toEqual(['sur_site', null]);
  });

  it('un lieu hors liste ou une date de suivi illisible sont refusés à l’entrée', () => {
    const ok = { ...faitsVides(), clients: [clientDuSchema30('a', { lieuParDefaut: 'teletravail' })] };
    expect(motifRefusExterieur(ok)).toBeNull();
    expect(motifRefusExterieur({ ...ok, clients: [clientDuSchema30('a', { lieuParDefaut: 'lune' })] })).toMatch(/lieu par défaut/);
    const suivi = { mois: '2026-06', clientFacture: 'X', destinataire: 'X', envoyeLe: null, valideLe: null, archiveLe: null };
    expect(motifRefusExterieur({ ...ok, suiviCra: [suivi] })).toBeNull();
    expect(motifRefusExterieur({ ...ok, suiviCra: [{ ...suivi, valideLe: 'hier' }] })).toMatch(/suivi du compte rendu/);
    expect(motifRefusExterieur({ ...ok, suiviCra: [{ ...suivi, mois: '2026-13' }] })).toMatch(/suivi du compte rendu/);
  });

  it('refuse, au schéma courant, un dossier postérieur', () => {
    expect(motifRefusFaits({ ...faitsVides(), version: VERSION_SCHEMA + 1 })).not.toBeNull();
  });
});

describe('schéma 31 → 32 : les comptes bancaires', () => {
  const mouvementDuSchema31 = (id: string) => ({
    id, date: '2026-07-15', libelle: 'PRLV DEMO', montant: -9.99,
    rapprocheAvec: null, sansContrepartie: null, ignoree: false
  });
  const depenseDuSchema31 = (id: string) => ({
    id, libelle: 'Abonnement', fournisseur: 'Démo', provenance: 'france', montantTtc: 12,
    tauxTva: 0.2, payeeLe: '2026-07-15', justificatifId: null, rapprochement: 'en_attente'
  });

  it('la migration descend dans les listes : chaque opération et chaque dépense reçoit `compteId: null`', () => {
    const f = completerFaits({
      version: 31, mouvementsBancaires: [mouvementDuSchema31('m1'), mouvementDuSchema31('m2')],
      depenses: [depenseDuSchema31('d1'), depenseDuSchema31('d2')]
    });
    expect(f.version).toBe(VERSION_SCHEMA);
    expect(f.comptes).toEqual([]);
    for (const m of f.mouvementsBancaires) expect(m.compteId).toBeNull();
    for (const d of f.depenses) expect(d.compteId).toBeNull();
  });

  it('garde un compte déjà posé, et ramène une valeur illisible à « non précisé »', () => {
    const f = completerFaits({
      version: 32,
      comptes: [{ id: 'a', libelle: 'Compte pro démo' }],
      mouvementsBancaires: [{ ...mouvementDuSchema31('m1'), compteId: 'a' }, { ...mouvementDuSchema31('m2'), compteId: 42 }],
      depenses: [{ ...depenseDuSchema31('d1'), compteId: 'a' }]
    });
    expect(f.mouvementsBancaires.map((m) => m.compteId)).toEqual(['a', null]);
    expect(f.depenses[0]?.compteId).toBe('a');
  });

  it('écarte un compte sans identifiant ou sans libellé, et garde le premier d’un identifiant en double', () => {
    const f = completerFaits({
      version: 32,
      comptes: [{ id: 'a', libelle: 'Premier' }, { id: 'a', libelle: 'Doublon' }, { id: '', libelle: 'Sans id' }, { id: 'b', libelle: '  ' }, null]
    });
    expect(f.comptes).toEqual([{ id: 'a', libelle: 'Premier' }]);
  });

  it('refuse à l’entrée un compte en double, illisible, ou une ligne qui en désigne un qui n’existe pas', () => {
    const ok = { ...faitsVides(), comptes: [{ id: 'a', libelle: 'Compte pro démo' }],
      mouvementsBancaires: [{ ...mouvementDuSchema31('m1'), compteId: 'a' }] };
    expect(motifRefusExterieur(ok)).toBeNull();
    expect(motifRefusExterieur({ ...ok, comptes: [...ok.comptes, { id: 'a', libelle: 'Autre' }] })).toMatch(/compte n° 2/);
    expect(motifRefusExterieur({ ...ok, comptes: [{ id: 'a', libelle: '' }] })).toMatch(/compte n° 1/);
    // Les bornes de la saisie valent aussi pour un fichier (lot 40 quater).
    expect(motifRefusExterieur({ ...ok, comptes: [{ id: 'a', libelle: 'x'.repeat(41) }] })).toMatch(/compte n° 1/);
    expect(motifRefusExterieur({ ...ok, comptes: [{ id: 'a', libelle: 'Compte\u0007pro' }] })).toMatch(/compte n° 1/);
    expect(motifRefusExterieur({ ...ok, mouvementsBancaires: [{ ...mouvementDuSchema31('m1'), compteId: 'fantome' }] }))
      .toMatch(/opération n° 1 désigne un compte qui n’existe pas/);
    expect(motifRefusExterieur({ ...ok, depenses: [{ ...depenseDuSchema31('d1'), compteId: 'fantome' }] }))
      .toMatch(/dépense n° 1 désigne un compte qui n’existe pas/);
  });

  // « Autre » dirait qu'on a regardé : une dépense sans catégorie reste « non classée » (`null`).
  it('la catégorie : absente ou illisible, elle devient « non classée » ; connue, elle se garde', () => {
    const f = completerFaits({
      version: 32,
      depenses: [
        depenseDuSchema31('d1'),
        { ...depenseDuSchema31('d2'), categorie: 'Logiciels' },
        { ...depenseDuSchema31('d3'), categorie: 'Autre' },
        { ...depenseDuSchema31('d4'), categorie: 7 }
      ]
    });
    expect(f.depenses.map((d) => d.categorie)).toEqual([null, 'Logiciels', null, null]);
  });

  it('refuse à l’entrée une catégorie hors liste', () => {
    const ok = { ...faitsVides(), depenses: [{ ...depenseDuSchema31('d1'), categorie: 'Télécom' }] };
    expect(motifRefusExterieur(ok)).toBeNull();
    expect(motifRefusExterieur({ ...ok, depenses: [{ ...depenseDuSchema31('d1'), categorie: 'Autre' }] }))
      .toMatch(/catégorie de la dépense n° 1/);
  });

  it('refuse, au schéma courant, un dossier postérieur', () => {
    expect(motifRefusFaits({ ...faitsVides(), version: VERSION_SCHEMA + 1 })).not.toBeNull();
  });
});

/**
 * SCHÉMA 43 : LES MISSIONS D'UNE FACTURE (lot 95). Facultatif : une facture
 * d'avant ne les dit pas, et l'écran les déduit. Une valeur qui n'est pas une
 * liste de textes ferait tomber l'écran Factures à l'ouverture.
 */
describe('schéma 43 : les missions que la facture couvre', () => {
  const avec = (missionIds?: unknown) => ({
    ...faitsVides(),
    recettes: [{
      id: 'r1', clientNom: 'Client Démo', libelle: 'l', montant: 1000, emiseLe: '2026-07-31',
      encaisseeLe: null, modeReglement: null, numero: '1', ...(missionIds === undefined ? {} : { missionIds })
    }]
  });

  it('accepte une facture qui ne les dit pas, et une liste d’identifiants', () => {
    expect(motifRefusExterieur(avec())).toBeNull();
    expect(motifRefusExterieur(avec(null))).toBeNull();
    expect(motifRefusExterieur(avec(['m1', 'm2']))).toBeNull();
  });

  it('refuse ce qui n’est pas une liste de textes', () => {
    expect(motifRefusExterieur(avec('m1'))).toMatch(/missions de la recette n° 1/);
    expect(motifRefusExterieur(avec([{ id: 'm1' }]))).toMatch(/missions de la recette n° 1/);
  });
});
