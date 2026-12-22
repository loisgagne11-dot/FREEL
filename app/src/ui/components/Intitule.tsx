import type { ReactNode } from 'react';
import { Info } from './Info';
import styles from './Intitule.module.css';

/**
 * L'intitulé d'un champ, et son explication repliée derrière un « i ».
 *
 * Un formulaire montrait un paragraphe sous chaque champ : on lisait sept
 * explications pour en remplir un. Le « i » est à côté de l'étiquette, jamais
 * DEDANS : un clic sur un bouton logé dans un `label` active aussi le champ.
 *
 * `idAide` garde le lien `aria-describedby` que le champ portait déjà : replié,
 * le texte reste dans l'arbre d'accessibilité et le lecteur d'écran le lit.
 */
export function Intitule(
  { pour, libelle, idAide, classe, children }: {
    readonly pour: string;
    readonly libelle: string;
    readonly idAide?: string;
    readonly classe?: string | undefined;
    /** L'explication. */
    readonly children: ReactNode;
  }
) {
  return (
    <span className={styles.intitule}>
      <label className={classe} htmlFor={pour}>{libelle}</label>
      <Info libelle={`Explication : ${libelle}`}><span id={idAide}>{children}</span></Info>
    </span>
  );
}

/**
 * Un titre et son « i », côte à côte — le « i » HORS du titre.
 *
 * Logé dedans, il en change le nom : un lecteur d'écran qui saute de titre en
 * titre lisait « Tes seuils de l'année » suivi de quatre lignes sur la
 * franchise de TVA, à chaque passage.
 */
export function AvecInfo(
  { libelle, info, children }: {
    readonly libelle: string;
    readonly info: ReactNode;
    /** Le titre, et lui seul. */
    readonly children: ReactNode;
  }
) {
  return (
    <div className={styles.titre}>
      {children}
      <Info libelle={libelle}>{info}</Info>
    </div>
  );
}
