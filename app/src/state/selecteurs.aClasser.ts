import { cleDeLibelle } from '../domain/calculs/banque.regles';
import { ecrituresRattachees } from '../domain/calculs/banque.regroupements';
import { estUneDesSiennes } from '../domain/calculs/depenses.prevues';
import type { Faits } from './schema';
import { lecteurDeCategories } from './selecteurs.categories';
import { fournisseurDepuisLibelle } from './selecteurs.achats.suivi';

/** Les achats d'un même commerçant que rien ne dit encore : repas, matériel, autre chose. */
export interface AchatsAClasser {
  readonly cle: string;
  readonly chez: string;
  readonly total: number;
  readonly ids: readonly string[];
}

/**
 * Les achats du relevé sans catégorie, commerçant par commerçant.
 *
 * « Table Demo » : un paiement par carte se note seul, mais aucun mot
 * n'y dit « restaurant ». Rapprochés, ces achats ne se demandaient plus nulle part, et
 * « la sélection ne me permet pas de classer un repas comme repas » (propriétaire, 23/12).
 */
export function achatsAClasser(faits: Faits): readonly AchatsAClasser[] {
  // Ce que le libellé ou un autre achat dit déjà ne se demande plus.
  const lire = lecteurDeCategories(faits);
  const rattachees = ecrituresRattachees(faits);
  const groupes = new Map<string, AchatsAClasser>();
  for (const d of faits.depenses) {
    if (lire(d).categorie !== null || !rattachees.has(d.id) || faits.depensesRecurrentes.some((r) => estUneDesSiennes(d, r))) continue;
    const chez = fournisseurDepuisLibelle(d.fournisseur) || d.libelle || 'Sans libellé';
    const cle = cleDeLibelle(chez) ?? chez;
    const g = groupes.get(cle);
    groupes.set(cle, { cle, chez, total: Math.round(((g?.total ?? 0) + d.montantTtc) * 100) / 100, ids: [...(g?.ids ?? []), d.id] });
  }
  return [...groupes.values()].sort((a, b) => b.total - a.total || a.chez.localeCompare(b.chez, 'fr'));
}
