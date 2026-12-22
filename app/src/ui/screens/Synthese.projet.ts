import { useMemo, useSyncExternalStore } from 'react';
import { TAUX_CREDIT_DE_DEPART } from '../../domain/bareme/tauxCredit';
import { type Financement, type SaisiesDuProjet, financer } from '../../domain/calculs/financement';
import type { Resolution } from '../../domain/types';
import type { Faits } from '../../state/schema';
import type { RevenuRetenu, SyntheseBanque } from '../../state/selecteurs.synthese.banque';

/**
 * Le projet immobilier et le foyer, tels que saisis dans « Emprunter ».
 *
 * Pas des faits de l'activité : ils ne s'enregistrent pas et ne se
 * synchronisent pas. Ils vivent en revanche plus longtemps que l'onglet : on
 * saisit dans « Projet », on relit dans « Synthèse », on exporte. Gardés dans
 * le composant, ils disparaissaient au premier changement d'adresse, et le
 * dossier partait sans le projet.
 *
 * Seul ce que l'utilisateur a changé est gardé, par-dessus les valeurs de
 * départ : un foyer corrigé dans Réglages se voit ici sans rien effacer.
 */
export interface Projet extends SaisiesDuProjet {
  readonly lecture: 'depuis_le_debut' | 'avis';
  readonly loyer: number;
  /** Ce qu'il reste d'épargne une fois l'apport versé ; `null` : pas dit. */
  readonly epargne: number | null;
  /* En mots : le dossier les recopie, rien ne s'en calcule. Vides, ils n'y figurent pas. */
  readonly coEmprunteur: string;
  readonly experience: string;
  readonly preavis: string;
}

let modifie: Partial<Projet> = {};
const abonnes = new Set<() => void>();

export function modifierLeProjet(p: Partial<Projet>): void {
  modifie = { ...modifie, ...p };
  for (const a of abonnes) a();
}

/** Tout rendre aux valeurs de départ. */
export function oublierLeProjet(): void {
  modifie = {};
  for (const a of abonnes) a();
}

const abonner = (a: () => void): (() => void) => { abonnes.add(a); return () => { abonnes.delete(a); }; };

/** Notaire dans l'ancien : 7 à 8 % du prix. Le haut de la fourchette ne fait pas manquer d'argent à la signature. */
const NOTAIRE_DE_DEPART = 8;
const DUREE_SANS_REGLE = 20;

function projetDeDepart(faits: Faits, dureeMax: Resolution<number>): Projet {
  const autres = faits.autresRevenusFoyer ?? 0;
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
  const saisi = useSyncExternalStore(abonner, () => modifie);
  return useMemo(() => {
    const projet = { ...projetDeDepart(faits, s.dureeMax), ...saisi };
    const revenu = projet.lecture === 'avis' && s.revenuDesAvis.statut !== 'refuse' ? s.revenuDesAvis : s.revenuDepuisLeDebut;
    return {
      projet, revenu,
      financement: revenu.statut === 'refuse' || s.tauxEffort.statut === 'refuse'
        ? null : financer(revenu.valeur.mensuel, s.tauxEffort.valeur, projet)
    };
  }, [faits, s, saisi]);
}
