/**
 * Ce que l'annuaire public des entreprises dit d'un SIRET, réduit à ce que
 * FREEL enregistre. Sans réseau ni Deno : testé depuis `app/`.
 *
 * L'annuaire rend une cinquantaine de champs, dont des noms de dirigeants et
 * des établissements d'autres personnes. Rien de cela ne sort d'ici.
 */
export interface Fiche {
  readonly siret: string;
  readonly nom: string;
  readonly prenom: string;
  readonly nomExploitant: string;
  /** Code de la forme juridique (INSEE) : `1000`, un entrepreneur individuel. */
  readonly forme: string;
  readonly adresse: string;
  readonly codePostal: string;
  readonly ville: string;
  readonly creeeLe: string;
  readonly ape: string;
  readonly active: boolean;
}

type Objet = Record<string, unknown>;
const objet = (v: unknown): Objet => (typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Objet : {});
const liste = (v: unknown): readonly unknown[] => (Array.isArray(v) ? v : []);
/** « [ND] », « [NON-DIFFUSIBLE] » : l'annuaire masque ce que l'entreprise a refusé de publier. */
const texte = (v: unknown): string => (typeof v === 'string' && !/^\[N/u.test(v.trim()) ? v.trim() : '');

export const siretLisible = (v: unknown): v is string => typeof v === 'string' && /^\d{14}$/u.test(v);

/** Le premier prénom d'usage : « CAMILLE MARIE » se salue « Camille ». */
function premierPrenom(prenoms: string): string {
  const premier = prenoms.split(/[\s,]+/u)[0] ?? '';
  return premier.toLocaleLowerCase('fr').replace(/(^|-)(\p{L})/gu, (_, tiret: string, l: string) => tiret + l.toLocaleUpperCase('fr'));
}

/**
 * La fiche du SIRET demandé, ou `null` : inconnu, ou non publié.
 *
 * L'annuaire cherche en texte libre et rend toujours son meilleur résultat : un
 * SIRET inconnu peut ramener l'entreprise d'un autre. On ne garde donc que
 * l'établissement dont le SIRET est EXACTEMENT celui demandé.
 */
export function ficheDepuis(reponse: unknown, siret: string): Fiche | null {
  for (const brut of liste(objet(reponse)['results'])) {
    const e = objet(brut);
    const etablissement = [e['siege'], ...liste(e['matching_etablissements'])].map(objet).find((x) => x['siret'] === siret);
    if (etablissement === undefined) continue;
    const nom = texte(e['nom_complet']);
    const forme = texte(e['nature_juridique']);
    if (nom === '' || forme === '' || etablissement['statut_diffusion_etablissement'] === 'P') return null;
    const personne = forme === '1000' ? objet(liste(e['dirigeants'])[0]) : {};
    const voie = [etablissement['numero_voie'], etablissement['indice_repetition'], etablissement['type_voie'], etablissement['libelle_voie']]
      .map(texte).filter((x) => x !== '').join(' ');
    const codePostal = texte(etablissement['code_postal']);
    const ville = texte(etablissement['libelle_commune']);
    const complete = texte(etablissement['adresse']);
    return {
      siret, nom, forme, codePostal, ville,
      prenom: premierPrenom(texte(personne['prenoms'])),
      nomExploitant: texte(personne['nom']),
      // Un établissement secondaire n'a que l'adresse d'un seul tenant : on en retire la commune.
      adresse: voie !== '' ? voie : complete.replace(`${codePostal} ${ville}`, '').trim(),
      creeeLe: texte(e['date_creation']),
      ape: texte(e['activite_principale']),
      active: texte(e['etat_administratif']) !== 'C' && texte(etablissement['etat_administratif']) !== 'F'
    };
  }
  return null;
}
