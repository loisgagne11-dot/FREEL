import { describe, expect, it } from 'vitest';
import { FOYER_SANS_ALLEGEMENT } from '../test/foyer';
import { dateISO, euros, mois, ratio } from '../domain/types';
import type { Depense } from '../domain/calculs/depenses';
import { type Echeance, voletConstate } from '../domain/calculs/provisions';
import { type Obligation, duSaisi, obligationsATraiter } from '../domain/calculs/obligations';
import { type Faits, type Recette, faitsVides } from './schema';
import { casesDeTva, obligationsEntre } from './selecteurs.obligations';
import { aTraiter } from './selecteurs.aTraiter';

const recette = (id: string, encaisseeLe: string, montant: number, m: Partial<Recette> = {}): Recette => ({
  id, clientNom: 'Client démo', libelle: 'Prestation', montant: euros(montant),
  emiseLe: dateISO(encaisseeLe), encaisseeLe: dateISO(encaisseeLe), modeReglement: 'virement', numero: id, ...m
});

const depenseUe = (id: string, payeeLe: string, montantTtc: number): Depense => ({
  id, libelle: 'Logiciel', fournisseur: 'Éditeur démo', provenance: 'ue', montantTtc: euros(montantTtc),
  tauxTva: ratio(0), payeeLe: dateISO(payeeLe), justificatifId: 'p', rapprochement: 'sans_banque'
});

const echeance = (id: string, m: Partial<Echeance>): Echeance => ({
  id, nature: 'urssaf', montant: euros(100), echeanceLe: dateISO('2026-07-31'), payeeLe: null, montantPaye: null, ...m
});

function faits(m: Partial<Faits> = {}, entreprise: Partial<Faits['entreprise']> = {}): Faits {
  return {
    ...faitsVides(),
    ...m,
    entreprise: { ...faitsVides().entreprise, debutActivite: dateISO('2025-01-01'), ...entreprise }
  };
}

const toutes = (f: Faits, jour: string, du = '2025-01-01', au = '2028-12-31') =>
  obligationsEntre(f, dateISO(du), dateISO(au), dateISO(jour));
const parId = (f: Faits, jour: string, id: string) => toutes(f, jour).find((o) => o.id === id);
const valeurDe = (o: Obligation | undefined, etape: 'declaration' | 'paiement' | 'formalite' = 'declaration') => {
  const l = o?.[etape]?.limite;
  return l === undefined ? undefined : l.statut === 'refuse' ? l.motif : l.valeur;
};
const a9h = (j: string) => new Date(`${j}T09:00:00`);

/**
 * LES PÉRIODES URSSAF, LUES SUR LES OBLIGATIONS.
 *
 * Ces règles vivaient dans la requête « à traiter » ; elle lit désormais les
 * obligations, comme l'écran : une période close et non déclarée est à
 * faire jusqu'à sa limite reportée, en retard le lendemain.
 */
