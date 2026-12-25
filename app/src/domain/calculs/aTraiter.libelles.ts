import type { SujetATraiter } from './aTraiter';
import { nombreFr } from '../nombres';

/**
 * Comment un sujet « à traiter » se DIT.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * POURQUOI CE N'EST PAS DANS `aTraiter.ts`
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La détection est appelée au premier rendu par les compteurs du rail, qui
 * n'ont besoin que d'un nombre et d'une gravité. Les phrases, elles, ne servent qu'au panneau — qui s'ouvre au clic,
 * et dont la coquille est déjà chargée à la demande.
 *
 * Ces dix kilo-octets de français voyageaient donc chez tout le monde, à chaque
 * ouverture, pour un panneau que la plupart des visites n'ouvrent jamais. C'est
 * la même coupure que celle déjà faite deux fois dans ce projet — les libellés
 * de délai de paiement séparés du calcul d'échéance, le barème sorti de
 * Config : ce qui CALCULE reste, ce qui NOMME part avec l'écran.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * LE CONTRAT ENTRE LES DEUX
 * ─────────────────────────────────────────────────────────────────────────
 *
 * `SujetATraiter.donnees` transporte les chiffres, jamais les mots. Un sujet
 * dont l'identifiant n'est pas reconnu ici rend un intitulé neutre plutôt que
 * de lever : un panneau amputé d'une ligne vaut mieux qu'un écran blanc, et
 * l'absence se voit — c'est ce qui la fera corriger.
 */

export interface SujetFormule {
  /** Intitulé court, affiché en liste. */
  readonly intitule: string;
  /** Pourquoi ce sujet est là maintenant. Une phrase. */
  readonly contexte: string;
  /** Libellé de l'action à mener. */
  readonly action: string;
}

/** Accorde un nom au nombre, en préfixant la quantité. */
function pluriel(n: number, singulier: string, plurielMot: string): string {
  return `${n} ${n > 1 ? plurielMot : singulier}`;
}

/**
 * « 31 juillet », « 1ᵉʳ juin » : la date limite d'une déclaration, sans
 * l'année. Le premier du mois s'écrit en ordinal — « avant le 1 juin » se
 * lisait comme une coquille, et c'est la date que le report produit le plus
 * souvent (une fin de mois tombée un week-end).
 */
function jourLisible(d: string): string {
  const mois = new Date(`${d}T00:00:00Z`).toLocaleDateString('fr-FR', { month: 'long', timeZone: 'UTC' });
  const jour = Number(d.slice(8, 10));
  return `${jour === 1 ? '1ᵉʳ' : String(jour)} ${mois}`;
}

const jourDeSemaineLisible = (d: string): string =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString('fr-FR', { weekday: 'long', timeZone: 'UTC' });
const capitale = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

const euroEntier = nombreFr({ maximumFractionDigits: 0 });
const euro = (n: number): string => `${euroEntier(n)}\u00a0€`;

function moisLisible(m: string): string {
  return new Date(`${m}-01T00:00:00Z`).toLocaleDateString('fr-FR', {
    month: 'long', year: 'numeric', timeZone: 'UTC'
  });
}

/**
 * « de juillet 2026 », « d’août 2026 » : la préposition élidée devant une
 * voyelle. « La facture de août » se lit comme une coquille, et c'est la
 * phrase que l'on relit le plus en fin d'été.
 */
export function deMois(lisible: string): string {
  return /^[aeiouyéèêh]/iu.test(lisible) ? `d’${lisible}` : `de ${lisible}`;
}

/**
 * Le délai d'une échéance qui n'est pas passée. Le jour même se lisait
 * « Dans 0 jour » sur le Pilote (audit du 19/12) : le compte est juste, la
 * phrase ne se dit pas — et c'est le jour où elle est lue avec le plus
 * d'attention.
 */
