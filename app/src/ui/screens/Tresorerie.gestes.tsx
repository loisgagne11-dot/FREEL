import { useState } from 'react';
import type { PeriodeUrssaf } from '../../domain/calculs/declarations';
import type { Echeance } from '../../domain/calculs/provisions';
import type { SortieDeCharge } from '../../domain/calculs/sortiesDeCharges';
import type { Faits } from '../../state/schema';
import { enregistrerPaiement } from '../../state/ecritures.echeances';
import { echeancesDuComptePro } from '../../state/selecteurs';
import { DeclarationUrssaf } from '../components/DeclarationUrssaf';
import { FormulairePaiement } from '../components/FormulairePaiement';
import { useToast } from '../components/Toasts';
import { compositionDeLaProvision } from '../partsDuCompte';
import t from './Tresorerie.page.module.css';

/* ── Les gestes, les mêmes qu'à l'échéancier ────────────────────────────── */

const classeDe = (grand: boolean): string => (grand ? `${t.bouton} ${t.vert} ${t.pleineLargeur}` : t.geste ?? '');

export const Declarer = ({ periode, libelle, grand = false }: { readonly periode: PeriodeUrssaf; readonly libelle: string; readonly grand?: boolean }) =>
  <DeclarationUrssaf periode={periode} libelle={libelle} classeDeclencheur={classeDe(grand)} classeConteneur={t.forme} />;

export function Payer({ e, libelle, grand = false }: { readonly e: Echeance; readonly libelle: string; readonly grand?: boolean }) {
  const signaler = useToast();
  const [ouvert, setOuvert] = useState(false);
  if (!ouvert) return <button type="button" className={classeDe(grand)} onClick={() => setOuvert(true)}>{libelle}</button>;
  return (
    <div className={t.forme}>
      <FormulairePaiement focaliser montantAppele={e.montant} libelleValider="Confirmer le paiement" onAnnuler={() => setOuvert(false)}
        onValider={(le, montant) => { enregistrerPaiement(e.id, le, montant); signaler('Paiement enregistré, retiré de ce qui est provisionné.'); }} />
    </div>
  );
}

/** Le geste d'une sortie : payer l'appel, ou déclarer la période close ; rien pour une période en cours. */
export function GesteDeSortie({ s, faits }: { readonly s: SortieDeCharge; readonly faits: Faits }) {
  const e = echeancesDuComptePro(faits).find((x) => x.payeeLe === null && x.nature === s.nature && x.echeanceLe === s.le);
  if (e !== undefined) return <Payer e={e} libelle="Payer" />;
  if (s.nature !== 'urssaf') return null;
  const periode = compositionDeLaProvision(faits, 'urssaf').aDeclarer;
  return periode === null || periode.limite !== s.le ? null : <Declarer periode={periode} libelle="Déclarer" />;
}
