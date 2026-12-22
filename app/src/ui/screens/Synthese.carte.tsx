import type { ReactNode } from 'react';
import type { SyntheseBanque } from '../../state/selecteurs.synthese.banque';
import type { Dossier } from './Synthese.projet';
import st from './Synthese.banque.module.css';

export interface Vue { readonly s: SyntheseBanque; readonly d: Dossier; readonly telephone: boolean }

export function Carte({ titre, children }: { readonly titre?: string; readonly children: ReactNode }) {
  return <section className={st.carte}>{titre !== undefined && <h3>{titre}</h3>}{children}</section>;
}

export const PourToi = () => <p className={st.pourToi}>Pour toi, ne s’exporte pas</p>;
