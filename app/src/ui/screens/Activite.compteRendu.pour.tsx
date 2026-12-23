import { useCallback, useEffect, useRef } from 'react';
import type { Mois } from '../../domain/types';
import { type DestinataireCra, TOUT_LE_MOIS, memeDestinataire } from '../../domain/calculs/suiviCra';
import type { DocumentPossible } from '../../state/selecteurs.cra';
import { reglerEnvoiCra } from '../../state/ecritures.activite';
import { Sheet } from '../components/Sheet';
import { enJours } from '../documents/modeleCra';
import { moisLong } from '../format';
import { useTelephone } from '../useTelephone';
import styles from './Activite.compteRendu.pour.module.css';

/**
 * « Pour qui ? » : le destinataire du document, et qui en reçoit un chaque mois.
 *
 * ─────────────────────────────────────────────────────────────────────────
 * DEUX QUESTIONS SUR LA MÊME LIGNE, DEUX CONTRÔLES
 * ─────────────────────────────────────────────────────────────────────────
 *
 * Toucher un nom montre son document ; l'interrupteur décide s'il est réclamé
 * tous les mois. Les confondre ferait entrer dans « À envoyer » un document
 * qu'on a seulement voulu regarder. Un `select` ne portait que la première
 * question, et n'aurait pas montré quel client final passe par quelle agence.
 */
export interface ProprietesPour {
  readonly mois: Mois;
  readonly documents: readonly DocumentPossible[];
  readonly choisi: DestinataireCra;
  readonly nom: string;
  /** Les jours de tout le mois ; `null` quand ce récapitulatif n'apprendrait rien de plus. */
  readonly toutLeMois: number | null;
  readonly ouvert: boolean;
  readonly onOuvert: (ouvert: boolean) => void;
  readonly onChoisir: (d: DestinataireCra) => void;
}

/** Ce que réunit un document d'agence, en mots. */
export const clientsReunis = (n: number): string => (n > 1 ? `${n} clients finaux réunis` : '1 client final');

export function Pour({ mois, documents, choisi, nom, toutLeMois, ouvert, onOuvert, onChoisir }: ProprietesPour) {
  const etroit = useTelephone();
  const enveloppe = useRef<HTMLDivElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  // Stable : `Sheet` rejouerait sa prise de focus à chaque interrupteur touché.
  const fermer = useCallback(() => onOuvert(false), [onOuvert]);

  useEffect(() => {
    if (!ouvert || etroit) return undefined;
    enveloppe.current?.querySelector<HTMLElement>('[aria-current="true"]')?.focus();
    function dehors(e: MouseEvent): void {
      if (!(e.target instanceof Node && enveloppe.current?.contains(e.target) === true)) fermer();
    }
    document.addEventListener('mousedown', dehors);
    return () => document.removeEventListener('mousedown', dehors);
  }, [ouvert, etroit, fermer]);

  function choisir(d: DestinataireCra): void {
    onChoisir({ clientFacture: d.clientFacture, destinataire: d.destinataire });
    fermer();
    if (!etroit) bouton.current?.focus();
  }

  const liste = (
    <>
      <p className={styles.entete}><span>{moisLong(mois)}</span><span>Chaque mois</span></p>
      <ul className={styles.liste}>
        {documents.map((d) => (
          <li key={`${d.clientFacture}\u0000${d.destinataire}`} className={d.genre === 'final' ? styles.sous : styles.tete}>
            <button type="button" aria-current={memeDestinataire(d, choisi)} onClick={() => choisir(d)}>
              <span>
                <b>{d.nom}</b>
                {d.genre === 'reuni' && <small>{d.clientsFinaux > 1 ? `ses ${clientsReunis(d.clientsFinaux)}` : 'son client final'}</small>}
                {d.genre === 'direct' && <small>en direct</small>}
              </span>
              <strong>{enJours(d.jours)}</strong>
            </button>
            <label>
              <input
                type="checkbox" role="switch" checked={d.chaqueMois}
                aria-label={`Un compte rendu chaque mois pour ${d.nom}${d.genre === 'final' ? `, via ${d.clientFacture}` : ''}`}
                onChange={(e) => reglerEnvoiCra(d, e.target.checked)}
              />
            </label>
          </li>
        ))}
        {toutLeMois !== null && (
          <li className={styles.tete}>
            <button type="button" aria-current={memeDestinataire(TOUT_LE_MOIS, choisi)} onClick={() => choisir(TOUT_LE_MOIS)}>
              <span><b>Tout le mois, pour toi</b><small>tous clients confondus</small></span>
              <strong>{enJours(toutLeMois)}</strong>
            </button>
            <span className={styles.non}>non envoyé</span>
          </li>
        )}
      </ul>
    </>
  );

  return (
    <div
      ref={enveloppe} className={styles.enveloppe}
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !ouvert || etroit) return;
        fermer();
        bouton.current?.focus();
      }}
      onBlur={(e) => {
        // Sorti au clavier : un panneau resté ouvert derrière le focus cache le document.
        if (!etroit && ouvert && e.relatedTarget instanceof Node && !e.currentTarget.contains(e.relatedTarget)) fermer();
      }}
    >
      <button
        ref={bouton} type="button" className={styles.bouton}
        aria-haspopup="dialog" aria-expanded={ouvert} onClick={() => onOuvert(!ouvert)}
      >
        <span>Pour <b>{nom}</b></span>
      </button>
      {etroit
        ? (
          <Sheet ouvert={ouvert} titre="Pour qui ?" variante="volet" onFermer={fermer}>
            <p className={styles.titre} aria-hidden="true">Pour qui ?</p>
            {liste}
          </Sheet>
        )
        : ouvert && <div className={styles.menu} role="dialog" aria-label="Pour qui ?">{liste}</div>}
    </div>
  );
}
