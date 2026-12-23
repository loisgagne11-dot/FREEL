import { type Euros, euros } from '../domain/types';
import type { EcritureRapprochable } from '../domain/calculs/banque';
import { ecrituresRattachees } from '../domain/calculs/banque.regroupements';
import { LIBELLE_NATURE_MOUVEMENT } from '../domain/calculs/mouvementsCompte';
import { estPayee } from '../domain/calculs/provisions';
import { partsDe } from '../domain/calculs/tvaEnDedans';
import type { Faits, Recette } from './schema';
import { LIBELLE_NATURE } from './selecteurs';

/**
 * Ce qu'une ligne de relevé peut venir confirmer.
 *
 * Sorti de `selecteurs.achats` : l'Analyse classe aussi des débits, et doit
 * poser la même question sans télécharger l'écran Achats.
 */

/**
 * Ce que le client verse : TVA comprise, le même montant que `soldeDerive`.
 *
 * Le hors-taxes servait ici : 1 200 € reçus cherchaient une facture de 1 000 €
 * et ne la trouvaient jamais, dès qu'on facturait la TVA.
 */
export function recuDe(r: Recette): Euros {
  const { ht, tva } = partsDe(r);
  return euros(Math.round((ht + (tva ?? 0)) * 100) / 100);
}

/**
 * Dépenses, recettes, échéances et saisies ensemble, avec leur sens : c'est le
 * domaine qui décide ce qu'un débit peut régler. Les rassembler ici évite que
 * chaque écran ait à connaître cette règle.
 */
export function ecrituresRapprochables(faits: Faits): readonly EcritureRapprochable[] {
  const rattachees = ecrituresRattachees(faits);

  const depenses = faits.depenses.map((d) => ({
    id: d.id,
    libelle: d.libelle || d.fournisseur,
    montant: d.montantTtc,
    date: d.payeeLe,
    nature: 'depense' as const,
    horsBanque: d.rapprochement === 'sans_banque',
    dejaRapprochee: rattachees.has(d.id)
  }));

  // L'avoir y est, à son signe : le solde le compte déjà, et son remboursement
  // classé « sans contrepartie » le retirait une seconde fois.
  const recettes = faits.recettes
    .filter((r) => r.encaisseeLe !== null)
    .map((r) => ({
      id: r.id,
      libelle: r.libelle || r.clientNom,
      montant: recuDe(r),
      date: r.encaisseeLe,
      nature: 'recette' as const,
      dejaRapprochee: rattachees.has(r.id)
    }));

  /* Toutes, acomptes d'impôt compris même quand l'année se règle depuis le
     compte personnel : filtrées, le prélèvement de décembre sur ce compte-ci
     perdait son échéance dès qu'un virement de novembre comprenait 600 €
     d'impôt, et 150 € partis revenaient au solde. Rattachée, la ligne prouve
     d'où l'argent est sorti (`echeancesDuComptePro`). */
  const echeances = faits.echeances.map((e) => ({
    id: e.id,
    libelle: LIBELLE_NATURE[e.nature],
    montant: e.montantPaye ?? e.montant,
    date: e.payeeLe ?? e.echeanceLe,
    nature: 'echeance' as const,
    aPayer: !estPayee(e),
    dejaRapprochee: rattachees.has(e.id)
  }));

  // Les saisies du compte : une ligne de relevé qui les retrouve s'y rattache au
  // lieu d'être classée « sans contrepartie » et comptée une seconde fois.
  const compte = faits.mouvementsDuCompte.map((m) => ({
    id: m.id,
    libelle: m.libelle || LIBELLE_NATURE_MOUVEMENT[m.nature],
    montant: m.montant,
    date: m.date,
    nature: 'compte' as const,
    dejaRapprochee: rattachees.has(m.id)
  }));

  return [...depenses, ...recettes, ...echeances, ...compte];
}