describe('périodes URSSAF à déclarer', () => {
  const mensuel = faits({ recettes: [recette('r', '2026-06-15', 1000)] }, { debutActivite: dateISO('2026-06-01') });
  const sujet = (f: Faits, jour: string) => aTraiter(f, a9h(jour)).find((s) => s.id === 'periodes-a-declarer');

  it('réclame une période échue où des recettes ont été encaissées, « avant le … »', () => {
    expect(sujet(mensuel, '2026-07-28')?.gravite).toBe('a_faire');
    expect(parId(mensuel, '2026-07-28', 'urssaf-2026-06')?.declaration?.etat).toBe('a_faire');
  });

  it('passe en retard le lendemain de la date limite', () => {
    expect(sujet(mensuel, '2026-08-01')?.gravite).toBe('retard');
  });

  /* Le dimanche 31 mai 2026 se reporte au lundi 1er juin : ce jour-là, avril
     se déclare encore. Le dire en retard ferait déclarer dans l'urgence ce qui
     ne l'est pas. */
  it('ne dit pas en retard, le lundi du report, une période dont la limite tombait un dimanche', () => {
    const avril = faits({ recettes: [recette('r', '2026-04-15', 1000)] }, { debutActivite: dateISO('2026-04-01') });
    expect(sujet(avril, '2026-06-01')?.gravite).toBe('a_faire');
    expect(valeurDe(parId(avril, '2026-06-01', 'urssaf-2026-04'))).toBe('2026-06-01');
  });

  // Réclamer la déclaration du mois courant serait un faux positif quotidien.
  it('ne réclame pas la période en cours, à venir', () => {
    const juillet = faits({ recettes: [recette('r', '2026-07-10', 1000)] }, { debutActivite: dateISO('2026-07-01') });
    expect(sujet(juillet, '2026-07-28')).toBeUndefined();
    expect(parId(juillet, '2026-07-28', 'urssaf-2026-07')?.declaration?.etat).toBe('a_venir');
  });

  it('cesse de réclamer une période déclarée', () => {
    const declare = { ...mensuel, periodesDeclarees: [{ nature: 'urssaf' as const, periode: '2026-06', declareeLe: null }] };
    expect(sujet(declare, '2026-07-28')).toBeUndefined();
  });

  // La déclaration à zéro est due : son oubli est sanctionné mécaniquement.
  it('réclame les périodes sans recette depuis le début d’activité, une chose à faire chacune', () => {
    const vide = faits({}, { debutActivite: dateISO('2026-04-01') });
    expect(sujet(vide, '2026-07-28')?.nombre).toBe(3);
  });

  it('en trimestriel, ne réclame que les trimestres entièrement clos', () => {
    const trimestriel = faits(
      { recettes: [recette('a', '2026-02-15', 1000), recette('b', '2026-07-05', 1000)] },
      { debutActivite: dateISO('2026-01-01'), urssafPeriodicite: 'trimestriel' }
    );
    // T1 déclaré : seul le T2, clos, reste ; le T3 est en cours.
    const f = {
      ...trimestriel,
      periodesDeclarees: ['2026-01', '2026-02', '2026-03'].map((m) => ({ nature: 'urssaf' as const, periode: m, declareeLe: null }))
    };
    expect(sujet(f, '2026-07-28')?.nombre).toBe(1);
  });

  /*
   * JAMAIS « PAYÉE » PARCE QUE « DÉCLARÉE ».
   *
   * Le prélèvement est un fait distinct de la déclaration : une période
   * déclarée dont l'appel n'est pas payé n'est pas payée — elle est en cours
   * (29/11 ; « à faire » jusque-là) ; déclarée sans appel — à zéro, ou
   * reprise d'avant le geste unique —, rien ne dit un paiement, ni dans un
   * sens ni dans l'autre.
   */
  it('ne déduit jamais le paiement de la déclaration', () => {
    const declaree = {
      ...mensuel,
      periodesDeclarees: [{ nature: 'urssaf' as const, periode: '2026-06', declareeLe: dateISO('2026-07-20') }]
    };
    const avecAppel = { ...declaree, echeances: [echeance('appel', { periode: '2026-06', montant: euros(256) })] };
    const o = parId(avecAppel, '2026-07-28', 'urssaf-2026-06');
    expect(o?.declaration?.etat).toBe('fait');
    expect(o?.declaration?.avance).toBe(11);
    expect(o?.paiement?.etat).toBe('en_cours');
    expect(o?.montant?.statut === 'publie' ? o.montant.valeur : null).toBe(256);
    expect(parId(declaree, '2026-07-28', 'urssaf-2026-06')?.paiement).toBeUndefined();
  });

  // Décision du propriétaire du 17/11 : la date officielle, puis « tolérée ».
  it('dit la date officielle d’août 2026 à côté de la limite tolérée', () => {
    const aout = faits({ recettes: [recette('r', '2026-08-10', 1000)] }, { debutActivite: dateISO('2026-08-01') });
    const o = parId(aout, '2026-10-15', 'urssaf-2026-08');
    expect(valeurDe(o)).toBe('2026-10-31');
    expect(o?.declaration?.etat).toBe('a_faire');
    expect(o?.detail).toMatch(/Limite officielle le 30 septembre, tolérée jusqu’au 31 octobre/);
  });
});

/**
 * DÉCLARÉE, UNE OBLIGATION QUI SE PRÉLÈVE EST EN COURS (demande du 29/11).
 *
 * L'URSSAF et la TVA se prélèvent sur l'ordre que la déclaration donne.
 * Laissée « à faire », une période déclarée dont on attend le débit restait
 * au titre d'Obligations, au rail et dans « À faire » du Pilote jusqu'au jour
 * du prélèvement — un geste réclamé qui n'existait plus.
 */
