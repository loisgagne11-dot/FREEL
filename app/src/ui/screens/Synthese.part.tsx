import { type ReactNode, useState } from 'react';
import st from './Synthese.part.module.css';

/**
 * Une partie qui se plie, son montant toujours lisible dans l'en-tête.
 *
 * `details` et non `CartePliable` : l'en-tête d'ici porte un titre, un montant
 * et une phrase, et reste le même plié ou non — la carte pliable, elle, ne
 * montre son résumé que repliée. Ouverte au bureau, repliée au téléphone.
 */
export function Partie({ titre, montant, sous, ouverte, ton, children }: {
  readonly titre: ReactNode;
  readonly montant?: ReactNode;
  readonly sous?: ReactNode;
  readonly ouverte: boolean;
  readonly ton?: 'regler' | 'expliquer' | 'bon';
  readonly children: ReactNode;
}) {
  /* L'état d'ouverture ne se décide qu'à l'arrivée. Lu à chaque rendu, il
     refermait « Modifier » dès le premier chiffre du prix tapé au téléphone. */
  const [auDepart] = useState(ouverte);
  return (
    <details className={st.partie} open={auDepart}>
      <summary>
        <span className={`${st.titre} ${ton === undefined ? '' : st[ton]}`}>{titre}</span>
        {montant !== undefined && <span className={st.montant}>{montant}</span>}
        {sous !== undefined && <span className={st.sous}>{sous}</span>}
      </summary>
      <div className={st.detail}>{children}</div>
    </details>
  );
}

/** Un libellé à gauche, sa valeur à droite. */
export function Ligne({ libelle, fort = false, children }: {
  readonly libelle: ReactNode; readonly fort?: boolean; readonly children: ReactNode;
}) {
  return (
    <div className={fort ? `${st.li} ${st.fort}` : st.li}>
      <span>{libelle}</span>
      <b>{children}</b>
    </div>
  );
}
