import { enregistrerLesRangees } from '../../state/ecritures.rangement';
import type { Rangement } from '../../state/selecteurs.rangement';
import { moisDe, type Mois } from '../../domain/types';
import { enumerer } from '../questionsDuReleve';
import { moisSeul } from '../screens/Tresorerie.lecture';
import s from './EnregistrerLesRangees.module.css';

const pluriel = (n: number, un: string, plusieurs = `${un}s`): string => `${n} ${n > 1 ? plusieurs : un}`;

const de = (m: Mois): string => (/^[ao]/u.test(moisSeul(m)) ? `d’${moisSeul(m)}` : `de ${moisSeul(m)}`);

/** « 9 lignes rapprochées : 2 factures encaissées, 3 échéances payées. » — et ce qui a été refusé, avec son motif. */
export function bilanDe({ lignes, factures, echeances, refus }: ReturnType<typeof enregistrerLesRangees>): string {
  const effets = [
    ...(factures > 0 ? [pluriel(factures, 'facture encaissée', 'factures encaissées')] : []),
    ...(echeances > 0 ? [pluriel(echeances, 'échéance payée', 'échéances payées')] : [])
  ];
  const fait = lignes === 0 ? '' : `${pluriel(lignes, 'ligne rapprochée', 'lignes rapprochées')}${effets.length === 0 ? '' : ` : ${effets.join(', ')}`}. `;
  return `${fait}${[...new Set(refus)].join(' ')}`.trim();
}

/**
 * Ce que FREEL a rangé, et l'unique geste qui l'écrit (planche
 * `releve-par-rubrique.html`). Un geste, et pas aucun : encaisser une facture
 * l'inscrit au livre des recettes, qui ne s'efface pas.
 */
export function EnregistrerLesRangees({ rangees, onFait }: { readonly rangees: readonly Rangement[]; readonly onFait: (bilan: string) => void }) {
  if (rangees.length === 0) return null;
  const n = rangees.length;
  const factures = new Set(rangees.flatMap((x) => x.ecritures.filter((e) => e.nature === 'recette' && e.aPayer === true).map((e) => e.id))).size;
  const echeances = new Set(rangees.flatMap((x) => x.ecritures.filter((e) => e.nature === 'echeance' && e.aPayer === true).map((e) => e.id))).size;
  /* Le relevé montre un mois : sans le dire, le bouton semblait n'enregistrer que lui. */
  const mois = rangees.map((x) => moisDe(x.mouvement.date)).sort();
  const [premier, dernier] = [mois[0], mois.at(-1)];
  const etendue = premier === undefined || dernier === undefined || premier === dernier ? '' : `, ${de(premier)} à ${moisSeul(dernier)}`;
  const effets = [
    ...(factures > 0 ? [factures > 1 ? `${factures} factures deviennent payées` : 'Une facture devient payée'] : []),
    ...(echeances > 0 ? [echeances > 1 ? `${echeances} échéances deviennent réglées` : 'une échéance devient réglée'] : [])
  ].join(', ').replace(/^./u, (c) => c.toUpperCase());
  /* Tout le reste s'est rapproché seul : il ne reste que des factures, et le geste dit ce qu'il fait. */
  const queDesFactures = rangees.every((x) => x.ecritures.some((e) => e.nature === 'recette' && e.aPayer === true));
  return (
    <div className={s.bloc} role="group" aria-label="Lignes reconnues, à rapprocher">
      <b>{queDesFactures ? `${pluriel(factures, 'facture payée', 'factures payées')} d’après ton relevé` : `${pluriel(n, 'ligne reconnue', 'lignes reconnues')}${etendue}`}</b>
      <small>{queDesFactures ? `${enumerer(rangees.map((x) => x.nom))}. À confirmer : une facture encaissée entre au livre des recettes.` : `${effets === '' ? '' : `${effets}. `}Une ligne se corrige encore après.`}</small>
      <button type="button" onClick={() => onFait(bilanDe(enregistrerLesRangees(new Set(rangees.map((x) => x.mouvement.id)))))}>{queDesFactures ? `Marquer payée${factures > 1 ? 's' : ''}` : 'Tout rapprocher'}</button>
    </div>
  );
}