describe('un prélèvement déclaré, pas encore passé', () => {
  const juin = faits({ recettes: [recette('r', '2026-06-15', 1000)] }, { debutActivite: dateISO('2026-06-01') });
  const declaree = {
    ...juin,
    periodesDeclarees: [{ nature: 'urssaf' as const, periode: '2026-06', declareeLe: dateISO('2026-07-10') }],
    echeances: [echeance('appel', { periode: '2026-06', montant: euros(256) })]
  };
  const sujet = (f: Faits, jour: string) => aTraiter(f, a9h(jour)).find((s) => s.id === 'echeance-urssaf-2026-06');

  it('est en cours jusqu’au jour du prélèvement, et ne compte pas à traiter — ni au titre, ni au Pilote', () => {
    const o = parId(declaree, '2026-07-20', 'urssaf-2026-06');
    expect(o?.paiement?.etat).toBe('en_cours');
    expect(parId(declaree, '2026-07-31', 'urssaf-2026-06')?.paiement?.etat).toBe('en_cours');
    expect(obligationsATraiter(toutes(declaree, '2026-07-20'), dateISO('2026-07-20')).map((x) => x.id))
      .not.toContain('urssaf-2026-06');
    expect(sujet(declaree, '2026-07-20')).toBeUndefined();
    expect(aTraiter(declaree, a9h('2026-07-20')).filter((s) => s.ecran === 'obligations' && s.gravite !== 'information'))
      .toEqual([]);
  });

  it('est à pointer le lendemain du prélèvement, jamais en retard', () => {
    expect(parId(declaree, '2026-08-01', 'urssaf-2026-06')?.paiement?.etat).toBe('a_pointer');
    expect(sujet(declaree, '2026-08-01')).toBeUndefined();
  });

  // L'argent n'est pas parti : le dû le garde, au centime du volet 1, tant
  // que le paiement n'est pas noté.
  it('reste dans le dû tant que le paiement n’est pas noté', () => {
    expect(duSaisi(toutes(declaree, '2026-07-20'))).toBe(256);
    expect(duSaisi(toutes(declaree, '2026-07-20'))).toBe(voletConstate(declaree.echeances));
  });

  // Saisi à la main avant la déclaration, l'appel n'a reçu aucun ordre : il se
  // paie de la main de l'utilisateur, à faire puis en retard, comme avant.
  it('laisse à faire un appel saisi sans déclaration, et une régularisation', () => {
    const nonDeclaree = { ...juin, echeances: [echeance('appel', { periode: '2026-06', montant: euros(256) })] };
    expect(parId(nonDeclaree, '2026-07-20', 'urssaf-2026-06')?.paiement?.etat).toBe('a_faire');
    expect(parId(nonDeclaree, '2026-08-01', 'urssaf-2026-06')?.paiement?.etat).toBe('en_retard');
    const regularisation = { ...declaree, echeances: [echeance('regul', { montant: euros(80), echeanceLe: dateISO('2026-07-31') })] };
    expect(parId(regularisation, '2026-07-20', 'saisie-regul')?.paiement?.etat).toBe('a_faire');
  });

  // Une CA3 déposée a donné l'ordre de télérèglement : en cours, l'échéance de
  // TVA saisie ou non. Novembre 2026 : une limite postérieure au jour où
  // l'application a su noter une CA3 (sinon « non suivie »).
  it('vaut pour une CA3 déposée, avec ou sans échéance saisie', () => {
    const redevable = faits(
      { recettes: [recette('a', '2026-11-10', 1000, { tvaCollectee: euros(200) })] },
      { tvaDepuis: mois('2025-01'), nomExploitant: 'Durand', codePostal: '33000', regimeTva: 'reel_normal' }
    );
    const deposee = { ...redevable, periodesDeclarees: [{ nature: 'ca3' as const, periode: '2026-11', declareeLe: dateISO('2026-12-10') }] };
    expect(valeurDe(parId(redevable, '2026-12-10', 'ca3-2026-11'), 'paiement')).toBe('2026-12-16');
    expect(parId(redevable, '2026-12-10', 'ca3-2026-11')?.paiement?.etat).toBe('a_faire');
    expect(parId(deposee, '2026-12-10', 'ca3-2026-11')?.paiement?.etat).toBe('en_cours');
    expect(parId(deposee, '2026-12-17', 'ca3-2026-11')?.paiement?.etat).toBe('a_pointer');
    const saisie = { ...deposee, echeances: [echeance('tva', { nature: 'tva', montant: euros(200), echeanceLe: dateISO('2026-12-16') })] };
    const o = parId(saisie, '2026-12-10', 'ca3-2026-11');
    expect(o?.saisies.map((e) => e.id)).toEqual(['tva']);
    expect(o?.paiement?.etat).toBe('en_cours');
    expect(obligationsATraiter(toutes(saisie, '2026-12-10'), dateISO('2026-12-10')).map((x) => x.id)).not.toContain('ca3-2026-11');
  });
});

/**
 * UNE OBLIGATION N'APPARAÎT QU'UNE FOIS — clé de fusion par nature.
 */
describe('fusion du prévu et du saisi', () => {
  const ancienne = faits({ recettes: [recette('r', '2024-05-01', 40000)] }, { debutActivite: dateISO('2020-01-01') });

  it('ne fait qu’une ligne de la CFE prévue et de l’avis saisi', () => {
    const f = { ...ancienne, echeances: [echeance('avis', { nature: 'cfe', montant: euros(296), echeanceLe: dateISO('2026-12-15') })] };
    const cfe = toutes(f, '2026-11-20', '2026-01-01', '2026-12-31').filter((o) => o.dossier === 'cfe');
    expect(cfe.map((o) => o.id)).toEqual(['cfe-paiement-2026']);
    expect(cfe[0]?.saisies.map((e) => e.id)).toEqual(['avis']);
    expect(cfe[0]?.montant?.statut).toBe('publie');
  });

  it('ne fait qu’une ligne de la TVA autoliquidée calculée et de son paiement saisi', () => {
    const f = faits({
      depenses: [depenseUe('logiciel', '2026-06-03', 145)],
      echeances: [echeance('tva-juillet', { nature: 'tva', montant: euros(29), echeanceLe: dateISO('2026-07-16') })]
    }, { nomExploitant: 'Durand', codePostal: '33000' });
    const tva = toutes(f, '2026-11-20', '2026-06-01', '2026-08-31').filter((o) => o.dossier === 'tva');
    expect(tva.map((o) => o.id)).toEqual(['ca3-2026-06']);
    expect(tva[0]?.saisies.map((e) => e.id)).toEqual(['tva-juillet']);
  });

  /* « Échéances reçues » montre ce qui est PARTI du compte quand il diffère
     de l'appel — une majoration, une régularisation : c'est l'écart qui
     explique un solde qui ne tombe pas juste. La ligne d'obligation aussi. */
  it('montre ce qui est parti du compte, écart compris, plutôt que l’appel', () => {
    const f = { ...ancienne, echeances: [echeance('avis', {
      nature: 'cfe', montant: euros(296), montantPaye: euros(311), payeeLe: dateISO('2026-12-14'), echeanceLe: dateISO('2026-12-15')
    })] };
    const cfe = parId(f, '2026-12-20', 'cfe-paiement-2026');
    expect(cfe?.montant?.statut === 'refuse' ? null : cfe?.montant?.valeur).toBe(311);
    expect(cfe?.paiement?.etat).toBe('fait');
  });

  it('rattache un appel URSSAF à sa période par son lien, et à aucune autre', () => {
    const f = faits(
      { recettes: [recette('a', '2026-04-10', 1000), recette('b', '2026-05-10', 1000)],
        echeances: [echeance('appel-avril', { periode: '2026-04', echeanceLe: dateISO('2026-06-01') })] },
      { debutActivite: dateISO('2026-04-01') }
    );
    const urssaf = toutes(f, '2026-06-10').filter((o) => o.dossier === 'urssaf');
    expect(urssaf.find((o) => o.id === 'urssaf-2026-04')?.saisies.map((e) => e.id)).toEqual(['appel-avril']);
    expect(urssaf.find((o) => o.id === 'urssaf-2026-05')?.saisies).toEqual([]);
    expect(urssaf.filter((o) => o.saisies.length > 0)).toHaveLength(1);
  });
});

