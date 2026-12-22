import { useId } from 'react';
import { useFaits } from '../../state/store';
import { moisCourant, vlAu } from '../../state/selecteurs';
import { foyerDe } from '../../state/selecteurs.pilote';
import { champsDuFoyerManquants } from '../../domain/calculs/provisionImpotRevenu';
import { type Euros, euros } from '../../domain/types';
import { Champ } from '../components/Champ';
import { AvecInfo } from '../components/Intitule';
import styles from './Config.module.css';

/**
 * Réglages › Impôt (lot fiscal, planche `lot52quater-tour2.html`, (c)) : le
 * foyer fiscal en trois groupes — le foyer, ce qui réduit le revenu
 * imposable, ce qui réduit l'impôt.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * OBLIGATOIRE AU BARÈME, ET VIDE PAR DÉFAUT
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Ni « 1 » de parts, ni « 0 € » par défaut : « je n'ai pas renseigné » et
 * « je n'en ai pas » sont deux états, et le second se déclare. Tant qu'un champ
 * est vide, la provision d'impôt s'abstient, « Tu peux te verser » aussi
 * (décision du 6/12), et « À faire » mène ici. Pas de fenêtre bloquante. Le CA
 * de l'exercice n'est pas demandé : il est lu, projection comprise.
 *
 * La section vivait dans « Paramètres fiscaux » sous le nom « Foyer fiscal » ;
 * elle a sa porte depuis que sept faits la composent.
 */
export function Impot() {
  const faits = useFaits((e) => e.faits);
  const definir = useFaits((e) => e.definirFoyerFiscal);
  const id = useId();
  const manquants = champsDuFoyerManquants(foyerDe(faits)).length;
  const m = moisCourant();
  const annee = m.slice(0, 4);
  // « Au barème seulement » (planche) : sous le versement libératoire, rien n'est réclamé.
  const auBareme = !vlAu(faits, m);

  const nombreOuNull = (valeur: string): number | null => (valeur === '' ? null : (Number(valeur) || 0));
  const montant = (
    cle: 'autresRevenusFoyer' | 'versementPerDeductible' | 'pensionsAlimentaires' | 'reductionsImpot' | 'creditsImpot',
    libelle: string, aide: string
  ) => (
    <Champ id={`${id}-${cle}`} libelle={libelle} aide={aide}>
      <input
        id={`${id}-${cle}`} type="number" inputMode="decimal" step="100" min="0" placeholder="À saisir"
        value={faits[cle] ?? ''}
        onChange={(e) => {
          const v = nombreOuNull(e.target.value);
          definir({ [cle]: v === null ? null : euros(v) } as Record<typeof cle, Euros | null>);
        }}
      />
    </Champ>
  );

  return (
    <div className={styles.carte}>
      <AvecInfo libelle="À quoi servent ces sept réponses" info={<>
          Au barème, ces sept faits sont obligatoires&nbsp;: tant qu’un champ est vide, la provision d’impôt et
          « Tu peux te verser » attendent. Zéro est une réponse&nbsp;; vide n’en est pas une. Sous le versement
          libératoire, ils ne servent qu’au comparateur.
        </>}>
        <h2 className={styles.titreCarte}><span>Ton foyer fiscal, {annee}
        {auBareme
          ? manquants > 0 && <> · <span>◇ {manquants} à compléter</span></>
          : <> · <span>facultatif, pour le comparateur</span></>}</span></h2>
      </AvecInfo>

      <h3 className={styles.sousTitreCarte}>Le foyer</h3>
      <div className={styles.formulaire}>
        <Champ
          id={`${id}-parts`} libelle="Parts fiscales"
          aide="Le quotient familial de ton avis d’imposition. Au-delà d’une part (seul) ou de deux (en couple), l’avantage de chaque demi-part est plafonné."
        >
          <input
            id={`${id}-parts`} type="number" inputMode="decimal" step="0.25" min="0.5" placeholder="À saisir"
            value={faits.partsFiscales ?? ''}
            onChange={(e) => definir({ partsFiscales: nombreOuNull(e.target.value) })}
          />
        </Champ>
        <Champ
          id={`${id}-commune`} libelle="Situation"
          aide="Seul ou en couple : elle fixe la décote et les parts de base du quotient familial."
        >
          <select
            id={`${id}-commune`}
            value={faits.impositionCommune === null ? '' : faits.impositionCommune ? 'commune' : 'seul'}
            onChange={(e) => definir({ impositionCommune: e.target.value === '' ? null : e.target.value === 'commune' })}
          >
            <option value="">À saisir</option>
            <option value="seul">Seul·e — célibataire, divorcé·e, veuf·ve</option>
            <option value="commune">Marié·e ou pacsé·e</option>
          </select>
        </Champ>
        {montant('autresRevenusFoyer', 'Autres revenus imposables du foyer',
          'Salaires, pensions, revenus fonciers… nets ; 0 s’il n’y en a pas. Ils fixent la tranche où ton activité s’empile.')}
      </div>

      <h3 className={styles.sousTitreCarte}>Ce qui réduit le revenu imposable</h3>
      <div className={styles.formulaire}>
        {montant('versementPerDeductible', 'Versements sur un PER',
          'Déductibles dans la limite du plafond de ton avis ; 0 si aucun.')}
        {montant('pensionsAlimentaires', 'Pensions alimentaires versées',
          'Déductibles dans les limites légales ; 0 si aucune.')}
      </div>

      <h3 className={styles.sousTitreCarte}>Ce qui réduit l’impôt</h3>
      <div className={styles.formulaire}>
        {montant('reductionsImpot', 'Réductions d’impôt, sur l’année',
          'Dons, investissements… repris de ton dernier avis ; non remboursables. 0 si aucune.')}
        {montant('creditsImpot', 'Crédits d’impôt, sur l’année',
          'Emploi à domicile, garde d’enfant… remboursables : ils allègent ton foyer, pas ce que coûte ton activité. 0 si aucun.')}
      </div>
    </div>
  );
}
