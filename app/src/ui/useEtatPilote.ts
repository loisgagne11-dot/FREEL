import { useEffect, useMemo, useState } from 'react';
import type { Faits } from '../state/schema';
import type { EtatPilote } from '../state/selecteurs.pilote';

/**
 * L'état du Pilote, calculé par un module chargé à la demande.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * `null` N'EST PAS UN DISPONIBLE À ZÉRO
 * ─────────────────────────────────────────────────────────────────────────
 *
 * La provision d'impôt emporte le barème et le pipeline des encaissements
 * attendus : sortie de l'entrée au lot 70 (voir `selecteurs.pilote`). Tant
 * qu'elle n'est pas là, le héros ne montre aucun montant. Calculer le
 * versable sans elle, le temps du chargement, inviterait à se verser l'impôt
 * de l'année — le chiffre le plus faux que l'écran puisse afficher.
 *
 * L'import part à l'évaluation de ce module, pas au montage : le héros est ce
 * que l'utilisateur vient lire, il n'attend pas le premier rendu pour partir.
 */
type Module = typeof import('../state/selecteurs.pilote');

let module: Module | null = null;
const chargement: Promise<Module> = import('../state/selecteurs.pilote')
  .then((m) => { module = m; return m; });
// Un échec réseau se dira au prochain essai, par le filet d'erreur de l'écran ;
// ici, il ne doit pas devenir une promesse rejetée sans lecteur.
chargement.catch(() => undefined);

export interface EtatDuPilote {
  readonly etat: EtatPilote;
  readonly motifsDuBandeau: readonly string[] | null;
}

export function useEtatPilote(faits: Faits): EtatDuPilote | null {
  const [charge, setCharge] = useState<Module | null>(() => module);
  useEffect(() => {
    if (charge !== null) return;
    let vivant = true;
    chargement.then((m) => { if (vivant) setCharge(m); }).catch(() => undefined);
    return () => { vivant = false; };
  }, [charge]);
  return useMemo(() => {
    if (charge === null) return null;
    // Recalculé à chaque changement de faits, jamais stocké.
    const etat = charge.etatPilote(faits);
    return { etat, motifsDuBandeau: charge.motifsDuBandeauPilote(etat) };
  }, [charge, faits]);
}