/**
 * UNE OBLIGATION PRÉVUE N'ENTRE JAMAIS DANS LE DÛ.
 *
 * Sur un compte qui a des périodes à déclarer (estimées), une CFE prévue et
 * un solde d'impôt estimé, le dû que portent les obligations vaut le volet 1
 * des provisions — les échéances saisies non payées — au centime.
 */
describe('le dû des obligations', () => {
  it('vaut le volet 1, et rien des obligations prévues', () => {
    const f = faits(
      {
        recettes: [recette('r', '2024-05-01', 40000), recette('s', '2026-09-10', 5000)],
        echeances: [
          echeance('payee', { payeeLe: dateISO('2026-07-30'), montantPaye: euros(100), periode: '2026-06' }),
          echeance('impayee', { nature: 'cfp', montant: euros(12), echeanceLe: dateISO('2026-11-30') })
        ]
      },
      { debutActivite: dateISO('2020-01-01') }
    );
    const obligations = toutes(f, '2026-11-20');
    expect(obligations.some((o) => o.saisies.length === 0 && o.montant !== null)).toBe(true);
    expect(duSaisi(obligations)).toBe(voletConstate(f.echeances));
  });
});

/**
 * UN PRÉLÈVEMENT S'OUVRE LE LENDEMAIN DE SON JOUR.
 *
 * Ouvert au préavis, le solde d'impôt prélevé faisait dire au titre « rien à
 * faire avant le 1ᵉʳ septembre » alors qu'il ne se pointe qu'après le 15.
 */
describe('le solde d’impôt prélevé', () => {
  it('s’ouvre le lendemain de son prélèvement, le jour où il devient à pointer', () => {
    const f = faits(
      { recettes: [recette('r', '2025-05-01', 40000)], ...FOYER_SANS_ALLEGEMENT, partsFiscales: 1, autresRevenusFoyer: euros(0) },
      { debutActivite: dateISO('2020-01-01'), versementLiberatoire: false }
    );
    const soldes = toutes(f, '2026-06-10').filter((o) => o.libelle.startsWith('Impôt sur le revenu, solde'));
    expect(soldes.length).toBeGreaterThan(0);
    for (const o of soldes) {
      const l = o.paiement?.limite;
      if (l === undefined || l.statut === 'refuse') throw new Error('limite attendue');
      const lendemain = new Date(`${l.valeur}T12:00:00Z`);
      lendemain.setUTCDate(lendemain.getUTCDate() + 1);
      expect(o.paiement?.ouverture).toBe(lendemain.toISOString().slice(0, 10));
    }
  });
});

/**
 * LA TVA D'UN REDEVABLE — CA12 ET ACOMPTES EN 2026, CA3 ENSUITE.
 */
