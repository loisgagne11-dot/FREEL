import type { Compte } from '../../domain/calculs/comptes';
import { SANS_COMPTE, TOUS_LES_COMPTES, type FiltreCompte as Filtre } from '../../state/selecteurs.achats.compte';
import styles from './BarrePeriode.module.css';

/**
 * Le filtre par compte — le segment « Tous · Qonto · BNP · Perso » du handoff
 * (`PeriodBar`, `acctseg`), qui s'y lit à droite de la barre de période.
 *
 * Même dessin que les mailles de la période : c'est le même geste (restreindre
 * la vue), et deux familles de boutons segmentés différentes laisseraient croire
 * à deux familles de filtres.
 *
 * Il ne s'affiche que s'il y a un compte à choisir : un segment « Tous » seul
 * est un bouton qui ne fait rien. « Non précisé » n'est offert que s'il reste
 * des lignes sans compte (`sansCompte`) — voir `aDesLignesSansCompte`.
 */
export function SegmentCompte(
  { comptes, valeur, sansCompte, onChoisir }: {
    readonly comptes: readonly Compte[];
    readonly valeur: Filtre;
    readonly sansCompte: boolean;
    readonly onChoisir: (filtre: Filtre) => void;
  }
) {
  if (comptes.length === 0) return null;
  const choix: readonly { readonly id: Filtre; readonly libelle: string }[] = [
    { id: TOUS_LES_COMPTES, libelle: 'Tous' },
    ...comptes.map((c) => ({ id: c.id, libelle: c.libelle })),
    ...(sansCompte ? [{ id: SANS_COMPTE, libelle: 'Non précisé' }] : [])
  ];
  return (
    <div className={`${styles.segments} ${styles.aLaLigne}`} role="group" aria-label="Compte">
      {choix.map((c) => (
        <button
          key={c.id}
          type="button"
          className={`${styles.segment} ${valeur === c.id ? styles.actif : ''}`}
          aria-pressed={valeur === c.id}
          onClick={() => onChoisir(c.id)}
        >
          {c.libelle}
        </button>
      ))}
    </div>
  );
}
