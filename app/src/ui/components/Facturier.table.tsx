import type { ReactNode } from 'react';
import styles from './Facturier.module.css';

/**
 * La table des factures (lot 55, maquette `factures-liste.html`) — la liste
 * principale, et « Sans mission » avec un autre logiciel : deux listes des
 * mêmes factures ne se lisent pas de deux façons.
 *
 * UNE TABLE, PAS UNE LISTE : au bureau, les dates et l'état se lisaient à la
 * suite, dans une phrase dont la longueur changeait d'une facture à l'autre —
 * rien ne s'alignait, et comparer deux échéances demandait de les chercher.
 * Les rôles sont posés à la main : au téléphone, la rangée devient une carte
 * (`display: block`), et un navigateur qui voit une table sans affichage de
 * table oublie qu'elle en est une.
 */
export function TableDesFactures({ libelle = 'Factures', children }: { readonly libelle?: string; readonly children: ReactNode }) {
  return (
    <table className={styles.table} role="table" aria-label={libelle}>
      <thead role="rowgroup" className={styles.tableTete}>
        <tr role="row">
          <th role="columnheader" scope="col">Facture</th>
          <th role="columnheader" scope="col">Client</th>
          <th role="columnheader" scope="col">Émise</th>
          <th role="columnheader" scope="col">Échéance</th>
          {/* « Montant » et non « HT » : une facture avec TVA s'y lit TTC, et
              un en-tête HT au-dessus d'un TTC serait faux. */}
          <th role="columnheader" scope="col" className={styles.colNombre}>Montant</th>
          <th role="columnheader" scope="col">État</th>
          <th role="columnheader" scope="col"><span className={styles.horsEcran}>Action</span></th>
        </tr>
      </thead>
      <tbody role="rowgroup">{children}</tbody>
    </table>
  );
}