describe('TVA d’un redevable', () => {
  const redevable = (m: Partial<Faits['entreprise']> = {}, recettes: readonly Recette[] = []) => faits(
    { recettes: [...recettes] },
    { tvaDepuis: mois('2025-01'), nomExploitant: 'Durand', codePostal: '33000', ...m }
  );
  const avecTva = (id: string, le: string, ht: number) => recette(id, le, ht, { tvaCollectee: euros(ht * 0.2) });

  it('dépose sa dernière CA12 au 4 mai 2027 au régime simplifié', () => {
    const o = parId(redevable({}, [avecTva('a', '2026-03-10', 1000)]), '2026-11-20', 'ca12-2026');
    expect(valeurDe(o)).toBe('2027-05-04');
    expect(o?.declaration?.etat).toBe('a_venir');
    expect(o?.paiement).toBeDefined();
  });

  /* Acomptes de juillet et de décembre quand la TVA de l'année précédente
     dépasse 1 000 € — aucun en dessous : l'annoncer ferait provisionner deux
     fois la même TVA. */
  it('appelle les acomptes de 2026 quand la TVA de 2025 dépassait 1 000 €, pas en dessous', () => {
    const ids = (f: Faits) => toutes(f, '2026-11-20').filter((o) => o.id.startsWith('tva-acompte')).map((o) => o.id);
    expect(ids(redevable({}, [avecTva('a', '2025-03-10', 6000)]))).toEqual(['tva-acompte-2026-07', 'tva-acompte-2026-12']);
    expect(ids(redevable({}, [avecTva('a', '2025-03-10', 4000)]))).toEqual([]);
    // Aucun en 2027 : le régime n'existe plus.
    expect(ids(redevable({}, [avecTva('a', '2026-03-10', 9000)])).some((id) => id.includes('2027'))).toBe(false);
  });

  /* Lot 67 : la borne de l'article 287, 3 du CGI — dispense quand la taxe de
     l'an passé est INFÉRIEURE à 1 000 € ; à 1 000 € tout rond, les acomptes
     sont dus. Et leur montant : 55 % en juillet, 40 % en décembre. */
  it('appelle les acomptes dès 1 000 € tout rond, pas à 999 €, et dit leur part', () => {
    const acomptes = (f: Faits) => toutes(f, '2026-11-20').filter((o) => o.id.startsWith('tva-acompte'));
    expect(acomptes(redevable({}, [recette('a', '2025-03-10', 5000, { tvaCollectee: euros(1000) })]))).toHaveLength(2);
    expect(acomptes(redevable({}, [recette('a', '2025-03-10', 4995, { tvaCollectee: euros(999) })]))).toHaveLength(0);
    const [juillet, decembre] = acomptes(redevable({}, [recette('a', '2025-03-10', 10_000, { tvaCollectee: euros(2000) })]));
    expect(juillet?.montant).toMatchObject({ statut: 'hypothese', valeur: 1100 });
    expect(decembre?.montant).toMatchObject({ statut: 'hypothese', valeur: 800 });
  });

  /* Lot 68 : le pied de la CA12 lit la case 56, acomptes déduits. Il lisait
     le solde avant eux, et mai annonçait à payer ce que juillet et décembre
     avaient réglé — compté deux fois avec les obligations d'acompte. */
  it('annonce pour la CA12 la case 56, après les acomptes payés et dus', () => {
    const f = {
      ...redevable({}, [recette('a', '2025-03-10', 10_000, { tvaCollectee: euros(2000) }), avecTva('b', '2026-03-10', 20_000)]),
      echeances: [echeance('j', { nature: 'tva', echeanceLe: dateISO('2026-07-24'), montant: euros(1100), payeeLe: dateISO('2026-07-20') })]
    };
    // 2026 : 4 000 de TVA − juillet 1 100 (payé) − décembre 800 (dû) = 2 100.
    expect(parId(f, '2026-11-20', 'ca12-2026')?.montant).toMatchObject({ statut: 'hypothese', valeur: 2100 });
  });

  /* Lot 68 : la base des acomptes est la case 57 (16 − 22), pas le solde du
     dossier. Celui-ci comptait l'autoliquidée d'un achat payé en franchise,
     déclarée sur sa propre CA3 : 1 000 € de TVA devenaient 1 200 €. */
  it('calcule les acomptes sur la case 57 de N−1, sans l’autoliquidée payée en franchise', () => {
    const f = {
      ...redevable({ tvaDepuis: mois('2025-06') }, [recette('a', '2025-09-10', 5000, { tvaCollectee: euros(1000) })]),
      depenses: [depenseUe('u', '2025-03-10', 1000)]
    };
    const juillet = parId(f, '2026-11-20', 'tva-acompte-2026-07');
    expect(juillet?.montant).toMatchObject({ statut: 'hypothese', valeur: 550 });
  });

  /* Lot 68 : le pied d'une CA3 lit sa case 32, celle du panneau des lignes. */
  it('annonce pour la CA3 du franchisé la case 32 de son panneau', () => {
    const f = { ...faits({ depenses: [depenseUe('u', '2026-03-10', 1000)] }), recettes: [] };
    const o = toutes(f, '2026-11-20').find((x) => x.id === 'ca3-2026-03');
    expect(o?.montant).toMatchObject({ statut: 'hypothese', valeur: 200 });
    expect(o?.montant?.statut === 'hypothese' ? o.montant.source : '').toMatch(/case 32/u);
  });

  /*
   * Lot 67 (8/12) : une facture émise en franchise, encaissée après le
   * passage à la TVA, n'a pas de TVA saisie. Le dossier la comptait pour zéro
   * — la CA12 de l'année s'estimait à « ≈ 0 € », et les acomptes de l'année
   * suivante disparaissaient. Le montant s'abstient, en nommant la pièce.
   */
  describe('l’année du passage à la TVA', () => {
    const passage = (recettes: readonly Recette[]) => redevable({ tvaDepuis: mois('2025-09') }, recettes);

    it('s’abstient sur la CA12 quand un encaissement d’après le passage n’a pas de TVA, en le nommant', () => {
      const o = parId(passage([recette('b', '2025-10-06', 3000, { numero: 'F-12' })]), '2026-11-20', 'ca12-2025');
      expect(o?.montant?.statut).toBe('refuse');
      expect(o?.montant?.statut === 'refuse' ? o.montant.motif : '').toMatch(/n° F-12 encaissée le 06\/10\/2025/u);
      // Une TVA inconnue n'est pas une TVA nulle : le paiement reste attendu.
      expect(o?.paiement).toBeDefined();
    });

    it('nomme trois pièces au plus, et compte les autres', () => {
      const cinq = ['10', '11', '12', '13', '14'].map((j) => recette(`r${j}`, `2025-10-${j}`, 1000));
      const o = parId(passage(cinq), '2026-11-20', 'ca12-2025');
      const motif = o?.montant?.statut === 'refuse' ? o.montant.motif : '';
      expect(motif).toMatch(/^5 prestations d’après ton passage à la TVA \(septembre 2025\)/u);
      expect(motif).toMatch(/n° r12 encaissée le 12\/10\/2025 et 2 autres\)/u);
      expect(motif).not.toMatch(/r13/u);
    });

    it('ne s’abstient pas pour un encaissement de franchise, d’avant le passage', () => {
      const o = parId(passage([
        recette('a', '2025-06-06', 3000),
        recette('b', '2025-10-06', 3000, { tvaCollectee: euros(600) })
      ]), '2026-11-20', 'ca12-2025');
      expect(o?.montant).toMatchObject({ statut: 'hypothese', valeur: 600 });
    });

    /*
     * Lot 69 : la PRESTATION décide, pas l'encaissement (BOI-TVA-DECLA-40-10-20,
     * § 160). La mission d'août réglée en octobre, après un passage en
     * septembre, n'est pas grevée : le lot 67 s'abstenait à tort sur elle.
     * Ranger de nouveau au mois d'encaissement fait tomber ce test.
     */
    it('ne s’abstient pas pour la prestation d’avant le passage, encaissée après', () => {
      const o = parId(passage([
        recette('a', '2025-10-06', 3000, { emiseLe: dateISO('2025-09-02'), moisFacture: mois('2025-08') }),
        recette('b', '2025-10-06', 3000, { tvaCollectee: euros(600) })
      ]), '2026-11-20', 'ca12-2025');
      expect(o?.montant).toMatchObject({ statut: 'hypothese', valeur: 600 });
    });

    it('dit quand le mois de prestation est pris à l’émission, faute d’être saisi', () => {
      const o = parId(passage([recette('a', '2025-10-06', 3000, { emiseLe: dateISO('2025-09-02') })]), '2026-11-20', 'ca12-2025');
      expect(o?.montant?.statut === 'refuse' ? o.montant.motif : '').toMatch(/pris à son émission/u);
    });

    it('appelle quand même les acomptes de l’année suivante, montant en abstention', () => {
      const acomptes = toutes(passage([recette('b', '2025-10-06', 3000, { numero: 'F-12' })]), '2026-11-20')
        .filter((o) => o.id.startsWith('tva-acompte'));
      expect(acomptes.map((o) => o.id)).toEqual(['tva-acompte-2026-07', 'tva-acompte-2026-12']);
      expect(acomptes.every((o) => o.montant?.statut === 'refuse')).toBe(true);
    });
  });

  it('dépose une CA3 mensuelle au réel normal en 2026', () => {
    const o = parId(redevable({ regimeTva: 'reel_normal' }, [avecTva('a', '2026-06-10', 1000)]), '2026-11-20', 'ca3-2026-06');
    expect(valeurDe(o)).toBe('2026-07-16');
  });

  it('dépose une CA3 trimestrielle à partir de 2027, mensuelle sur option', () => {
    const f = redevable({}, [avecTva('a', '2027-02-10', 1000)]);
    expect(valeurDe(parId(f, '2027-03-01', 'ca3-2027-T1'))).toBe('2027-04-16');
    const mensuelle = redevable({ ca3Mensuelle: true }, [avecTva('a', '2027-02-10', 1000)]);
    expect(valeurDe(parId(mensuelle, '2027-03-01', 'ca3-2027-02'))).toBe('2027-03-16');
    expect(parId(mensuelle, '2027-03-01', 'ca3-2027-T1')).toBeUndefined();
  });

  /* Lot 69 bis : une échéance de TVA se rattache à UNE obligation. Rangée au
     mois de sa date, elle allait à toutes celles dont la limite tombe ce
     mois-là — le solde de la CA12 2026 et la CA3 d'avril 2027 se partagent
     mai 2027, et un même paiement les réglait toutes deux. */
  it('ne rattache pas une échéance à deux obligations du même mois', () => {
    const f = { ...redevable({ ca3Mensuelle: true }, [avecTva('a', '2026-03-10', 1000), avecTva('b', '2027-04-10', 1000)]),
      echeances: [echeance('solde', { nature: 'tva', montant: euros(200), echeanceLe: dateISO('2027-05-04') })] };
    const porteuses = toutes(f, '2027-05-01').filter((o) => o.saisies.some((e) => e.id === 'solde'));
    expect(porteuses.map((o) => o.id)).toEqual(['ca12-2026']);
  });

  /* Le solde de la CA12 2025 payé en juillet 2026 se rangeait sur l'acompte
     de juillet, et sa case 30. Le lien posé par « Saisir le paiement » le
     garde sur son obligation, quel que soit le mois. */
  it('range un solde de CA12 payé en juillet sur sa CA12, pas sur l’acompte', () => {
    const f = { ...redevable({}, [avecTva('a', '2025-03-10', 10000), avecTva('b', '2026-03-10', 1000)]),
      echeances: [echeance('solde', {
        nature: 'tva', montant: euros(2000), echeanceLe: dateISO('2026-07-10'), obligation: 'ca12-2025'
      })] };
    expect(parId(f, '2026-07-01', 'tva-acompte-2026-07')?.saisies ?? []).toEqual([]);
    expect(parId(f, '2026-07-01', 'ca12-2025')?.saisies.map((e) => e.id)).toEqual(['solde']);
    // La case 30 lit la même règle : payé, ce solde n'y est pas l'acompte.
    const payee = { ...f, echeances: f.echeances.map((e) => ({ ...e, payeeLe: dateISO('2026-07-10'), montantPaye: euros(2000) })) };
    const cases = casesDeTva(payee, 'ca12', dateISO('2026-01-01'), dateISO('2026-12-31'), dateISO('2026-07-20'));
    expect(JSON.stringify(cases.groupes)).not.toMatch(/Ton paiement de juillet/u);
  });

  /* Sans lien, le mois désigne UNE obligation : celle dont la limite est la
     plus proche. La CA3 d'avril (limite à la mi-mai) prend un paiement du
     20 mai ; le solde de la CA12 (4 mai), celui du 4. */
  it('range une échéance sans lien sur la limite la plus proche du mois', () => {
    const f = { ...redevable({ ca3Mensuelle: true }, [avecTva('a', '2026-03-10', 1000), avecTva('b', '2027-04-10', 1000)]),
      echeances: [echeance('ca3', { nature: 'tva', montant: euros(200), echeanceLe: dateISO('2027-05-20') })] };
    const porteuses = toutes(f, '2027-05-01').filter((o) => o.saisies.some((e) => e.id === 'ca3'));
    expect(porteuses.map((o) => o.id)).toEqual(['ca3-2027-04']);
  });

  // On demande le nom ; on ne devine pas l'initiale depuis l'enseigne.
  it('refuse la date de la CA3 tant que le nom de l’exploitant manque', () => {
    const o = parId(redevable({ regimeTva: 'reel_normal', nomExploitant: '' }, [avecTva('a', '2026-06-10', 1000)]),
      '2026-11-20', 'ca3-2026-06');
    expect(o?.declaration?.limite.statut).toBe('refuse');
    expect(valeurDe(o)).toMatch(/Indique ton nom/);
  });
});

