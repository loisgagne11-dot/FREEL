import { useEffect, useState } from 'react';
import { classerDepenses, reprendreLesLignes } from '../../state/ecritures.rangement';
import { defaireRegroupement } from '../../state/ecritures.regroupements';
import type { EcritureRapprochable } from '../../domain/calculs/banque';
import { classeeSeule } from '../../domain/calculs/banque.etat';
import { REPAS, categoriesProposees, estCategorieDepense, nomDeCategorie } from '../../domain/calculs/depenses.categories';
import { useFaits } from '../../state/store';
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
  const achat = useFaits((e) => (m?.rapprocheAvec == null ? undefined : e.faits.depenses.find((d) => d.id === m.rapprocheAvec && d.recurrenteId == null)));
  const [avecImpot, setAvecImpot] = useState(false);
  const [depliee, setDepliee] = useState(prendreLeFocus || echeance !== null);
  /* Répondre à la suivante replie celle d'avant : cinq réponses dépliées repoussaient les questions hors de l'écran. */
  useEffect(() => { if (enCarte && !prendreLeFocus && echeance === null) setDepliee(false); }, [enCarte, prendreLeFocus, echeance]);
  const reprendre = (): void => {
    const motif = r.lignes.length > 0 ? reprendreLesLignes(r.lignes.map((x) => x.id)) : r.groupe !== null ? defaireRegroupement(r.groupe.id) : null;
    if (motif !== null) { onRefus(motif); return; }
    onRepondu();
  };
  /* « Annuler » laissait chercher où choisir ensuite : elle repasse en question, avec toutes ses réponses. */
  const mot = seule ? 'Changer de rubrique' : r.groupe !== null || m?.rapprocheAvec != null ? 'Défaire' : 'Reprendre';
  return (
    <Ligne date={r.date} montant={montant} titre={enCarte && echeance === null ? <><span aria-hidden="true" className={styles.faite}>✓ </span>{titre}</> : titre} banque={r.banque} details={r.details} compte={compte} enCarte={enCarte}
      depliee={depliee} onDeplier={() => setDepliee(!depliee)}
      gestes={depliee && (
        <>
          {r.sansPiece !== null && <a className={enCarte ? styles.aussi : styles.oui} href={`#/achats/piece:${encodeURIComponent(r.sansPiece)}`}>{achat?.categorie === REPAS ? 'Photo du ticket' : 'Ajouter la facture'}</a>}
          {achat !== undefined && onModifier === undefined && (
            <label className={styles.categorie}>{!enCarte && 'Catégorie'}
              <select value={achat.categorie ?? ''} aria-label={`Catégorie, ${titre}`} onChange={(e) => classerDepenses(new Set([achat.id]), estCategorieDepense(e.target.value) ? e.target.value : null)}>
                <option value="">Sans catégorie</option>
                {categoriesProposees(achat.categorie ?? null).map((c) => <option key={c} value={c}>{nomDeCategorie(c)}</option>)}
              </select>
            </label>
          )}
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
            {m !== undefined && !enCarte && <Retirer mouvement={m} />}
          </>
        )} />
  );
}