function delaiAVenir(jours: number, enVigueur: boolean): string {
  if (jours === 0) return enVigueur ? 'En vigueur aujourd’hui.' : 'Aujourd’hui.';
  if (jours === 1) return 'Demain.';
  return `Dans ${pluriel(jours, 'jour', 'jours')}.`;
}

const texte = (v: unknown): string => (typeof v === 'string' ? v : '');
const nombre = (v: unknown): number => (typeof v === 'number' ? v : 0);

/**
 * Met un sujet en mots.
 *
 * Les échéances réglementaires font exception : leurs trois textes viennent de
 * l'appelant, qui les tient de la table des obligations. Les réécrire ici
 * aurait fabriqué une seconde formulation de la même échéance.
 */
export function formuler(sujet: SujetATraiter): SujetFormule {
  const d = sujet.donnees;

  if (sujet.id.startsWith('ecart-')) return { intitule: texte(d['intitule']), contexte: texte(d['contexte']), action: 'Voir' };

  if (sujet.id.startsWith('echeance-')) {
    const jours = nombre(d['jours']);
    // Un jour inconnu (« indique ton nom », « fin mai ») ne se compte pas :
    // « dans 0 jour » serait une date inventée.
    const delai = d['jours'] === null ? '' : jours >= 0
      ? delaiAVenir(jours, d['enVigueur'] === true)
      : d['enVigueur'] === true
        ? `En vigueur depuis ${pluriel(-jours, 'jour', 'jours')}.`
        : `Échéance dépassée depuis ${pluriel(-jours, 'jour', 'jours')}.`;
    const complement = texte(d['contexte']);
    return {
      intitule: texte(d['intitule']),
      contexte: complement === '' ? delai : `${delai} ${complement}`.trim(),
      action: texte(d['action']) === '' ? 'Se préparer' : texte(d['action'])
    };
  }

  /* Lot 48 : la fin d'une mission, au préavis. Le geste ouvre la mission —
     prolonger, dire la reconduction ou l'arrêter se font dans son formulaire. */
  if (sujet.id.startsWith('fin-mission-')) {
    const jours = nombre(d['jours']);
    const quand = jours <= 0 ? 'aujourd’hui' : jours === 1 ? 'demain' : `dans ${pluriel(jours, 'jour', 'jours')}`;
    return {
      intitule: `${texte(d['mission'])} se termine ${quand}`,
      contexte: `Le ${jourLisible(texte(d['echeance']))}. C’est le moment d’en parler au client : `
        + 'une suite, ou une autre mission à trouver.',
      action: 'Préparer la suite'
    };
  }

  /* Les factures émises ailleurs (22/11) : le mois, le payeur, ce que le
     planning compte. Le geste mène au facturier, où le formulaire s'ouvre
     prérempli. */
  if (sujet.id.startsWith('facture-a-enregistrer-')) {
    const client = texte(d['client']);
    return {
      intitule: `Enregistrer la facture ${deMois(moisLisible(texte(d['mois'])))}`,
      contexte: `${client !== '' ? client : pluriel(sujet.nombre, 'client', 'clients')} · `
        + `${euro(nombre(d['montant']))} HT d’après le planning. Émise dans ton logiciel, elle `
        + 's’enregistre ici avec son numéro et son PDF : sans elle, ni le reste à rentrer ni les '
        + 'relances ne la connaissent.',
      action: 'Enregistrer'
    };
  }

  switch (sujet.id) {
    case 'factures-en-retard':
      return {
        intitule: pluriel(sujet.nombre, 'facture en retard', 'factures en retard')
          + (typeof d['client'] === 'string' && d['client'] !== '' ? ` · ${d['client']}` : ''),
        contexte: `${euro(nombre(d['total']))} impayés, dont `
          + `${pluriel(nombre(d['plusAncienne']), 'jour', 'jours')} de retard `
          + 'sur la plus ancienne.',
        action: 'Relancer'
      };

    /* La sanction est forfaitaire et par déclaration : 750 € qu'on ait vendu
       50 € ou 50 000 €. C'est ce qui justifie de la ranger parmi les retards
       plutôt que dans les informations. */
    case 'des-en-retard': {
      const depuis = texte(d['depuis']);
      return {
        intitule: pluriel(
          sujet.nombre,
          'déclaration européenne de services en retard',
          'déclarations européennes de services en retard'
        ),
        contexte: depuis === '' ? '' :
          `Depuis ${moisLisible(depuis)}. L’amende est forfaitaire : `
          + `${euro(nombre(d['amende']))} encourus. La franchise en base n’en dispense pas.`,
        action: 'Déposer'
      };
    }

    /* Une seule période : la ligne du handoff — laquelle, jusqu'à quand, sur
       quelle base, pour combien. Plusieurs : leur nombre et depuis quand ; le
       détail de chacune est dans l'échéancier. Le montant manque quand un taux
       manque : « à vérifier », jamais un montant calculé à taux zéro. */
    case 'periodes-a-declarer': {
      const enRetard = sujet.gravite === 'retard';
      if (sujet.nombre > 1) {
        return {
          intitule: pluriel(sujet.nombre, 'période à déclarer', 'périodes à déclarer'),
          contexte: `Depuis ${moisLisible(texte(d['depuis']))}. Tant qu’une période n’est `
            + 'pas déclarée, sa charge reste estimée dans le dû, et ce qui est à te '
            + 'verser est minoré d’autant.',
          action: 'Déclarer'
        };
      }
      const limite = jourLisible(texte(d['limite']));
      const montant = typeof d['montant'] === 'number' ? euro(d['montant']) : 'à vérifier';
      return {
        intitule: `Déclarer l’URSSAF ${texte(d['libelle'])} — `
          + (enRetard ? `date limite dépassée (${limite})` : `avant le ${limite}`),
        contexte: `Base encaissée ${euro(nombre(d['base']))} · à payer ${montant}.`,
        action: 'Déclarer'
      };
    }

    case 'paiement-urssaf-sans-periode':
      return {
        intitule: pluriel(sujet.nombre, 'paiement URSSAF sans période', 'paiements URSSAF sans période'),
        contexte: `${euro(nombre(d['montant']))} payés le ${jourLisible(texte(d['payeeLe']))} : tant que tu n’as pas dit `
          + 'quelle période ils règlent, la même somme reste provisionnée.',
        action: 'Préciser'
      };

    /* Une omission ne se voit pas : elle produit un chiffre plausible, juste
       trop élevé. D'où l'insistance sur le SENS de l'erreur. */
    case 'aucune-echeance':
      return {
        intitule: 'Aucune échéance enregistrée',
        contexte: 'Tu encaisses depuis plusieurs mois sans qu’aucun appel de '
          + 'cotisations, avis d’impôt ou CFE ne soit saisi. Tant qu’ils manquent, '
          + 'le disponible et ce qui est à te verser sont SURESTIMÉS — c’est le sens '
          + 'qui coûte cher.',
        action: 'Saisir mes échéances'
      };

    /* Décision 35 et sa planche (`direction/conge-travaille.html`). */
    case 'conge-travaille': {
      const client = texte(d['client']);
      return {
        intitule: sujet.nombre > 1
          ? `${sujet.nombre} jours : congé ou travail ?`
          : `${capitale(jourDeSemaineLisible(texte(d['date'])))} ${jourLisible(texte(d['date']))} : congé ou travail ?`,
        contexte: `posé en congé, corrigé en journée${client !== '' ? ` chez ${client}` : ''}`
          + (sujet.nombre > 1 ? ` · le premier le ${jourLisible(texte(d['date']))}` : ''),
        action: 'Trancher'
      };
    }

    case 'tva-a-regulariser': {
      // Une question, pas une dette affirmée (lot 107) : un travail d'avant le
      // passage ne doit rien, et le mois du travail est parfois deviné.
      const n = sujet.nombre;
      const payees = Number(d['payees'] ?? 0);
      const devinees = Number(d['devinees'] ?? 0);
      const le = texte(d['le']);
      return {
        intitule: `${pluriel(n, payees === n ? 'facture payée' : 'facture émise', payees === n ? 'factures payées' : 'factures émises')} sans TVA, à vérifier`,
        contexte: `TVA due depuis ${le === '' ? moisLisible(texte(d['depuis'])) : `le ${jourLisible(le)} ${le.slice(0, 4)}`}. `
          + (devinees === 0 ? ''
            : n === 1 ? 'Le mois du travail n’est pas noté sur cette facture : s’il est d’avant, tu ne dois rien. '
              : devinees === n ? 'Le mois du travail n’est pas noté sur ces factures : s’il est d’avant, tu ne dois rien. '
                : `Le mois du travail n’est pas noté sur ${devinees} d’entre elles : s’il est d’avant, tu ne dois rien. `)
          + (payees === n ? 'Ouvre la facture pour répondre.'
            : 'Pas encore réglée et la TVA est due : annule-la par un avoir et réémets-la avec la TVA avant que le client paie.'),
        action: 'Vérifier'
      };
    }

    case 'seuil-tva': {
      const franchi = d['franchi'] === true;
      return {
        intitule: franchi ? 'Seuil majoré de TVA franchi' : 'Seuil majoré de TVA proche',
        contexte: franchi
          ? 'La TVA est due immédiatement. Une facture émise sans TVA après le '
            + 'franchissement est réputée TTC : la part de TVA est à reverser sans '
            + 'avoir pu être répercutée au client.'
          /* En franchise, on ne facture pas la TVA de sa propre initiative : il
             faut opter (un engagement) ou franchir le seuil. Et en BNC, c'est
             l'ENCAISSEMENT qui compte, pas la facture. */
          : `Il reste ${euro(nombre(d['reste']))} HT facturables avant assujettissement immédiat. `
            + 'Tu peux repousser un encaissement à l’an prochain, ou opter pour la TVA — un '
            + 'engagement, à voir avec ton expert-comptable.',
        action: franchi ? 'Régulariser' : 'Voir le détail'
      };
    }

    case 'plafond-micro':
      return {
        intitule: d['depasse'] === true
          ? 'Plafond du régime micro dépassé'
          : 'Plafond du régime micro proche',
        contexte: `${euro(nombre(d['ca']))} HT encaissés sur ${euro(nombre(d['plafond']))} HT de plafond. `
          + 'Un seul dépassement ne te sort pas du micro si tu repasses sous le plafond '
          + 'l’année suivante ; deux années de suite, oui.',
        action: 'Voir le détail'
      };

    case 'livre-recettes-incomplet':
      return {
        intitule: pluriel(
          sujet.nombre,
          'recette sans mode de règlement',
          'recettes sans mode de règlement'
        ),
        contexte: 'Le mode de règlement est une mention obligatoire du livre des recettes.',
        action: 'Compléter'
      };

    case 'foyer-fiscal-incomplet':
      return {
        intitule: 'Compléter ton foyer fiscal',
        contexte: `Il manque : ${texte(d['manquants'])}. Au barème, ton impôt n’est pas calculable sans eux — `
          + 'et « Tu peux te verser » attend plutôt que de le compter pour zéro. Zéro est une réponse.',
        action: 'Compléter'
      };

    case 'bareme-a-verifier':
      return {
        intitule: 'Barème à revérifier',
        contexte: `Dernière vérification en ${moisLisible(texte(d['verifieLe']))}. Les taux `
          + 'changent au 1er janvier et, depuis 2024, en cours d’année : compare avec urssaf.fr.',
        action: 'Vérifier'
      };

    default:
      /* Un identifiant inconnu ne doit pas faire tomber le panneau : la ligne
         s'affiche sans texte, ce qui se voit — et ce qui se voit se corrige. */
      return { intitule: sujet.id, contexte: '', action: 'Voir' };
  }
}