/**
 * LA TVA AUTOLIQUIDÉE D'UN FRANCHISÉ : SUR LA CA3 DU MOIS SUIVANT.
 *
 * Les deux maquettes la dataient du 31 juillet. Elle est exigible à la
 * réalisation de la prestation et se déclare sur la CA3 de ce seul mois,
 * déposée le mois suivant au jour de A161-29 — entre le 15 et le 20, jamais
 * le 31.
 */
describe('TVA autoliquidée d’un franchisé', () => {
  const franchise = faits({ depenses: [depenseUe('logiciel', '2026-06-03', 145)] }, { nomExploitant: 'Durand', codePostal: '33000' });

  it('se déclare et se paie sur la CA3 de juin, déposée le 16 juillet, en date calculée', () => {
    const o = parId(franchise, '2026-11-20', 'ca3-2026-06');
    expect(valeurDe(o)).toBe('2026-07-16');
    expect(o?.declaration?.limite.statut).toBe('hypothese');
    expect(o?.montant).toMatchObject({ statut: 'hypothese', valeur: 29 });
    expect(o?.detail).toMatch(/date calculée/);
  });

  // Sans nom, pas de jour : la ligne ne dit pas « date calculée » d'une date
  // qu'elle ne montre pas.
  it('ne dit « date calculée » que s’il y a une date', () => {
    const sansNom = faits({ depenses: [depenseUe('logiciel', '2026-06-03', 145)] }, { nomExploitant: '', codePostal: '33000' });
    const o = parId(sansNom, '2026-06-10', 'ca3-2026-06');
    expect(o?.declaration?.limite.statut).toBe('refuse');
    expect(o?.detail).not.toMatch(/date calculée/);
  });

  it('n’appelle aucune CA3 les mois sans achat hors de France', () => {
    expect(toutes(franchise, '2026-11-20').filter((o) => o.dossier === 'tva').map((o) => o.id)).toEqual(['ca3-2026-06']);
  });
});

