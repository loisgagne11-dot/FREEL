import styles from './BarreRepartition.module.css';

/** Les teintes d'une part : les quatre charges, ce qui est à soi, la série en retrait, deux états. */
export type TeintePart = 'impot' | 'urssaf' | 'tva' | 'cfe' | 'vert' | 'vertLeger' | 'retrait' | 'ambre' | 'rouge';

export interface PartRepartition {
  readonly cle: string;
  readonly montant: number;
  readonly teinte: TeintePart;
  /** Le nom de la part, dit au lecteur d'écran quand le segment s'ouvre. */
  readonly libelle?: string;
  /** Son nom court, écrit sous le segment quand la barre est `nommee` et qu'il y tient. */
  readonly court?: string;
}

/**
 * La part du total sous laquelle un nom ne s'écrit plus : selon SA longueur.
 *
 * Environ 7 px par lettre à 12 px, plus 8 de marge, sur la barre la plus
 * étroite (une carte à 390 px, environ 340 px). Un seuil unique calé sur
 * « URSSAF » taisait « Impôt » à 14 % du dû de la démonstration — le segment
 * même que la décision devait nommer. Sous son seuil, le nom serait coupé
 * (« URS »), qu'on lirait moins bien que rien : la part reste nommée par la
 * légende, dans le même ordre.
 */
export const partMinimumNommee = (nom: string): number => (nom.length * 7 + 8) / 340;

/**
 * La barre de répartition de la planche (`e-split`) : un total en segments
 * proportionnels, à bouts ronds, séparés de 3 px.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * UNE IMAGE DES NOMBRES, JAMAIS LEUR SEULE PLACE
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Elle dit d'un coup d'œil que l'URSSAF pèse six fois l'impôt ; elle ne dit
 * pas combien. Les montants sont écrits à côté, ligne par ligne — et la barre
 * porte en `aria-label` la phrase que l'appelant écrit, sans quoi un lecteur
 * d'écran ne rencontrerait que des `<i>` vides.
 *
 * Une part minuscule garde 8 px : 29 € de TVA sur 1 999 € feraient un trait
 * d'un pixel, qu'on prendrait pour une bordure. Une part nulle n'a pas de
 * segment — un rond de 8 px dirait qu'il y a quelque chose.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * QUAND UNE PART S'OUVRE (lot 50)
 * ─────────────────────────────────────────────────────────────────────────
 *
 * « Au clic sur un composant, je vois tous les détails qui le composent »
 * (décision 27) : avec `onOuvrir`, chaque segment devient un bouton. Hors de
 * la tabulation — sa légende, juste dessous, porte les mêmes gestes en lignes
 * de 44 px, et six arrêts de plus pour les mêmes six parts n'aideraient
 * personne au clavier. Sa cible monte à 44 px au-dessus et au-dessous du trait
 * de 12 : on l'attrape au doigt.
 *
 * Construite au lot 49 avec son premier usage (« Ce qui est dû »), commune dès
 * lui : le Pilote la reprend au lot 52 pour l'équation du solde.
 */
export function BarreRepartition(
  { parts, libelle, onOuvrir, ouverte = null, nommee = false }: {
    readonly parts: readonly PartRepartition[];
    readonly libelle: string;
    /**
     * Écrire le nom court de chaque part sous son segment.
     *
     * Impôt (violet) et TVA (bleu) se confondent en protanopie, à ΔE 1,9 en
     * thème sombre (`verifier:palette`) ; ils se touchent dès que l'URSSAF
     * est à zéro. Une pastille de légende ne les sépare pas : elle porte la
     * même couleur. Le propriétaire a tranché le 6/12 : nommer, plutôt que
     * re-nuancer la palette pour tous.
     */
    readonly nommee?: boolean;
    readonly onOuvrir?: (cle: string) => void;
    /** La part dont le détail est ouvert. */
    readonly ouverte?: string | null;
  }
) {
  const visibles = parts.filter((p) => p.montant > 0);
  if (visibles.length === 0) return null;
  const total = visibles.reduce((s, p) => s + p.montant, 0);
  const noms = nommee && (
    <div className={styles.noms} aria-hidden="true" data-testid="noms-de-la-barre">
      {visibles.map((p) => (
        <span key={p.cle} style={{ flex: `${p.montant} 1 0`, minWidth: 8 }}>
          {p.court !== undefined && p.montant / total >= partMinimumNommee(p.court) ? p.court : ''}
        </span>
      ))}
    </div>
  );
  if (onOuvrir !== undefined) {
    return (<>
      <div className={styles.barre} role="group" aria-label={libelle}>
        {visibles.map((p) => (
          <button
            key={p.cle}
            type="button"
            tabIndex={-1}
            className={`${styles.segment} ${styles[p.teinte]}`}
            style={{ flex: `${p.montant} 1 0`, minWidth: 8 }}
            aria-label={p.libelle}
            aria-expanded={ouverte === p.cle}
            onClick={() => onOuvrir(p.cle)}
          />
        ))}
      </div>
      {noms}
    </>);
  }
  return (<>
    <div className={styles.barre} role="img" aria-label={libelle}>
      {visibles.map((p) => (
        <i
          key={p.cle}
          className={styles[p.teinte]}
          style={{ flex: `${p.montant} 1 0`, minWidth: 8 }}
        />
      ))}
    </div>
    {noms}
  </>);
}
