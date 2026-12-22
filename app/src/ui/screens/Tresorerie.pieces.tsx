import type { ReactNode } from 'react';
import type { ClePart } from '../../state/selecteurs.moisParMois';
import { Montant } from '../components/Montant';
import { Sheet } from '../components/Sheet';
import { eur } from '../format';
import { useTelephone } from '../useTelephone';
import t from './Tresorerie.page.module.css';
import p from './Pilote.pieces.module.css';

/** Les pièces communes aux deux cartes de la Trésorerie et à leurs volets. */

export type Cle = 'toi' | ClePart;
export const TEINTE: Readonly<Record<Cle, string>> = {
  toi: 'var(--green)', impot: 'var(--c-impot)', urssaf: 'var(--c-urssaf)', tva: 'var(--c-tva)', cfe: 'var(--c-cfe)'
};
/** « Provisionné », accordé : la TVA et la CFE sont provisionnées, l'impôt l'est. */
export const TITRE_PART: Readonly<Record<Cle, string>> = {
  toi: 'À toi', impot: 'Impôt provisionné', urssaf: 'URSSAF provisionnée', tva: 'TVA provisionnée', cfe: 'CFE provisionnée'
};

/** Un montant signé à l'euro, le vrai moins, et jamais « −0 € ». */
export const Euro = ({ m, plus = false }: { readonly m: number; readonly plus?: boolean }) =>
  <Montant>{plus && Math.round(m) > 0 ? '+' : ''}{eur(Math.round(m) === 0 ? 0 : m)}</Montant>;

/** « ‹ 2026 › » : le compte se lit par année, les flèches s'éteignent là où il n'y a rien. */
export function ChoixAnnee({ an, de, a, onAn }: {
  readonly an: number; readonly de: number; readonly a: number; readonly onAn: (an: number) => void;
}) {
  return (
    <div className={t.pas} role="group" aria-label="Année">
      <button type="button" aria-label="Année précédente" disabled={an <= de} onClick={() => onAn(an - 1)}>‹</button>
      <output className={t.an}>{an}</output>
      <button type="button" aria-label="Année suivante" disabled={an >= a} onClick={() => onAn(an + 1)}>›</button>
    </div>
  );
}

/** Un volet : le tiroir au bureau, la feuille du bas au téléphone — qui cache son titre, donc on l'écrit. */
export function Volet({ titre, surtitre, onFermer, children, teteMuette = false }: {
  readonly titre: string; readonly surtitre?: string; readonly onFermer: () => void; readonly children: ReactNode;
  /** Le contenu porte déjà son titre. */
  readonly teteMuette?: boolean;
}) {
  const telephone = useTelephone();
  return (
    <Sheet ouvert titre={titre} variante={telephone ? 'volet' : 'panneau'} onFermer={onFermer}>
      {surtitre !== undefined && <div className={p.surtitre}>{surtitre}</div>}
      {telephone && !teteMuette && <p className={p.tete} aria-hidden="true">{titre}</p>}
      {children}
    </Sheet>
  );
}