/**
 * LA DÉCLARATION DE REVENUS : CASES 5TE / 5HQ, HORS TAXES.
 */
describe('déclaration de revenus', () => {
  it('porte les recettes hors taxes d’un redevable en 5HQ, et rien de déduit', () => {
    const f = faits(
      { recettes: [recette('a', '2026-03-10', 10000, { tvaCollectee: euros(2000) })] },
      { tvaDepuis: mois('2026-01'), codePostal: '33000' }
    );
    expect(parId(f, '2027-04-20', 'revenus-2027')?.cases).toEqual({ '5TE': 0, '5HQ': 10000 });
  });

  it('les porte en 5TE sous versement libératoire', () => {
    const f = faits({ recettes: [recette('a', '2026-03-10', 10000)] }, { versementLiberatoire: true });
    expect(parId(f, '2027-04-20', 'revenus-2027')?.cases).toEqual({ '5TE': 10000, '5HQ': 0 });
  });
});

/**
 * CFE : « ≈ » SEULEMENT SUR UNE SAISIE ; L'ACOMPTE AU-DELÀ DE 3 000 €.
 */
describe('CFE', () => {
  const ancienne = (echeances: readonly Echeance[] = []) => faits(
    { recettes: [recette('r', '2024-05-01', 40000)], echeances: [...echeances] },
    { debutActivite: dateISO('2020-01-01') }
  );

  /* Le simulateur de CFE ne garde rien : base et taux vivent le temps de la
     carte. Sans avis saisi, aucun montant n'a de source — « — », pas un
     chiffre. */
  it('n’avance aucun montant sans avis saisi', () => {
    expect(parId(ancienne(), '2026-11-20', 'cfe-paiement-2026')?.montant).toBeNull();
  });

  it('appelle l’acompte de juin quand la CFE de l’an passé atteignait 3 000 €, pas en dessous', () => {
    const cfe2025 = (montant: number) => echeance('cfe-2025', { nature: 'cfe', montant: euros(montant), echeanceLe: dateISO('2025-12-15') });
    expect(parId(ancienne([cfe2025(3000)]), '2026-05-20', 'cfe-acompte-2026')).toBeDefined();
    expect(valeurDe(parId(ancienne([cfe2025(3000)]), '2026-05-20', 'cfe-acompte-2026'), 'paiement')).toBe('2026-06-15');
    expect(parId(ancienne([cfe2025(2999)]), '2026-05-20', 'cfe-acompte-2026')).toBeUndefined();
  });
});

