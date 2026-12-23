import { useState } from 'react';
import { reprendreLesLignes } from '../../state/ecritures.rangement';
import { defaireRegroupement } from '../../state/ecritures.regroupements';
import type { EcritureRapprochable } from '../../domain/calculs/banque';
import { classeeSeule } from '../../domain/calculs/banque.etat';
import { echeanceDite } from '../components/AvertirEcheance';
import { VirementAvecImpot } from '../components/VirementAvecImpot';
import type { LigneReglee } from '../lignesReglees';
import { Ligne, Retirer } from './Releve.question';
import styles from './Releve.module.css';

/** Une ligne réglée, seule ou à plusieurs : ce qu'elle a réglé, et de quoi la reprendre. */
export function LigneTranchee({ ligne: r, titre = r.titre, montant = r.montant, echeance, compte, prendreLeFocus, enCarte = false, onModifier, onRepondu, onRefus }: {
  readonly ligne: LigneReglee;
  /** Dans une rubrique, sa part seulement : « CFE, 214 € » d'un virement qui en a payé trois. */
  readonly titre?: string;
  readonly montant?: number;
  /** L'échéance que ce débit règle probablement : voir `echeanceDuDebit`. */
  readonly echeance: EcritureRapprochable | null;
  readonly compte: string | null;
  /** On vient d'y répondre : le bouton touché a disparu, le focus va à celui qui reprend. */
  readonly prendreLeFocus: boolean;
  /** Une fois d'une dépense qui revient : son nom, son rythme et son montant se changent d'ici. */
  readonly onModifier?: (() => void) | undefined;
  readonly enCarte?: boolean;
  readonly onRepondu: () => void;
  readonly onRefus: (motif: string) => void;
}) {
  const m = r.groupe === null ? r.lignes[0] : undefined;
  const seule = m !== undefined && classeeSeule(m);
  const versement = m !== undefined && m.rapprocheAvec === null && m.sansContrepartie === 'remuneration';
  const [avecImpot, setAvecImpot] = useState(false);
  const [depliee, setDepliee] = useState(prendreLeFocus || echeance !== null);
  const reprendre = (): void => {
    const motif = r.lignes.length > 0 ? reprendreLesLignes(r.lignes.map((x) => x.id)) : r.groupe !== null ? defaireRegroupement(r.groupe.id) : null;
    if (motif !== null) { onRefus(motif); return; }
    onRepondu();
  };
  const mot = seule ? 'Annuler' : r.groupe !== null || m?.rapprocheAvec != null ? 'Défaire' : 'Reprendre';
  return (
    <Ligne date={r.date} montant={montant} titre={titre} banque={r.banque} details={r.details} compte={compte} enCarte={enCarte}
      depliee={depliee} onDeplier={() => setDepliee(!depliee)}
      gestes={depliee && (
        <>
          {r.sansPiece !== null && <a className={styles.oui} href={`#/achats/piece:${encodeURIComponent(r.sansPiece)}`}>Ajouter la facture</a>}
          {onModifier !== undefined && <button type="button" className={styles.aussi} aria-haspopup="dialog" onClick={onModifier}>Nom, montant, rythme</button>}
          {versement && m.montant < 0 && !avecImpot && (
            <button type="button" className={styles.aussi} onClick={() => setAvecImpot(true)}>
              {m.impot == null ? 'Il comprend de l’impôt' : 'Changer la part d’impôt'}
            </button>
          )}
          <button type="button" className={styles.lien} autoFocus={prendreLeFocus} aria-label={`${mot}, ${titre}`} onClick={reprendre}>{mot}</button>
        </>
      )}
      suite={!depliee ? null : avecImpot && m !== undefined
        ? <VirementAvecImpot mouvement={m} onFini={() => setAvecImpot(false)} />
        : (
          <>
            {/* Les lignes classées avant que les échéances soient proposées :
                rien d'autre ne dit qu'elles comptent en double. */}
            {echeance !== null && (
              <p className={styles.etat}>
                Même montant qu’une échéance ({echeanceDite(echeance)}). Si c’est elle, elle compte deux
                fois&nbsp;: reprends la ligne pour l’y rattacher.
              </p>
            )}
            {/* À plusieurs, on défait d'abord : retirer un seul des deux virements
                laisserait payées des échéances que l'autre ne couvre plus. */}
            {m !== undefined && <Retirer mouvement={m} />}
          </>
        )} />
  );
}
