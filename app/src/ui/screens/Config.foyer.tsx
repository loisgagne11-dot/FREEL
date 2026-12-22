import { useFaits } from '../../state/store';
import { moisCourant, vlAu } from '../../state/selecteurs';
import { foyerDe } from '../../state/selecteurs.pilote';
import { champsDuFoyerManquants } from '../../domain/calculs/provisionImpotRevenu';
import { type Euros, euros } from '../../domain/types';
import { eur } from '../format';
import { Montant } from '../components/Montant';
import { Ligne, Segments, SousTitre, TitreSection } from './Config.ligne';
import styles from './Config.module.css';

type CleMontant = 'autresRevenusFoyer' | 'versementPerDeductible' | 'pensionsAlimentaires' | 'reductionsImpot' | 'creditsImpot';

/**
 * Réglages › Foyer fiscal (planche `lot52quater-tour2.html`, (c)) : le foyer en trois groupes — le foyer, ce qui réduit le revenu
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
 * La section s'appelait « Impôt » ; ses sept faits sont ceux du foyer, et l'impôt
 * de l'activité se lit ailleurs (Analyse, Obligations).
 */
export function Foyer() {
  const faits = useFaits((e) => e.faits);
  const definir = useFaits((e) => e.definirFoyerFiscal);
  const manquants = champsDuFoyerManquants(foyerDe(faits)).length;
  const m = moisCourant();
  // « Au barème seulement » (planche) : sous le versement libératoire, rien n'est réclamé.
  const auBareme = !vlAu(faits, m);
  const souci = (absent: boolean) => (absent && auBareme ? { texte: 'À saisir', ton: 'ambre' as const } : null);

  const nombreOuNull = (valeur: string): number | null => (valeur === '' ? null : (Number(valeur) || 0));
  const montant = (cle: CleMontant, id: string, libelle: string, aide: string) => {
    const v = faits[cle];
    return (
      <Ligne id={id} libelle={libelle} chiffre valeur={v === null ? null : <Montant>{eur(v)}</Montant>}
        vide="non renseigné" souci={souci(v === null)} aide={aide}>
        <input aria-label={libelle} type="number" inputMode="decimal" step="100" min="0" placeholder="À saisir"
          value={v ?? ''}
          onChange={(e) => {
            const n = nombreOuNull(e.target.value);
            definir({ [cle]: n === null ? null : euros(n) } as Record<typeof cle, Euros | null>);
          }} />
      </Ligne>
    );
  };
  const { partsFiscales: parts, impositionCommune: commune } = faits;

  return (
    <section className={styles.carte}>
      <TitreSection titre="Foyer fiscal" info={<>
        Au barème, ces sept faits sont obligatoires&nbsp;: tant qu’un champ est vide, la provision d’impôt et
        « Tu peux te verser » attendent. Zéro est une réponse&nbsp;; vide n’en est pas une. Sous le versement
        libératoire, ils ne servent qu’au comparateur.
      </>} />
      {(manquants > 0 || !auBareme) && (
        <p className={styles.aide}>
          {auBareme ? <>◇ {manquants} à compléter, pour l’année {m.slice(0, 4)}</> : 'Facultatif, pour le comparateur'}
        </p>
      )}

      <SousTitre>Le foyer</SousTitre>
      <Ligne id="situation" libelle="Situation"
        valeur={commune === null ? null : commune ? 'Marié·e ou pacsé·e' : 'Seul·e'}
        vide="non renseignée" souci={souci(commune === null)}
        aide="Seul·e : célibataire, divorcé·e, veuf·ve. Elle fixe la décote et les parts de base du quotient familial.">
        <Segments libelle="Situation" valeur={commune === null ? null : commune ? 'commune' : 'seul'}
          options={[['seul', 'Seul·e'], ['commune', 'Marié·e ou pacsé·e']]}
          onChange={(v) => definir({ impositionCommune: v === 'commune' })} />
        {commune !== null && (
          <button type="button" className={styles.lienBouton} onClick={() => definir({ impositionCommune: null })}>
            Effacer la réponse
          </button>
        )}
      </Ligne>
      <Ligne id="parts" libelle="Parts fiscales" chiffre
        valeur={parts === null ? null : String(parts).replace('.', ',')} vide="non renseignées"
        souci={souci(parts === null || parts <= 0)}
        aide="Le quotient familial de ton avis d’imposition. Au-delà d’une part (seul) ou de deux (en couple), l’avantage de chaque demi-part est plafonné.">
        <input aria-label="Parts fiscales" type="number" inputMode="decimal" step="0.25" min="0.5" placeholder="À saisir"
          value={parts ?? ''} onChange={(e) => definir({ partsFiscales: nombreOuNull(e.target.value) })} />
      </Ligne>
      {montant('autresRevenusFoyer', 'autres-revenus', 'Autres revenus imposables du foyer',
        'Salaires, pensions, revenus fonciers… nets ; 0 s’il n’y en a pas. Ils fixent la tranche où ton activité s’empile.')}

      <SousTitre>Ce qui réduit le revenu imposable</SousTitre>
      {montant('versementPerDeductible', 'per', 'Versements sur un PER',
        'Déductibles dans la limite du plafond de ton avis ; 0 si aucun.')}
      {montant('pensionsAlimentaires', 'pensions', 'Pensions alimentaires versées',
        'Déductibles dans les limites légales ; 0 si aucune.')}

      <SousTitre>Ce qui réduit l’impôt</SousTitre>
      {montant('reductionsImpot', 'reductions', 'Réductions d’impôt, sur l’année',
        'Dons, investissements… repris de ton dernier avis ; non remboursables. 0 si aucune.')}
      {montant('creditsImpot', 'credits', 'Crédits d’impôt, sur l’année',
        'Emploi à domicile, garde d’enfant… remboursables : ils allègent ton foyer, pas ce que coûte ton activité. 0 si aucun.')}
    </section>
  );
}