/**
 * CE QUE L'APPLICATION NE SAVAIT PAS NOTER N'EST PAS EN RETARD.
 */
describe('suivi des déclarations nouvelles', () => {
  it('ne dit pas en retard une CA12 dont la limite précède le schéma 25', () => {
    const f = faits({ recettes: [recette('a', '2025-03-10', 6000, { tvaCollectee: euros(1200) })] },
      { tvaDepuis: mois('2025-01'), nomExploitant: 'Durand', codePostal: '33000' });
    expect(parId(f, '2026-11-20', 'ca12-2025')?.declaration?.etat).toBe('non_suivi');
    expect(obligationsATraiter(toutes(f, '2026-11-20'), dateISO('2026-11-20')).some((o) => o.id === 'ca12-2025')).toBe(false);
  });
});

/**
 * LES PIÈCES ET LA PLATEFORME.
 */
describe('pièces à fournir', () => {
  it('ne réclame rien d’une attestation qu’une plus récente remplace', () => {
    const f = faits({
      pieces: [
        { id: 'provisoire', sorte: 'vigilance', libelle: 'Provisoire', obtenueLe: dateISO('2025-01-10'), valableJusquau: null, provisoire: true },
        { id: 'actuelle', sorte: 'vigilance', libelle: 'Vigilance', obtenueLe: dateISO('2026-08-03'), valableJusquau: null, provisoire: false }
      ]
    });
    const pieces = toutes(f, '2026-11-20').filter((o) => o.dossier === 'piece');
    expect(pieces.map((o) => o.id)).toEqual(['piece-actuelle-2027-02-03']);
    expect(pieces[0]?.formalite?.etat).toBe('a_venir');
  });

  it('lit la plateforme agréée sur l’entreprise, et la dit faite', () => {
    const avec = faits({}, { plateformeAgreee: { nom: 'Plateforme démo', depuis: dateISO('2026-08-20') } });
    const o = parId(avec, '2026-11-20', 'facturation-electronique-reception');
    expect(o?.formalite?.etat).toBe('fait');
    expect(o?.formalite?.avance).toBe(12);
    expect(parId(faits(), '2026-11-20', 'facturation-electronique-reception')?.formalite?.etat).toBe('a_faire');
  });

  /* Lot 73 (audit du 19/12) : l'émission du 01/09/2027 manquait aux obligations. */
  it('porte l’émission électronique au 1ᵉʳ septembre 2027, faite au jour noté', () => {
    const o = parId(faits(), '2027-03-10', 'facturation-electronique-emission');
    expect(valeurDe(o, 'formalite')).toBe('2027-09-01');
    expect(o?.formalite?.etat).not.toBe('fait');
    const prete = faits({}, { plateformeAgreee: { nom: 'Plateforme démo', depuis: null, emetDepuis: dateISO('2027-08-20') } });
    expect(parId(prete, '2027-09-10', 'facturation-electronique-emission')?.formalite?.etat).toBe('fait');
    // Inscrite pour recevoir ne veut pas dire prête à émettre.
    const inscrite = faits({}, { plateformeAgreee: { nom: 'Plateforme démo', depuis: dateISO('2026-08-20') } });
    expect(parId(inscrite, '2027-09-10', 'facturation-electronique-emission')?.formalite?.etat).not.toBe('fait');
  });
});
