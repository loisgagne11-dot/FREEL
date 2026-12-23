import { useMemo } from 'react';
import { TAUX_CREDIT_DE_DEPART } from '../../domain/bareme/tauxCredit';
import { type Financement, type ProjetImmobilier, financer } from '../../domain/calculs/financement';
import type { Resolution } from '../../domain/types';
import type { Faits } from '../../state/schema';
import { moisCourant } from '../../state/selecteurs';
import { foyerDe } from '../../state/selecteurs.foyer';
import type { RevenuRetenu, SyntheseBanque } from '../../state/selecteurs.synthese.banque';

/** Le projet complet : ce qui est enregistré, par-dessus les valeurs de départ. */
export type Projet = ProjetImmobilier;

/** Notaire dans l'ancien : 7 à 8 % du prix. Le haut de la fourchette ne fait pas manquer d'argent à la signature. */
const NOTAIRE_DE_DEPART = 8;
const DUREE_SANS_REGLE = 20;

function projetDeDepart(faits: Faits, dureeMax: Resolution<number>): Projet {
  const autres = foyerDe(faits, Number(moisCourant().slice(0, 4))).autresRevenusFoyer ?? 0;
  return {
    prix: null, notairePourcent: NOTAIRE_DE_DEPART, travaux: 0, garantie: 0, apport: 0,
    dureeAnnees: dureeMax.statut === 'refuse' ? DUREE_SANS_REGLE : dureeMax.valeur,
    tauxPourcent: TAUX_CREDIT_DE_DEPART.valeur,
    aDeux: autres > 0, autreRevenu: Math.round(autres / 12), creditsEnCours: 0,
    lecture: 'depuis_le_debut', loyer: 0, epargne: null, coEmprunteur: '', experience: '', preavis: ''
  };
}

/** Le projet, le revenu lu et ce qu'ils permettent, pour l'écran et le dossier imprimé. */
export interface Dossier {
  readonly projet: Projet;
  readonly revenu: Resolution<RevenuRetenu>;
  /** `null` quand le revenu ou la règle du taux d'effort ne se calcule pas. */
  readonly financement: Financement | null;
}

export function useDossier(faits: Faits, s: SyntheseBanque): Dossier {
  return useMemo(() => {
    const projet = { ...projetDeDepart(faits, s.dureeMax), ...faits.projetImmobilier };
    const revenu = projet.lecture === 'avis' && s.revenuDesAvis.statut !== 'refuse' ? s.revenuDesAvis : s.revenuDepuisLeDebut;
    return {
      projet, revenu,
      financement: revenu.statut === 'refuse' || s.tauxEffort.statut === 'refuse'
        ? null : financer(revenu.valeur.mensuel, s.tauxEffort.valeur, projet)
    };
  }, [faits, s]);
}
