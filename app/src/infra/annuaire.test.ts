import { afterEach, describe, expect, it, vi } from 'vitest';
import { ficheDepuis, siretLisible } from '../../../supabase/functions/entreprise/fiche';
import { annuaireJoignable, chercherEntreprise, ficheLue } from './annuaire';
import { CLE_CONFIG, CLE_SESSION } from './supabase';

// Un SIRET inventé : rien de réel dans le dépôt.
const SIRET = '00000000000000';
const etablissement = {
  siret: SIRET, numero_voie: '1', type_voie: 'RUE', libelle_voie: 'DE L EXEMPLE', code_postal: '00000',
  libelle_commune: 'VILLE-DEMO', etat_administratif: 'A', statut_diffusion_etablissement: 'O'
};
const entreprise = {
  nom_complet: 'CAMILLE DEMO', nature_juridique: '1000', activite_principale: '70.22Z', date_creation: '2025-09-01',
  etat_administratif: 'A', siege: etablissement, dirigeants: [{ nom: 'DEMO', prenoms: 'CAMILLE MARIE', date_de_naissance: '1990-01' }]
};
const fiche = {
  siret: SIRET, nom: 'CAMILLE DEMO', prenom: 'Camille', nomExploitant: 'DEMO', forme: '1000', adresse: '1 RUE DE L EXEMPLE',
  codePostal: '00000', ville: 'VILLE-DEMO', creeeLe: '2025-09-01', ape: '70.22Z', active: true
};

describe('la fiche tirée de l’annuaire', () => {
  it('garde ce que FREEL enregistre, et rien de plus', () => {
    expect(ficheDepuis({ results: [entreprise] }, SIRET)).toEqual(fiche);
  });

  /* L'annuaire cherche en texte libre : un SIRET inconnu ramène parfois quelqu'un d'autre. */
  it('refuse l’entreprise d’un autre SIRET', () => {
    expect(ficheDepuis({ results: [{ ...entreprise, siege: { ...etablissement, siret: '11111111111111' } }] }, SIRET)).toBeNull();
  });

  it('un établissement secondaire garde sa propre adresse, sans la commune en double', () => {
    const autre = { siret: SIRET, adresse: '2 PLACE FACTICE 00000 VILLE-DEMO', code_postal: '00000', libelle_commune: 'VILLE-DEMO' };
    const r = ficheDepuis({ results: [{ ...entreprise, siege: { ...etablissement, siret: '1' }, matching_etablissements: [autre] }] }, SIRET);
    expect(r).toMatchObject({ adresse: '2 PLACE FACTICE', ville: 'VILLE-DEMO' });
  });

  it.each([
    ['un nom masqué', { ...entreprise, nom_complet: '[NON-DIFFUSIBLE]' }],
    ['un établissement non publié', { ...entreprise, siege: { ...etablissement, statut_diffusion_etablissement: 'P' } }]
  ])('ne rend rien pour %s', (_n, e) => {
    expect(ficheDepuis({ results: [e] }, SIRET)).toBeNull();
  });

  it('ne plante sur aucune réponse abîmée', () => {
    for (const x of [null, 'x', {}, { results: 'x' }, { results: [null, 3] }]) expect(ficheDepuis(x, SIRET)).toBeNull();
    expect(siretLisible('1234 OR 1')).toBe(false);
  });
});

const memoire = (o: Record<string, string>) => ({
  getItem: (k: string) => o[k] ?? null, setItem: (k: string, v: string) => { o[k] = v; }, removeItem: (k: string) => { delete o[k]; }
});
const connecte = () => memoire({
  [CLE_CONFIG]: JSON.stringify({ url: 'https://demo.supabase.co', cleAnon: 'cle-demo' }),
  [CLE_SESSION]: JSON.stringify({ jeton: 'jeton-demo', jetonRafraichissement: 'r', expireLe: Date.now() + 3_600_000, utilisateurId: 'u', email: 'demo@exemple.test' })
});

describe('la recherche, côté application', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('ne se propose pas sans compte', () => {
    expect(annuaireJoignable(memoire({}))).toBe(false);
    expect(annuaireJoignable(connecte())).toBe(true);
  });

  it('demande au projet, avec la session, et rien que le SIRET', async () => {
    const appel = vi.fn().mockResolvedValue(new Response(JSON.stringify({ fiche }), { status: 200 }));
    vi.stubGlobal('fetch', appel);
    expect(await chercherEntreprise(SIRET, connecte())).toEqual({ statut: 'ok', valeur: fiche });
    const [url, options] = appel.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://demo.supabase.co/functions/v1/entreprise');
    expect(options.body).toBe(JSON.stringify({ siret: SIRET }));
    expect((options.headers as Record<string, string>)['Authorization']).toBe('Bearer jeton-demo');
  });

  it('une fonction absente renvoie à la saisie, sans parler de la base', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 404 })));
    const r = await chercherEntreprise(SIRET, connecte());
    expect(r).toMatchObject({ statut: 'erreur' });
    expect(r.statut === 'erreur' && r.motif).toMatch(/remplis à la main/);
  });

  it('refuse une fiche d’une autre forme, ou d’un autre SIRET', () => {
    expect(ficheLue(fiche, SIRET)).toEqual(fiche);
    expect(ficheLue({ ...fiche, nom: 3 }, SIRET)).toBeNull();
    expect(ficheLue({ ...fiche, creeeLe: '<b>' }, SIRET)).toBeNull();
    expect(ficheLue({ ...fiche, adresse: 'x'.repeat(300) }, SIRET)).toBeNull();
    expect(ficheLue(fiche, '11111111111111')).toBeNull();
    expect(ficheLue({ ...fiche, intrus: 1 }, SIRET)).toEqual(fiche);
  });
});
