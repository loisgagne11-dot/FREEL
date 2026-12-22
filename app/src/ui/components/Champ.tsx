import type { ReactNode } from 'react';
import type { ControleIdentifiant } from '../../domain/calculs/identifiants';
import { Intitule } from './Intitule';
import styles from '../screens/Config.module.css';

/** Au-delà, une aide passe derrière le « i » (`DIRECTION-VISUELLE.md`). */
const AIDE_VISIBLE = 70;

/**
 * Un champ de formulaire : intitulé, contrôle, aide, et l'avertissement d'une
 * clé de contrôle quand le champ en porte une.
 *
 * Extrait de `Config.tsx` le jour où la section Barème est partie dans son
 * propre paquet : les deux s'en servent, et le dupliquer aurait fait diverger
 * deux formulaires qui doivent se ressembler.
 */
export function Champ(
  { id, libelle, aide, etat, controle, children }: {
    id: string; libelle: string;
    /**
     * L'explication du champ. Courte, elle se lit sous lui ; passé 70
     * caractères, elle se replie derrière un « i » à droite de l'intitulé.
     * Un formulaire de sept champs en portait sept paragraphes, et on n'y
     * trouvait plus les champs.
     */
    aide?: string;
    /**
     * Ce qui reste visible quand l'aide se replie : un état, une date, un
     * avertissement. « Le modifier décale tout le solde » ne se cache pas.
     */
    etat?: string;
    /**
     * Le résultat d'une clé de contrôle, quand le champ en porte une.
     *
     * `role="status"` et non `alert` : l'avertissement apparaît pendant qu'on
     * tape, et une alerte à chaque caractère interromprait la saisie qu'elle
     * prétend aider.
     */
    controle?: ControleIdentifiant;
    children: ReactNode;
  }
) {
  const idAide = `${id}-aide`;
  const repliee = aide !== undefined && aide.replace(/\s+/g, ' ').length > AIDE_VISIBLE;
  return (
    <p className={styles.champ}>
      {repliee
        ? (
          <Intitule pour={id} libelle={libelle} idAide={idAide}>{aide}</Intitule>
        )
        : <label htmlFor={id}>{libelle}</label>}
      {children}
      {etat !== undefined && <span className={styles.aide}>{etat}</span>}
      {aide !== undefined && !repliee && <span id={idAide} className={styles.aide}>{aide}</span>}
      {controle !== undefined && controle.statut === 'suspect' && (
        <span className={styles.suspect} role="status">{controle.motif}</span>
      )}
    </p>
  );
}
