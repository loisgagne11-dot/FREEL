import { ajouterJours, type SujetATraiter } from './aTraiter';
import { formuler } from './aTraiter.libelles';
import type { DateISO } from '../types';
import { nombreFr } from '../nombres';

/**
 * Un sujet « à faire » en une ligne, pour le Pilote (décision 43).
 *
 * `formuler` dit tout en deux phrases : six sujets faisaient une page de texte
 * au téléphone. Ici, un titre court, un ou deux faits — le montant, la date —, et
 * l'explication entière derrière le « i ». Rien n'est coupé : ce qui sort de la
 * ligne est dans `explication`, mot pour mot celle de `formuler`.
 */
export interface SujetEnBref {
  readonly titre: string;
  /** Du plus utile au moins utile : le téléphone n'écrit que le premier. */
  readonly faits: readonly string[];
  readonly explication: string | null;
  readonly action: string;
}

const ENTIER = nombreFr({ maximumFractionDigits: 0 });
const euro = (n: number): string => `${ENTIER(n)}\u00a0€`;
const texte = (v: unknown): string => (typeof v === 'string' ? v : '');
const ouNul = (t: string): string | null => (t === '' ? null : t);

/** « 15 décembre », « 9 janvier 2027 » : l'année ne se dit que si elle change. */
function jour(d: string, aujourdhui: DateISO): string {
  const autre = d.slice(0, 4) !== aujourdhui.slice(0, 4);
  return new Date(`${d}T00:00:00Z`)
    .toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC', ...(autre ? { year: 'numeric' } : {}) })
    .replace(/^1 /u, '1ᵉʳ ');
}
const mois = (m: string, aujourdhui: DateISO): string => jour(`${m}-01`, aujourdhui).replace(/^1ᵉʳ /u, '');

function echeance(s: SujetATraiter, aujourdhui: DateISO): SujetEnBref {
  const d = s.donnees;
  const f = formuler(s);
  const jours = d['jours'];
  const montant = typeof d['montant'] === 'number' && d['montant'] > 0 ? [euro(d['montant'])] : [];
  const plateforme = s.id === 'echeance-facturation-electronique-reception';
  const le = typeof jours === 'number' ? jour(ajouterJours(aujourdhui, jours), aujourdhui) : null;
  const quand = le === null ? 'date à confirmer'
    : jours === 0 ? 'aujourd’hui' : jours === 1 ? 'demain'
      : (jours as number) > 0 ? `le ${le}`
        : d['enVigueur'] === true ? `obligatoire depuis le ${le}` : `limite le ${le}`;
  return {
    titre: plateforme ? 'Plateforme agréée' : f.intitule,
    faits: [...montant, quand],
    explication: ouNul(texte(d['contexte'])),
    action: ({
      'Renseigner ma plateforme': 'Choisir', 'Noter ma première facture': 'Noter', 'Saisir l’échéance': 'Saisir', 'Se préparer': 'Voir'
    } as Readonly<Record<string, string>>)[f.action] ?? f.action
  };
}

export function enBref(s: SujetATraiter, aujourdhui: DateISO): SujetEnBref {
  if (s.id.startsWith('ecart-')) return { titre: texte(s.donnees['intitule']), faits: [texte(s.donnees['contexte'])], explication: null, action: 'Voir' };
  if (s.id.startsWith('echeance-')) return echeance(s, aujourdhui);
  const d = s.donnees;
  const f = formuler(s);
  const garde = (titre: string, faits: readonly string[], action = f.action): SujetEnBref =>
    ({ titre, faits: faits.filter((x) => x !== ''), explication: ouNul(f.contexte), action });
  if (s.id.startsWith('fin-mission-')) return garde(f.intitule, [`le ${jour(texte(d['echeance']), aujourdhui)}`], 'Préparer');
  if (s.id.startsWith('facture-a-enregistrer-')) {
    return garde(f.intitule, [`${euro(Number(d['montant'] ?? 0))} HT`, texte(d['client'])]);
  }
  switch (s.id) {
    case 'periodes-a-declarer': {
      if (s.nombre > 1) return garde(f.intitule, [`depuis ${mois(texte(d['depuis']), aujourdhui)}`]);
      // « T3 » suffit cette année ; en janvier, « T4 2026 » garde la sienne.
      const periode = texte(d['libelle']).replace(` ${aujourdhui.slice(0, 4)}`, '');
      return {
        titre: `Déclarer l’URSSAF ${periode}`,
        faits: [typeof d['montant'] === 'number' ? euro(d['montant']) : 'montant à vérifier', `limite le ${jour(texte(d['limite']), aujourdhui)}`],
        // Le montant et la date sont sur la ligne : la phrase les redirait.
        explication: null,
        action: f.action
      };
    }
    case 'tva-a-regulariser':
      return garde(`${s.nombre} facture${s.nombre > 1 ? 's' : ''} sans TVA, à vérifier`,
        [`TVA due depuis ${d['le'] ? `le ${jour(texte(d['le']), aujourdhui)}` : mois(texte(d['depuis']), aujourdhui)}`], 'Vérifier');
    case 'paiement-urssaf-sans-periode':
      return garde(f.intitule, [euro(Number(d['montant'] ?? 0)), `payé le ${jour(texte(d['payeeLe']), aujourdhui)}`]);
    case 'factures-en-retard':
      return garde(f.intitule, [`${euro(Number(d['total'] ?? 0))} à relancer`]);
    case 'des-en-retard':
      return garde('Déclaration européenne de services', texte(d['depuis']) === '' ? [] : [`depuis ${mois(texte(d['depuis']), aujourdhui)}`]);
    case 'conge-travaille': return { titre: f.intitule, faits: [texte(d['client'])].filter((x) => x !== ''), explication: ouNul(f.contexte), action: f.action };
    case 'aucune-echeance': return garde(f.intitule, [], 'Saisir');
    case 'seuil-tva': return garde(f.intitule, d['franchi'] === true ? [] : [`encore ${euro(Number(d['reste'] ?? 0))}`], d['franchi'] === true ? f.action : 'Voir');
    case 'plafond-micro': return garde(f.intitule, [], 'Voir');
    default: return garde(f.intitule, []);
  }
}
